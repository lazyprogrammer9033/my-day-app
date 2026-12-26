/* My Day: daily planner and habit tracker. All data lives on the device.
   Data model (kept compatible with the original web tracker so its backups import as-is):
   docs.config, docs["d-YYYY-MM-DD"], docs.notes, docs.reminders, docs.groceries, docs["meals-<monday>"]. */
(()=>{
const N=window.Native||{isNative:false,platform:"web",load:async()=>null,save:async()=>{},haptic(){},on(){},notifPerm:async()=>false,setNotifs:async()=>{},hideSplash(){},exitApp(){},keepBeforeRestore:async()=>{},readBeforeRestore:async()=>null,shareBackup:async()=>false};
if(N.canRemind===undefined)N.canRemind=N.isNative;
const EXT=window.MyDayExt||{};/* optional add-ons (the Claude web version adds Google Calendar and Drive) */
const APP="My Day Tracker",SCHEMA=1;
const TABS=[["today","Today","home"],["plans","Plans","flag"],["health","Health","heart"],["money","Money","wallet"],["family","Family","people"],["library","Library","book"],["english","English","abc"],["journal","Journal","pen"],["habits","Habits","check"],["insights","Insights","chart"]],BOT=["today","plans","health","money"];
const tabsNow=()=>docs.ainews&&(docs.ainews.items||[]).length?[...TABS,["news","News","news"]]:TABS;
const COLS=["var(--c3)","var(--c4)","var(--c1)","var(--c2)"];
const GOALS=["Every day","6× a week","5× a week","4× a week","3× a week","2× a week","1× a week"];const goalN=l=>l==="Every day"?7:parseInt(l)||7;const goalL=n=>!n||n>=7?"Every day":n+"× a week";
const habFrom=(x,v)=>{x.name=v.name;x.per=goalN(v.per);const ev=Math.max(0,Math.min(12,parseInt(v.every)||0));let n=Math.max(1,Math.min(24,parseInt(v.count)||1));if(ev){x.every=ev;n=Math.max(1,Math.floor(14/ev))}else delete x.every;x.count=n;return x};
const MOODS=["Rough","Low","Okay","Good","Great"],MCOL=["#b3173f","#ee6a58","#f2b632","#1f8fe0","#16a364"];
const face=i=>`<svg viewBox="0 0 40 40" class="fc" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="${MCOL[i]}"/><circle cx="14" cy="17" r="2.4" fill="#fff"/><circle cx="26" cy="17" r="2.4" fill="#fff"/><path d="${["M12 29q8-9 16 0","M13 28q7-5 14 0","M13 27h14","M13 25q7 6 14 0","M11 23q9 13 18 0Z"][i]}" fill="${i===4?"#fff":"none"}" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ACCENTS={Cobalt:"#2f3fe0",Periwinkle:"#7d8cff",Sage:"#4fae86",Coral:"#f27a5e",Rose:"#e26a9a",Ocean:"#3a9ad9",Plum:"#9a6ad9"};
const SLOTS=["Breakfast","Lunch","Dinner","Snack"];
const PRI={high:"var(--hi)",medium:"var(--md)",low:"var(--lo)",none:"transparent"};
const DEF_CFG={routine:[],habits:[],trackers:[],goal:5,water:8,wtypes:["Yoga","Gym","Cardio","Walk"]};
const DEF_DAY={sched:{},extra:[],tasks:[],trk:{},hab:{},water:0,mood:"",energy:0,wo:[]};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uid8=()=>Math.random().toString(36).slice(2,10);
const pad=n=>String(n).padStart(2,"0");
const key=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const pk=k=>{const[a,b,c]=k.split("-").map(Number);return new Date(a,b-1,c)};
const add=(k,n)=>{const d=pk(k);d.setDate(d.getDate()+n);return key(d)};
const mon=k=>{const d=pk(k);return add(k,-((d.getDay()+6)%7))};
const fmtT=t=>{if(!t)return"";let[h,m]=t.split(":").map(Number);const ap=h<12?"am":"pm";h=h%12||12;return h+":"+pad(m)+" "+ap};
const dname=(k,o)=>pk(k).toLocaleDateString(undefined,o);
let today=key(new Date()),sel=today,tab="today",listSel=null,noteSel=null;
const docs={};
const clone=o=>JSON.parse(JSON.stringify(o));
const D=(id,def)=>{if(!docs[id])docs[id]=clone(def);for(const k in def)if(docs[id][k]===undefined)docs[id][k]=clone(def[k]);return docs[id]};
const cfg=()=>D("config",DEF_CFG);
const day=k=>D("d-"+k,DEF_DAY);
const peek=k=>docs["d-"+k]?{...DEF_DAY,...docs["d-"+k]}:DEF_DAY;
const wd=k=>(pk(k).getDay()+6)%7;const WD=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"],WDL=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
/* repeating to-dos live in config.rtasks; each day's tick is d.rdone[id] */
const REPS={day:"Every day",wkd:"Weekdays",week:"Every week",month:"Every month"};
const rOn=(r,k)=>k>=(r.from||"0")&&(!r.until||k<=r.until)&&(r.rep==="day"||(r.rep==="wkd"&&wd(k)<5)||(r.rep==="week"&&wd(k)===r.wd)||(r.rep==="month"&&pk(k).getDate()===r.dom));
const rTasks=k=>(cfg().rtasks||[]).filter(r=>rOn(r,k)).map(r=>({...r,done:!!(peek(k).rdone||{})[r.id],rec:1}));
const repLabel=r=>r.rep==="week"?"Every "+WD[r.wd]:r.rep==="month"?"Monthly on the "+r.dom+(["th","st","nd","rd"][(r.dom%100>10&&r.dom%100<14)?0:Math.min(r.dom%10,4)%4]||"th"):REPS[r.rep];
const mkRep=(rep,k)=>({rep,wd:wd(k),dom:pk(k).getDate(),from:k});
/* rest days and pause: a skipped day never breaks a streak */
const paused=k=>{const p=cfg().pause;return!!(p&&p.from&&k>=p.from&&(!p.until||k<=p.until))};
const hSkip=(h,k)=>paused(k)||!!(peek(k).skip&&peek(k).skip[h.id]);
const onDay=(x,k)=>(!x.days||!x.days.length||x.days.includes(wd(k)))&&(!x.from||k>=x.from)&&(!x.until||k<=x.until)&&!(x.skip&&x.skip.includes(k));

/* ---------- shared look: icons and card headers ---------- */
const IP={abc:'<path d="M3 17 7.500 6 12 17M4.600 13.500h5.800"/><circle cx="16.500" cy="14" r="3"/><path d="M19.500 10.500V17"/>',cam:'<path d="M4 8h3.500l1.500-2.500h6L16.500 8H20a1 1 0 0 1 1 1v9.500a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.500" r="3.500"/>',pic:'<rect x="3.500" y="4.500" width="17" height="15" rx="2.500"/><circle cx="8.500" cy="9.500" r="1.500"/><path d="m4 17 5-4.500 3.500 3 3-2.500 5 4"/>',ear:'<path d="M4 15v-2.500a8 8 0 0 1 16 0V15"/><rect x="3.500" y="14" width="4" height="6" rx="1.800"/><rect x="16.500" y="14" width="4" height="6" rx="1.800"/>',home:'<path d="M4 11 12 4l8 7v8a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 19z"/><path d="M9.500 20.500V14h5v6.500"/>',flag:'<path d="M3 20 10 8l4 6 2-3 5 9z"/><path d="M10 8V3l5 1.800L10 6.500"/>',heart:'<path d="M12 20S4 15.500 4 9.500A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.500C20 15.500 12 20 12 20Z"/><path d="M7 12h2.500l1.500-2.500 2 4 1.200-1.500H17"/>',wallet:'<rect x="3.500" y="6" width="17" height="13.500" rx="3"/><path d="M3.500 10h17M15.500 14.500h2"/><path d="M6 6l9-2.500V6"/>',people:'<circle cx="9" cy="8.500" r="3.300"/><path d="M3 19.500c0-3.500 2.700-5.500 6-5.500s6 2 6 5.500"/><path d="M15.500 5.500a3.200 3.200 0 0 1 0 6M17.500 14.500c2.200.6 3.500 2.300 3.500 5"/>',book:'<path d="M12 6.500C10 5 7 4.500 3.500 5v13.500c3.500-.5 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500Z"/><path d="M12 6.500V20"/>',pen:'<path d="m4 20 1-4.500L16 4.500l3.500 3.500L8.500 19z"/><path d="m14 6.500 3.500 3.500"/>',check:'<rect x="4" y="4" width="16" height="16" rx="4.500"/><path d="m8.500 12.200 2.500 2.500 4.700-5.200"/>',chart:'<path d="M4 20h16M7 16.500v-5M12 16.500v-10M17 16.500V9"/>',news:'<path d="M4 5h13v14H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v8a2 2 0 0 1-2 2M8 9h5M8 13h5"/>',search:'<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>',plus:'<path d="M12 5v14M5 12h14"/>',more:'<rect x="4" y="4" width="6.500" height="6.500" rx="2"/><rect x="13.500" y="4" width="6.500" height="6.500" rx="2"/><rect x="4" y="13.500" width="6.500" height="6.500" rx="2"/><rect x="13.500" y="13.500" width="6.500" height="6.500" rx="2"/>',moon:'<path d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10Z"/>',night:'<path d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10Z"/>',day:'<circle cx="12" cy="12" r="4"/><path d="M12 3v2.500M12 18.500V21M3 12h2.500M18.500 12H21M5.600 5.600l1.800 1.800M16.600 16.600l1.800 1.800M5.600 18.400l1.800-1.800M16.600 7.400l1.800-1.800"/>',dawn:'<path d="M3 18.500h18M7 15a5 5 0 0 1 10 0M12 7V3M9.800 5 12 2.800 14.200 5M4.500 10.500 6 12M19.500 10.500 18 12"/>',dusk:'<path d="M3 18.500h18M7 15a5 5 0 0 1 10 0M12 2.800V7M9.800 4.800 12 7l2.200-2.200M4.500 10.500 6 12M19.500 10.500 18 12"/>',drop:'<path d="M12 3.500S5.500 10.500 5.500 15a6.500 6.500 0 0 0 13 0C18.500 10.500 12 3.500 12 3.500Z"/>',steps:'<path d="M8 4c2 0 3 2 3 4.500S10 13 8 13s-3-2-3-4.500S6 4 8 4ZM5.800 15.500h4.400c0 2-.8 3-2.200 3s-2.200-1-2.200-3ZM16 7c2 0 3 2 3 4.500S18 16 16 16s-3-2-3-4.500S14 7 16 7ZM13.800 18.300h4.400c0 1.800-.8 2.700-2.200 2.700s-2.200-.9-2.200-2.700Z"/>',gym:'<path d="M3 12h18M6.500 7v10M17.500 7v10M4 9v6M20 9v6"/>',plane:'<path d="M20.500 3.500 3.500 10l6 3 3 6.500z"/><path d="m20.500 3.500-11 9.500"/>',cal:'<rect x="3.500" y="5" width="17" height="15.500" rx="3"/><path d="M3.500 10h17M8 3v4M16 3v4"/>',target:'<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="4.500"/><circle cx="12" cy="12" r=".8"/>',pie:'<path d="M12 3.500v8.500l6.500 5.500A8.500 8.500 0 1 1 12 3.500Z"/><path d="M15.500 4.200a8.500 8.500 0 0 1 4.800 6.300h-4.800z"/>',pig:'<path d="M4 12.500C4 9 7.200 7 11.500 7c1.500 0 2.800.3 3.900.8L18 6v3.300c.9.700 1.500 1.500 1.800 2.400H21v3.500l-2 .8c-.5.8-1.200 1.500-2 2V20h-2.500v-1.200a13 13 0 0 1-5 0V20H7v-2.300C5.200 16.700 4 15 4 12.500Z"/><path d="M9 10c1.500-.6 3.200-.6 4.500 0"/>',bell:'<path d="M6 8.500a6 6 0 1 1 12 0c0 6.500 2.500 7.500 2.500 7.500h-17S6 15 6 8.500M10.300 19.500a2 2 0 0 0 3.400 0"/>',cake:'<path d="M4 20v-6a2.500 2.500 0 0 1 2.500-2.500h11A2.500 2.500 0 0 1 20 14v6zM4 16c2 1.500 3.300 1.500 5.300 0 2 1.500 3.400 1.500 5.400 0 2 1.500 3.300 1.500 5.300 0M8.500 11.500v-3M12 11.500v-3M15.500 11.500v-3M8.500 5.500v.1M12 5.500v.1M15.500 5.500v.1"/>',spin:'<path d="M20 5v5h-5M4 19v-5h5"/><path d="M19.500 10A8 8 0 0 0 5.500 8M4.500 14a8 8 0 0 0 14 2"/>',leaf:'<path d="M12 20.500v-8M12 12.500c0-4-2.500-6-7.500-6 0 4.500 3 6.500 7.500 6ZM12 10.500c0-4 2.500-6.500 7.500-6.500 0 5-3 7-7.500 6.500Z"/>',shelf:'<path d="M5 4.500h3.500V19H5zM8.500 7H12v12H8.500zM13.500 7.500l3.300-.9L20 18l-3.300.9zM3 20.500h18"/>',next:'<path d="M4 6h10M4 12h10M4 18h6M17 9l3.500 3-3.500 3"/>',grid:'<path d="M4 4h4.500v4.500H4zM9.800 9.800h4.500v4.500H9.800zM15.500 4H20v4.500h-4.500zM4 15.500h4.500V20H4zM15.500 15.500H20V20h-4.500z"/>',timer:'<circle cx="12" cy="13.500" r="7.500"/><path d="M12 9.500v4l2.500 1.500M9.500 2.500h5"/>',list:'<path d="M10 6.500h10M10 12h10M10 17.500h10M4 6.500l1.200 1.200L7.500 5.300M4 12l1.200 1.200 2.300-2.400M4 17.500l1.200 1.200 2.300-2.400"/>',star:'<path d="m12 3.500 2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z"/>'};
const I=n=>`<svg viewBox="0 0 24 24" class="i" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IP[n]||""}</svg>`;
const head=(ic,c,t,sub,right="")=>`<div class="hd"><span class="ic" style="--t:${c}">${I(ic)}</span><div class="tx"><h3>${t}</h3>${sub?`<small>${sub}</small>`:""}</div>${right}</div>`;

/* ---------- the day as blocks on a clock ---------- */
const mT=m=>pad(Math.floor(m/60)%24)+":"+pad(m%60);
const hue=x=>{let h=0;for(const c of String(x))h=(h*31+c.charCodeAt(0))>>>0;return window.MyDayArt.PAL[h%6]};
/* a repeating step can be dragged to another time for one day only: day.mv[id]={time,end} */
function items(k){const d=peek(k),mv=d.mv||{};return[...cfg().routine.filter(x=>onDay(x,k)).map(x=>({...x,rt:1})),...(d.extra||[])].map(x=>({...x,time0:x.time,...(mv[x.id]||{}),mvd:!!mv[x.id],col:hue(x.text)})).sort((a,b)=>(a.time||"99").localeCompare(b.time||"99"))}
function blocks(k){const d=peek(k),ev=EXT.events?EXT.events(k):[],used=new Set(),B=[],lc=x=>String(x||"").toLowerCase().replace(/\s*\(labs\)/,"");
 for(const x of items(k)){const g=ev.find(e=>e.st===tMin(x.time0||"0:0")&&lc(e.text)===lc(x.text));if(g)used.add(g.id);if(!x.time)continue;const st=tMin(x.time);let en=x.end?tMin(x.end):g?st+(g.en-g.st):st+60;if(en<=st)en=Math.min(1440,st+60);B.push({id:x.id,src:"s",text:x.text,note:x.note,st,en,col:x.col,done:!!d.sched[x.id]})}
 for(const t of[...(d.tasks||[]),...rTasks(k)])if(t.time){const st=tMin(t.time);B.push({id:t.id,src:t.rec?"r":"t",text:t.text,st,en:Math.min(1440,st+30),col:hue(t.text),done:!!t.done})}
 for(const e of ev)if(!used.has(e.id)&&e.st!==null)B.push({id:e.id,src:"g",text:e.text,note:e.loc,st:e.st,en:Math.max(e.st+15,e.en),col:"#1f8fe0",lock:e.lock,done:k<today||(k===today&&nowM()>=e.en)});
 B.sort((a,b)=>a.st-b.st||a.en-b.en);const P=Art.PAL;B.forEach((b,i)=>{if(i&&b.src!=="g"&&b.col===B[i-1].col)b.col=P[(P.indexOf(b.col)+1)%6]});return B}

/* ---------- toast, with undo for anything that removes data ---------- */
let toastT=0,undoFn=null;
function toast(t,undo){const el=document.getElementById("toast");undoFn=undo||null;el.innerHTML=`<span>${esc(t)}</span>${undo?`<button data-a="undo">Undo</button>`:""}`;el.className="on";clearTimeout(toastT);toastT=setTimeout(dropToast,undo?7000:Math.max(2600,t.length*65))}
function dropToast(){undoFn=null;const el=document.getElementById("toast");el.className=""}
function undoable(label,fn){const was={};for(const k in docs)was[k]=JSON.stringify(docs[k]);fn();const ch=[...new Set([...Object.keys(was),...Object.keys(docs)])].filter(k=>was[k]!==(docs[k]===undefined?undefined:JSON.stringify(docs[k])));
 toast(label,()=>{for(const k of ch)if(was[k]===undefined)delete docs[k];else docs[k]=JSON.parse(was[k]);save();toast("Put back")})}

/* ---------- saving: everything goes to a file on the device ---------- */
let ready=false,saveT=0,msg="";
const store=()=>({app:APP,schema:SCHEMA,savedAt:new Date().toISOString(),data:docs});
function persist(){clearTimeout(saveT);saveT=0;return N.save(store(),today).catch(()=>note("Couldn't save just now. Try again, and keep the app open for a moment."))}
function save(id,noRender){if(!ready)return;clearTimeout(saveT);saveT=setTimeout(persist,300);queueNotifs();if(!noRender)render()}
const note=m=>{render();toast(m)};

/* ---------- progress ---------- */
function prog(k){const c=cfg(),d=peek(k);
 const r=[...c.routine.filter(x=>onDay(x,k)),...(d.extra||[])],t=[...(d.tasks||[]),...rTasks(k)],hb=c.habits.filter(h=>!hSkip(h,k));
 const p=[[r.filter(x=>d.sched&&d.sched[x.id]).length,r.length],[t.filter(x=>x.done).length,t.length],[hb.filter(h=>hVal(h,d)>=hNeed(h)).length,hb.length]];
 const a=p.reduce((s,x)=>s+x[0],0),b=p.reduce((s,x)=>s+x[1],0);return{p,pct:b?Math.round(a/b*100):0,a,b}}
function ring(parts,size,sw){const cx=size/2;return parts.map((x,i)=>{const r=cx-sw/2-i*(sw+3);if(r<=4)return"";const C=2*Math.PI*r,f=x[1]?x[0]/x[1]:0;
 return`<circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="${COLS[i]}" stroke-opacity=".22" stroke-width="${sw}"/><circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="${COLS[i]}" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C*(1-f)}"/>`}).join("")}

