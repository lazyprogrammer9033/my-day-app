/* Claude web version of My Day: same app, plus
   - sync between laptop and phone through the artifact database (one document per key, as before)
   - Google Calendar events in the Schedule card, and reminders written to Google Calendar
   - a daily backup to Google Drive (only the newest file is kept)
   Loaded before app.js, which reads window.Native and window.MyDayExt. */
(()=>{
const LS="mydaytracker-v1";
const clone=o=>JSON.parse(JSON.stringify(o));
const pad=n=>String(n).padStart(2,"0");
const keyOf=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const addD=(k,n)=>{const[a,b,c]=k.split("-").map(Number);const d=new Date(a,b-1,c+n);return keyOf(d)};
let coll=null,mode="wait",mcp=null,mcpDone=false,remoteCb=null,ready=false;
const last={},pending={};let docsRef=null;
const M=()=>window.MyDay;

/* ---------- sync status dot ---------- */
function dot(){const p=document.getElementById("sync");if(!p)return;const busy=Object.keys(pending).some(k=>pending[k]);
 const t=mode==="db"?(!ready?"Loading…":busy?"Saving…":"Synced"):mode==="wait"?"Connecting…":"Saved on this device only";
 p.title=t;p.setAttribute("aria-label",t);p.className="sdot "+(mode==="db"&&ready&&!busy?"ok":mode==="local"?"loc":"busy")}

/* ---------- storage ---------- */
function cacheLocal(data){try{localStorage.setItem(LS,JSON.stringify(data))}catch(e){}}
async function load(){
 for(let i=0;i<30&&!(window.claude&&window.claude.use);i++)await new Promise(r=>setTimeout(r,100));
 let local={};try{local=JSON.parse(localStorage.getItem(LS)||"{}")||{}}catch(e){}
 if(!window.claude||!window.claude.use){mode="local";ready=true;dot();return{data:local}}
 let db=null,user=null;try{[db,user]=await Promise.all([window.claude.use("db"),window.claude.use("user")])}catch(e){}
 const id=user&&await user.id().catch(()=>null);
 if(!db||!id){mode="local";ready=true;dot();return{data:local}}
 coll=db.collection("data/users/"+id);mode="db";dot();
 startMcp();window.claude.use("assets").then(a=>{assets=a;a&&M()&&M().softRender()}).catch(()=>{});
 return await new Promise(res=>{let first=true;const server={};
  coll.onSnapshot(s=>{
   if(first){for(const c of s.docChanges())if(c.type!=="removed")server[c.doc.id]=clone(c.doc.data());
    if(s.metadata.fromCache)return;first=false;ready=true;for(const k in server)last[k]=JSON.stringify(server[k]);
    if(server.config&&server.config.name===undefined)server.config.name="Kuldip";
    if(server.config&&/^\d{4}-\d\d-\d\d \d\d-\d\d$/.test(server.config.lastBackupAt||"")){const m=server.config.lastBackupAt.match(/^(\d+)-(\d+)-(\d+) (\d+)-(\d+)$/);server.config.lastBackupStamp=server.config.lastBackupAt;server.config.lastBackupAt=new Date(+m[1],m[2]-1,+m[3],+m[4],+m[5]).toISOString()}
    if(server.config&&!server.config.onboarded)server.config.onboarded=1;
    cacheLocal(server);dot();res({data:server});return}
   const ch=[];for(const c of s.docChanges()){const k=c.doc.id;if(pending[k])continue;if(c.type==="removed"){delete last[k];ch.push([k,null])}else{const v=clone(c.doc.data());last[k]=JSON.stringify(v);ch.push([k,v])}}
   if(ch.length&&remoteCb){remoteCb(ch);cacheLocal(M().docs);setTimeout(()=>{autoTick(M().sel)},0)}},
  e=>{coll=null;mode="local";dot();if(first){first=false;ready=true;res({data:local})}else M()&&M().note("Sync stopped ("+(e&&e.code||"error")+"). Changes stay on this device; reopen the page to sync again.")});
 })}
const again={};
async function put(k,v){pending[k]=1;dot();
 try{if(v===undefined)await coll.doc(k).delete();else await coll.doc(k).set(v)}
 catch(e){if(e&&e.code==="unavailable"){await new Promise(r=>setTimeout(r,900));try{if(v===undefined)await coll.doc(k).delete();else await coll.doc(k).set(v)}catch(_){M().note("Couldn't save just now. Your change is kept on this device and will retry on your next edit.");delete last[k]}}
  else if(e&&e.code==="quota_exceeded")M().note("Storage is full. Delete some old notes.");else{M().note("Couldn't save: "+(e&&e.code||"error"));delete last[k]}}
 pending[k]=0;if(again[k]){const a=again[k];delete again[k];put(k,a.v)}dot()}
async function save(store){const data=store.data;docsRef=data;cacheLocal(data);if(!coll||!ready)return;
 for(const k of Object.keys(data)){const j=JSON.stringify(data[k]);if(last[k]===j)continue;last[k]=j;const v=JSON.parse(j);if(pending[k]){again[k]={v};continue}put(k,v)}
 for(const k of Object.keys(last))if(!(k in data)){delete last[k];if(pending[k]){again[k]={v:undefined};continue}put(k,undefined)}}

/* ---------- Google Calendar ---------- */
const RTAG="Added by My Day Tracker";
function startMcp(){window.claude.use("mcp").then(m=>{mcp=m;mcpDone=true;if(m){calKey=null;setTimeout(()=>{calWatch();backup(true);M()&&M().ready&&syncLater()},1500)}M()&&M().softRender()}).catch(()=>{mcpDone=true})}
let calKey=null,calUn=null;const calEv={},calSt={};
function calWatch(){const my=M();if(!mcp||!my||my.cfg().gcal===false||calKey===my.sel)return;calUn&&calUn();calKey=my.sel;const k=my.sel;
 calUn=mcp.watchTool("Google Calendar","list_events",{startTime:k+"T00:00:00",endTime:addD(k,1)+"T00:00:00",orderBy:"startTime",pageSize:50},ev=>calData(k,ev),{refetchInterval:60000,cache:{staleTime:30000,gcTime:86400000}})}
function calData(k,ev){if(ev.type==="data"){const pl=ev.result.payload||{};calEv[k]=(Array.isArray(pl.events)?pl.events:[]).filter(e=>e&&e.status!=="cancelled").map(fresh);calSt[k]="ok";autoTick(k)}
 else{const c=ev.error&&ev.error.code;if(["needs_reauth","server_not_connected","blocked_by_policy","approval_required","not_in_manifest","selection_required"].includes(c))delete calEv[k];calSt[k]=c||"upstream_error"}M().softRender()}
async function calAsk(){const k=M().sel;try{const r=await mcp.callTool("Google Calendar","list_events",{startTime:k+"T00:00:00",endTime:addD(k,1)+"T00:00:00",orderBy:"startTime",pageSize:50});calData(k,{type:"data",result:r})}catch(e){calData(k,{type:"error",error:e})}}
const isMine=e=>String(e.description||"").includes(RTAG)||/^\s*done\s*:/i.test(e.summary||"");
/* "Done: Meditate" in Google Calendar ticks that habit (for example from an iPhone Shortcut after a Muse session) */
function autoTick(k){const my=M();if(!my||!my.ready||!calEv[k])return;if(!calEv[k].some(e=>/^\s*done\s*:/i.test(e.summary||"")))return;const d=my.day(k);let ch=false;d.calDone=d.calDone||[];
 for(const e of calEv[k]){const m=String(e.summary||"").match(/^\s*done\s*:\s*(.+)$/i);if(!m||!e.id||d.calDone.includes(e.id))continue;const n=m[1].trim().toLowerCase(),hs=my.cfg().habits;
  const h=hs.find(x=>x.name.toLowerCase()===n)||hs.find(x=>x.name.toLowerCase().startsWith(n)||n.startsWith(x.name.toLowerCase()));if(!h)continue;
  const need=my.hNeed(h),v=my.hVal(h,d);if(v<need)d.hab[h.id]=need===1?1:v+1;d.calDone.push(e.id);ch=true}
 if(ch)my.save("d-"+k,1)}
function schedExtra(items,sel){const my=M(),esc=my.esc,fmtT=my.fmtT;setTimeout(calWatch,0);if(my.cfg().gcal===false)return"";
 if(!mcp)return mcpDone?`<p class="gst"><i class="gdot"></i>Google Calendar shows here when you open the tracker from claude.ai.</p>`:"";
 const st=calSt[sel],evs=calEv[sel];
 if(st==="approval_required"||st==="not_in_manifest")return`<div class="row"><span class="tx"><small>Show your Google Calendar events here?</small></span><button class="chip" data-a="calAsk">Allow</button></div>`;
 if(st==="needs_reauth")return`<p class="empty">Reconnect Google Calendar in claude.ai Settings → Connectors to see your events.</p>`;
 if(st==="server_not_connected"||st==="selection_required")return`<p class="empty">Connect Google Calendar in claude.ai Settings → Connectors to see your events here.</p>`;
 if(!evs)return st&&st!=="ok"?`<p class="gst"><i class="gdot"></i>Couldn't reach Google Calendar just now. <button class="chip" data-a="calAsk" style="min-height:28px;padding:2px 10px">Try again</button></p>`:`<p class="gst"><i class="gdot"></i>Checking Google Calendar…</p>`;
 const vis=evs.filter(e=>!isMine(e));const seen=new Set(items.map(x=>(x.time||"")+"|"+String(x.text).toLowerCase().replace(/\s*\(labs\)/,"")));
 const list=vis.filter(e=>{const t=(e.start&&e.start.dateTime||"").slice(11,16);return!seen.has(t+"|"+String(e.summary||"").toLowerCase())});
 const sy=`<p class="gst"><i class="gdot"></i>Google Calendar synced · ${vis.length?vis.length+" event"+(vis.length>1?"s":"")+(list.length?"":" (already in your schedule)"):"no events this day"}</p>`;
 if(!list.length)return sy;
 return`<div class="lbl">From Google Calendar</div>`+list.map(e=>{const t=e.start&&e.start.dateTime?e.start.dateTime.slice(11,16):"",en=e.end&&e.end.dateTime?e.end.dateTime.slice(11,16):"";
  return`<div class="row"><i class="gdot"></i><span class="tm">${t?esc(fmtT(t)):"All day"}</span><span class="tx">${esc(e.summary||"(no title)")}${en?`<small>until ${esc(fmtT(en))}${e.location?" · "+esc(e.location):""}</small>`:""}</span>${t&&e.id?`<button class="chip" data-a="blk" data-src="g" data-id="g-${esc(e.id)}" aria-label="Change the time of ${esc(e.summary||"this event")}">Move</button>`:""}</div>`}).join("")+sy}

/* calendar events as blocks for the timeline and the dial; all-day events have st null */
const minOf=(s,k)=>{const t=String(s||"");return t.slice(0,10)<k?0:t.slice(0,10)>k?1440:+t.slice(11,13)*60+ +t.slice(14,16)};
const guestsOf=e=>(e.attendees||[]).filter(a=>a&&!a.self&&!a.resource&&!a.organizer).length+(e.organizer&&!e.organizer.self&&(e.attendees||[]).length?1:0);
/* why an event can't be moved from here ("" when it can) */
const lockOf=(e,k)=>{const a=e.start&&e.start.dateTime,b=e.end&&e.end.dateTime,g=e.guestPermissions||{};if(!a||!b)return"All-day events have no time to move";if(!mcp||!e.id)return"Google Calendar isn't connected right now";
 if(a.slice(0,10)!==k||minOf(b,k)===1440&&b.slice(11,16)!=="00:00")return"This one runs past midnight, so move it in Google Calendar";
 if(e.organizer&&!e.organizer.self&&!e.guestsCanModify&&!g.guestsCanModify)return"Only the organizer can move this meeting";return""};
function events(k){return M().cfg().gcal===false?[]:(calEv[k]||[]).filter(e=>!isMine(e)).map(e=>({id:"g-"+(e.id||e.summary),text:e.summary||"(no title)",loc:e.location||"",lock:lockOf(e,k),guests:guestsOf(e),rec:!!e.recurringEventId,st:e.start&&e.start.dateTime?minOf(e.start.dateTime,k):null,en:e.end&&e.end.dateTime?minOf(e.end.dateTime,k):1440}))}
/* Moves one event to st..en (minutes of day k) in Google Calendar. Shows it at once, puts it back if Google refuses.
   Resolves true, or a sentence saying what went wrong. A lookup can still answer with the old time for a while, so `moved` keeps the new one on top. */
const moved={};
function fresh(e){const m=moved[e.id];if(!m)return e;if(Date.now()>m.until){delete moved[e.id];return e}return{...e,start:{...e.start,dateTime:m.a},end:{...e.end,dateTime:m.b}}}
async function moveEvent(gid,k,st,en){const e=(calEv[k]||[]).find(x=>"g-"+x.id===gid);if(!e||!mcp)return"Google Calendar isn't connected right now";
 if(en==null)en=st+minOf(e.end.dateTime,k)-minOf(e.start.dateTime,k);
 const f=m=>(m>=1440?addD(k,1):k)+"T"+pad((m/60|0)%24)+":"+pad(m%60)+":00",was=moved[e.id],set=x=>{calEv[k]=(calEv[k]||[]).map(q=>q.id===e.id?x:q)};
 const mine=moved[e.id]={a:f(st),b:f(en),until:Date.now()+180000};set(fresh(e));
 try{await mcp.callTool("Google Calendar","update_event",{eventId:e.id,startTime:mine.a,endTime:mine.b,notificationLevel:guestsOf(e)?"ALL":"NONE"});mine.until=Date.now()+180000;return true}
 catch(x){if(moved[e.id]===mine){if(was)moved[e.id]=was;else delete moved[e.id];set(e)}const c=x&&x.code;
  return c==="approval_required"||c==="not_in_manifest"?"Not moved. Allow Google Calendar to change events when Claude asks, then try again.":c==="needs_reauth"?"Not moved. Reconnect Google Calendar in claude.ai Settings → Connectors.":"Google Calendar didn't accept the move, so it's back where it was."}}

/* reminders become Google Calendar events so the phone notifies.
   docs.calmap remembers which event belongs to which reminder, so both devices share it. */
let syncing=false,syncAgain=false,syncT=0;
const syncLater=()=>{clearTimeout(syncT);syncT=setTimeout(()=>M().save("config",1),300)};
const evId=r=>{const p=(r&&r.payload)||{};return p.id||(p.event&&p.event.id)||p.eventId||(JSON.stringify(p).match(/"id"\s*:\s*"([^"]+)"/)||[])[1]||""};
function seedMap(my){const D=my.docs;if(D.calmap)return D.calmap;const map={};const c=my.cfg();
 for(const h of c.habits||[]){if(!h.ev||!h.rem)continue;const times=[h.rem];if(h.every)for(let i=1;i<(h.count||1);i++){const m=my.tMin(h.rem)+i*h.every*60;if(m<1440)times.push(pad(m/60|0)+":"+pad(m%60))}times.forEach((t,i)=>{if(h.ev[i]&&h.ev[i]!=="?")map["h:"+h.id+":"+t]=h.ev[i]})}
 for(const k of Object.keys(D))if(/^d-\d{4}-\d\d-\d\d$/.test(k))for(const t of D[k].tasks||[])if(t.ev&&t.ev!=="?"&&t.time)map["t:"+k.slice(2)+":"+t.id+":"+t.time.replace(":","")]=t.ev;
 D.calmap=map;return map}
async function setNotifs(list){if(!mcp||mode!=="db"||!ready)return;if(syncing){syncAgain=true;return}syncing=true;const my=M();
 try{const map=seedMap(my),want={},today=my.today,far=addD(today,13);let changed=false;
  for(const n of list)if(n.key&&n.key!=="focus")want[n.key]=n;
  for(const k of Object.keys(map))if(!want[k]){const dk=k.split(":")[1];
   if(k[0]!=="h"&&(dk<today||dk>far)){if(dk<today){delete map[k];changed=true}continue}
   try{await mcp.callTool("Google Calendar","delete_event",{eventId:map[k],notificationLevel:"NONE"})}catch(e){}delete map[k];changed=true}
  for(const k of Object.keys(want))if(!map[k]){const n=want[k];let a;
   if(n.at){const s=n.at,e=new Date(s.getTime()+15*60000),f=d=>keyOf(d)+"T"+pad(d.getHours())+":"+pad(d.getMinutes())+":00";a={summary:n.title,startTime:f(s),endTime:f(e)}}
   else{const t=pad(n.hour)+":"+pad(n.minute),e=n.hour*60+n.minute+10;a={summary:"Habit: "+n.title,startTime:today+"T"+t+":00",endTime:today+"T"+pad((e/60|0)%24)+":"+pad(e%60)+":00",recurrenceData:["RRULE:FREQ=DAILY"]}}
   try{const r=await mcp.callTool("Google Calendar","create_event",{...a,description:RTAG,availability:"AVAILABILITY_FREE",overrideReminders:[{method:"popup",minutes:0}]});map[k]=evId(r)||"?";changed=true}
   catch(e){const c=e&&e.code;my.note(c==="approval_required"||c==="not_in_manifest"?"Allow Google Calendar when asked so reminders can reach your phone.":c==="needs_reauth"?"Reconnect Google Calendar in claude.ai Settings → Connectors.":"Couldn't add a reminder to Google Calendar. It will try again on your next change.");break}}
  if(changed)my.save("calmap",1)}
 finally{syncing=false;if(syncAgain){syncAgain=false;setTimeout(()=>window.MyDay&&M().save("config",1),500)}}}

/* ---------- Google Drive backup: once a day, keep only the newest ---------- */
const DRIVE_DIR="1Wr4RxMMk1mGpYrhd8_KGmoM_ELNDzetN",DRIVE_URL="https://drive.google.com/drive/folders/"+DRIVE_DIR;let bkSt="",bkBusy=false;
async function backup(auto){const my=M();if(!mcp||bkBusy||!my||!my.ready)return;const c=my.cfg(),today=my.today;if(auto&&c.lastBackup===today)return;if(!Object.keys(my.docs).length)return;
 bkBusy=true;bkSt="saving";my.softRender();const n=new Date(),stamp=today+" "+pad(n.getHours())+"-"+pad(n.getMinutes());
 try{const cr=await mcp.callTool("Google Drive","create_file",{title:"My Day backup "+stamp+".json",parentId:DRIVE_DIR,textContent:JSON.stringify({app:"My Day Tracker",version:1,savedAt:n.toISOString(),data:my.docs}),contentMimeType:"application/json",disableConversionToGoogleType:true});
  const nid=cr&&cr.payload&&cr.payload.id;c.lastBackup=today;c.lastBackupAt=n.toISOString();c.lastBackupStamp=stamp;if(nid)c.lastBackupId=nid;bkSt="ok";bkBusy=false;my.save("config");if(nid)prune(nid)}
 catch(e){bkBusy=false;const k=e&&e.code;bkSt=k==="approval_required"||k==="not_in_manifest"?"ask":k==="needs_reauth"?"reauth":k==="server_not_connected"||k==="selection_required"?"nocon":"fail";my.softRender()}}
async function prune(keep){try{const r=await mcp.callTool("Google Drive","search_files",{query:"parentId = '"+DRIVE_DIR+"' and trashed = false",excludeContentSnippets:true,pageSize:100});
 for(const f of (r.payload&&r.payload.files)||[])if(f&&f.id&&f.id!==keep&&/^My Day backup /.test(String(f.title||""))&&f.mimeType==="application/json"){try{await mcp.callTool("Google Drive","trash_file",{fileId:f.id})}catch(e){}}}catch(e){}}
function drawerBackup(){const my=M(),c=my.cfg(),esc=my.esc;
 if(!mcp)return`<p class="hint">Daily backups to Google Drive run when you open the tracker from claude.ai.</p><div class="btns"><button class="chip" data-a="restore">Restore from a backup file</button></div>`;
 const at=c.lastBackupStamp||c.lastBackupAt;
 const t=bkSt==="saving"?"Saving a backup to Google Drive…":bkSt==="ask"?"Allow Google Drive to keep daily backups.":bkSt==="reauth"?"Reconnect Google Drive in claude.ai Settings → Connectors.":bkSt==="nocon"?"Connect Google Drive in claude.ai Settings → Connectors.":bkSt==="fail"?"The backup didn't go through. Try again.":at?"Latest backup in Google Drive: "+String(at).replace("T"," ").replace(/ (\d\d)-(\d\d)$/," at $1:$2").slice(0,19):"Backs up to Google Drive once a day.";
 return`<p class="hint">Syncs between your laptop and phone, and backs up to Google Drive once a day. Photos in notes sync too, but aren't in the Drive backup.</p><p class="hint">${esc(t)}</p><div class="btns"><button class="go" data-a="driveBk"${bkBusy?" disabled":""}>${bkSt==="ask"?"Allow":"Back up now"}</button><a class="chip" style="text-decoration:none;display:inline-flex;align-items:center" href="${DRIVE_URL}" target="_blank" rel="noopener">Open folder</a><button class="chip" data-a="restore">Restore from a file</button></div>`}
function drawerExtra(){return`<div class="ds"><div class="dl">Set up on iPhone</div>
<details class="gd"><summary>Put the tracker on your home screen</summary><p>Open the tracker link in Safari, tap Share, then Add to Home Screen.</p></details>
<details class="gd"><summary>Get notifications</summary><p>Install the Google Calendar app and allow its notifications. Reminders from the tracker arrive there.</p></details>
<details class="gd"><summary>Use Apple Calendar too</summary><p>Settings → Apps → Calendar → Calendar Accounts → Add Account → Google. Then set Default Calendar to your Google calendar. Events you add in Apple Calendar will show up here.</p></details>
<details class="gd"><summary>Tick habits from Muse</summary><p>Shortcuts app → Automation → New → App → Muse → Is Closed → Run Immediately. Add the action "Add New Event" with the title <b>Done: Meditate</b> on your Google calendar. The tracker ticks the habit with that name.</p></details></div>`}

/* clicks the app doesn't know about */
document.addEventListener("click",e=>{const b=e.target.closest("[data-a]");if(!b)return;const a=b.dataset.a;
 if(a==="calAsk"){e.stopImmediatePropagation();e.preventDefault();calAsk()}
 if(a==="driveBk"){e.stopImmediatePropagation();e.preventDefault();backup(false)}},true);
let lastFocus=0;const refresh=()=>{if(!mcp||document.hidden||Date.now()-lastFocus<15000)return;lastFocus=Date.now();calKey=null;calAsk();resumeFns.forEach(f=>f())};
const resumeFns=[];document.addEventListener("visibilitychange",refresh);window.addEventListener("focus",refresh);window.addEventListener("pageshow",refresh);
setInterval(()=>{const my=M();if(my&&my.sel!==calKey)calWatch()},1500);

/* Claude's voice and Claude's answers, for the English section */
let voice=null,claudeAsk=null;
(async()=>{for(let n=0;n<30&&!(window.claude&&window.claude.use);n++)await new Promise(r=>setTimeout(r,100));if(!window.claude||!window.claude.use)return;
 window.claude.use("tts").then(v=>{voice=v}).catch(()=>{});window.claude.use("sample").then(v=>{claudeAsk=v}).catch(()=>{})})();
window.MyDayExt={say:()=>voice,ask:()=>claudeAsk,events,moveEvent,schedExtra,drawerBackup,drawerExtra,remindText:"Tasks with a time and habits with a reminder go to your Google Calendar, so your phone notifies you."};
/* photos in notes are stored with this artifact; notes keep the id */
let assets=null;
const photo={get ok(){return!!assets&&mode==="db"},src:id=>"/_blob/"+id,
 add:async b=>{try{return(await assets.upload(b)).id}catch(e){if(!e||e.code!=="store_unavailable")throw e;await new Promise(r=>setTimeout(r,1200));return(await assets.upload(b)).id}},
 del:id=>assets.delete(id),
 why:e=>({quota_or_state:"Photo storage is full. Delete some old photos first.",rate_limited:"That's a lot of photos at once. Wait a minute and try again.",upstream_auth:"Reopen the tracker, then try the photo again.",too_large:"That photo is too big."}[e&&e.code]||"The photo couldn't be saved just now. Try again.")};
window.Native={photo,isNative:false,platform:"web",get canRemind(){return!!mcp},load,save:s=>save(s),onRemote:cb=>{remoteCb=cb},
 notifPerm:async()=>!!mcp,setNotifs,haptic(){},on(ev,fn){if(ev==="resume")resumeFns.push(fn)},exitApp(){},hideSplash(){},
 keepBeforeRestore:async s=>{try{localStorage.setItem(LS+"-pre",JSON.stringify(s))}catch(e){}},readBeforeRestore:async()=>{try{return JSON.parse(localStorage.getItem(LS+"-pre")||"null")}catch(e){return null}},
 shareBackup:async(name,text)=>{const my=M();if(!mcp){my.note("Open the tracker from claude.ai to save files to Google Drive.");return false}
  const csv=name.endsWith(".csv");try{await mcp.callTool("Google Drive","create_file",{title:csv?name.replace(/\.csv$/,""):name,parentId:DRIVE_DIR,textContent:text,contentMimeType:csv?"text/csv":"application/json",disableConversionToGoogleType:!csv});
  if(csv){my.note("Saved to Google Drive as a Google Sheet in your My Day Tracker backups folder.");return false}return true}catch(e){my.note("Couldn't save to Google Drive just now. Try again.");return false}}};
setInterval(dot,2000);
/* The icon of the installed laptop app: the same picture as the store app, with rounded corners. */
(async()=>{try{const d=await window.claude?.use?.("desktop");if(!d?.app?.dock)return;
 const i=new Image();i.src=document.querySelector(".brand img").src;await i.decode();
 const c=document.createElement("canvas");c.width=c.height=256;const x=c.getContext("2d");x.beginPath();x.roundRect(12,12,232,232,52);x.clip();x.drawImage(i,12,12,232,232);
 await d.app.dock.setIcon(c.toDataURL("image/png"))}catch(e){console.warn("App icon not set",e)}})();
})();