/* ---------- hero ---------- */
const QUOTES=["Small steps still move you forward.","Do the next right thing, then the next one.","Progress over perfection.","One focused hour beats a busy day.","Show up for yourself today.","Slow is smooth, and smooth is fast.","Discipline is choosing what you want most over what you want now.","You don't have to feel ready to begin.","Consistency turns ordinary days into big results.","Make today something future you will thank you for.","Energy flows where attention goes.","Start where you are. Use what you have.","A little progress each day adds up to a lot.","Your future is built in the hours no one sees.","Be stubborn about the goal, flexible about the path.","Rest is part of the work.","Done is better than perfect.","Win the morning, and the day follows.","Every expert was once a beginner.","Focus on the step in front of you.","You are one step closer than yesterday.","Habits are the quiet way dreams come true.","Hard things get easier when you do them often.","Clarity comes from action, not thought.","Keep the promise you made to yourself.","Today is a fresh page. Write something good.","Breathe in calm, breathe out doubt.","Little by little becomes a lot.","Show up even on the slow days.","Your pace is still progress.","Learn something today that excites you."];
const AFFIRM=["It's {d}, and it's going to be my best day.","It's {d}. I'm showing up for myself today.","Happy {d}. One good choice at a time.","It's {d}, and I've got this.","It's {d}. Calm mind, clear focus, steady progress.","It's {d}, a fresh start and a great day to grow.","It's {d}. Today I make my future self proud."];
const doy=k=>{const d=pk(k);return Math.round((d-new Date(d.getFullYear(),0,1))/864e5)};
/* the sky follows the real time of day; tapping a sky previews it, tapping again goes back to automatic */
const Art=window.MyDayArt,tallQ=matchMedia("(max-width:700px)");tallQ.addEventListener?.("change",()=>render());let skySel="";
const SKYS=[["dawn","Sunrise"],["day","Day"],["dusk","Sunset"],["night","Night"]];
const nowM=()=>{const n=new Date();return n.getHours()*60+n.getMinutes()};
const hmS=m=>m<60?m+"m":Math.floor(m/60)+"h"+(m%60?" "+m%60+"m":"");
function hero(){const c=cfg(),pr=prog(sel),hr=new Date().getHours(),auto=Art.skyFor(hr),mode=skySel||auto,B=blocks(sel),nm=nowM(),isT=sel===today,d=peek(sel);
 const now=isT&&B.find(x=>!x.done&&nm>=x.st&&nm<x.en),next=isT&&B.find(x=>!x.done&&x.st>nm),left=B.filter(x=>!x.done&&(!isT||x.en>nm)).length,fx=(d.fx||[]).length,hb=pr.p[2];
 const greet=isT?(hr<5?"Still up":hr<12?"Good morning":hr<17?"Good afternoon":"Good evening"):sel<today?"Looking back":"Planning ahead";
 const mid=now?`<small class="lv">Now</small><b>${esc(Art.cut(now.text,tallQ.matches?26:34))}</b><span class="srf">${hmS(now.en-nm)}</span><small>${tallQ.matches?"":"left, "}until ${fmtT(mT(now.en))}</small>`:next?`<small>Next</small><b>${esc(Art.cut(next.text,tallQ.matches?26:34))}</b><span class="srf">${hmS(next.st-nm)}</span><small>starts ${fmtT(mT(next.st))}</small>`:isT?`<small>Right now</small><b>Free time</b><span class="srf">${fmtT(mT(nm)).replace(/ .*/,"")}</span><small>${B.length?"nothing left today":"nothing planned"}</small>`:`<small>${esc(dname(sel,{weekday:"long"}))}</small><b>${pr.b?pr.a+" of "+pr.b+" done":"Nothing planned"}</b><span class="srf">${pr.pct}%</span>`;
 const st=(l,v,o,p)=>`<div><small>${l}</small><b>${v}<em>${o}</em></b><i><u style="width:${p}%"></u></i></div>`;
 return`<div class="sky">${tallQ.matches?Art.landscapeTall(mode):Art.landscape(mode)}<div class="htx"><button class="live" data-a="day" data-k="${today}">${isT?"<i></i>Live · ":""}${esc(dname(sel,{weekday:"long",month:"short",day:"numeric"}))}</button><h1>${greet},<br><em data-a="name" role="button" tabindex="0" aria-label="Change your name">${esc(c.name||"friend")}.</em></h1><p>${pr.b&&pr.pct===100&&!(isT&&left)?"Everything is done. Enjoy it.":isT&&left?`${left} block${left===1?"":"s"} still ahead today.`:esc(QUOTES[(doy(sel)+pk(sel).getFullYear())%QUOTES.length])}</p>
 <button class="sky1" data-a="sky" data-v="${SKYS[(SKYS.findIndex(x=>x[0]===mode)+1)%SKYS.length][0]}" aria-label="Change the sky" title="Change the sky">${I(mode)}</button>
 <div class="hst">${st("Done",pr.a," / "+pr.b,pr.pct)}${st("Focus",fx,fx===1?" session":" sessions",Math.min(100,fx*25))}${st("Habits",hb[0]," / "+hb[1],hb[1]?hb[0]/hb[1]*100:0)}</div>
 <div class="hct">${isT?`<button class="close" data-a="closeDay">${I("moon")}${d.closed?"Day closed":"Close the day"}</button>`:`<button class="close" data-a="day" data-k="${today}">${I("cal")}Back to today</button>`}<span class="skys" role="group" aria-label="Sky">${SKYS.map(([k,l])=>`<button class="${mode===k?"on":""}" data-a="sky" data-v="${k}" aria-label="${l}" title="${l}" aria-pressed="${mode===k}">${I(k)}</button>`).join("")}</span></div></div>
 <div class="dial">${Art.dial(B,isT?nm:null)}<div class="dmid">${mid}</div><i class="d12">12p</i><i class="d18">6p</i><i class="d0">12a</i><i class="d6">6a</i></div></div>`}
function weekStrip(){const m=mon(sel);let h=`<div class="week"><button class="rb" data-a="wk" data-n="-7" aria-label="Previous week">‹</button><div class="days">`;
 for(let i=0;i<7;i++){const k=add(m,i),p=prog(k);h+=`<button class="day${k===sel?" on":""}${k===today?" td":""}" data-a="day" data-k="${k}">${esc(dname(k,{weekday:"short"}))}<svg viewBox="0 0 40 40" style="transform:rotate(-90deg)">${ring([[p.a,p.b]],40,5)}</svg>${pk(k).getDate()}</button>`}
 return h+`</div><button class="rb" data-a="wk" data-n="7" aria-label="Next week">›</button></div>`+(sel!==today?`<div class="jt"><button data-a="day" data-k="${today}" aria-label="Back to today" title="Back to today"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="12" cy="15.2" r="1.9" fill="currentColor" stroke="none"/></svg></button></div>`:"")}
const dots=(a,attrs)=>`<button class="dots" data-a="${a}" ${attrs} aria-label="Edit">⋯</button>`;

/* ---------- reminders: local notifications on this device ---------- */
const tMin=t=>{const[h,m]=String(t).split(":").map(Number);return h*60+(m||0)};
const remOn=t=>!!(t.rem||t.ev);
function hash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return(h>>>1)%2000000000+1}
function habTimes(h){if(!h.rem)return[];const times=[h.rem];if(h.every)for(let i=1;i<(h.count||1);i++){const m=tMin(h.rem)+i*h.every*60;if(m<1440)times.push(pad(m/60|0)+":"+pad(m%60))}return times}
let notifT=0;
function queueNotifs(){clearTimeout(notifT);notifT=setTimeout(syncNotifs,1200)}
async function syncNotifs(){if(!N.canRemind||!ready)return;const list=[],now=Date.now();
 for(const h of cfg().habits)for(const t of habTimes(h)){const[hh,mm]=t.split(":").map(Number);list.push({key:"h:"+h.id+":"+t,habit:h.id,id:hash("h:"+h.id+":"+t),title:h.name,body:"Habit reminder",hour:hh,minute:mm})}
 const fr=cfg().focusRun;if(fr&&fr.end>now)list.push({key:"focus",id:hash("focus"),title:"Focus session done",body:fr.label?"Nice work on "+fr.label+".":"Nice work. Take a short break.",at:new Date(fr.end)});
 for(let i=0;i<14&&list.length<60;i++){const k=add(today,i);for(const t of [...(peek(k).tasks||[]),...rTasks(k)]){if(t.done||!t.time||!remOn(t))continue;const at=pk(k);const m=tMin(t.time);at.setHours(m/60|0,m%60,0,0);if(at.getTime()<=now)continue;list.push({key:(t.rec?"r:":"t:")+k+":"+t.id+":"+t.time.replace(":",""),id:hash((t.rec?"r:":"t:")+k+":"+t.id),title:t.text,body:"To do at "+fmtT(t.time),at})}}
 try{await N.setNotifs(list.slice(0,60))}catch(e){console.error(e)}}
async function askNotif(){const ok=await N.notifPerm(true);if(!ok&&N.isNative)note("Notifications are off for My Day. Turn them on in your phone's Settings to get reminders.");return ok}

/* ---------- quick add: "call bank tomorrow 3pm !high" ---------- */
function parseTask(str){let t=" "+str+" ",date=sel,time="",pri="none",rep="";const cut=re=>{const m=t.match(re);if(m)t=t.replace(m[0]," ");return m};
 let m;if(cut(/\s(every\s?day|daily)(?=\s)/i))rep="day";else if(cut(/\s(every\s)?weekdays?(?=\s)/i))rep="wkd";else if(cut(/\s(every\s?month|monthly)(?=\s)/i))rep="month";else if(cut(/\s(every\s?week|weekly)(?=\s)/i))rep="week";
 else if(m=cut(/\severy\s(monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thu|friday|fri|saturday|sat|sunday|sun)(?=\s)/i)){rep="week";const w=["mon","tue","wed","thu","fri","sat","sun"].indexOf(m[1].toLowerCase().slice(0,3));date=add(today,(w-wd(today)+7)%7)}
 if(m=cut(/\s!(high|h|1|medium|med|m|2|low|l|3)(?=\s)/i)){const v=m[1].toLowerCase();pri=/^(h|1)/.test(v)?"high":/^(m|2)/.test(v)?"medium":"low"}
 if(cut(/\s(today|tod)(?=\s)/i))date=today;
 else if(cut(/\s(tomorrow|tmrw|tmr)(?=\s)/i))date=add(today,1);
 else if(m=cut(/\s(?:on\s|next\s)?(monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thu|friday|fri|saturday|sat|sunday|sun)(?=\s)/i)){const w=["mon","tue","wed","thu","fri","sat","sun"].indexOf(m[1].toLowerCase().slice(0,3));date=add(today,((w-wd(today)+7)%7)||7)}
 if(m=cut(/\s(?:at\s)?(\d{1,2})(?::(\d{2}))?\s?(am|pm)(?=\s)/i)){let h=+m[1]%12;if(m[3].toLowerCase()==="pm")h+=12;time=pad(h)+":"+(m[2]||"00")}
 else if(m=cut(/\s(?:at\s)?([01]?\d|2[0-3]):([0-5]\d)(?=\s)/))time=pad(+m[1])+":"+m[2];
 const text=t.replace(/\s+/g," ").trim()||str.trim();return{text,date,time,pri,rep}}
function qaHint(v){if(!v.trim())return"Try: review notes tomorrow 7pm !high · or: gym every mon 6pm";const q=parseTask(v),bits=[];if(q.rep){bits.push(repLabel(mkRep(q.rep,q.date))+(q.date!==today?" from "+dname(q.date,{weekday:"short",month:"short",day:"numeric"}):""));if(q.time)bits.push(fmtT(q.time));if(q.pri!=="none")bits.push(q.pri+" priority");return"Will add: "+bits.join(" · ")}if(q.date!==sel)bits.push(dname(q.date,{weekday:"short",month:"short",day:"numeric"}));if(q.time)bits.push(fmtT(q.time));if(q.pri!=="none")bits.push(q.pri+" priority");return bits.length?"Will add: "+bits.join(" · "):""}
function nowNext(items,d){if(sel!==today)return{};const n=new Date(),nm=n.getHours()*60+n.getMinutes();let now=null,next=null;
 for(const x of items){if(!x.time)continue;const st=tMin(x.time);let en=st+60;if(x.end)en=tMin(x.end);
  if(!now&&nm>=st&&nm<en&&!d.sched[x.id])now={id:x.id,left:en-nm};else if(!next&&st>nm&&!d.sched[x.id])next={id:x.id,in:st-nm}}return{now,next}}
const mins=m=>m<60?m+" min":Math.floor(m/60)+" h"+(m%60?" "+m%60+" min":"");

/* ---------- views ---------- */
function extraCards(c,d){let h="";const rem=(docs.reminders&&docs.reminders.items)||[];
 if(rem.length)h+=`<div class="card"><h3>Reminders <span class="n">${rem.filter(r=>!r.done).length} open</span><button class="plus" data-a="addM" aria-label="Add reminder">+</button></h3>${rem.map(r=>`<div class="row${r.done?" done":""}"><button class="ck${r.done?" on":""}" data-a="tM" data-id="${esc(r.id)}" aria-label="Tick">${r.done?"✓":""}</button><span class="tx">${esc(r.text)}</span>${dots("edM",`data-id="${esc(r.id)}"`)}</div>`).join("")}</div>`;
 if(c.trackers.length)h+=`<div class="card"><h3>Trackers <span class="n">${c.trackers.filter(t=>d.trk[t.id]).length}/${c.trackers.length}</span><button class="plus" data-a="addT" aria-label="Add tracker">+</button></h3>${c.trackers.map(t=>`<div class="row${d.trk[t.id]?" done":""}"><button class="ck${d.trk[t.id]?" on":""}" data-a="tT" data-id="${esc(t.id)}" aria-label="Tick">${d.trk[t.id]?"✓":""}</button><span class="tx">${esc(t.name)}${t.sub?`<small>${esc(t.sub)}</small>`:""}</span>${dots("edT",`data-id="${esc(t.id)}"`)}</div>`).join("")}</div>`;
 return h?`<div class="grid full">${h}</div>`:""}
function habRow(x,d){const v=hVal(x,d),need=hNeed(x),ok=v>=need,sk=!ok&&hSkip(x,sel);
 if(sk)return`<div class="row sk"><button class="ck sk" data-a="unskip" data-id="${esc(x.id)}" aria-label="Undo rest day">–</button><span class="tx">${esc(x.name)}<small>${paused(sel)?"Paused":"Rest day"} · streak safe</small></span>${dots("edH",`data-id="${esc(x.id)}"`)}</div>`;
 return`<div class="row${ok?" done":""}"><button class="ck${ok?" on":""}" data-a="tH" data-id="${esc(x.id)}" aria-label="${need>1?"Add one":"Tick"}">${ok?"✓":need>1?v:""}</button><span class="tx">${esc(x.name)}${need>1?`<span class="cnt">${Array.from({length:need},(_,i)=>`<i class="${i<v?"on":""}"></i>`).join("")}</span>`:""}<small>${need>1?v+" of "+need+" today"+(x.every?" · every "+x.every+" h"+(()=>{if(sel!==today)return"";const nw=new Date(),due=Math.min(need,Math.max(0,Math.floor((nw.getHours()+nw.getMinutes()/60-7)/x.every)));return v<due?" · "+(due-v)+" behind":v<need?" · on track":""})():""):""}${(()=>{const st=hStats(x);return st.cur?(need>1?" · ":"")+st.cur+"-"+st.unit+" streak":st.n<7?st.wkc+"/"+st.n+" this week":need>1?"":"Start a streak today"})()}${x.rem?" · reminds at "+esc(fmtT(x.rem)):""}</small>${need>1?"":habitDots(x)}</span>${need>1&&v>0?`<button class="dots" data-a="hMinus" data-id="${esc(x.id)}" aria-label="Undo one">−</button>`:""}${dots("edH",`data-id="${esc(x.id)}"`)}</div>`}
const DAYH=()=>window.innerWidth<700?98:112;let tlX=null,fSel="",fMin=25;
const inkOn=c=>c==="#f0a91c"?"#241a02":"#fff";
function timeline(B,k,tray=[]){if(!B.length&&!tray.length)return`<div class="tl0"><p>An open day. Add a block and it appears here.</p><button class="go" data-a="addR">+ Add a block</button></div>`;
 const h0=B.length?Math.min(7,Math.floor(B[0].st/60)):7,h1=Math.min(24,Math.max(22,...B.map(b=>Math.ceil(b.en/60)))),P=DAYH(),lanes=[],nm=nowM();let bl="";
 for(const b of B){const x=(b.st-h0*60)/60*P,w=Math.max(66,(b.en-b.st)/60*P-4),end=x+w+4;let l=lanes.findIndex(e=>e<=x+.5);if(l<0){l=lanes.length;lanes.push(0)}lanes[l]=end;const on=k===today&&nm>=b.st&&nm<b.en&&!b.done;
  bl+=`<button class="blk${b.done?" dn":""}${on?" on":""}${b.lock?" gc":""}" data-a="blk" data-src="${b.src}" data-id="${esc(b.id)}" data-st="${b.st}" data-en="${b.en}"${b.lock?` data-lock="${esc(b.lock)}"`:""} style="left:${x}px;width:${w}px;top:${l*62}px;--t:${b.col};--i:${inkOn(b.col)}" aria-label="${esc(b.text)}, ${fmtT(mT(b.st))} to ${fmtT(mT(b.en%1440))}"><b>${esc(b.text)}</b><small>${fmtT(mT(b.st))}${on?" · now":""}</small></button>`}
 const H=Math.max(1,lanes.length)*62+6;
 return`<div class="tlw" data-sx="tl" data-h0="${h0}" tabindex="0" aria-label="Your day on a timeline"><div class="tli" style="width:${(h1-h0)*P+8}px"><div class="tlh">${Array.from({length:h1-h0},(_,i)=>`<span style="left:${i*P}px">${(h0+i)%12||12}${h0+i<12?"am":"pm"}</span>`).join("")}</div><div class="tlb" style="height:${H}px;--ph:${P}px">${bl}</div>${k===today&&nm>=h0*60&&nm<=h1*60?`<div class="tln" style="left:${(nm-h0*60)/60*P}px"><b>${fmtT(mT(nm))}</b></div>`:""}</div></div>${tray.length?`<div class="tray"><span class="trl">No time yet</span>${tray.map(t=>`<button class="tchip" data-a="blk" data-src="t" data-id="${esc(t.id)}">${esc(Art.cut(t.text,34))}</button>`).join("")}</div>`:""}<p class="dhint"><span class="ht">Press and hold, then slide to a new time.</span><span class="hm">Drag to a new time.</span> Tap to open.${tray.length?" Drop a task on the timeline to give it a time.":""}</p>`}
function busyBars(B){let u=0;const cells=Array.from({length:18},(_,i)=>{const a=(i+6)*60,b=a+60;let m=0,c="",mx=0;for(const x of B){const o=Math.min(b,x.en)-Math.max(a,x.st);if(o>0){m+=o;if(o>mx){mx=o;c=x.col}}}m=Math.min(60,m);if(i<16)u+=m;return`<span title="${fmtT(mT(a))}: ${m} min planned"><i style="height:${m/.6}%;background:${c}"></i></span>`}).join("");
 return{html:`<p class="cap2">Busy hours</p><div class="busy">${cells}</div><div class="busyl"><span>6am</span><span>noon</span><span>6pm</span><span>midnight</span></div>`,free:Math.max(0,960-u)}}
function habitDots(h){return`<span class="wdots">${Array.from({length:7},(_,i)=>{const k=add(mon(sel),i);return`<i class="${hDone(h,k)?"on":""}${k===sel?" td":""}">${WD[i][0]}</i>`}).join("")}</span>`}
function vToday(){const c=cfg(),d=peek(sel),isT=sel===today,its=items(sel),B=blocks(sel),nm=nowM(),nn=nowNext(its,d),sd=its.filter(x=>d.sched[x.id]).length,bz=busyBars(B),pl=B.reduce((s,b)=>s+b.en-b.st,0),dn=B.reduce((s,b)=>s+(b.done?b.en-b.st:0),0),cur=isT&&B.find(b=>!b.done&&nm>=b.st&&nm<b.en);
 let h=paused(sel)?`<div class="msg">Habits are paused${c.pause.until?" until "+esc(dname(c.pause.until,{weekday:"short",month:"short",day:"numeric"})):""}. Streaks are safe. <button class="chip" data-a="resume">Resume now</button></div>`:"";
 for(const[ic,t]of PL.parts.upcoming(sel))h+=`<div class="msg nice">${I(ic)} ${esc(t)}${isT?" is today":""}</div>`;
 h+=PL.parts.cards()+EN.card()+newsBrief()+`<div class="tgrid"><div class="tmain"><div class="card">${head("cal","var(--p0)",isT?"Your day":esc(dname(sel,{weekday:"long"})),B.length?`${B.length} block${B.length===1?"":"s"} · ${hmS(pl)} planned${cur?" · now: <b>"+esc(Art.cut(cur.text,26))+"</b>":""}`:"Nothing on the clock yet",`<button class="plus" data-a="addR" aria-label="Add to schedule">+</button>`)}
 ${timeline(B,sel,(d.tasks||[]).filter(t=>!t.time&&!t.done))}${B.length?bz.html+`<div class="tls four"><div class="tl" style="--t:var(--p0)"><small>Planned</small><b>${hmS(pl)}</b></div><div class="tl" style="--t:var(--p5)"><small>Free time</small><b>${hmS(bz.free)}</b></div><div class="tl" style="--t:var(--p1)"><small>Done so far</small><b>${hmS(dn)}</b></div><div class="tl" style="--t:var(--p2)"><small>Left</small><b>${(q=>q+(q===1?" block":" blocks"))(B.filter(b=>!b.done&&(!isT||b.en>nm)).length)}</b></div></div>`:""}
 <p class="cap2">Schedule <b>${sd}/${its.length}</b></p>`;
 h+=its.length?its.map(x=>{const isNow=nn.now&&nn.now.id===x.id;return`<div class="row${d.sched[x.id]?" done":""}${isNow?" nowrow":""}"><button class="ck${d.sched[x.id]?" on":""}" data-a="tS" data-id="${esc(x.id)}" aria-label="Tick ${esc(x.text)}">${d.sched[x.id]?"✓":""}</button><span class="tm">${esc(fmtT(x.time))}</span><span class="tx">${isNow?`<span class="nowl"><span class="now">Now · ${mins(nn.now.left)} left</span><button class="fchip" data-a="focus" data-t="s" data-id="${esc(x.id)}">${ICON.timer} Focus</button></span>`:nn.next&&nn.next.id===x.id?`<span class="now nx">Next · in ${mins(nn.next.in)}</span>`:""}${esc(x.text)}${x.note||x.mvd?`<small>${esc(x.note||"")}${x.mvd?(x.note?" · ":"")+"moved for this day":""}</small>`:""}</span>${dots("edR",`data-id="${esc(x.id)}"`)}</div>`}).join(""):`<p class="empty">Nothing scheduled. Add with +.</p>`;
 if(EXT.schedExtra)h+=EXT.schedExtra(its.map(x=>({...x,time:x.time0})),sel);
 const tk=[...(d.tasks||[]),...rTasks(sel)].sort((a,b)=>!!a.done-!!b.done||(a.time||"99").localeCompare(b.time||"99")),top=tk.filter(t=>t.top),rest=tk.filter(t=>!t.top),co=carried(),td=tk.filter(t=>t.done).length;
 h+=`</div><div class="two deck"><div class="card">${head("list","var(--p1)",isT?"Today's list":"To do",tk.length?td+" of "+tk.length+" done":"What matters today?",tk.length?`<b class="mut">${Math.round(td/tk.length*100)}%</b>`:"")}${tk.length?`<div class="pb"><i data-an="tk" data-w="${td/tk.length*100}" style="width:${td/tk.length*100}%;background:var(--p1)"></i></div>`:""}<form class="add" id="taskF"><input type="text" id="tTx" placeholder="Add a task and press Enter" aria-label="Task" autocomplete="off" enterkeyhint="done"><button class="go">Add</button></form><div class="hint" id="qa">${esc(qaHint(""))}</div>
 ${top.length?`<p class="cap2">Top three</p>${top.map(t=>taskRow(sel,t)).join("")}`:""}${rest.length?`<p class="cap2">${top.length?"Later":"Everything"}${top.length<3?`<span class="tip">star up to three that matter</span>`:""}</p>${rest.map(t=>taskRow(sel,t)).join("")}`:""}`;
 if(co.length)h+=`<div class="lbl">From earlier days<span><button class="chip" data-a="moveAll">Move all here</button></span></div>${co.map(([k,t])=>`<div class="row"><span class="tx">${esc(t.text)}<small>${esc(dname(k,{weekday:"short",month:"short",day:"numeric"}))}</small></span><button class="chip" data-a="moveK" data-k="${k}" data-id="${esc(t.id)}">Move here</button></div>`).join("")}`;
 const hb=c.habits.filter(x=>!hSkip(x,sel)),at=isT?PL.parts.attention():[];
 h+=`</div>${focusCard(d,tk,its)}<div class="card">${head("check","var(--p5)","Habits",hb.length?hb.filter(x=>hVal(x,d)>=hNeed(x)).length+" of "+hb.length+" done "+(isT?"today":"that day"):"Small things, every day",`<button class="plus" data-a="addH" aria-label="Add habit">+</button>`)}${c.habits.map(x=>habRow(x,d)).join("")||`<p class="empty">Daily habits you want to keep, like reading or sleep on time.</p>`}</div>
 ${isT?`<div class="card">${head("bell","var(--p2)","Needs attention",at.length?at.length+" thing"+(at.length===1?"":"s")+" from Plans, Money and Family":"All clear",at.length>5?`<span class="tag">+${at.length-5}</span>`:"")}${at.slice(0,5).join("")||`<p class="empty">Bills, birthdays, thirsty plants and trips show up here a few days before they matter.</p>`}</div>`:""}${reflect(d)}${extraCards(c,d)}${backupNudge()}${dayNotes(d,B,nm,isT)}</div></div></div>`;
 return h}
function focusCard(d,tk,its){const fr=cfg().focusRun,run=fr&&fr.end>Date.now(),fx=d.fx||[],m=fx.reduce((s,x)=>s+(+x.min||0),0),left=run?fr.end-Date.now():fMin*60000,p=run?1-left/(fr.end-fr.start):0,opt=[...tk.filter(t=>!t.done).map(t=>[(t.rec?"r:":"t:")+t.id,t.text]),...its.filter(x=>!d.sched[x.id]).map(x=>["s:"+x.id,x.text])];
 return`<div class="card foc">${head("timer","var(--p5)","Focus timer",fx.length?fx.length+" session"+(fx.length===1?"":"s")+" · "+hmS(m)+" today":"One thing at a time")}<div class="subs sm full">${[[25,"25 min sprint"],[50,"50 min deep"]].map(([v,l])=>`<button class="${fMin===v?"on":""}" data-a="fMin" data-v="${v}" ${run?"disabled":""}>${l}</button>`).join("")}</div>
 <div class="fdial"><svg viewBox="0 0 200 200" aria-hidden="true">${Array.from({length:60},(_,i)=>`<path d="M100 8v${i%5?5:9}" stroke="var(--line2)" stroke-width="1.500" transform="rotate(${i*6} 100 100)"/>`).join("")}<circle cx="100" cy="100" r="76" fill="none" stroke="var(--track)" stroke-width="10"/><circle id="fring2" cx="100" cy="100" r="76" fill="none" stroke="var(--p5)" stroke-width="10" stroke-linecap="round" stroke-dasharray="477.500" stroke-dashoffset="${477.5*(1-p)}" transform="rotate(-90 100 100)"/></svg><div><small>${run?"Focusing":"Ready"}</small><b id="fclk2">${Math.floor(left/60000)}:${pad(Math.floor(left/1000)%60)}</b><small>${run?esc(Art.cut(fr.label||"Deep work",20)):"of "+fMin+" min"}</small></div></div>
 ${run?`<button class="go wide" data-a="fShow">Open timer</button>`:`<select id="fSel" aria-label="Working on"><option value="">Working on anything</option>${opt.map(([v,l])=>`<option value="${esc(v)}"${v===fSel?" selected":""}>${esc(Art.cut(l,40))}</option>`).join("")}</select><button class="go wide grn" data-a="fGo">Start session</button>`}</div>`}
function dayNotes(d,B,nm,isT){const up=B.filter(b=>!b.done&&(!isT||b.en>nm)).slice(0,4),nt=d.nt||[],tm=add(sel,1),tb=blocks(tm),tt=[...(peek(tm).tasks||[]),...rTasks(tm)].filter(t=>!t.time),r=(l,v,p,t)=>`<span><i class="rg" style="--p:${Math.min(100,p)};--t:${t}">${v}</i><small>${l}</small></span>`,pr=prog(sel),W=+cfg().water||8,sg=+cfg().stepGoal||8000,fx=(d.fx||[]).reduce((s,x)=>s+(+x.min||0),0);
 return`<div class="card">${head("pen","var(--p1)","Day notes","Jot it down before it slips away")}<p class="cap2">Coming up <em>next</em></p>${up.map(b=>`<div class="up" style="--t:${b.col}"><b>${esc(b.text)}</b><small>${fmtT(mT(b.st))} to ${fmtT(mT(b.en%1440))}</small><span>${isT?(nm>=b.st?"Now":hmS(b.st-nm)):""}</span></div>`).join("")||`<p class="empty">Nothing else on the clock.</p>`}
 <p class="cap2">Notes</p>${nt.map(n=>`<div class="nt"><small>${esc(n.t||"")}</small><span class="tx">${esc(n.text)}${phThumbs(n.ph,"n:"+sel+":"+n.id)}</span><button class="dots" data-a="ntX" data-id="${esc(n.id)}" aria-label="Remove note">×</button></div>`).join("")}<form class="add" data-f="nt"><input type="text" id="ntTx" placeholder="Quick note" aria-label="Quick note" autocomplete="off"${phBusy?" readonly":""}><button class="go"${phBusy?" disabled":""}>${phBusy==="nt"?"Saving…":"Save"}</button></form>${phStaged()}${phBtns("nt")}
 <p class="cap2">${isT?"Today so far":"That day"}</p><div class="rgs">${r("Water",(+d.water||0)+"/"+W,(+d.water||0)/W*100,"var(--p4)")}${r("Steps",(+d.steps||0)>=1000?((+d.steps)/1000).toFixed(1)+"k":+d.steps||0,(+d.steps||0)/sg*100,"var(--p5)")}${r("Focus",fx+"m",fx/100*100,"var(--p1)")}${r("Done",pr.pct+"%",pr.pct,"var(--p2)")}</div>
 <p class="cap2">${isT?"Tomorrow":esc(dname(tm,{weekday:"long"}))}</p>${tb.slice(0,5).map(b=>`<div class="tmr"><small>${fmtT(mT(b.st))}</small><i style="background:${b.col}"></i><span class="tx">${esc(b.text)}</span></div>`).join("")}${tt.slice(0,4).map(t=>`<div class="tmr"><small>To do</small><i></i><span class="tx">${esc(t.text)}</span></div>`).join("")}${tb.length||tt.length?"":`<p class="empty">Wide open.</p>`}</div>`}
/* end-of-day check-in: mood (same strings as the old tracker), one win, a private note */
function reflect(d,big){const mi=MOODS.indexOf(d.mood),late=sel<today||new Date().getHours()>=17,ttl=sel===today?(late?"How was today?":"How is today going?"):sel<today?"How was "+esc(dname(sel,{weekday:"long",month:"short",day:"numeric"}))+"?":"Plan ahead";
 return`<div class="card refl${big?" jbig":""}">${head("pen","var(--p2)",ttl,big?"Only you can see this. It saves as you type.":"One tap, and a line if you feel like it",big?`<span class="hb"><button class="rb sm" data-a="jday" data-n="-1" aria-label="Previous day">‹</button><button class="rb sm" data-a="jday" data-n="1" ${sel>=today?"disabled":""} aria-label="Next day">›</button></span>`:"")}${sel>today?`<p class="empty">Check in on the day itself.</p>`:`<div class="moods" role="group" aria-label="Mood">${MOODS.map((m,i)=>`<button class="mood${i===mi?" on":""}" style="--t:${MCOL[i]}" data-a="mood" data-i="${i}" aria-pressed="${i===mi}">${face(i)}<small>${m}</small></button>`).join("")}</div>
 <div class="rflds"><input type="text" id="jWin" placeholder="One win today, big or small" value="${esc(d.win||"")}" aria-label="One win today" autocomplete="off"><textarea id="jNote" placeholder="Anything on your mind? Only you can see this." aria-label="Journal">${esc(d.jr||"")}</textarea></div>`}</div>`}
function backupNudge(){const c=cfg();if(!hasData())return"";const last=c.lastBackupAt?Math.floor((Date.now()-Date.parse(c.lastBackupAt))/864e5):null;if(last!==null&&last<30)return"";if(c.nudgeOff===today)return"";
 return`<div class="card" style="margin-top:16px"><h3>Keep a backup</h3><p style="margin:8px 0 0;color:var(--mute);font-size:14px">${last===null?"You haven't saved a backup yet.":"Your last backup was "+last+" days ago."} Save one to iCloud Drive or Google Drive so you never lose your days.</p><div class="add"><button class="go" data-a="bk">Back up now</button><button class="chip" data-a="nudgeOff">Later</button></div></div>`}
const ICON={chart:`<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>`,timer:`<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 1.5M9.5 2.5h5"/></svg>`,rep:`<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/></svg>`};
function taskRow(k,t,extra=""){const on=remOn(t),r=t.rec,ta=r?"tR":"tK",ea=r?"edRT":"edK",ba=r?"remR":"rem";
 const sub=[t.time?esc(fmtT(t.time)):"",r?`<span class="rep">${ICON.rep} ${esc(repLabel(t))}</span>`:""].filter(Boolean).join(" · ")+extra;
 return`<div class="row${t.done?" done":""}"><button class="ck${t.done?" on":""}" data-a="${ta}" data-k="${k}" data-id="${esc(t.id)}" aria-label="Tick">${t.done?"✓":""}</button>${t.pri&&t.pri!=="none"?`<i class="pr" style="background:${PRI[t.pri]}"></i>`:""}<span class="tx">${esc(t.text)}${sub?`<small>${sub}</small>`:""}</span>${r?"":`<button class="star${t.top?" on":""}" data-a="star" data-k="${k}" data-id="${esc(t.id)}" aria-pressed="${!!t.top}" aria-label="${t.top?"Remove from top three":"Make it a top three"}">${I("star")}</button>`}${t.time?`<button class="bell${on?" on":""}" data-a="${ba}" data-k="${k}" data-id="${esc(t.id)}" aria-label="${on?"Remove reminder":"Remind me"}"><svg viewBox="0 0 24 24" width="16" height="16" fill="${on?"currentColor":"none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 20a1.94 1.94 0 0 0 3.4 0"/></svg></button>`:""}${dots(ea,`data-k="${k}" data-id="${esc(t.id)}"`)}</div>`}
function carried(){const out=[];for(let i=1;i<=21;i++){const k=add(sel,-i);for(const t of peek(k).tasks||[])if(!t.done)out.push([k,t])}return out}
function vFit(){const c=cfg(),m=mon(sel);let n=0,mn=0,act=0;const by={};
 for(let i=0;i<7;i++){const w=peek(add(m,i)).wo||[];let any=0;for(const x of w)if(x.done){n++;mn+=+x.len||0;by[x.type]=(by[x.type]||0)+(+x.len||0);any=1}act+=any}
 const tot=Object.values(by).reduce((a,b)=>a+b,0)||1,pal=["var(--c3)","var(--c4)","var(--c1)","var(--c2)","#a97bff","#ff6fae"],types=Object.keys(by);
 let h=`<div class="card" style="margin-bottom:16px"><div class="g2" style="align-items:center"><div><div class="lbl" style="margin-top:0">Workouts this week</div><div class="big">${n}<span style="font-size:.45em;color:var(--mute)">/${c.goal}</span></div><p style="margin:6px 0 0">${n>=c.goal?"Goal reached. Nice work.":`${c.goal-n} to go for your goal`} <button class="chip" data-a="goal">Goal: ${c.goal} a week</button></p></div>
 <div><div class="stats"><div class="stat"><small>Total time</small><b>${Math.floor(mn/60)}h ${mn%60}m</b></div><div class="stat"><small>Active days</small><b>${act}/7</b></div><div class="stat"><small>Done</small><b>${n}</b></div><div class="stat"><small>Avg length</small><b>${n?Math.round(mn/n):0} min</b></div></div>
 <div class="bar">${types.map((t,i)=>`<i style="width:${by[t]/tot*100}%;background:${pal[i%6]}"></i>`).join("")}</div><div style="font-size:13px;color:var(--mute);display:flex;gap:12px;flex-wrap:wrap">${types.map((t,i)=>`<span><i class="pr" style="display:inline-block;background:${pal[i%6]}"></i> ${esc(t)} ${by[t]} min</span>`).join("")||"Log a workout to see the mix."}</div></div></div></div>`;
 h+=`<div class="g2"><div class="card"><h3>Workout log <button class="chip" data-a="types">Edit types</button></h3>`;
 for(let i=0;i<7;i++){const k=add(m,i),w=peek(k).wo||[];h+=`<div class="row" style="align-items:flex-start"><span class="tm"><b>${esc(dname(k,{weekday:"short"}))}</b> ${pk(k).getDate()}</span><span class="tx">${w.map(x=>`<span class="row${x.done?" done":""}" style="padding:4px 0;border:0"><button class="ck${x.done?" on":""}" data-a="tW" data-k="${k}" data-id="${esc(x.id)}" aria-label="Tick">${x.done?"✓":""}</button><span class="tx">${esc(x.type)}<small>${esc([fmtT(x.time),x.len?x.len+" min":"",x.notes].filter(Boolean).join(" · "))}</small></span>${dots("edW",`data-k="${k}" data-id="${esc(x.id)}"`)}</span>`).join("")||`<span class="empty" style="padding:4px 0;display:block">Rest</span>`}</span><button class="plus" data-a="addW" data-k="${k}" aria-label="Add workout">+</button></div>`}
 const sd=pk(sel),y=sd.getFullYear(),mo=sd.getMonth(),first=(new Date(y,mo,1).getDay()+6)%7,dim=new Date(y,mo+1,0).getDate();
 h+=`</div><div class="card"><h3>Training days <span class="n">${esc(sd.toLocaleDateString(undefined,{month:"long"}))}</span></h3><div class="cal" style="margin-top:12px">${["M","T","W","T","F","S","S"].map(x=>`<span class="h">${x}</span>`).join("")}${"<span class='h'></span>".repeat(first)}`;
 for(let i=1;i<=dim;i++){const k=key(new Date(y,mo,i));h+=`<span class="${(peek(k).wo||[]).some(x=>x.done)?"on":""}">${i}</span>`}
 return h+`</div></div></div>`}
function vMeals(){const m=mon(sel),M={d:(docs["meals-"+m]||{}).d||[]};
 let h=`<div class="card" style="margin-bottom:16px"><h3>Meals this week <span class="n">${esc(dname(m,{month:"short",day:"numeric"}))} – ${esc(dname(add(m,6),{month:"short",day:"numeric"}))}</span><button class="chip" data-a="copyMeals">Copy last week</button></h3><div class="meals" style="margin-top:12px">`;
 for(let i=0;i<7;i++){const k=add(m,i);h+=`<div class="mcol"><b>${esc(dname(k,{weekday:"short"}))}</b> <span style="color:var(--mute)">${pk(k).getDate()}</span>${(M.d[i]||[]).map(x=>`<button class="meal" data-a="edMeal" data-i="${i}" data-id="${esc(x.id)}"><small>${esc(x.slot)}</small>${esc(x.text)}</button>`).join("")}<button class="meal" style="background:none;text-align:center;color:var(--mute)" data-a="addMeal" data-i="${i}">+ Meal</button></div>`}
 const G={lists:(docs.groceries||{}).lists||[]},L=G.lists.find(l=>l.id===listSel)||G.lists[0];
 h+=`</div></div><div class="g2 g12"><div class="card"><h3>Grocery lists<button class="plus" data-a="addList" aria-label="New list">+</button></h3>${G.lists.map(l=>`<button class="list${L&&l.id===L.id?" on":""}" data-a="selList" data-id="${esc(l.id)}"><b>${esc(l.title)}</b><span style="float:right">${l.items.filter(x=>x.got).length}/${l.items.length}</span></button>`).join("")||`<p class="empty">Make a list for your next shop.</p>`}</div>`;
 h+=`<div class="card">${L?`<h3>${esc(L.title)}<span class="n">${L.items.filter(x=>x.got).length}/${L.items.length} got</span>${dots("edList",`data-id="${esc(L.id)}"`)}</h3><form class="add" id="itemF"><input type="text" id="iTx" placeholder="Add item" aria-label="Item" required><input type="text" id="iQ" placeholder="Qty" style="width:80px;flex:none" aria-label="Quantity"><button class="go">Add</button></form>${L.items.map(x=>`<div class="row${x.got?" done":""}"><button class="ck${x.got?" on":""}" data-a="tI" data-id="${esc(x.id)}" aria-label="Got it">${x.got?"✓":""}</button><span class="tx">${esc(x.name)}${x.qty?`<small>${esc(x.qty)}</small>`:""}</span><button class="dots" data-a="delI" data-id="${esc(x.id)}" aria-label="Remove">✕</button></div>`).join("")}`:`<p class="empty">Pick or create a list.</p>`}</div></div>`;
 return h}
/* habits */
const hNeed=h=>Math.max(1,+h.count||1);const hVal=(h,d)=>{const v=d&&d.hab?d.hab[h.id]:0;return v===1&&hNeed(h)===1?1:(+v>0?+v:0)};
const hDone=(h,k)=>hVal(h,peek(k))>=hNeed(h);
function hStats(h){const n=h.per||7,t=today;let cur=0,best=0,run=0;
 if(n>=7){let k=t;if(!hDone(h,k))k=add(k,-1);for(let i=0;i<730;i++){if(hDone(h,k))cur++;else if(!hSkip(h,k))break;k=add(k,-1)}
  for(let i=365;i>=0;i--){const k=add(t,-i);if(hDone(h,k)){run++;best=Math.max(best,run)}else if(!hSkip(h,k)&&k!==t)run=0}}
 else{const wk=m=>{let c=0,sk=0;for(let i=0;i<7;i++){const k=add(m,i);if(hDone(h,k))c++;else if(hSkip(h,k))sk++}const need=Math.max(0,n-sk);return need===0&&c===0?-1:c>=need?1:0};
  let m=mon(t);if(wk(m)!==1)m=add(m,-7);for(let i=0;i<104;i++){const w=wk(m);if(w===1)cur++;else if(w!==-1)break;m=add(m,-7)}
  for(let i=52;i>=0;i--){const w=wk(add(mon(t),-7*i));if(w===1){run++;best=Math.max(best,run)}else if(w===0&&i>0)run=0}}
 const f=Math.pow(.5,1/14);let sc=0;for(let i=119;i>=0;i--){const k=add(t,-i);if(hSkip(h,k)&&!hDone(h,k))continue;const dn=hDone(h,k)?Math.min(1,7/n):0;sc=sc*f+dn*(1-f)}
 let wkc=0;for(let i=0;i<7;i++)if(hDone(h,add(mon(t),i)))wkc++;
 let d30=0;for(let i=0;i<30;i++)if(hDone(h,add(t,-i)))d30++;
 return{cur,best:Math.max(best,cur),str:Math.min(100,Math.round(sc*100)),wkc,n,d30,unit:n>=7?"day":"week"}}
const plural=(n,u)=>n+" "+u+(n===1?"":"s");
function vHabits(){const c=cfg();const hr=hrId&&byId(c.habits,hrId);if(hr)return vHabitReport(hr);if(!c.habits.length)return`<div style="height:16px"></div><div class="card"><h3>Habits<button class="plus" data-a="addH" aria-label="Add habit">+</button></h3><p class="empty">Add a habit you want to build, like reading, the gym or sleeping on time. Pick every day or a number of times per week.</p></div>`;
 const start=add(mon(today),-77);
 return`<div class="nav" style="margin-top:16px"><h2>Habits</h2><button class="plus" data-a="addH" aria-label="Add habit" style="margin-left:auto">+</button></div><div class="grid">${c.habits.map(h=>{const st=hStats(h);
  let cells="";for(let w=0;w<12;w++)for(let i=0;i<7;i++){const k=add(start,w*7+i),fut=k>today,on=hDone(h,k),part=!on&&hVal(h,peek(k))>0;cells+=`<button class="hc${on?" on":part?" part":""}${k===today?" td":""}" style="grid-column:${w+1};grid-row:${i+1}" ${fut?"disabled":`data-a="hx" data-id="${esc(h.id)}" data-k="${k}"`} aria-label="${esc(dname(k,{weekday:"short",month:"short",day:"numeric"}))}${on?" done":""}"></button>`}
  return`<div class="card"><h3>${esc(h.name)}<span class="n">${hNeed(h)>1?hNeed(h)+"× a day":st.n>=7?"Every day":st.n+"× a week"}</span>${dots("edH",`data-id="${esc(h.id)}"`)}</h3>
  <div class="stats s2" style="margin:12px 0"><div class="stat"><small>Streak</small><b>${plural(st.cur,st.unit)}</b></div><div class="stat"><small>Best</small><b>${plural(st.best,st.unit)}</b></div><div class="stat"><small>Strength</small><b>${st.str}%</b></div><div class="stat"><small>${st.n>=7?"Last 30 days":"This week"}</small><b>${st.n>=7?st.d30+"/30":st.wkc+"/"+st.n}</b></div></div>
  <div class="bar" style="margin:0 0 12px"><i style="width:${st.str}%;background:var(--c3)"></i></div>
  <div class="heat">${cells}</div><button class="chip rpt" data-a="hRep" data-id="${esc(h.id)}">${ICON.chart} See full report</button><button class="go" style="width:100%;margin-top:10px${hDone(h,today)?";background:var(--c3)":""}" data-a="hx" data-inc="1" data-id="${esc(h.id)}" data-k="${today}">${hNeed(h)>1?(hDone(h,today)?`All ${hNeed(h)} done today ✓`:`+1 · ${hVal(h,peek(today))} of ${hNeed(h)} today`):hDone(h,today)?"Done today ✓":"Mark done today"}</button></div>`}).join("")}</div>
 <p class="hint">Tap any square to fix a past day. Strength grows with each check-in and fades slowly when you miss, so one missed day doesn't wipe out your progress.</p>`}
/* ---------- per-habit report ---------- */
let hrId=null,hrP="month",hrBar=null,hrMo=0;
const firstDay=()=>Object.keys(docs).filter(k=>/^d-\d{4}/.test(k)).map(k=>k.slice(2)).sort()[0]||today;
function hRange(h,from,to){let done=0,el=0,sk=0,sum=0;const st=h.from&&h.from>from?h.from:from;for(let k=st;k<=to;k=add(k,1)){if(hDone(h,k))done++;else if(hSkip(h,k)){sk++;continue}el++;sum+=Math.min(hVal(h,peek(k)),hNeed(h))}
 const n=h.per||7,target=n>=7?el:el*n/7;return{done,el,sk,rate:target?Math.min(100,Math.round(done/target*100)):null,avg:el?sum/el:0}}
function vHabitReport(h){const f=firstDay(),need=hNeed(h),st=hStats(h);
 const from=hrP==="week"?mon(today):hrP==="month"?add(today,-29):hrP==="year"?add(today,-364):f;const P=hRange(h,from<f?f:from,today),all=hRange(h,f,today);
 const PL={week:"This week",month:"Last 30 days",year:"Last 12 months",all:"All time"},PS={week:"Week",month:"30 days",year:"Year",all:"All time"};
 // 12-week trend
 const wk=[];for(let i=11;i>=0;i--){const m=add(mon(today),-7*i),e=i?add(m,6):today;const r=m>today||e<f?null:hRange(h,m<f?f:m,e);wk.push({m,r})}
 const sel=wk.find(w=>w.m===hrBar)||wk[wk.length-1];
 // weekday pattern
 const wd7=Array.from({length:7},()=>({d:0,e:0}));for(let k=f;k<=today;k=add(k,1)){if(hSkip(h,k)&&!hDone(h,k))continue;const w=wd(k);wd7[w].e++;if(hDone(h,k))wd7[w].d++}
 const wr=wd7.map(x=>x.e?Math.round(x.d/x.e*100):null),best=wr.reduce((b,v,i)=>v!==null&&(b<0||v>wr[b])?i:b,-1),worst=wr.reduce((b,v,i)=>v!==null&&(b<0||v<wr[b])?i:b,-1);
 // month calendar
 const t0=pk(today),mo=new Date(t0.getFullYear(),t0.getMonth()+hrMo,1),y=mo.getFullYear(),mm=mo.getMonth(),first=(mo.getDay()+6)%7,dim=new Date(y,mm+1,0).getDate();
 let cal=WD.map(x=>`<span class="h">${x[0]}</span>`).join("")+"<span class='h'></span>".repeat(first);
 for(let i=1;i<=dim;i++){const k=key(new Date(y,mm,i)),dn=hDone(h,k),sk=!dn&&hSkip(h,k),pt=!dn&&hVal(h,peek(k))>0;cal+=`<span class="${dn?"on":sk?"skd":pt?"pt":""}${k===today?" td":""}${k>today?" fu":""}">${i}</span>`}
 const tip=best>=0&&worst>=0&&best!==worst&&wr[best]-wr[worst]>=15?`You're strongest on ${WDL[best]}s (${wr[best]}%) and most often miss on ${WDL[worst]}s (${wr[worst]}%). A reminder on ${WDL[worst]}s could help.`:best>=0?`You're steady across the week. Keep it up.`:"";
 return`<div class="nav" style="margin-top:16px"><button class="rb" data-a="hRep" data-id="" aria-label="Back to habits">‹</button><h2>${esc(h.name)}</h2><span class="hint" style="margin:0">${need>1?need+"× a day":(h.per||7)>=7?"Every day":h.per+"× a week"}</span></div>
 <div class="seg hr-seg">${Object.entries(PS).map(([k,l])=>`<button class="chip${hrP===k?" on":""}" data-a="hrP" data-v="${k}">${l}</button>`).join("")}</div>
 <div class="stats tiles" style="margin-top:12px"><div class="stat"><small>Completion</small><b>${P.rate===null?"–":P.rate+"%"}</b><small>${P.done} of ${P.el} day${P.el===1?"":"s"}${P.sk?" · "+P.sk+" rest":""}</small></div><div class="stat"><small>Current streak</small><b>${plural(st.cur,st.unit)}</b></div><div class="stat"><small>Best streak</small><b>${plural(st.best,st.unit)}</b></div><div class="stat"><small>Strength</small><b>${st.str}%</b><small>${all.done} check-ins in total</small></div></div>
 ${need>1?`<p class="hint" style="margin:10px 4px 0">On average you log ${P.avg.toFixed(1)} of ${need} a day (${PL[hrP].toLowerCase()}).</p>`:""}
 <div class="grid ins" style="margin-top:16px"><div class="card span2"><h3>Last 12 weeks</h3><p class="cap"><b>Week of ${esc(dname(sel.m,{month:"short",day:"numeric"}))}</b> · ${sel.r&&sel.r.rate!==null?sel.r.rate+"% · "+sel.r.done+" of "+sel.r.el+" days":"no data yet"}</p>
 <div class="bars" role="list">${wk.map(w=>`<button class="bc${w===sel?" on":""}${w.m===mon(today)?" td":""}" role="listitem" data-a="hrBar" data-k="${w.m}" ${w.r?"":"disabled"} aria-label="Week of ${esc(dname(w.m,{month:"short",day:"numeric"}))}: ${w.r&&w.r.rate!==null?w.r.rate+"%":"no data"}"><span class="bt"><i style="height:${w.r&&w.r.rate?Math.max(4,w.r.rate):0}%;background:var(--c3)"></i></span><small>${pk(w.m).getDate()}</small></button>`).join("")}</div></div>
 <div class="card"><h3>Best days</h3><div class="wdr">${wr.map((v,i)=>`<div class="wdrow${i===best?" best":""}"><span>${WD[i]}</span><span class="hbar"><i style="width:${v||0}%"></i></span><b>${v===null?"–":v+"%"}</b></div>`).join("")}</div>${tip?`<p class="cap" style="margin:12px 0 0">${tip}</p>`:""}</div>
 <div class="card span2"><h3>${esc(mo.toLocaleDateString(undefined,{month:"long",year:"numeric"}))}<span style="margin-left:auto;display:flex;gap:6px"><button class="rb sm" data-a="hrMo" data-n="-1" aria-label="Previous month">‹</button><button class="rb sm" data-a="hrMo" data-n="1" aria-label="Next month"${hrMo>=0?" disabled":""}>›</button></span></h3><div class="cal hcal" style="margin-top:12px">${cal}</div><p class="hint" style="margin:12px 0 0"><i class="lg on"></i> Done <i class="lg pt"></i> Partly <i class="lg skd"></i> Rest day</p></div>
 <div class="card"><h3>Summary</h3><div class="row"><span class="tx">Started tracking</span><b>${esc(dname(h.from&&h.from>f?h.from:f,{month:"short",day:"numeric",year:"numeric"}))}</b></div><div class="row"><span class="tx">Days done, all time</span><b>${all.done}</b></div><div class="row"><span class="tx">All-time completion</span><b>${all.rate===null?"–":all.rate+"%"}</b></div><div class="row"><span class="tx">Rest days taken</span><b>${all.sk}</b></div></div></div>`}
function vNotes(){const NN={pages:(docs.notes||{}).pages||[]},P=NN.pages.find(p=>p.id===noteSel)||NN.pages[0];
 return`<div class="g2 g12"><div class="card"><h3>Pages<button class="plus" data-a="newNote" aria-label="New page">+</button></h3>${NN.pages.slice().sort((a,b)=>(b.at||0)-(a.at||0)).map(p=>`<button class="list${P&&p.id===P.id?" on":""}" data-a="selNote" data-id="${esc(p.id)}"><b>${esc(p.title||"Untitled")}</b><small style="display:block;opacity:.7">${esc((p.body||"").slice(0,60)||(phOf(p.ph).length?phN(phOf(p.ph).length):""))}</small></button>`).join("")||`<p class="empty">Ideas, journal, lists. Start a page with +.</p>`}</div>
 <div class="card">${P?`<input class="ttl" id="nT" value="${esc(P.title)}" placeholder="Untitled" aria-label="Title">${phThumbs(P.ph,"p::"+P.id)}${phBtns("p:"+P.id)}<textarea class="note" id="nB" placeholder="Start writing" aria-label="Note">${esc(P.body)}</textarea><div style="display:flex;margin-top:8px"><span class="hint" style="margin:8px 0">Saves as you type</span><button class="del" style="margin-left:auto" data-a="delNote" data-id="${esc(P.id)}">Delete page</button></div>`:`<p class="empty">No page open.</p>`}</div></div>`}

/* ---------- AI news: docs.ainews is written each morning by a scheduled Claude task (Claude web version).
   docs.newsread {date,ids} = stories read today; docs.newssaved {items} = stories saved for later (kept across days). ---------- */
let newsCo="All";const newsOpen=new Set();
const NEWS_COL={Anthropic:"#d97757",OpenAI:"#10a37f",Google:"#4285f4",Meta:"#0866ff",Microsoft:"#00a4ef",Apple:"#8e8e93",Nvidia:"#76b900",xAI:"#6b6b6b",Amazon:"#ff9900",Mistral:"#fa520f",Perplexity:"#20808d"};
const newsCol=co=>NEWS_COL[co]||"var(--c4)";
const nid=x=>x.url||x.title||"";
function newsAgo(iso){const t=Date.parse(iso||"");if(!t)return"";const d=new Date(t),k=key(d);return k===today?"Today":k===add(today,-1)?"Yesterday":d.toLocaleDateString([],{month:"short",day:"numeric"})}
function newsRead(){const N0=docs.ainews||{},r=D("newsread",{date:"",ids:[]});if(r.date!==(N0.date||"")){r.date=N0.date||"";r.ids=[]}return r}
const isRead=x=>newsRead().ids.includes(nid(x));
const isSaved=x=>((docs.newssaved||{}).items||[]).some(y=>nid(y)===nid(x));
function newsBrief(){/* small card on Today */const N0=docs.ainews;if(!N0||!(N0.items||[]).length||sel!==today)return"";
 const its=N0.items,unread=its.filter(x=>!isRead(x)).length,top=its[0];
 return`<button class="card nbrief" data-a="tab" data-k="news" style="--nc:${newsCol(top.co)}"><span class="nbi">${ICON_NEWS}</span><span class="nbt"><small>Morning AI briefing · ${unread?unread+" unread":"all read"}</small><b>${esc(top.title)}</b></span><span class="nba" aria-hidden="true">›</span></button>`}
const ICON_NEWS=`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h13v14H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v8a2 2 0 0 1-2 2"/><path d="M8 9h5M8 13h5"/></svg>`;
function newsCard(x,i,top){const col=newsCol(x.co),rd=isRead(x),sv=isSaved(x),open=top||newsOpen.has(nid(x)),id=esc(nid(x));
 const more=(x.pts||[]).length||x.why;
 return`<article class="card nw${top?" nwtop":""}${rd?" rd":""}" style="--nc:${col}">
 <div class="nwh">${i?`<span class="nwn">${i}</span>`:""}<span class="nwco">${esc(x.co||"Other")}</span>${x.tag?`<span class="nwtag">${esc(x.tag)}</span>`:""}<span class="nwt">${rd?"Read · ":""}${esc(newsAgo(x.at)||"")}</span></div>
 ${top?`<div class="nwkick">Top story</div>`:""}<h3 class="nwtt">${esc(x.title||"")}</h3>${x.sum?`<p class="nwsum">${esc(x.sum)}</p>`:""}
 ${open&&more?`${(x.pts||[]).length?`<ul class="nwpts">${x.pts.map(t=>`<li>${esc(t)}</li>`).join("")}</ul>`:""}${x.why?`<p class="nwwhy"><b>Why it matters</b> ${esc(x.why)}</p>`:""}`:""}
 <div class="nwact">${x.url?`<a class="nwsrc" href="${esc(x.url)}" target="_blank" rel="noopener" data-nread="${id}">Read on ${esc(x.src||"source")} ↗</a>`:""}<span style="flex:1"></span>
 ${more&&!top?`<button class="nwb" data-a="newsMore" data-id="${id}" aria-expanded="${open}">${open?"Less":"Details"}</button>`:""}
 <button class="nwb${sv?" on":""}" data-a="newsSave" data-id="${id}" aria-pressed="${sv}" aria-label="${sv?"Remove from saved":"Save for later"}">${sv?"★ Saved":"☆ Save"}</button>
 <button class="nwb${rd?" on":""}" data-a="newsRd" data-id="${id}" aria-pressed="${rd}" aria-label="${rd?"Mark unread":"Mark read"}">✓</button></div></article>`}
function vNews(){const N0=docs.ainews||{items:[]},its=N0.items||[],saved=(docs.newssaved||{}).items||[];
 const cos=[...new Set(its.map(x=>x.co||"Other"))],chips=["All","Unread",...(saved.length?["Saved"]:[]),...cos];if(!chips.includes(newsCo))newsCo="All";
 const pool=newsCo==="Saved"?saved:its,list=pool.filter(x=>newsCo==="All"||newsCo==="Saved"||(newsCo==="Unread"?!isRead(x):(x.co||"Other")===newsCo));
 const up=N0.updatedAt?new Date(N0.updatedAt):null,stale=N0.date&&N0.date!==today,nRead=its.filter(isRead).length,pct=its.length?Math.round(nRead/its.length*100):0;
 const when=up?(key(up)===today?"Today":up.toLocaleDateString([],{weekday:"short",month:"short",day:"numeric"}))+", "+fmtT(pad(up.getHours())+":"+pad(up.getMinutes())):"";
 const showTop=newsCo==="All"&&list.length;
 return`<div class="nwhero"><div><div class="nwdate">${esc(dname(today,{weekday:"long",month:"long",day:"numeric"}))}</div><h2>Morning AI briefing</h2><div class="hint" style="margin:4px 0 0">${when?"Updated "+esc(when)+" · ":""}${its.length} stories</div></div>
 <div class="nwring" style="--p:${pct}" role="img" aria-label="${nRead} of ${its.length} read"><b>${nRead}/${its.length}</b><small>read</small></div></div>
 ${stale?`<p class="msg" role="status">Today's update hasn't arrived yet, so this is the latest list. A fresh one comes every morning around 8 AM.</p>`:""}
 ${(N0.brief||[]).length&&newsCo==="All"?`<div class="card nwbrief"><div class="nwkick">In 30 seconds</div><ul>${N0.brief.map(t=>`<li>${esc(t)}</li>`).join("")}</ul></div>`:""}
 <div class="seg news-seg">${chips.map(c=>`<button class="chip${c===newsCo?" on":""}" data-a="newsCo" data-v="${esc(c)}">${c==="Unread"?`Unread ${its.length-nRead}`:c==="Saved"?`★ Saved ${saved.length}`:esc(c)}</button>`).join("")}</div>
 ${showTop?newsCard(list[0],0,true):""}
 <div class="news">${(showTop?list.slice(1):list).map(x=>newsCard(x,newsCo==="Saved"?0:its.indexOf(x)+1,false)).join("")||`<p class="empty">${newsCo==="Unread"?"You're all caught up. 🎉":newsCo==="Saved"?"Nothing saved yet. Tap ☆ Save on a story to keep it.":"No stories for "+esc(newsCo)+" today."}</p>`}</div>
 <p class="hint">Picked each morning from AI news published in the last 24 hours. Saved stories stay until you remove them.</p>`}
function newsFind(id){return(docs.ainews&&docs.ainews.items||[]).concat((docs.newssaved||{}).items||[]).find(x=>nid(x)===id)}
function newsMark(id,on){const r=newsRead(),i=r.ids.indexOf(id);if(on&&i<0)r.ids.push(id);if(!on&&i>=0)r.ids.splice(i,1);save("newsread")}
document.addEventListener("click",e=>{const a=e.target.closest("[data-nread]");if(a)newsMark(a.dataset.nread,true)});

/* ---------- insights ---------- */
let insP="week",insSel=null;
const fmtMin=m=>m>=60?Math.floor(m/60)+"h "+(m%60?m%60+"m":""):m+"m";
function vInsights(){const days=[];if(insP==="week"){const m=mon(today);for(let i=0;i<7;i++)days.push(add(m,i))}else for(let i=29;i>=0;i--)days.push(add(today,-i));
 const c=cfg();
 const first=Object.keys(docs).filter(k=>/^d-\d{4}/.test(k)).map(k=>k.slice(2)).sort()[0]||today;
 const rows=days.map(k=>{const p=prog(k),d=peek(k);return{k,fut:k>today||k<first,pct:p.pct,a:p.a,b:p.b,mood:MOODS.indexOf(d.mood),focus:(d.fx||[]).reduce((s,x)=>s+(+x.min||0),0),win:d.win}});
 const planned=rows.filter(r=>!r.fut&&r.b),avg=planned.length?Math.round(planned.reduce((s,r)=>s+r.pct,0)/planned.length):0,perfect=planned.filter(r=>r.pct===100).length,focus=rows.reduce((s,r)=>s+r.focus,0);
 const past=rows.filter(r=>!r.fut).map(r=>r.k);const hs=c.habits.map(h=>{let done=0,el=0;for(const k of past){if(hSkip(h,k)&&!hDone(h,k))continue;el++;if(hDone(h,k))done++}const target=h.per&&h.per<7?Math.min(el,Math.round(el*h.per/7)):el;return{h,done,rate:target?Math.min(100,Math.round(done/target*100)):0,st:hStats(h)}}).sort((x,y)=>y.rate-x.rate);
 const top=hs.slice().sort((x,y)=>y.st.cur-x.st.cur)[0];
 const selR=rows.find(r=>r.k===insSel)||planned.slice().sort((x,y)=>y.pct-x.pct)[0];
 const mv=rows.filter(r=>r.mood>=0);const mAvg=mv.length?mv.reduce((s,r)=>s+r.mood,0)/mv.length:-1;
 const wins=rows.filter(r=>r.win&&r.win.trim()).reverse().slice(0,6);
 if(!hasData())return`<div style="height:16px"></div><div class="card"><h3>Insights</h3><p class="empty">Tick off a few things and your week will show up here.</p></div>`;
 const lbl=k=>insP==="week"?dname(k,{weekday:"narrow"}):(pk(k).getDate()%5===1||k===today?String(pk(k).getDate()):"");
 return`<div class="nav" style="margin-top:16px"><h2>Insights</h2><div class="seg ins-seg" style="margin-left:auto"><button class="chip${insP==="week"?" on":""}" data-a="insP" data-v="week">Week</button><button class="chip${insP==="month"?" on":""}" data-a="insP" data-v="month">30 days</button></div></div>
 <div class="stats tiles"><div class="stat"><small>Average day</small><b>${avg}%</b></div><div class="stat"><small>Perfect days</small><b>${perfect}</b></div><div class="stat"><small>Focus time</small><b>${fmtMin(focus)}</b></div><div class="stat"><small>Longest streak now</small><b>${top&&top.st.cur?top.st.cur+" "+top.st.unit+(top.st.cur>1?"s":""):"–"}</b>${top&&top.st.cur?`<small>${esc(top.h.name)}</small>`:""}</div></div>
 <div class="grid ins" style="margin-top:16px"><div class="card span2"><h3>How much you got done</h3><p class="cap">${selR?`<b>${esc(dname(selR.k,{weekday:"long",month:"short",day:"numeric"}))}</b> · ${selR.b?selR.pct+"% · "+selR.a+" of "+selR.b+" done":"nothing planned"}${selR.focus?" · "+fmtMin(selR.focus)+" focus":""}`:"Tap a day"}</p>
 <div class="bars${insP==="month"?" m":""}" role="list">${rows.map(r=>`<button class="bc${r.k===(selR&&selR.k)?" on":""}${r.k===today?" td":""}" role="listitem" data-a="insD" data-k="${r.k}" ${r.fut?"disabled":""} aria-label="${esc(dname(r.k,{weekday:"long",month:"short",day:"numeric"}))}: ${r.b?r.pct+"%":"nothing planned"}"><span class="bt"><i style="height:${r.b&&!r.fut?Math.max(4,r.pct):0}%"></i></span><small>${esc(lbl(r.k))}</small></button>`).join("")}</div></div>
 <div class="card"><h3>Mood</h3>${mv.length?`<p class="cap">Mostly <b>${MOODS[Math.round(mAvg)].toLowerCase()}</b> across ${mv.length} check-in${mv.length>1?"s":""}</p><div class="mstrip${insP==="month"?" m":""}">${rows.map(r=>`<span title="${esc(dname(r.k,{weekday:"short",month:"short",day:"numeric"}))}">${r.mood>=0?face(r.mood):`<i></i>`}</span>`).join("")}</div>`:`<p class="empty">Check in at the bottom of Today to see your mood here.</p>`}</div>
 <div class="card span2"><h3>Habits</h3>${hs.length?hs.map(x=>`<div class="hrate" data-a="hRep" data-id="${esc(x.h.id)}" role="button" tabindex="0"><span class="tx">${esc(x.h.name)}<small>${x.done} day${x.done===1?"":"s"}${x.st.cur?" · "+x.st.cur+"-"+x.st.unit+" streak":""}</small></span><span class="hbar"><i style="width:${x.rate}%"></i></span><b>${x.rate}%</b></div>`).join(""):`<p class="empty">No habits yet.</p>`}</div>
 <div class="card"><h3>Wins</h3>${wins.length?wins.map(r=>`<div class="row"><span class="tx">${esc(r.win)}<small>${esc(dname(r.k,{weekday:"short",month:"short",day:"numeric"}))}</small></span></div>`).join(""):`<p class="empty">Write one win in your daily check-in. They collect here.</p>`}</div></div>`}

/* ---------- focus timer ---------- */
let fTick=0,fHide=false;
function focusView(){const el=document.getElementById("focus"),fr=cfg().focusRun;if(!fr){fHide=false;el.hidden=true;clearInterval(fTick);fTick=0;return}
 const now=Date.now();if(fHide&&fr.end<=now)fHide=false;el.hidden=fHide;const left=Math.max(0,fr.end-now),tot=fr.end-fr.start,done=left<=0,C=2*Math.PI*44;
 const mm=Math.floor(left/60000),ss=Math.floor(left/1000)%60;
 el.innerHTML=`<div class="fbox"><p class="flabel">${done?"Session complete":"Focusing on"}</p><h2>${esc(fr.label||"Deep work")}</h2>
 <div class="fring"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="none" stroke="currentColor" stroke-opacity=".15" stroke-width="6"/><circle cx="50" cy="50" r="44" fill="none" stroke="var(--c4)" stroke-width="6" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C*(1-left/tot)}" transform="rotate(-90 50 50)"/></svg><b id="fclock">${done?"✓":mm+":"+pad(ss)}</b></div>
 ${done?`<p class="fmsg">${Math.round(tot/60000)} minutes of focus. Nice work.</p><div class="fact">${fr.ref?`<button class="go" data-a="fEnd" data-done="1">Mark it done</button>`:""}<button class="chip" data-a="fEnd">Close</button></div>`
 :`<div class="fact"><button class="chip" data-a="fMore">+5 min</button><button class="chip" data-a="fHide">Hide</button><button class="chip" data-a="fEnd">End early</button></div><p class="fmsg">${N.isNative?"You'll get a notification when time's up, even if you leave the app.":"Keep this open. You'll see it finish here."}</p>`}</div>`;
 if(!done&&!fTick)fTick=setInterval(()=>{const f=cfg().focusRun;if(!f){clearInterval(fTick);fTick=0;return}const l=f.end-Date.now();if(l<=0){clearInterval(fTick);fTick=0;N.haptic();focusView();return}const c2=document.getElementById("fclk2"),r2=document.getElementById("fring2");if(c2)c2.textContent=Math.floor(l/60000)+":"+pad(Math.floor(l/1000)%60);if(r2)r2.setAttribute("stroke-dashoffset",477.5*l/(f.end-f.start));const c=document.getElementById("fclock");if(c)c.textContent=Math.floor(l/60000)+":"+pad(Math.floor(l/1000)%60);const r=document.querySelector(".fring circle:last-child");if(r)r.setAttribute("stroke-dashoffset",C*(1-l/(f.end-f.start)))},1000)}
function startFocus(label,ref,defMin){form({title:"Start a focus session",text:label?label:"Put your phone down and work on one thing.",okLabel:"Start",fields:[{k:"m",l:"Minutes",t:"select",o:["15","25","45","60","90"],v:String(defMin||25)}],ok:v=>runFocus(label,ref,+v.m||25)})}
function runFocus(label,ref,m){const now=Date.now();fHide=false;cfg().focusRun={start:now,end:now+m*60000,label:label||"",ref:ref||null,k:sel>today?today:sel};save("config");askNotif();focusView()}
function endFocus(markDone){const c=cfg(),fr=c.focusRun;if(!fr)return;const min=Math.max(0,Math.round((Math.min(Date.now(),fr.end)-fr.start)/60000));delete c.focusRun;
 if(min>0){const d=day(fr.k);d.fx=d.fx||[];d.fx.push({min,label:fr.label,at:Date.now()});save("d-"+fr.k,1);toast("A new flower in your focus garden")}
 if(markDone&&fr.ref){const d=day(fr.k);if(fr.ref.t==="s")d.sched[fr.ref.id]=1;else if(fr.ref.t==="r"){d.rdone=d.rdone||{};d.rdone[fr.ref.id]=1}else{const x=byId(d.tasks,fr.ref.id);if(x)x.done=true}justTick=fr.ref.id;save("d-"+fr.k,1)}
 save("config");focusView()}

/* ---------- export ---------- */
function exportCSV(){const c=cfg(),q=v=>'"'+String(v??"").replace(/"/g,'""')+'"',out=[["Date","Type","Item","Done or value"]];
 const ks=Object.keys(docs).filter(k=>/^d-\d{4}-\d\d-\d\d$/.test(k)).map(k=>k.slice(2)).sort();
 for(const k of ks){const d=peek(k);
  for(const x of [...c.routine.filter(x=>onDay(x,k)),...(d.extra||[])])out.push([k,"Schedule",x.text,d.sched[x.id]?"done":""]);
  for(const t of [...(d.tasks||[]),...rTasks(k)])out.push([k,"To do",t.text,t.done?"done":""]);
  for(const h of c.habits){const v=hVal(h,d);if(v||hSkip(h,k))out.push([k,"Habit",h.name,hSkip(h,k)&&!hDone(h,k)?"rest day":hNeed(h)>1?v+" of "+hNeed(h):"done"])}
  if(d.mood)out.push([k,"Mood","",d.mood]);if(d.win)out.push([k,"Win",d.win,""]);if(d.jr)out.push([k,"Journal",d.jr,""]);
  const f=(d.fx||[]).reduce((s,x)=>s+(+x.min||0),0);if(f)out.push([k,"Focus minutes","",f])}
 N.shareBackup("My Day export "+today+".csv",out.map(r=>r.map(q).join(",")).join("\n")).catch(()=>note("Couldn't export just now."))}

/* ---------- look ---------- */
function applyTheme(){const t=cfg().theme||{},r=document.documentElement;if(t.mode&&t.mode!=="auto")r.dataset.theme=t.mode;else delete r.dataset.theme;r.style.setProperty("--c4",ACCENTS[t.accent]||ACCENTS.Cobalt)}

/* ---------- menu ---------- */
const hasData=()=>Object.keys(docs).some(k=>k!=="config")||cfg().habits.length||cfg().routine.length;
function ago(iso){if(!iso)return"";const d=new Date(iso),days=Math.floor((Date.now()-d)/864e5);return days<=0?"today at "+d.toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"}):days===1?"yesterday":days+" days ago"}
function drawer(){const c=cfg(),pre=localStorage.getItem("mydaytracker-has-pre");
 const store=N.platform==="ios"?"iCloud Drive":N.platform==="android"?"Google Drive":"iCloud Drive or Google Drive";
 return`<div class="ds"><div class="dl">Your name</div><button class="chip" data-a="name">${esc(c.name||"Add your name")} · Change</button></div>
${EXT.drawerTop?EXT.drawerTop():""}<div class="ds"><div class="dl">Backup</div>${EXT.drawerBackup?EXT.drawerBackup():""}<p class="hint"${EXT.drawerBackup?" hidden":""}>Everything you add is saved on this phone only. Save a backup file to ${store} (or anywhere you like) to keep it safe or move it to a new phone.${N.photo?" Photos in notes stay on this phone and aren't in the file.":""}</p><p class="hint">${c.lastBackupAt?"Last backup: "+esc(ago(c.lastBackupAt)):"No backup yet."}</p><div class="btns"><button class="go" data-a="bk">Back up now</button><button class="chip" data-a="restore">Restore from a backup</button>${pre?`<button class="chip" data-a="undoRestore">Undo last restore</button>`:""}</div>
<details class="gd"><summary>How backup works</summary><p>Tap Back up now, then pick <b>Save to Files → iCloud Drive</b>, or <b>Drive</b> for Google Drive. To bring it back, tap Restore and choose that file. Your phone's own iCloud or Google backup also includes this app's data.</p></details></div>
<div class="ds"><div class="dl">Look</div><div class="btns">${["auto","light","dark"].map(m=>`<button class="chip${((c.theme||{}).mode||"auto")===m?" on":""}" data-a="mode" data-v="${m}">${m==="auto"?"Match phone":m[0].toUpperCase()+m.slice(1)}</button>`).join("")}</div><div class="swatches">${Object.entries(ACCENTS).map(([n,col])=>`<button class="sw${((c.theme||{}).accent||"Cobalt")===n?" on":""}" data-a="accent" data-v="${n}" style="background:${col}" aria-label="${n} accent"></button>`).join("")}</div></div>
<div class="ds"><div class="dl">Habits</div><p class="hint">Going on holiday or feeling unwell? Pause habits and your streaks stay safe. For one day, use ⋯ → Rest day on a habit.</p>${paused(today)?`<button class="chip" data-a="resume">Resume habits</button>`:`<button class="chip" data-a="pause">Pause all habits</button>`}</div>
<div class="ds"><div class="dl">Reminders</div><p class="hint">${EXT.remindText||"Tasks with a time and habits with a reminder time send a notification on this phone."}</p><button class="chip" data-a="autoRem">Remind me for timed tasks: ${c.autoRem===false?"Off":"On"}</button></div>
${EXT.drawerExtra?EXT.drawerExtra():`<div class="ds"><div class="dl">Privacy</div><p class="hint">No account, no ads, no tracking. Nothing leaves your phone unless you save a backup yourself.</p></div>`}
<div class="ds"><div class="dl">Data</div><div class="btns"><button class="chip" data-a="csv">Export to spreadsheet (CSV)</button><button class="chip dz" data-a="wipe">Start fresh (clear all data)</button></div></div>
<p class="hint" style="text-align:center">My Day · version 2.0</p>`}

/* ---------- render ---------- */
let justTick=null,lastPct=null;
function confetti(){const c=document.createElement("div");c.className="conf";const col=["#d42a5b","#f0a91c","#16a364","#2f3fe0","#7a5af5"];c.innerHTML=Array.from({length:60},(_,i)=>`<i style="left:${Math.random()*100}%;background:${col[i%5]};animation-delay:${Math.random()*.5}s;animation-duration:${1.2+Math.random()*.9}s"></i>`).join("");document.body.appendChild(c);setTimeout(()=>c.remove(),2600)}
const PLV=()=>PL.views,noKeep=["nT","nB","jWin","jNote"];const prevAn={},sx={};
function shell(){const T0=tabsNow();document.getElementById("tabs").innerHTML=T0.map(([k,l,i])=>`<button data-a="tab" data-k="${k}" class="${tab===k?"on":""}"${tab===k?' aria-current="page"':""}>${I(i)}<span>${l}</span></button>`).join("");
 document.getElementById("bot").innerHTML=T0.filter(t=>BOT.includes(t[0])).map(([k,l,i])=>`<button data-a="tab" data-k="${k}" class="${tab===k?"on":""}">${I(i)}<span>${l}</span></button>`).join("")+`<button data-a="more" class="${BOT.includes(tab)?"":"on"}">${I("more")}<span>${BOT.includes(tab)?"More":esc((T0.find(t=>t[0]===tab)||[,"More"])[1])}</span></button>`}
/* numbers glide from their last value instead of jumping */
function glide(){const still=matchMedia("(prefers-reduced-motion:reduce)").matches;for(const el of document.querySelectorAll("[data-an]")){const k=el.dataset.an,w=el.dataset.w!==undefined,v=w?el.dataset.w:el.dataset.v,p=prevAn[k];if(!w)el.style.transform=`translateY(${v}px)`;if(p!==undefined&&p!==v&&!still&&el.animate)el.animate(w?[{width:p+"%"},{width:v+"%"}]:[{transform:`translateY(${p}px)`},{transform:`translateY(${v}px)`}],{duration:700,easing:"cubic-bezier(.3,1.2,.4,1)"});prevAn[k]=v}}
/* Cards settle like stacked bricks into the most even columns, and the last card in each column grows a little
   so they finish level. Runs after every render and whenever a card changes height. A layout is kept until
   another one is clearly better, so cards don't jump about while you type. */
const FLOW=".two,.mas,.ins,.grid",flowWas={};let flowRO=null;
/* pick a column for every card: lowest total height wins, and the reading order is kept inside each column */
function evenCols(hs,n,gap,key){const N=hs.length,tall=a=>{const y=Array(n).fill(-gap);a.forEach((c,i)=>y[c]+=hs[i]+gap);return Math.max(...y)};
 const y=Array(n).fill(0);let best=hs.map(h=>{const c=y.indexOf(Math.min(...y));y[c]+=h+gap;return c}),top=tall(best);
 if(n**N<=20000){const a=Array(N).fill(0),go=(i,used)=>{if(i===N){const t=tall(a);if(t<top-40){top=t;best=[...a]}return}for(let c=0;c<=Math.min(used,n-1);c++){a[i]=c;go(i+1,Math.max(used,c+1))}};go(0,0)}
 const was=flowWas[key];if(was&&was.length===N&&Math.max(...was)<n&&tall(was)<top+90)best=was;return flowWas[key]=best}
function flowGrid(g,key){for(const e of g.children)for(const k of["grid-area","min-height"])e.style.removeProperty(k);g.classList.remove("flow");
 const cards=[...g.children].filter(e=>e.offsetHeight),cs=getComputedStyle(g),n=cs.gridTemplateColumns.split(" ").length,gap=parseFloat(cs.columnGap)||0;if(n<2||cards.length<2)return;
 const span=cards.map(e=>{const c=getComputedStyle(e);if(c.gridColumnEnd==="-1")return n;const m=/span (\d+)/.exec(c.gridColumn);return m?Math.min(n,+m[1]):1}),wide=span.some(x=>x>1);
 g.classList.add("flow");
 /* wide cards: a narrow card further down moves up to fill the spot beside another, and one left alone takes the whole row */
 let order=cards.map((_,i)=>i);if(wide){const left=[...order];order=[];let used=0;while(left.length){let k=left.findIndex(i=>used+span[i]<=n);if(k<0){span[order[order.length-1]]+=n-used;used=0;continue}const i=left.splice(k,1)[0];order.push(i);used=(used+span[i])%n}if(used)span[order[order.length-1]]+=n-used}
 cards.forEach((e,i)=>e.style.gridColumn="span "+span[i]);
 const hs=cards.map(e=>Math.ceil(e.getBoundingClientRect().height)),y=Array(n).fill(0),last=Array(n).fill(-1),col=wide?null:evenCols(hs,n,gap,key+n);
 const grow=(c,to)=>{const l=last[c];if(l<0||y[c]>=to)return;const h=hs[l]+to-y[c];cards[l].style.minHeight=h+"px";cards[l].style.gridRowEnd="span "+h};
 for(const i of order){let b=col?col[i]:0,by=Infinity;if(col)by=y[b];else for(let c=0;c+span[i]<=n;c++){const t=Math.max(...y.slice(c,c+span[i]));if(t<by-1){by=t;b=c}}
  for(let c=b;c<b+span[i];c++){grow(c,by);y[c]=by+hs[i]+gap;last[c]=i}
  cards[i].style.gridColumn=(b+1)+" / span "+span[i];cards[i].style.gridRow=(by+1)+" / span "+hs[i]}
 const end=Math.max(...y);for(let c=0;c<n;c++)grow(c,end)}
function flow(){const G=[...document.querySelectorAll("#main :is("+FLOW+")")].reverse();const K=i=>tab+"/"+(PL.sub?.[tab]||"")+i+"/";G.forEach((g,i)=>flowGrid(g,K(i)));if(!window.ResizeObserver)return;flowRO?.disconnect();let first=true;
 flowRO=new ResizeObserver(()=>{if(first){first=false;return}G.forEach((g,i)=>g.isConnected&&flowGrid(g,K(i)))});for(const g of G){flowRO.observe(g);for(const e of g.children)for(const k of e.children)flowRO.observe(k)}}
function render(){
 if(!tabsNow().some(t=>t[0]===tab))tab="today";
 const M=document.getElementById("main"),keep={},fa=document.activeElement,fid=fa&&fa.id;for(const el of M.querySelectorAll("input[id],textarea[id]"))if(!noKeep.includes(el.id)&&!el.dataset.live&&el.type!=="range")keep[el.id]=el.value;
 for(const el of M.querySelectorAll("[data-sx]"))sx[el.dataset.sx]=el.scrollLeft;const qs=M.querySelector(".qcs"),qx=qs?qs.scrollLeft:0;
 shell();document.getElementById("drwIn").innerHTML=drawer();document.body.dataset.tab=tab;
 const H=document.getElementById("hero");H.hidden=tab!=="today";if(tab==="today")H.innerHTML=hero();
 M.innerHTML=(tab==="today"?weekStrip():"")+({today:vToday,habits:vHabits,news:vNews,insights:vInsights}[tab]||PLV()[tab]||vToday)();
 for(const k in keep){const el=document.getElementById(k);if(el&&!el.value)el.value=keep[k]}
 if(fid&&!noKeep.includes(fid)&&fa.dataset.live===undefined){const el=document.getElementById(fid);el&&el.focus({preventScroll:true})}
 for(const el of M.querySelectorAll("[data-sx]")){const k=el.dataset.sx+sel;if(tlX!==k){tlX=k;const f=M.querySelector(".blk"),nl=M.querySelector(".tln");el.scrollLeft=Math.max(0,(nl?parseFloat(nl.style.left):f?parseFloat(f.style.left):0)-el.clientWidth*.3)}else el.scrollLeft=sx[el.dataset.sx]||0}
 const q2=M.querySelector(".qcs");if(q2)q2.scrollLeft=qx;flow();glide();
 if(justTick){const s2=`[data-id="${CSS.escape(justTick)}"]`;for(const b of document.querySelectorAll(".ck"+s2+",.hc"+s2)){if(b.classList.contains("on")){b.classList.add("pop");b.closest(".row")?.classList.add("pop")}}const p=prog(sel);if(p.b&&p.pct===100&&lastPct!==null&&lastPct<100){confetti();N.haptic()}justTick=null}
 lastPct=prog(sel).pct;if(msg){const m=msg;msg="";toast(m)}}

/* ---------- forms ---------- */
async function wipeAll(){for(const id of Object.keys(docs))delete docs[id];await persist();queueNotifs();render()}
function form(o){const ov=document.getElementById("ovl");
 ov.innerHTML=`<div class="ov"><form class="fm" id="fm"><h3>${esc(o.title)}</h3>${o.text?`<p>${esc(o.text)}</p>`:""}${o.html||""}${o.fields.map(f=>f.t==="raw"?f.h:f.t==="days"?`<fieldset style="border:0;padding:0;margin:0"><legend style="font-size:13px;color:var(--mute);margin-bottom:4px">${esc(f.l)}</legend><div class="seg">${WD.map((w,i)=>`<label class="chip dchip"><input type="checkbox" name="${f.k}" value="${i}"${(!f.v||!f.v.length||f.v.includes(i))?" checked":""}> ${w}</label>`).join("")}</div></fieldset>`:`<label>${esc(f.l)}${f.t==="select"?`<select name="${f.k}">${f.o.map(x=>`<option${x===f.v?" selected":""}>${esc(x)}</option>`).join("")}</select>`:f.t==="area"?`<textarea name="${f.k}">${esc(f.v)}</textarea>`:`<input name="${f.k}" type="${f.t||"text"}" value="${esc(f.v??"")}"${f.req?" required":""}${f.t==="number"?' step="any" inputmode="decimal"':""}>`}</label>`).join("")}
 ${o.extra?`<div class="xbtns">${o.extra.map((x,i)=>`<button type="button" class="chip" data-x="${i}">${x.l}</button>`).join("")}</div>`:""}<div class="act">${o.del?`<button type="button" class="del" id="fDel">${esc(o.delLabel||"Delete")}</button>`:""}${o.noCancel?"":`<button type="button" class="chip" id="fX">${esc(o.cancelLabel||"Cancel")}</button>`}<button class="go">${esc(o.okLabel||"Save")}</button></div></form></div>`;
 const close=()=>{ov.innerHTML="";if(deferred)setTimeout(softRender,60)};
 const fx=document.getElementById("fX");if(fx)fx.onclick=()=>{close();o.cancel&&o.cancel()};
 ov.firstChild.onclick=e=>{if(e.target===ov.firstChild&&!o.noCancel)close()};
 if(o.del)document.getElementById("fDel").onclick=()=>{close();undoable(o.delLabel?"Stopped repeating":"Deleted",o.del)};
 if(o.extra)ov.querySelectorAll("[data-x]").forEach(b=>b.onclick=()=>{close();o.extra[+b.dataset.x].f()});
 document.getElementById("fm").onsubmit=e=>{e.preventDefault();const fd=new FormData(e.target),v=Object.fromEntries(fd);for(const f of o.fields)if(f.t==="days")v[f.k]=fd.getAll(f.k).map(Number);for(const f of o.fields)if(typeof v[f.k]==="string"&&f.t!=="area")v[f.k]=v[f.k].trim();if(o.fields.some(f=>f.req&&!v[f.k])){toast("Fill in the first field");return}close();o.ok(v)};
 if(o.fields.length&&!N.isNative){const f=ov.querySelector("input:not([type=radio]):not([type=checkbox]),textarea");f&&f.focus()}}
const byId=(arr,id)=>arr.find(x=>x.id===id);
const rm=(arr,id)=>{const i=arr.findIndex(x=>x.id===id);if(i>=0)arr.splice(i,1)};

/* ---------- backup and restore ---------- */
async function doBackup(){const c=cfg(),n=new Date(),stamp=today+" "+pad(n.getHours())+"-"+pad(n.getMinutes());
 const text=JSON.stringify({app:APP,version:1,schema:SCHEMA,savedAt:n.toISOString(),data:docs},null,1);
 try{const ok=await N.shareBackup("My Day backup "+stamp+".json",text);if(ok){c.lastBackupAt=n.toISOString();save("config");note("Backup saved. Keep that file somewhere safe, like iCloud Drive or Google Drive.")}}
 catch(e){note("The backup didn't go through. Try again.")}}
function readBackup(text){let o;try{o=JSON.parse(text)}catch(e){return null}if(!o||typeof o!=="object")return null;
 const d=o.data&&typeof o.data==="object"?o.data:o;if(!d.config&&!Object.keys(d).some(k=>/^d-\d{4}-\d\d-\d\d$/.test(k)||k==="notes"))return null;return d}
function restoreFile(file){const r=new FileReader();r.onload=()=>{const d=readBackup(String(r.result||""));if(!d){note("That file isn't a My Day backup. Pick a file named like “My Day backup … .json”.");return}
 const days=Object.keys(d).filter(k=>k.startsWith("d-")).length,habits=(d.config&&d.config.habits||[]).length;
 form({title:"Restore this backup?",text:`It has ${days} day${days===1?"":"s"} and ${habits} habit${habits===1?"":"s"}. It replaces what's in the app now. Your current data is kept on this phone, so you can undo from the menu.`,okLabel:"Restore",fields:[],ok:async()=>{
  await N.keepBeforeRestore(store());try{localStorage.setItem("mydaytracker-has-pre","1")}catch(e){}
  for(const id of Object.keys(docs))delete docs[id];Object.assign(docs,clone(d));await persist();queueNotifs();note("Backup restored.")}})};
 r.onerror=()=>note("Couldn't read that file.");r.readAsText(file)}
async function undoRestore(){const s=await N.readBeforeRestore();const d=s&&readBackup(JSON.stringify(s));if(!d){note("There's nothing to undo.");return}
 form({title:"Undo the last restore?",text:"This puts back the data you had just before you restored.",okLabel:"Undo restore",fields:[],ok:async()=>{for(const id of Object.keys(docs))delete docs[id];Object.assign(docs,clone(d));try{localStorage.removeItem("mydaytracker-has-pre")}catch(e){}await persist();queueNotifs();note("Restore undone.")}})}

/* ---------- first run ---------- */
function onboarding(){form({title:"Welcome to My Day",text:"Plan your day, tick things off and build habits. Everything stays on your phone.",okLabel:"Let's go",noCancel:true,
 fields:[{k:"n",l:"What should we call you? (optional)",v:""},{k:"s",l:"Start with",t:"select",o:["A few example habits and a routine","An empty planner"],v:"A few example habits and a routine"}],
 ok:v=>{const c=cfg();c.name=String(v.n||"").trim().slice(0,30);c.onboarded=1;if(v.s.startsWith("A few")){const r=(time,text,nt="")=>({id:uid8(),time,text,note:nt});
  c.routine=[r("07:00","Wake up, water, stretch"),r("08:00","Breakfast"),r("09:00","Focus block","Your most important task first"),r("13:00","Lunch and a short walk"),r("21:30","Wind down","Screens off")];
  c.habits=[{id:uid8(),name:"Read 10 pages",per:7,count:1},{id:uid8(),name:"Drink water",per:7,count:8},{id:uid8(),name:"Exercise",per:3,count:1}]}
  save("config")}})}

/* ---------- planner sections (www/planner.js) ---------- */
const CTX={docs,D,cfg,day,peek,save,form,toast,undoable,render,esc,uid8,add,mon,pk,key,dname,fmtT,byId,rm,head,I,WD,MOODS,prog,items,startFocus:(l,r,m)=>l?startFocus(l,r,m):runFocus("",null,m||25),tasks:k=>[...(peek(k).tasks||[]),...rTasks(k)],weekStrip,vFit,vMeals,vNotes,reflect,haptic:()=>N.haptic(),party:()=>{confetti();N.haptic()},setTab:t=>{tab=t},setSel:k=>{sel=k;PL.leaveDay()},get today(){return today},get sel(){return sel},get ready(){return ready},askNotif};
const PL=window.MyDayPlanner(CTX);const EN=window.MyDayEnglish(CTX);PL.views.english=EN.view;Object.assign(PL.submits,EN.submits);
function sheet(html,label){document.getElementById("ovl").innerHTML=`<div class="ov sh" data-a="shut"><div class="fm" role="dialog" aria-label="${label}">${html}</div></div>`}
let hits=[];
function allRows(){const o=[];for(const k of Object.keys(docs).filter(x=>/^d-\d{4}-/.test(x)).sort().reverse()){const d=docs[k],q=k.slice(2),w=dname(q,{month:"short",day:"numeric"});for(const t of d.tasks||[])o.push(["list",t.text,"Task, "+w,"day",q]);for(const t of d.extra||[])o.push(["cal",t.text,"Schedule, "+w,"day",q]);if(d.win)o.push(["pen",d.win,"Win, "+w,"journal",q]);if(d.jr)o.push(["pen",d.jr,"Journal, "+w,"journal",q]);for(const t of d.nt||[])o.push(["pen",t.text||"Photo note","Day note, "+w,"day",q])}
 const c=cfg();for(const r of c.routine)o.push(["cal",r.text,"Repeating schedule","day",today]);for(const r of c.rtasks||[])o.push(["list",r.text,"Repeating task","day",today]);for(const h of c.habits)o.push(["check",h.name,"Habit","habit",h.id]);for(const p of(docs.notes||{}).pages||[])o.push(["pen",(p.title||"Untitled")+" "+(p.body||""),"Note","note",p.id]);
 return[...o,...PL.parts.searchRows().map(r=>[r[0],r[1],r[2],"tab:"+r[3],r[4]]),...((docs.ainews||{}).items||[]).map(x=>["news",x.title,"News, "+(x.co||""),"tab:news",""]),...tabsNow().map(t=>[t[2],t[1],"Section","tab:"+t[0],""])]}
function findHits(q){q=q.trim().toLowerCase();const el=document.getElementById("hits");hits=q?allRows().filter(r=>String(r[1]).toLowerCase().includes(q)).slice(0,30):[];el.innerHTML=hits.map((r,i)=>`<button class="hit" data-a="hit" data-i="${i}">${I(r[0])}<span class="tx">${esc(Art.cut(r[1],70))}<small>${esc(r[2])}</small></span></button>`).join("")||`<p class="empty">${q?"Nothing found for that.":"Tasks, notes, goals, books, bills, anything you have saved."}</p>`}

/* ---------- photos in notes ----------
   A note keeps only photo ids: d.nt[].ph and notes.pages[].ph = [id]. N.photo stores the pictures themselves
   (with the page in the Claude version, in the app's own files on a phone). They are not part of backup files. */
let phStage=[],phBusy="",phT="";
const phOk=()=>!!(N.photo&&N.photo.ok),phOf=a=>(Array.isArray(a)?a:[]).filter(x=>/^[\w-]{6,64}$/.test(x)),phN=n=>n+(n===1?" photo":" photos");
const phAll=()=>[...Object.keys(docs).filter(k=>/^d-/.test(k)).flatMap(k=>docs[k].nt||[]),...((docs.notes||{}).pages||[])].flatMap(n=>phOf(n.ph));
const phBtns=t=>phOk()?`<div class="phb"><button type="button" class="chip phc" data-a="phCam" data-t="${esc(t)}"${phBusy?" disabled":""}>${I("cam")}Take photo</button><button type="button" class="chip" data-a="phLib" data-t="${esc(t)}"${phBusy?" disabled":""}>${I("pic")}Choose photo</button>${phBusy&&phBusy===t&&t!=="nt"?`<span class="hint">Adding photo…</span>`:""}</div>`:"";
const phThumbs=(ph,at)=>{const L=phOf(ph);return L.length&&N.photo?`<span class="phs">${L.map((id,i)=>`<button type="button" class="ph" data-a="phOpen" data-at="${esc(at)}" data-id="${id}" aria-label="Open photo ${i+1} of ${L.length}"><img src="${esc(N.photo.src(id))}" alt="" loading="lazy" draggable="false"></button>`).join("")}</span>`:""};
const phStaged=()=>phStage.length?`<div class="phs">${phStage.map((s,i)=>`<span class="ph"><img src="${s.url}" alt="Photo ${i+1}, not saved yet">${phBusy?"":`<button type="button" class="phx" data-a="phX" data-i="${i}" aria-label="Leave out photo ${i+1}">×</button>`}</span>`).join("")}</div><p class="hint">Add a few words if you like, then tap Save.</p>`:"";
/* the pickers live outside #main, so a redraw while the camera is open can't lose the picture */
function phPick(id,t){if(phBusy)return;phT=t;const f=document.getElementById(id);f.value="";f.click()}
/* longest side 1600 px as JPEG: sharp enough to read a receipt, small enough to sync quickly */
async function phShrink(file){const src=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(file)}),im=new Image();im.src=src;await im.decode();
 const s=Math.min(1,1600/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement("canvas");c.width=Math.max(1,Math.round(im.naturalWidth*s));c.height=Math.max(1,Math.round(im.naturalHeight*s));const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);
 const blob=await new Promise(r=>c.toBlob(r,"image/jpeg",.84));if(!blob)throw 0;return{blob,url:c.toDataURL("image/jpeg",.6)}}
async function phGot(files){const t=phT,L=[...files].slice(0,10);if(!L.length||phBusy)return;phBusy=t;render();const got=[];let bad=0;for(const f of L)try{got.push(await phShrink(f))}catch(e){bad++}
 const oops=bad?phN(bad)+" couldn't be opened. Try a JPEG or PNG.":"";
 if(t==="nt"){phStage.push(...got);phBusy="";render();if(oops)toast(oops);return}
 const{ids,err}=await phUp(got);phBusy="";const p=byId(D("notes",{pages:[]}).pages,t.slice(2));
 if(p&&ids.length){p.ph=[...phOf(p.ph),...ids];p.at=Date.now();save("notes")}else{phPurge(ids,0);render()}if(err||oops)toast(err||oops)}
async function phUp(L){const ids=[];let err="";for(const s of L)try{ids.push(await N.photo.add(s.blob))}catch(e){err=N.photo.why?N.photo.why(e):"The photo couldn't be saved. Try again.";break}return{ids,err}}
async function phSave(text){const k=sel,L=phStage;phBusy="nt";render();const{ids,err}=await phUp(L);phBusy="";
 if(err){phPurge(ids,0);render();toast(err+" Your note is still here.");return}
 phStage=[];const i=document.getElementById("ntTx");if(i)i.value="";const d=day(k);d.nt=d.nt||[];d.nt.push({id:uid8(),t:fmtT(mT(nowM())),text,ph:ids});save("d-"+k);toast("Saved with "+phN(ids.length))}
/* deletes the pictures once undo has gone, and only if no note uses them any more */
function phPurge(ph,wait=9000){const L=phOf(ph);if(L.length&&phOk())setTimeout(()=>{const used=new Set(phAll());for(const id of L)if(!used.has(id))Promise.resolve(N.photo.del(id)).catch(()=>{})},wait)}
const phHost=at=>{const[t,k,id]=at.split(":");return t==="n"?[byId(day(k).nt||[],id),"d-"+k,()=>rm(day(k).nt,id)]:[byId(D("notes",{pages:[]}).pages,id),"notes",null]};
function phOpen(b){const{id,at}=b.dataset;const n=phHost(at)[0];if(!n)return;document.getElementById("ovl").innerHTML=`<div class="ov sh phv" data-a="shut" role="dialog" aria-label="Photo"><img src="${esc(N.photo.src(id))}" alt="${esc(n.text||n.title||"Photo")}"><div class="phf">${n.text?`<p>${esc(n.text)}</p>`:""}<button class="chip" data-a="phDel" data-at="${esc(at)}" data-id="${id}">Delete photo</button><button class="go" data-a="shut">Close</button></div></div>`}
function phDel(b){const{id,at}=b.dataset,[n,doc,gone]=phHost(at);if(!n)return;undoable("Photo deleted",()=>{n.ph=phOf(n.ph).filter(x=>x!==id);if(!n.ph.length){delete n.ph;if(gone&&!n.text)gone()}save(doc)});phPurge([id])}
for(const id of["phCam","phLib"])document.getElementById(id).addEventListener("change",e=>phGot(e.target.files));
document.addEventListener("error",e=>{if(e.target.tagName==="IMG"&&e.target.closest(".ph"))e.target.closest(".ph").classList.add("gone")},true);

/* ---------- drag a block to a new time ----------
   Mouse: press and move. Touch: press and hold, then move, so a quick swipe still scrolls the timeline.
   Touch uses touch events on purpose: iOS cancels pointer events as soon as it thinks a scroll may start.
   Tasks without a time wait in the tray under the timeline and get a time when dropped on it. */
let bd=null,bdClick=0;
const HOLD=240,DRAG=".blk,.tchip";
const bdFind=t=>{const el=t&&t.closest&&t.closest(DRAG);return el&&ready?el:null};
function bdStart(el,x,y,touch){const w=document.querySelector(".tlw");if(!w)return;
 const tray=el.classList.contains("tchip"),st=tray?null:+el.dataset.st;
 bd={el,w,tray,touch,x,y,cx:x,cy:y,st,to:st,len:tray?30:+el.dataset.en-st,sl:w.scrollLeft,on:false};
 if(touch)bd.t=setTimeout(bdLift,HOLD)}
function bdLift(){if(!bd)return;const why=bd.el.dataset.lock;if(why){toast(why);bdClick=Date.now();bdDrop();return}
 bd.on=true;bd.sl=bd.w.scrollLeft;bd.el.classList.add("lift");document.body.classList.add("dragging");N.haptic();if(!N.isNative&&bd.touch&&navigator.vibrate)try{navigator.vibrate(12)}catch(e){}
 const g=document.createElement("div");g.className="tldrop";g.hidden=true;g.innerHTML="<b></b>";bd.w.querySelector(".tli").appendChild(g);bd.g=g;
 bd.iv=setInterval(bdEdge,24);bdPaint()}
/* hold near either end of the timeline to keep scrolling through the day */
function bdEdge(){if(!bd||!bd.on)return;const r=bd.w.getBoundingClientRect(),z=44;if(bd.tray&&!bdOver(r))return;if(!bd.tray&&Math.abs(bd.cx-bd.x)<6)return;
 const v=bd.cx>r.right-z?Math.min(14,(bd.cx-r.right+z)/3):bd.cx<r.left+z?-Math.min(14,(r.left+z-bd.cx)/3):0;if(!v)return;const o=bd.w.scrollLeft;bd.w.scrollLeft+=v;if(bd.w.scrollLeft!==o)bdPaint()}
const bdOver=r=>bd.cy>r.top-12&&bd.cy<r.bottom+6;
function bdPaint(){const{w,el,g}=bd,P=DAYH(),h0=+w.dataset.h0*60,lim=1440-Math.max(15,bd.len);let m;
 if(bd.tray){el.style.transform=`translate(${bd.cx-bd.x}px,${bd.cy-bd.y}px) scale(1.04)`;const r=w.getBoundingClientRect();
  if(!bdOver(r)){bd.to=null;g.hidden=true;return}m=h0+Math.round((bd.cx-w.querySelector(".tli").getBoundingClientRect().left)/P*4)*15}
 else m=bd.st+Math.round((bd.cx-bd.x+w.scrollLeft-bd.sl)/P*4)*15;
 m=Math.max(h0,Math.min(lim,m));bd.to=m;const l=(m-h0)/60*P;g.hidden=false;g.style.left=l+"px";g.firstChild.textContent=fmtT(mT(m));
 if(!bd.tray){el.style.left=l+"px";el.querySelector("small").textContent=fmtT(mT(m))}}
function bdMove(x,y){if(!bd)return;bd.cx=x;bd.cy=y;if(bd.on){bdPaint();return}
 const far=Math.hypot(x-bd.x,y-bd.y);if(bd.touch){if(far>10)bdDrop()}else if(far>5)bdLift()}
function bdDrop(){const b=bd;if(!b)return null;clearTimeout(b.t);clearInterval(b.iv);bd=null;if(b.on){b.el.classList.remove("lift");b.el.style.transform="";b.g.remove();document.body.classList.remove("dragging");bdClick=Date.now()}return b}
function bdEnd(cancel){const b=bdDrop();if(!b||!b.on)return;if(cancel||b.to===null||b.to===b.st){render();return}moveTo(b.el.dataset.src,b.el.dataset.id,b.to,b.len)}
function moveTo(src,id,to,len){const t=mT(to),en=mT(Math.min(1439,to+len));if(src==="g"){moveCal(id,to);return}
 undoable("Moved to "+fmtT(t),()=>{const d=day(sel);if(src==="s"){const x=byId(d.extra||[],id);if(x){if(x.end)x.end=en;x.time=t;save("d-"+sel)}else{const r=byId(cfg().routine,id);d.mv=d.mv||{};if(r&&r.time===t)delete d.mv[id];else d.mv[id]={time:t,...(r&&r.end?{end:en}:{})};save("d-"+sel)}}
  else if(src==="t"){const x=byId(d.tasks,id);if(x)x.time=t;save("d-"+sel)}else{const r=byId(cfg().rtasks||[],id);if(r)r.time=t;save("config")}})}
/* a Google Calendar event moves in Google Calendar itself; ask first when other people are invited */
function moveCal(id,st,en){const k=sel,x=EXT.events(k).find(e=>e.id===id);if(!x||x.lock){render();if(x)toast(x.lock);return}
 const at=fmtT(mT(st)),go=async()=>{const p=EXT.moveEvent(id,k,st,en);render();toast("Moving to "+at+"…");const r=await p;render();
  if(r===true)toast("Moved to "+at+" in Google Calendar"+(x.rec?", this day only":""),async()=>{const q=EXT.moveEvent(id,k,x.st,x.en);render();const u=await q;render();toast(u===true?"Put back":u)});else toast(r)};
 if(x.guests)form({title:"Move this meeting to "+at+"?",text:`${x.guests} other ${x.guests===1?"person is":"people are"} invited. Google Calendar will email them the new time.`,fields:[],okLabel:"Move and tell them",cancel:render,ok:go});else go()}
function editCal(id){const x=EXT.events(sel).find(e=>e.id===id);if(!x)return;if(x.lock||x.st===null){toast(x.text+(x.st===null?" · all day":" · "+fmtT(mT(x.st))+" to "+fmtT(mT(x.en%1440)))+(x.loc?" · "+x.loc:"")+(x.lock?" · "+x.lock:""));return}
 form({title:x.text,text:"From Google Calendar"+(x.loc?" · "+x.loc:"")+". A new time is saved there too"+(x.rec?", for this day only.":"."),fields:[{k:"a",l:"Starts",t:"time",v:mT(x.st),req:1},{k:"b",l:"Ends",t:"time",v:mT(x.en%1440),req:1}],
  ok:v=>{const a=tMin(v.a);let b=tMin(v.b);if(b===0)b=1440;if(a===x.st&&b===x.en)return;if(b<=a){if(b!==x.en){toast("The end has to be after the start");return}b=a+x.en-x.st}if(b>1440){toast("That would run past midnight");return}moveCal(id,a,b)}})}
document.addEventListener("touchstart",e=>{if(bd){bdEnd(true);return}if(e.touches.length>1)return;const el=bdFind(e.target);if(el)bdStart(el,e.touches[0].clientX,e.touches[0].clientY,true)},{passive:true});
document.addEventListener("touchmove",e=>{if(!bd||!bd.touch)return;const t=e.touches[0];if(bd.on&&e.cancelable)e.preventDefault();bdMove(t.clientX,t.clientY)},{passive:false});
document.addEventListener("touchend",e=>{if(!bd||!bd.touch)return;if(bd.on&&e.cancelable)e.preventDefault();bdEnd()},{passive:false});
document.addEventListener("touchcancel",()=>{if(bd&&bd.touch)bdEnd(true)});
document.addEventListener("pointerdown",e=>{if(e.pointerType==="touch"||e.button)return;const el=bdFind(e.target);if(el)bdStart(el,e.clientX,e.clientY,false)});
document.addEventListener("pointermove",e=>{if(bd&&!bd.touch)bdMove(e.clientX,e.clientY)});
document.addEventListener("pointerup",()=>{if(bd&&!bd.touch)bdEnd()});document.addEventListener("pointercancel",()=>{if(bd&&!bd.touch)bdEnd(true)});
for(const t of["contextmenu","dragstart","selectstart"])document.addEventListener(t,e=>{const n=e.target.nodeType===3?e.target.parentElement:e.target;if(bd&&bd.on||n&&n.closest&&n.closest(DRAG))e.preventDefault()});

/* ---------- actions ---------- */
const A={...PL.actions,...EN.actions,
 undo:()=>{const f=undoFn;dropToast();if(f)f()},
 shut:()=>{document.getElementById("ovl").innerHTML="";if(deferred)softRender()},
 more:()=>sheet(`<h3>Everywhere</h3><div class="sgrid">${tabsNow().map(([k,l,i],j)=>`<button data-a="tab" data-k="${k}" style="--t:var(--p${j%6})"><i>${I(i)}</i>${l}</button>`).join("")}</div>`,"All sections"),
 plus:()=>sheet(`<h3>Add something</h3><div class="sgrid">${[["qTask","Task","list"],["addR","Schedule","cal"],["spendQ","Expense","wallet"],["gAdd","Goal","flag"],["tAdd","Trip or event","plane"],["pAdd","Birthday","cake"],["bkAdd","Book or audio","ear"],["addH","Habit","check"],["qNote","Note","pen"]].map(([a,l,i],j)=>`<button data-a="${a}" style="--t:var(--p${j%6})"><i>${I(i)}</i>${l}</button>`).join("")}</div>`,"Add something"),
 search:()=>{sheet(`<input type="search" id="sq" placeholder="Search everything" aria-label="Search everything" autocomplete="off"><div id="hits"></div>`,"Search");findHits("");document.getElementById("sq").focus()},
 hit:b=>{const r=hits[+b.dataset.i];A.shut();if(!r)return;const[,,,t,v]=r;if(t==="day"){sel=v;tab="today"}else if(t==="journal"){sel=v;tab="journal";PL.sub.journal="entries"}else if(t==="note"){noteSel=v;tab="journal";PL.sub.journal="notes"}else if(t==="habit"){A.hRep({dataset:{id:v}});return}else{tab=t.slice(4);if(v)PL.sub[tab]=v}render();window.scrollTo(0,0)},
 qTask:()=>form({title:"Add a task",text:"Try: call the bank tomorrow 3pm !high",okLabel:"Add",fields:[{k:"t",l:"Task",v:"",req:1}],ok:v=>addTaskText(v.t)}),
 qNote:()=>{tab="journal";PL.sub.journal="notes";A.newNote()},
 dark:()=>{const c=cfg(),dk=matchMedia("(prefers-color-scheme:dark)").matches,cur=document.documentElement.dataset.theme||(dk?"dark":"light");c.theme={...(c.theme||{}),mode:cur==="dark"?"light":"dark"};applyTheme();save("config")},
 sky:b=>{skySel=skySel===b.dataset.v||b.dataset.v===Art.skyFor(new Date().getHours())?"":b.dataset.v;render()},
 jday:b=>{sel=add(sel,+b.dataset.n);if(sel>today)sel=today;render()},
 blk:b=>{if(Date.now()-bdClick<400)return;const id=b.dataset.id,s=b.dataset.src;if(s==="s")A.edR({dataset:{id}});else if(s==="t")A.edK({dataset:{k:sel,id}});else if(s==="r")A.edRT({dataset:{k:sel,id}});else editCal(id)},
 star:b=>{const d=day(sel),x=byId(d.tasks,b.dataset.id);if(!x)return;if(!x.top&&d.tasks.filter(t=>t.top&&!t.done).length>=3){toast("Three is the limit. Finish or unstar one first.");return}if(x.top)delete x.top;else x.top=1;save("d-"+sel)},
 ntX:b=>{const n=byId(peek(sel).nt||[],b.dataset.id);undoable("Note removed",()=>{rm(day(sel).nt||[],b.dataset.id);save("d-"+sel)});n&&phPurge(n.ph)},
 phCam:b=>phPick("phCam",b.dataset.t),phLib:b=>phPick("phLib",b.dataset.t),phOpen,phDel,
 phX:b=>{phStage.splice(+b.dataset.i,1);render()},
 fMin:b=>{fMin=+b.dataset.v;render()},
 fGo:()=>{const[t,id]=fSel.split(/:(.*)/),d=peek(sel),x=t==="s"?items(sel).find(q=>q.id===id):t==="t"?byId(d.tasks||[],id):t==="r"?byId(cfg().rtasks||[],id):null;runFocus(x?x.text:"",x?{t,id}:null,fMin)},
 fHide:()=>{fHide=true;focusView();render()},fShow:()=>{fHide=false;focusView()},
 mvBack:b=>{const d=day(sel);if(d.mv)delete d.mv[b.dataset.id];save("d-"+sel)},
 closeDay:()=>{const d=peek(sel),p=prog(sel),open=(d.tasks||[]).filter(t=>!t.done),n=open.length;form({title:d.closed?"Day closed. Change anything?":"Close the day",okLabel:"Good night",html:`<div class="tls"><div class="tl" style="--t:var(--p5)"><small>Done</small><b>${p.a}/${p.b}</b></div><div class="tl" style="--t:var(--p1)"><small>Focus</small><b>${hmS((d.fx||[]).reduce((s,x)=>s+(+x.min||0),0))}</b></div><div class="tl" style="--t:var(--p4)"><small>Water</small><b>${+d.water||0}</b></div></div>`,
  fields:[{k:"m",l:"How was it?",t:"select",o:["Skip",...MOODS],v:d.mood||"Skip"},{k:"w",l:"One win today",v:d.win||""},...(n?[{k:"mv",l:`${n} unfinished task${n===1?"":"s"}`,t:"select",o:["Move to tomorrow","Leave here"],v:"Move to tomorrow"}]:[]),{k:"f",l:"First thing tomorrow (optional)",v:""}],
  ok:v=>{const k=sel,q=day(k),tm=day(add(k,1));if(v.m!=="Skip")q.mood=v.m;q.win=v.w;if(v.mv==="Move to tomorrow")for(const t of open){rm(q.tasks,t.id);tm.tasks.push(t)}if(v.f)tm.tasks.unshift({id:uid8(),text:v.f,time:"",pri:"none",done:false,top:1});q.closed=Date.now();save("d-"+add(k,1),1);save("d-"+k);confetti();toast("Day closed. Rest well.")}})},
 menu:()=>{const d=document.getElementById("drw");d.hidden=!d.hidden;if(!d.hidden)d.querySelector(".mx").focus()},
 tab:b=>{if(b.dataset.k==="today"&&tab==="today")sel=today;if(b.dataset.k==="habits")hrId=null;tab=b.dataset.k;render();PL.leaveDay();window.scrollTo(0,0)},
 day:b=>{sel=b.dataset.k;PL.leaveDay();render()},
 newsCo:b=>{newsCo=b.dataset.v;render()},
 newsMore:b=>{const id=b.dataset.id;newsOpen.has(id)?newsOpen.delete(id):newsOpen.add(id);render()},
 newsRd:b=>newsMark(b.dataset.id,!newsRead().ids.includes(b.dataset.id)),
 newsSave:b=>{const sv=D("newssaved",{items:[]}),id=b.dataset.id,i=sv.items.findIndex(x=>nid(x)===id);if(i>=0)sv.items.splice(i,1);else{const x=newsFind(id);if(x)sv.items.unshift(clone(x))}save("newssaved")},
 wk:b=>{sel=add(sel,+b.dataset.n);PL.leaveDay();render()},
 bk:()=>doBackup(),
 restore:()=>{const f=document.getElementById("restoreF");f.value="";f.click()},
 undoRestore:()=>undoRestore(),
 nudgeOff:()=>{cfg().nudgeOff=today;save("config")},
 wipe:()=>form({title:"Clear all your data?",okLabel:"Delete everything",text:"This deletes your schedule, tasks, habits and notes from this phone. Back up first if you might want them later."+(phAll().length?" Photos in your notes go too, and they aren't in backup files.":""),fields:[{k:"c",l:"Type DELETE to confirm",v:""}],ok:async v=>{if(String(v.c).trim().toUpperCase()!=="DELETE"){note("Nothing was deleted. Type DELETE to confirm.");return}const ph=phAll();await wipeAll();phPurge(ph,0);onboarding()}}),
 name:()=>{const c=cfg();form({title:"What should we call you?",fields:[{k:"n",l:"Your first name",v:c.name||""}],ok:v=>{c.name=String(v.n).trim().slice(0,30);save("config")}})},
 tS:b=>{const d=day(sel),id=b.dataset.id;justTick=id;if(d.sched[id])delete d.sched[id];else{d.sched[id]=1;N.haptic()}save("d-"+sel)},
 addR:()=>form({title:"Add to schedule",fields:[{k:"time",l:"Start",t:"time",v:""},{k:"end",l:"End (optional)",t:"time",v:""},{k:"text",l:"What",v:"",req:1},{k:"note",l:"Note",v:""},{k:"rep",l:"Repeat",t:"select",o:["Weekly on the days below",`Only ${dname(sel,{weekday:"short",month:"short",day:"numeric"})}`],v:"Weekly on the days below"},{k:"days",l:"Days",t:"days",v:null}],
  ok:v=>{const it={id:uid8(),time:v.time,end:v.end,text:v.text,note:v.note};if(v.rep.startsWith("Weekly")){if(!v.days.length){note("Pick at least one day.");return}if(v.days.length<7)it.days=v.days;cfg().routine.push(it);save("config")}else{day(sel).extra.push(it);save("d-"+sel)}}}),
 edR:b=>{const c=cfg(),d=day(sel),id=b.dataset.id,inR=byId(c.routine,id),x=inR||byId(d.extra,id);if(!x)return;const doc=inR?"config":"d-"+sel,arr=inR?c.routine:d.extra;
  form({title:inR?"Edit repeating step":"Edit step (this day)",extra:[{l:d.sched[id]?"Mark not done":"✓ Mark done",f:()=>A.tS({dataset:{id}})},...(sel===today&&!d.sched[id]?[{l:ICON.timer+" Focus on this",f:()=>startFocus(x.text,{t:"s",id})}]:[]),...((d.mv||{})[id]?[{l:"Back to the usual time",f:()=>A.mvBack({dataset:{id}})}]:[])],fields:[{k:"time",l:"Start",t:"time",v:x.time},{k:"end",l:"End (optional)",t:"time",v:x.end||""},{k:"text",l:"What",v:x.text,req:1},{k:"note",l:"Note",v:x.note},...(inR?[{k:"days",l:"Days",t:"days",v:x.days}]:[])],ok:v=>{if(inR){if(!v.days.length){note("Pick at least one day.");return}if(v.days.length<7)x.days=v.days;else delete x.days;delete v.days}Object.assign(x,v);save(doc)},del:()=>{rm(arr,id);save(doc)}})},
 addT:()=>form({title:"Add tracker",fields:[{k:"name",l:"Name",v:"",req:1},{k:"sub",l:"Detail",v:""}],ok:v=>{cfg().trackers.push({id:uid8(),...v});save("config")}}),
 edT:b=>{const c=cfg(),x=byId(c.trackers,b.dataset.id);form({title:"Edit tracker",fields:[{k:"name",l:"Name",v:x.name,req:1},{k:"sub",l:"Detail",v:x.sub}],ok:v=>{x.name=v.name;x.sub=v.sub;save("config")},del:()=>{rm(c.trackers,x.id);save("config")}})},
 tT:b=>{const d=day(sel),id=b.dataset.id;if(d.trk[id])delete d.trk[id];else d.trk[id]=1;save("d-"+sel)},
 addM:()=>form({title:"Add reminder",fields:[{k:"text",l:"Remember to…",v:"",req:1}],ok:v=>{D("reminders",{items:[]}).items.push({id:uid8(),text:v.text,done:false});save("reminders")}}),
 tM:b=>{const x=byId(D("reminders",{items:[]}).items,b.dataset.id);x.done=!x.done;save("reminders")},
 edM:b=>{const R=D("reminders",{items:[]}).items,x=byId(R,b.dataset.id);form({title:"Edit reminder",fields:[{k:"text",l:"Remember to…",v:x.text,req:1}],ok:v=>{x.text=v.text;save("reminders")},del:()=>{rm(R,x.id);save("reminders")}})},
 addH:()=>form({title:"Add habit",fields:[{k:"name",l:"Habit",v:"",req:1},{k:"per",l:"Which days",t:"select",o:GOALS,v:GOALS[0]},{k:"count",l:"Times per day (e.g. 8 for water)",t:"number",v:1},{k:"every",l:"Or every how many hours? (optional)",t:"number",v:""},{k:"rem",l:"Remind me at (optional)",t:"time",v:""}],ok:v=>{const h=habFrom({id:uid8(),from:today},v);if(v.rem){h.rem=v.rem;askNotif()}cfg().habits.push(h);save("config")}}),
 edH:b=>{const c=cfg(),x=byId(c.habits,b.dataset.id);form({title:"Edit habit",extra:sel>today?null:[{l:hSkip(x,sel)?"Undo rest day":"Rest day "+(sel===today?"today":"on "+dname(sel,{weekday:"short"}))+" (keeps streak)",f:()=>A.unskip({dataset:{id:x.id}},1)}],fields:[{k:"name",l:"Habit",v:x.name,req:1},{k:"per",l:"Which days",t:"select",o:GOALS,v:goalL(x.per)},{k:"count",l:"Times per day",t:"number",v:x.count||1},{k:"every",l:"Or every how many hours? (optional)",t:"number",v:x.every||""},{k:"rem",l:"Remind me at (optional)",t:"time",v:x.rem||""}],ok:v=>{habFrom(x,v);delete x.ev;if(v.rem){if(x.rem!==v.rem)askNotif();x.rem=v.rem}else delete x.rem;save("config")},del:()=>{rm(c.habits,x.id);save("config")}})},
 hx:b=>{const k=b.dataset.k,d=day(k),id=b.dataset.id,h=byId(cfg().habits,id),need=h?hNeed(h):1;justTick=id;N.haptic();if(b.dataset.inc&&need>1){const v=hVal(h,d);if(v>=need)delete d.hab[id];else d.hab[id]=v+1}else if(hVal(h,d)>=need)delete d.hab[id];else d.hab[id]=need===1?1:need;save("d-"+k)},
 tH:b=>{const d=day(sel),id=b.dataset.id,h=byId(cfg().habits,id),need=h?hNeed(h):1;justTick=id;N.haptic();if(need===1){if(d.hab[id]===1)delete d.hab[id];else d.hab[id]=1}else{const v=hVal(h,d);d.hab[id]=v>=need?0:v+1;if(!d.hab[id])delete d.hab[id]}save("d-"+sel)},
 hMinus:b=>{const d=day(sel),id=b.dataset.id,h=byId(cfg().habits,id),v=hVal(h,d);if(v<=1)delete d.hab[id];else d.hab[id]=v-1;save("d-"+sel)},
 addK:()=>{const t=document.getElementById("tTx");if(!t.value.trim()){t.focus();return}const v=t.value;t.value="";addTaskText(v);setTimeout(()=>document.getElementById("tTx")?.focus({preventScroll:true}))},
 _addK:t=>{const q=parseTask(t.value);const nt={id:uid8(),text:q.text,time:q.time,pri:q.pri,done:false};if(q.time&&cfg().autoRem!==false&&N.canRemind){nt.rem=true;askNotif()}t.value="";
  if(q.rep){const c=cfg();c.rtasks=c.rtasks||[];c.rtasks.push({...nt,done:undefined,...mkRep(q.rep,q.date)});msg="Repeats "+repLabel(mkRep(q.rep,q.date)).toLowerCase()+".";save("config");return}
  day(q.date).tasks.push(nt);if(q.date!==sel)msg="Added to "+dname(q.date,{weekday:"long",month:"short",day:"numeric"})+".";save("d-"+q.date)},
 tK:b=>{const k=b.dataset.k,x=byId(day(k).tasks,b.dataset.id);justTick=x.id;x.done=!x.done;if(x.done)N.haptic();save("d-"+k)},
 edK:b=>{const k=b.dataset.k,d=day(k),x=byId(d.tasks,b.dataset.id);if(!x)return;form({title:"Edit task",fields:[{k:"text",l:"Task",v:x.text,req:1},{k:"time",l:"Time",t:"time",v:x.time},{k:"pri",l:"Priority",t:"select",o:Object.keys(PRI),v:x.pri||"none"},{k:"date",l:"Day",t:"date",v:k},{k:"rep",l:"Repeat",t:"select",o:["Never",...Object.values(REPS)],v:"Never"}],
  extra:x.done?null:[{l:ICON.timer+" Focus on this",f:()=>startFocus(x.text,{t:"t",id:x.id})}],
  ok:v=>{x.text=v.text;x.time=v.time;x.pri=v.pri;const nk=v.date||k;const rk=Object.keys(REPS).find(r=>REPS[r]===v.rep);
   if(rk){rm(d.tasks,x.id);const c=cfg();c.rtasks=c.rtasks||[];c.rtasks.push({id:x.id,text:x.text,time:x.time,pri:x.pri,rem:x.rem,...mkRep(rk,nk)});if(x.done){const nd=day(nk);nd.rdone=nd.rdone||{};nd.rdone[x.id]=1;save("d-"+nk,1)}save("config",1);save("d-"+k);return}
   if(nk!==k){rm(d.tasks,x.id);day(nk).tasks.push(x);save("d-"+nk,1)}save("d-"+k)},del:()=>{rm(d.tasks,x.id);save("d-"+k)}})},
 tR:b=>{const k=b.dataset.k,d=day(k),id=b.dataset.id;d.rdone=d.rdone||{};justTick=id;if(d.rdone[id])delete d.rdone[id];else{d.rdone[id]=1;N.haptic()}save("d-"+k)},
 remR:async b=>{const r=byId(cfg().rtasks||[],b.dataset.id);if(!r)return;if(r.rem){delete r.rem;save("config");return}if(!N.canRemind){note("Reminders work in the phone app.");return}r.rem=true;save("config");if(await askNotif())note("You'll be reminded at "+fmtT(r.time)+" each time.")},
 edRT:b=>{const k=b.dataset.k,c=cfg(),r=byId(c.rtasks||[],b.dataset.id);if(!r)return;form({title:"Edit repeating task",text:repLabel(r)+", since "+dname(r.from,{month:"short",day:"numeric"})+".",fields:[{k:"text",l:"Task",v:r.text,req:1},{k:"time",l:"Time",t:"time",v:r.time||""},{k:"pri",l:"Priority",t:"select",o:Object.keys(PRI),v:r.pri||"none"},{k:"rep",l:"Repeat",t:"select",o:Object.values(REPS),v:REPS[r.rep]}],
  extra:[{l:ICON.timer+" Focus on this",f:()=>startFocus(r.text,{t:"r",id:r.id})}],
  ok:v=>{r.text=v.text;r.time=v.time;r.pri=v.pri;const rk=Object.keys(REPS).find(x=>REPS[x]===v.rep);if(rk&&rk!==r.rep)Object.assign(r,{rep:rk,wd:wd(k),dom:pk(k).getDate()});save("config")},
  delLabel:"Stop repeating",del:()=>{if(k<=r.from)rm(c.rtasks,r.id);else r.until=add(k,-1);save("config")}})},
 rem:async b=>{const k=b.dataset.k,x=byId(day(k).tasks,b.dataset.id);if(!x)return;if(remOn(x)){delete x.rem;delete x.ev;save("d-"+k);return}
  if(!N.canRemind){note("Reminders work in the phone app.");return}x.rem=true;save("d-"+k);if(await askNotif())note("Reminder set for "+fmtT(x.time)+".")},
 autoRem:()=>{const c=cfg();c.autoRem=c.autoRem===false;save("config")},
 moveK:b=>{const k=b.dataset.k,d=day(k),x=byId(d.tasks,b.dataset.id);rm(d.tasks,x.id);day(sel).tasks.push(x);save("d-"+k,1);save("d-"+sel)},
 moveAll:()=>{for(const[k,t]of carried()){rm(day(k).tasks,t.id);day(sel).tasks.push(t)}save("d-"+sel)},
 goal:()=>{const c=cfg();form({title:"Weekly workout goal",fields:[{k:"g",l:"Workouts per week",t:"number",v:c.goal}],ok:v=>{c.goal=Math.max(1,Math.min(21,+v.g||5));save("config")}})},
 types:()=>{const c=cfg();form({title:"Workout types",fields:[{k:"t",l:"Comma separated",v:c.wtypes.join(", ")}],ok:v=>{c.wtypes=v.t.split(",").map(s=>s.trim()).filter(Boolean);if(!c.wtypes.length)c.wtypes=["Workout"];save("config")}})},
 addW:b=>{const k=b.dataset.k,c=cfg();form({title:"Log workout · "+dname(k,{weekday:"long"}),fields:[{k:"type",l:"Type",t:"select",o:c.wtypes,v:c.wtypes[0]},{k:"time",l:"Time",t:"time",v:""},{k:"len",l:"Length (min)",t:"number",v:30},{k:"notes",l:"Notes",v:""},{k:"done",l:"Status",t:"select",o:["Done","Planned"],v:"Done"}],
  ok:v=>{day(k).wo.push({id:uid8(),type:v.type,time:v.time,len:+v.len||0,notes:v.notes,done:v.done==="Done"});save("d-"+k)}})},
 tW:b=>{const k=b.dataset.k,x=byId(day(k).wo,b.dataset.id);x.done=!x.done;save("d-"+k)},
 edW:b=>{const k=b.dataset.k,d=day(k),x=byId(d.wo,b.dataset.id),c=cfg();form({title:"Edit workout",fields:[{k:"type",l:"Type",t:"select",o:c.wtypes.includes(x.type)?c.wtypes:[x.type,...c.wtypes],v:x.type},{k:"time",l:"Time",t:"time",v:x.time},{k:"len",l:"Length (min)",t:"number",v:x.len},{k:"notes",l:"Notes",v:x.notes}],ok:v=>{Object.assign(x,{...v,len:+v.len||0});save("d-"+k)},del:()=>{rm(d.wo,x.id);save("d-"+k)}})},
 addMeal:b=>{const i=+b.dataset.i,id="meals-"+mon(sel);form({title:"Add meal · "+dname(add(mon(sel),i),{weekday:"long"}),fields:[{k:"slot",l:"Meal",t:"select",o:SLOTS,v:"Lunch"},{k:"text",l:"What",v:"",req:1}],ok:v=>{const M=D(id,{d:[[],[],[],[],[],[],[]]});M.d[i]=M.d[i]||[];M.d[i].push({id:uid8(),...v});M.d[i].sort((a,b)=>SLOTS.indexOf(a.slot)-SLOTS.indexOf(b.slot));save(id)}})},
 edMeal:b=>{const i=+b.dataset.i,id="meals-"+mon(sel),M=D(id,{d:[]}),x=byId(M.d[i],b.dataset.id);form({title:"Edit meal",fields:[{k:"slot",l:"Meal",t:"select",o:SLOTS,v:x.slot},{k:"text",l:"What",v:x.text,req:1}],ok:v=>{Object.assign(x,v);save(id)},del:()=>{rm(M.d[i],x.id);save(id)}})},
 copyMeals:()=>{const p=docs["meals-"+add(mon(sel),-7)];if(!p||!p.d.some(a=>a&&a.length)){note("Last week has no meals to copy.");return}const id="meals-"+mon(sel),M=D(id,{d:[[],[],[],[],[],[],[]]});M.d=p.d.map(a=>(a||[]).map(x=>({...x,id:uid8()})));save(id)},
 addList:()=>form({title:"New grocery list",fields:[{k:"title",l:"Name",v:"Shop "+dname(today,{weekday:"short",month:"short",day:"numeric"}),req:1}],ok:v=>{const G=D("groceries",{lists:[]}),l={id:uid8(),title:v.title,items:[]};G.lists.unshift(l);listSel=l.id;save("groceries")}}),
 selList:b=>{listSel=b.dataset.id;render()},
 edList:b=>{const G=D("groceries",{lists:[]}),l=byId(G.lists,b.dataset.id);form({title:"Edit list",fields:[{k:"title",l:"Name",v:l.title,req:1}],ok:v=>{l.title=v.title;save("groceries")},del:()=>{rm(G.lists,l.id);listSel=null;save("groceries")}})},
 tI:b=>{const G=D("groceries",{lists:[]});for(const l of G.lists){const x=byId(l.items,b.dataset.id);if(x){x.got=!x.got;save("groceries");return}}},
 delI:b=>{const G=D("groceries",{lists:[]});for(const l of G.lists)rm(l.items,b.dataset.id);save("groceries")},
 newNote:()=>{const NN=D("notes",{pages:[]}),p={id:uid8(),title:"",body:"",at:Date.now()};NN.pages.push(p);noteSel=p.id;save("notes");setTimeout(()=>document.getElementById("nT")?.focus())},
 selNote:b=>{noteSel=b.dataset.id;render()},
 unskip:(b,toggle)=>{const d=day(sel),id=b.dataset.id;d.skip=d.skip||{};if(d.skip[id])delete d.skip[id];else if(toggle){d.skip[id]=1;delete d.hab[id]}else if(paused(sel)){note("Habits are paused. Resume them from the menu.");return}save("d-"+sel)},
 pause:()=>form({title:"Pause all habits",text:"Streaks stay safe while habits are paused. Your schedule and to-dos keep working.",okLabel:"Pause",fields:[{k:"from",l:"From",t:"date",v:today},{k:"until",l:"Until (leave empty to pause until you resume)",t:"date",v:add(today,6)}],ok:v=>{cfg().pause={from:v.from||today,until:v.until||""};save("config")}}),
 resume:()=>{const c=cfg();if(c.pause){if(c.pause.from>=today)delete c.pause;else c.pause.until=add(today,-1)}save("config")},
 mood:b=>{const d=day(sel),m=MOODS[+b.dataset.i];d.mood=d.mood===m?"":m;N.haptic();save("d-"+sel)},
 insP:b=>{insP=b.dataset.v;insSel=null;render()},
 insD:b=>{insSel=b.dataset.k;render()},
 focus:b=>{const x=[...cfg().routine,...(peek(sel).extra||[])].find(y=>y.id===b.dataset.id);if(!x)return;let def=25;if(x.end){const left=tMin(x.end)-(new Date().getHours()*60+new Date().getMinutes());def=[15,25,45,60,90].reduce((a,c)=>Math.abs(c-left)<Math.abs(a-left)?c:a,25)}startFocus(x.text,{t:"s",id:x.id},def)},
 fEnd:b=>endFocus(!!b.dataset.done),
 fMore:()=>{const f=cfg().focusRun;if(f){f.end+=5*60000;save("config",1);focusView()}},
 mode:b=>{const c=cfg();c.theme={...(c.theme||{}),mode:b.dataset.v};applyTheme();save("config")},
 accent:b=>{const c=cfg();c.theme={...(c.theme||{}),accent:b.dataset.v};applyTheme();save("config")},
 csv:()=>exportCSV(),
 hRep:b=>{hrId=b.dataset.id||null;hrBar=null;hrMo=0;if(hrId&&tab!=="habits")tab="habits";render();window.scrollTo(0,0)},
 hrP:b=>{hrP=b.dataset.v;render()},
 hrBar:b=>{hrBar=b.dataset.k;render()},
 hrMo:b=>{hrMo=Math.min(0,hrMo+ +b.dataset.n);render()},
 delNote:b=>form({title:"Delete this page?",okLabel:"Delete",fields:[],ok:()=>{const L=D("notes",{pages:[]}).pages,p=byId(L,b.dataset.id);rm(L,b.dataset.id);noteSel=null;save("notes");p&&phPurge(p.ph)}}),
};

const addTaskText=v=>A._addK({value:v});

/* ---------- events ---------- */
document.addEventListener("click",e=>{const b=e.target.closest("[data-a]");if(!b)return;e.preventDefault();if(!ready)return;if(b.closest("#drw")&&!["menu","mode","accent"].includes(b.dataset.a))document.getElementById("drw").hidden=true;const a=b.dataset.a;if(a==="shut"&&e.target!==b)return;if(b.closest(".sh")&&a!=="shut")document.getElementById("ovl").innerHTML="";if(a!=="undo"&&undoFn)dropToast();A[a]&&A[a](b)});
document.addEventListener("submit",e=>{const f=e.target.dataset&&e.target.dataset.f;if(f){e.preventDefault();if(!ready)return;if(f==="nt"){const t=e.target.querySelector("input"),v=t.value.trim();if(phBusy)return;if(phStage.length){phSave(v);return}if(!v)return;t.value="";const d=day(sel);d.nt=d.nt||[];d.nt.push({id:uid8(),t:fmtT(mT(nowM())),text:v});save("d-"+sel)}else PL.submits[f]&&PL.submits[f](e.target);return}if(e.target.id==="taskF"){e.preventDefault();if(ready)A.addK()}if(e.target.id==="itemF"){e.preventDefault();if(!ready)return;const G=D("groceries",{lists:[]}),L=G.lists.find(l=>l.id===listSel)||G.lists[0],t=document.getElementById("iTx");if(!L||!t.value.trim())return;L.items.push({id:uid8(),name:t.value.trim(),qty:document.getElementById("iQ").value,got:false});t.value="";document.getElementById("iQ").value="";save("groceries")}});
document.addEventListener("change",e=>{if(e.target.id==="fSel")fSel=e.target.value});
document.addEventListener("input",e=>{if(!ready)return;if(undoFn)dropToast();if(e.target.id==="sq"){findHits(e.target.value);return}if(e.target.dataset.live){(e.target.dataset.live.startsWith("en:")?EN:PL).live(e.target);return}if(e.target.id==="jWin"||e.target.id==="jNote"){const d=day(sel);if(e.target.id==="jWin")d.win=e.target.value;else d.jr=e.target.value;save("d-"+sel,1);return}if(e.target.id==="tTx"){const h=document.getElementById("qa");if(h)h.textContent=qaHint(e.target.value);return}if(e.target.id!=="nT"&&e.target.id!=="nB")return;const NN=D("notes",{pages:[]}),P=NN.pages.find(p=>p.id===noteSel)||NN.pages[0];if(!P)return;if(e.target.id==="nT")P.title=e.target.value;else P.body=e.target.value;P.at=Date.now();save("notes",1)});
document.getElementById("restoreF").addEventListener("change",e=>{const f=e.target.files&&e.target.files[0];if(f)restoreFile(f)});
document.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.matches&&e.target.matches("[role=button][data-a]")){e.preventDefault();e.target.dispatchEvent(new MouseEvent("click",{bubbles:true}))}if((e.metaKey||e.ctrlKey)&&e.key==="k"&&ready){e.preventDefault();A.search()}if(e.key==="Escape"){document.getElementById("drw").hidden=true;document.getElementById("ovl").innerHTML=""}});
let deferred=false;
function busy(){if(bd||PL.busy())return true;const a=document.activeElement;return!!(document.getElementById("ovl").innerHTML||(a&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)))}
function softRender(){if(busy()){deferred=true;return}deferred=false;render()}
document.addEventListener("focusout",()=>setTimeout(()=>{if(deferred&&!busy())softRender()},80));
/* another device changed some documents (Claude web version) */
function remote(ch){if(undoFn)dropToast();for(const[k,v]of ch){if(v===null)delete docs[k];else docs[k]=v}applyTheme();focusView();softRender()}
window.MyDay={softRender,note,remote,docs,cfg,day,peek,hNeed,hVal,save,get ready(){return ready},get today(){return today},get sel(){return sel},add,fmtT,esc,tMin};
function tickClock(){const t=key(new Date());if(t!==today){if(sel===today)sel=t;today=t;queueNotifs()}if(!busy())render()}
setInterval(tickClock,60000);
let wide=innerWidth;addEventListener("resize",()=>{if((innerWidth<700)!==(wide<700)){wide=innerWidth;softRender()}});
N.on("pause",()=>{if(saveT)persist()});
N.on("resume",()=>{tickClock();queueNotifs();focusView()});
N.on("backButton",()=>{const ov=document.getElementById("ovl"),d=document.getElementById("drw");if(ov.innerHTML)ov.innerHTML="";else if(!d.hidden)d.hidden=true;else if(!document.getElementById("focus").hidden){}else if(hrId&&tab==="habits"){hrId=null;render()}else if(tab!=="today"){tab="today";render()}else N.exitApp()});
window.addEventListener("pagehide",()=>{if(saveT)persist()});

/* ---------- start ---------- */
(async()=>{let s=null;try{s=await N.load()}catch(e){}if(N.onRemote)N.onRemote(remote);
 if(!s){try{const old=JSON.parse(localStorage.getItem("mydaytracker-v1")||"null");if(old&&typeof old==="object")s={data:old}}catch(e){}}
 const d=s&&(s.data&&typeof s.data==="object"?s.data:null);if(d)Object.assign(docs,d);
 ready=true;applyTheme();render();focusView();N.hideSplash();
 if(!cfg().onboarded&&!hasData())onboarding();else queueNotifs()})();
})();
