/* My Day: daily planner and habit tracker. All data lives on the device.
   Data model (kept compatible with the original web tracker so its backups import as-is):
   docs.config, docs["d-YYYY-MM-DD"], docs.notes, docs.reminders, docs.groceries, docs["meals-<monday>"]. */
(()=>{
const N=window.Native||{isNative:false,platform:"web",load:async()=>null,save:async()=>{},haptic(){},on(){},notifPerm:async()=>false,setNotifs:async()=>{},hideSplash(){},exitApp(){},keepBeforeRestore:async()=>{},readBeforeRestore:async()=>null,shareBackup:async()=>false};
if(N.canRemind===undefined)N.canRemind=N.isNative;
const EXT=window.MyDayExt||{};/* optional add-ons (the Claude web version adds Google Calendar and Drive) */
const APP="My Day Tracker",SCHEMA=1;
const TABS0=[["today","Today"],["habits","Habits"],["notes","Notes"]],INS=["insights","Insights"];
function tabsNow(){const t=TABS0.slice(0,2);const ks=Object.keys(docs);
 if(ks.some(k=>k.startsWith("d-")&&(docs[k].wo||[]).length))t.push(["fitness","Fitness"]);
 if(ks.some(k=>k.startsWith("meals-")&&(docs[k].d||[]).some(a=>a&&a.length))||(docs.groceries&&(docs.groceries.lists||[]).length))t.push(["meals","Meals"]);
 t.push(INS,TABS0[2]);if(docs.ainews&&(docs.ainews.items||[]).length)t.push(["news","News"]);return t}
const COLS=["var(--c3)","var(--c4)","var(--c1)","var(--c2)"];
const GOALS=["Every day","6× a week","5× a week","4× a week","3× a week","2× a week","1× a week"];const goalN=l=>l==="Every day"?7:parseInt(l)||7;const goalL=n=>!n||n>=7?"Every day":n+"× a week";
const habFrom=(x,v)=>{x.name=v.name;x.per=goalN(v.per);const ev=Math.max(0,Math.min(12,parseInt(v.every)||0));let n=Math.max(1,Math.min(24,parseInt(v.count)||1));if(ev){x.every=ev;n=Math.max(1,Math.floor(14/ev))}else delete x.every;x.count=n;return x};
const MOODS=["Rough","Low","Okay","Good","Great"],MEMO=["😣","😕","😐","🙂","😄"];
const ACCENTS={Periwinkle:"#7d8cff",Sage:"#4fae86",Coral:"#f27a5e",Rose:"#e26a9a",Ocean:"#3a9ad9",Plum:"#9a6ad9"};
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

/* ---------- saving: everything goes to a file on the device ---------- */
let ready=false,saveT=0,msg="";
const store=()=>({app:APP,schema:SCHEMA,savedAt:new Date().toISOString(),data:docs});
function persist(){clearTimeout(saveT);saveT=0;return N.save(store(),today).catch(()=>note("Couldn't save just now. Try again, and keep the app open for a moment."))}
function save(id,noRender){if(!ready)return;clearTimeout(saveT);saveT=setTimeout(persist,300);queueNotifs();if(!noRender)render()}
const note=m=>{msg=m;render()};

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
const SCENES=[
 {n:"hills",m:["#ffc9a8","#f7a8b8"],d:["#bfe0ff","#f0e9ff"],e:["#ffb38a","#c7a6ff"],g:["#b9e3cf","#93cdb4"]},
 {n:"mountains",m:["#ffd6b8","#e8b8d8"],d:["#a9d4ff","#e6f2ff"],e:["#ff9f7a","#8f7bd6"],g:["#9fb4d9","#6f86b8"]},
 {n:"ocean",m:["#ffd2b0","#ffe9d6"],d:["#9fe0f0","#eafaff"],e:["#ff9a8b","#ffc9a0"],g:["#5ab6d6","#2f8fb8"]},
 {n:"dunes",m:["#ffd9a8","#ffeccc"],d:["#ffe3b0","#fff6e6"],e:["#ff8f6b","#ffc48a"],g:["#f0c08a","#d99a62"]},
 {n:"forest",m:["#ffd6c0","#f2e6d0"],d:["#c9ecd9","#f4fbf6"],e:["#ffb08a","#b79ad9"],g:["#7fbf9a","#4f9a74"]},
 {n:"lake",m:["#f9c6d0","#fbe3e8"],d:["#cfe3ff","#f7f3ff"],e:["#f7a6b5","#a99cf0"],g:["#b7a6e0","#8f7fcf"]},
 {n:"meadow",m:["#ffe0b5","#fff2dc"],d:["#d6efff","#fbfff0"],e:["#ffb47a","#f59ab0"],g:["#c8e69a","#9ccc6a"]}];
function scenePaths(n,g1,g2){
 if(n==="mountains")return`<path d="M0 78 L14 52 L24 64 L38 40 L52 62 L64 48 L80 66 L90 54 L100 62 V100 H0Z" fill="${g1}"/><path d="M38 40 L33 49 L38 46 L43 50Z M64 48 L60 55 L64 53 L68 56Z" fill="#fff" opacity=".7"/><path d="M0 88 C25 80 45 84 65 88 S90 82 100 85 V100 H0Z" fill="${g2}"/>`;
 if(n==="ocean")return`<path d="M0 72 H100 V100 H0Z" fill="${g1}"/><path d="M0 80 C8 78 12 82 20 80 S32 78 40 80 S52 82 60 80 S72 78 80 80 S92 82 100 80 V100 H0Z" fill="${g2}" opacity=".85"/><path d="M0 90 C10 87 15 92 25 89 S40 87 50 90 S65 92 75 89 S90 87 100 90 V100 H0Z" fill="${g2}"/>`;
 if(n==="dunes")return`<path d="M0 76 C20 66 35 70 50 78 C62 70 80 64 100 72 V100 H0Z" fill="${g1}"/><path d="M0 90 C18 80 40 82 60 90 C75 84 90 82 100 86 V100 H0Z" fill="${g2}"/>`;
 if(n==="forest"){let t="";for(let i=0;i<14;i++){const x=i*7.6+2,h=12+(i*5)%9;t+=`<path d="M${x} ${82-h} L${x-3.6} 84 H${x+3.6}Z" fill="${g2}"/>`}return`<path d="M0 76 C20 70 40 72 60 76 S90 70 100 73 V100 H0Z" fill="${g1}"/>${t}<path d="M0 88 C30 84 60 86 100 88 V100 H0Z" fill="${g2}"/>`}
 if(n==="lake")return`<path d="M0 70 C15 60 30 62 45 68 S80 58 100 64 V74 H0Z" fill="${g1}"/><path d="M0 74 H100 V100 H0Z" fill="${g2}" opacity=".55"/><path d="M8 80 H30 M45 85 H70 M20 91 H48 M74 89 H94" stroke="#fff" stroke-width=".6" opacity=".5"/>`;
 if(n==="meadow"){let f="";for(let i=0;i<26;i++)f+=`<circle cx="${(i*41)%100}" cy="${84+(i*7)%13}" r=".7" fill="${["#fff","#ffd166","#ff9aa2"][i%3]}"/>`;return`<path d="M0 74 C25 66 50 70 75 74 S95 70 100 72 V100 H0Z" fill="${g1}"/><path d="M0 84 C30 78 60 80 100 84 V100 H0Z" fill="${g2}"/>${f}`}
 return`<path d="M0 74 C18 62 30 66 46 72 S78 60 100 66 V100 H0Z" fill="${g1}" opacity=".9"/><path d="M0 86 C22 76 40 80 58 86 S86 78 100 82 V100 H0Z" fill="${g2}"/>`}
function skyPal(h,S){const night=h<5||h>=21,per=h<8?"m":h<17?"d":"e";
 if(night)return{a:"#1b1d3a",b:"#3b3566",g1:`color-mix(in srgb,${S.g[0]} 30%,#22224a)`,g2:`color-mix(in srgb,${S.g[1]} 25%,#1b1b3c)`,sun:"#f4f1ff",ink:"#f4f1ff",night:1};
 const sk=S[per];return{a:sk[0],b:sk[1],g1:S.g[0],g2:S.g[1],sun:per==="d"?"#ffe08a":"#fff0c8",ink:"#2b2233"}}
function hero(){const pr=prog(sel),hr=new Date().getHours(),S=SCENES[doy(sel)%SCENES.length],P=skyPal(hr,S),c=cfg(),f=pr.b?pr.a/pr.b:0,wdn=dname(sel,{weekday:"long"});
 const name=c.name||"",dy=doy(sel);
 const aff=sel===today?AFFIRM[dy%AFFIRM.length].replace("{d}",wdn):sel<today?"Looking back at "+wdn+".":"Planning ahead for "+wdn+".";
 const sx=12+76*Math.min(1,Math.max(0,(hr-5)/16)),sy=70-54*f,q=QUOTES[(dy+pk(sel).getFullYear())%QUOTES.length];
 const stars=P.night?Array.from({length:22},(_,i)=>`<circle cx="${(i*37)%100}" cy="${(i*23)%55}" r="${i%3?.25:.4}" fill="#fff" opacity="${.4+(i%4)/6}"/>`).join(""):"";
 return`<div class="sky" style="--sk:${P.ink}"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.a}"/><stop offset="1" stop-color="${P.b}"/></linearGradient></defs>
 <rect width="100" height="100" fill="url(#sg)"/>${stars}</svg><div class="orb${P.night?" moon":""}${f>=1?" full":""}" style="left:${sx}%;top:${sy}%;--sun:${P.sun}"></div><svg class="hills" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${scenePaths(S.n,P.g1,P.g2)}</svg>
 <div class="skytxt"><button class="hi" data-a="name" aria-label="Change your name">${esc(dname(sel,{weekday:"long",month:"long",day:"numeric"}))}</button><h1>${name?"Hi, "+esc(name):"Hi there"}</h1><p class="aff">${esc(aff)}</p><p class="qt">“${esc(q)}”</p>${pr.b&&f>=1?`<span class="yay">Day complete. Well done.</span>`:""}</div>
 <div class="skypct">${pr.b?`<b>${pr.pct}%</b><span>${pr.a} of ${pr.b} done</span>`:`<span>Nothing planned yet</span>`}</div></div>`}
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
 for(let i=0;i<14&&list.length<60;i++){const k=add(today,i);for(const t of [...(peek(k).tasks||[]),...rTasks(k)]){if(t.done||!t.time||!remOn(t))continue;const at=pk(k);const m=tMin(t.time);at.setHours(m/60|0,m%60,0,0);if(at.getTime()<=now)continue;list.push({key:(t.rec?"r:":"t:")+k+":"+t.id,id:hash((t.rec?"r:":"t:")+k+":"+t.id),title:t.text,body:"To do at "+fmtT(t.time),at})}}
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
 return h?`<div class="grid" style="margin-top:16px">${h}</div>`:""}
function habRow(x,d){const v=hVal(x,d),need=hNeed(x),ok=v>=need,sk=!ok&&hSkip(x,sel);
 if(sk)return`<div class="row sk"><button class="ck sk" data-a="unskip" data-id="${esc(x.id)}" aria-label="Undo rest day">–</button><span class="tx">${esc(x.name)}<small>${paused(sel)?"Paused":"Rest day"} · streak safe</small></span>${dots("edH",`data-id="${esc(x.id)}"`)}</div>`;
 return`<div class="row${ok?" done":""}"><button class="ck${ok?" on":""}" data-a="tH" data-id="${esc(x.id)}" aria-label="${need>1?"Add one":"Tick"}">${ok?"✓":need>1?v:""}</button><span class="tx">${esc(x.name)}${need>1?`<span class="cnt">${Array.from({length:need},(_,i)=>`<i class="${i<v?"on":""}"></i>`).join("")}</span>`:""}<small>${need>1?v+" of "+need+" today"+(x.every?" · every "+x.every+" h"+(()=>{if(sel!==today)return"";const nw=new Date(),due=Math.min(need,Math.max(0,Math.floor((nw.getHours()+nw.getMinutes()/60-7)/x.every)));return v<due?" · "+(due-v)+" behind":v<need?" · on track":""})():""):""}${(()=>{const st=hStats(x);return st.cur?(need>1?" · ":"")+st.cur+"-"+st.unit+" streak 🔥":st.n<7?st.wkc+"/"+st.n+" this week":need>1?"":"Start a streak today"})()}${x.rem?" · 🔔 "+esc(fmtT(x.rem)):""}</small></span>${need>1&&v>0?`<button class="dots" data-a="hMinus" data-id="${esc(x.id)}" aria-label="Undo one">−</button>`:""}${dots("edH",`data-id="${esc(x.id)}"`)}</div>`}
function vToday(){const c=cfg(),d=peek(sel);
 const items=[...c.routine.filter(x=>onDay(x,sel)).map(x=>({...x,rt:1})),...(d.extra||[])].sort((a,b)=>(a.time||"99").localeCompare(b.time||"99"));
 const sd=items.filter(x=>d.sched[x.id]).length,nn=nowNext(items,d);
 let h=paused(sel)?`<div class="msg">Habits are paused${c.pause.until?" until "+esc(dname(c.pause.until,{weekday:"short",month:"short",day:"numeric"})):""}. Streaks are safe. <button class="chip" data-a="resume" style="min-height:30px;padding:2px 10px;margin-left:6px">Resume now</button></div>`:"";
 h+=newsBrief();h+=`<div class="grid"><div class="card"><h3>Schedule <span class="n">${sd}/${items.length}</span><button class="plus" data-a="addR" aria-label="Add to schedule">+</button></h3>`;
 h+=items.length?items.map(x=>{const isNow=nn.now&&nn.now.id===x.id;return`<div class="row${d.sched[x.id]?" done":""}${isNow?" nowrow":""}"><button class="ck${d.sched[x.id]?" on":""}" data-a="tS" data-id="${esc(x.id)}" aria-label="Tick">${d.sched[x.id]?"✓":""}</button><span class="tm">${esc(fmtT(x.time))}</span><span class="tx">${isNow?`<span class="nowl"><span class="now">Now · ${mins(nn.now.left)} left</span><button class="fchip" data-a="focus" data-t="s" data-id="${esc(x.id)}">${ICON.timer} Focus</button></span>`:nn.next&&nn.next.id===x.id?`<span class="now nx">Next · in ${mins(nn.next.in)}</span>`:""}${esc(x.text)}${x.note?`<small>${esc(x.note)}</small>`:""}</span>${dots("edR",`data-id="${esc(x.id)}"`)}</div>`}).join(""):`<p class="empty">Nothing scheduled. Add with +.</p>`;
 if(EXT.schedExtra)h+=EXT.schedExtra(items,sel);
 const tk=[...(d.tasks||[]),...rTasks(sel)].sort((a,b)=>(a.time||"99").localeCompare(b.time||"99")),co=carried();
 h+=`</div><div class="card"><h3>To do <span class="n">${tk.filter(t=>t.done).length}/${tk.length}</span></h3><form class="add" id="taskF" style="margin:10px 0 0"><input type="text" id="tTx" placeholder="Add a task" aria-label="Task" autocomplete="off" enterkeyhint="done"><button class="go">Add</button></form><div class="hint" id="qa" style="margin:6px 0 4px">${esc(qaHint(""))}</div>${tk.map(t=>taskRow(sel,t)).join("")}`;
 if(co.length)h+=`<div class="lbl">From earlier days<span><button class="chip" data-a="moveAll" style="min-height:32px;padding:4px 10px">Move all here</button></span></div>${co.map(([k,t])=>`<div class="row"><span class="tx">${esc(t.text)}<small>${esc(dname(k,{weekday:"short",month:"short",day:"numeric"}))}</small></span><button class="chip" data-a="moveK" data-k="${k}" data-id="${esc(t.id)}">Move here</button></div>`).join("")}`;
 else if(!tk.length)h+=`<p class="empty">Nothing to do yet.</p>`;
 const hb=c.habits.filter(x=>!hSkip(x,sel));
 h+=`</div><div class="card"><h3>Habits <span class="n">${hb.filter(x=>hVal(x,d)>=hNeed(x)).length}/${hb.length}</span><button class="plus" data-a="addH" aria-label="Add habit">+</button></h3>${c.habits.map(x=>habRow(x,d)).join("")||`<p class="empty">Daily habits you want to keep, like reading or sleep on time.</p>`}</div></div>
 ${reflect(d)}${extraCards(c,d)}${backupNudge()}`;
 return h}
/* end-of-day check-in: mood (same strings as the old tracker), one win, a private note */
function reflect(d){const mi=MOODS.indexOf(d.mood);const late=sel<today||new Date().getHours()>=17;
 return`<div class="card refl" style="margin-top:16px"><h3>${sel===today?(late?"How was today?":"How's today going?"):sel<today?"How was "+esc(dname(sel,{weekday:"long"}))+"?":"Plan ahead"}</h3>${sel>today?`<p class="empty">Check in on the day itself.</p>`:`<div class="moods" role="group" aria-label="Mood">${MOODS.map((m,i)=>`<button class="mood${i===mi?" on":""}" data-a="mood" data-i="${i}" aria-pressed="${i===mi}"><span>${MEMO[i]}</span><small>${m}</small></button>`).join("")}</div>
 <div class="rflds"><input type="text" id="jWin" placeholder="One win today, big or small" value="${esc(d.win||"")}" aria-label="One win today" autocomplete="off"><textarea id="jNote" placeholder="Anything on your mind? Only you can see this." aria-label="Journal">${esc(d.jr||"")}</textarea></div>`}</div>`}
function backupNudge(){const c=cfg();if(!hasData())return"";const last=c.lastBackupAt?Math.floor((Date.now()-Date.parse(c.lastBackupAt))/864e5):null;if(last!==null&&last<30)return"";if(c.nudgeOff===today)return"";
 return`<div class="card" style="margin-top:16px"><h3>Keep a backup</h3><p style="margin:8px 0 0;color:var(--mute);font-size:14px">${last===null?"You haven't saved a backup yet.":"Your last backup was "+last+" days ago."} Save one to iCloud Drive or Google Drive so you never lose your days.</p><div class="add"><button class="go" data-a="bk">Back up now</button><button class="chip" data-a="nudgeOff">Later</button></div></div>`}
const ICON={chart:`<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>`,timer:`<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 1.5M9.5 2.5h5"/></svg>`,rep:`<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/></svg>`};
function taskRow(k,t,extra=""){const on=remOn(t),r=t.rec,ta=r?"tR":"tK",ea=r?"edRT":"edK",ba=r?"remR":"rem";
 const sub=[t.time?esc(fmtT(t.time)):"",r?`<span class="rep">${ICON.rep} ${esc(repLabel(t))}</span>`:""].filter(Boolean).join(" · ")+extra;
 return`<div class="row${t.done?" done":""}"><button class="ck${t.done?" on":""}" data-a="${ta}" data-k="${k}" data-id="${esc(t.id)}" aria-label="Tick">${t.done?"✓":""}</button>${t.pri&&t.pri!=="none"?`<i class="pr" style="background:${PRI[t.pri]}"></i>`:""}<span class="tx">${esc(t.text)}${sub?`<small>${sub}</small>`:""}</span>${t.time?`<button class="bell${on?" on":""}" data-a="${ba}" data-k="${k}" data-id="${esc(t.id)}" aria-label="${on?"Remove reminder":"Remind me"}"><svg viewBox="0 0 24 24" width="16" height="16" fill="${on?"currentColor":"none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 20a1.94 1.94 0 0 0 3.4 0"/></svg></button>`:""}${dots(ea,`data-k="${k}" data-id="${esc(t.id)}"`)}</div>`}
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
function vMeals(){const m=mon(sel),M=D("meals-"+m,{d:[[],[],[],[],[],[],[]]});
 let h=`<div class="card" style="margin-bottom:16px"><h3>Meals this week <span class="n">${esc(dname(m,{month:"short",day:"numeric"}))} – ${esc(dname(add(m,6),{month:"short",day:"numeric"}))}</span><button class="chip" data-a="copyMeals">Copy last week</button></h3><div class="meals" style="margin-top:12px">`;
 for(let i=0;i<7;i++){const k=add(m,i);h+=`<div class="mcol"><b>${esc(dname(k,{weekday:"short"}))}</b> <span style="color:var(--mute)">${pk(k).getDate()}</span>${(M.d[i]||[]).map(x=>`<button class="meal" data-a="edMeal" data-i="${i}" data-id="${esc(x.id)}"><small>${esc(x.slot)}</small>${esc(x.text)}</button>`).join("")}<button class="meal" style="background:none;text-align:center;color:var(--mute)" data-a="addMeal" data-i="${i}">+ Meal</button></div>`}
 const G=D("groceries",{lists:[]}),L=G.lists.find(l=>l.id===listSel)||G.lists[0];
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
function vNotes(){const NN=D("notes",{pages:[]}),P=NN.pages.find(p=>p.id===noteSel)||NN.pages[0];
 return`<div style="height:16px"></div><div class="g2 g12"><div class="card"><h3>Pages<button class="plus" data-a="newNote" aria-label="New page">+</button></h3>${NN.pages.slice().sort((a,b)=>(b.at||0)-(a.at||0)).map(p=>`<button class="list${P&&p.id===P.id?" on":""}" data-a="selNote" data-id="${esc(p.id)}"><b>${esc(p.title||"Untitled")}</b><small style="display:block;opacity:.7">${esc((p.body||"").slice(0,60))}</small></button>`).join("")||`<p class="empty">Ideas, journal, lists. Start a page with +.</p>`}</div>
 <div class="card">${P?`<input class="ttl" id="nT" value="${esc(P.title)}" placeholder="Untitled" aria-label="Title"><textarea class="note" id="nB" placeholder="Start writing" aria-label="Note">${esc(P.body)}</textarea><div style="display:flex;margin-top:8px"><span class="hint" style="margin:8px 0">Saves as you type</span><button class="del" style="margin-left:auto" data-a="delNote" data-id="${esc(P.id)}">Delete page</button></div>`:`<p class="empty">No page open.</p>`}</div></div>`}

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
 <div class="card"><h3>Mood</h3>${mv.length?`<p class="cap">Mostly <b>${MEMO[Math.round(mAvg)]} ${MOODS[Math.round(mAvg)].toLowerCase()}</b> across ${mv.length} check-in${mv.length>1?"s":""}</p><div class="mstrip${insP==="month"?" m":""}">${rows.map(r=>`<span title="${esc(dname(r.k,{weekday:"short",month:"short",day:"numeric"}))}">${r.mood>=0?MEMO[r.mood]:`<i></i>`}</span>`).join("")}</div>`:`<p class="empty">Check in at the bottom of Today to see your mood here.</p>`}</div>
 <div class="card span2"><h3>Habits</h3>${hs.length?hs.map(x=>`<div class="hrate" data-a="hRep" data-id="${esc(x.h.id)}" role="button" tabindex="0"><span class="tx">${esc(x.h.name)}<small>${x.done} day${x.done===1?"":"s"}${x.st.cur?" · "+x.st.cur+"-"+x.st.unit+" streak":""}</small></span><span class="hbar"><i style="width:${x.rate}%"></i></span><b>${x.rate}%</b></div>`).join(""):`<p class="empty">No habits yet.</p>`}</div>
 <div class="card"><h3>Wins</h3>${wins.length?wins.map(r=>`<div class="row"><span class="tx">${esc(r.win)}<small>${esc(dname(r.k,{weekday:"short",month:"short",day:"numeric"}))}</small></span></div>`).join(""):`<p class="empty">Write one win in your daily check-in. They collect here.</p>`}</div></div>`}

/* ---------- focus timer ---------- */
let fTick=0;
function focusView(){const el=document.getElementById("focus"),fr=cfg().focusRun;if(!fr){el.hidden=true;clearInterval(fTick);fTick=0;return}
 el.hidden=false;const now=Date.now(),left=Math.max(0,fr.end-now),tot=fr.end-fr.start,done=left<=0,C=2*Math.PI*44;
 const mm=Math.floor(left/60000),ss=Math.floor(left/1000)%60;
 el.innerHTML=`<div class="fbox"><p class="flabel">${done?"Session complete":"Focusing on"}</p><h2>${esc(fr.label||"Deep work")}</h2>
 <div class="fring"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="none" stroke="currentColor" stroke-opacity=".15" stroke-width="6"/><circle cx="50" cy="50" r="44" fill="none" stroke="var(--c4)" stroke-width="6" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C*(1-left/tot)}" transform="rotate(-90 50 50)"/></svg><b id="fclock">${done?"✓":mm+":"+pad(ss)}</b></div>
 ${done?`<p class="fmsg">${Math.round(tot/60000)} minutes of focus. Nice work.</p><div class="fact">${fr.ref?`<button class="go" data-a="fEnd" data-done="1">Mark it done</button>`:""}<button class="chip" data-a="fEnd">Close</button></div>`
 :`<div class="fact"><button class="chip" data-a="fMore">+5 min</button><button class="chip" data-a="fEnd">End early</button></div><p class="fmsg">${N.isNative?"You'll get a notification when time's up, even if you leave the app.":"Keep this open. You'll see it finish here."}</p>`}</div>`;
 if(!done&&!fTick)fTick=setInterval(()=>{const f=cfg().focusRun;if(!f){clearInterval(fTick);fTick=0;return}const l=f.end-Date.now();if(l<=0){clearInterval(fTick);fTick=0;N.haptic();focusView();return}const c=document.getElementById("fclock");if(c)c.textContent=Math.floor(l/60000)+":"+pad(Math.floor(l/1000)%60);const r=document.querySelector(".fring circle:last-child");if(r)r.setAttribute("stroke-dashoffset",C*(1-l/(f.end-f.start)))},1000)}
function startFocus(label,ref,defMin){form({title:"Start a focus session",text:label?label:"Put your phone down and work on one thing.",okLabel:"Start",fields:[{k:"m",l:"Minutes",t:"select",o:["15","25","45","60","90"],v:String(defMin||25)}],ok:v=>{const m=+v.m||25,now=Date.now();cfg().focusRun={start:now,end:now+m*60000,label:label||"",ref,k:sel};save("config");askNotif();focusView()}})}
function endFocus(markDone){const c=cfg(),fr=c.focusRun;if(!fr)return;const min=Math.max(0,Math.round((Math.min(Date.now(),fr.end)-fr.start)/60000));delete c.focusRun;
 if(min>0){const d=day(fr.k);d.fx=d.fx||[];d.fx.push({min,label:fr.label,at:Date.now()});save("d-"+fr.k,1)}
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
function applyTheme(){const t=cfg().theme||{},r=document.documentElement;if(t.mode&&t.mode!=="auto")r.dataset.theme=t.mode;else delete r.dataset.theme;r.style.setProperty("--c4",ACCENTS[t.accent]||ACCENTS.Periwinkle)}

/* ---------- menu ---------- */
const hasData=()=>Object.keys(docs).some(k=>k!=="config")||cfg().habits.length||cfg().routine.length;
function ago(iso){if(!iso)return"";const d=new Date(iso),days=Math.floor((Date.now()-d)/864e5);return days<=0?"today at "+d.toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"}):days===1?"yesterday":days+" days ago"}
function drawer(){const c=cfg(),pre=localStorage.getItem("mydaytracker-has-pre");
 const store=N.platform==="ios"?"iCloud Drive":N.platform==="android"?"Google Drive":"iCloud Drive or Google Drive";
 return`<div class="ds"><div class="dl">Your name</div><button class="chip" data-a="name">${esc(c.name||"Add your name")} · Change</button></div>
${EXT.drawerTop?EXT.drawerTop():""}<div class="ds"><div class="dl">Backup</div>${EXT.drawerBackup?EXT.drawerBackup():""}<p class="hint"${EXT.drawerBackup?" hidden":""}>Everything you add is saved on this phone only. Save a backup file to ${store} (or anywhere you like) to keep it safe or move it to a new phone.</p><p class="hint">${c.lastBackupAt?"Last backup: "+esc(ago(c.lastBackupAt)):"No backup yet."}</p><div class="btns"><button class="go" data-a="bk">Back up now</button><button class="chip" data-a="restore">Restore from a backup</button>${pre?`<button class="chip" data-a="undoRestore">Undo last restore</button>`:""}</div>
<details class="gd"><summary>How backup works</summary><p>Tap Back up now, then pick <b>Save to Files → iCloud Drive</b>, or <b>Drive</b> for Google Drive. To bring it back, tap Restore and choose that file. Your phone's own iCloud or Google backup also includes this app's data.</p></details></div>
<div class="ds"><div class="dl">Look</div><div class="btns">${["auto","light","dark"].map(m=>`<button class="chip${((c.theme||{}).mode||"auto")===m?" on":""}" data-a="mode" data-v="${m}">${m==="auto"?"Match phone":m[0].toUpperCase()+m.slice(1)}</button>`).join("")}</div><div class="swatches">${Object.entries(ACCENTS).map(([n,col])=>`<button class="sw${((c.theme||{}).accent||"Periwinkle")===n?" on":""}" data-a="accent" data-v="${n}" style="background:${col}" aria-label="${n} accent"></button>`).join("")}</div></div>
<div class="ds"><div class="dl">Habits</div><p class="hint">Going on holiday or feeling unwell? Pause habits and your streaks stay safe. For one day, use ⋯ → Rest day on a habit.</p>${paused(today)?`<button class="chip" data-a="resume">Resume habits</button>`:`<button class="chip" data-a="pause">Pause all habits</button>`}</div>
<div class="ds"><div class="dl">Reminders</div><p class="hint">${EXT.remindText||"Tasks with a time and habits with a reminder time send a notification on this phone."}</p><button class="chip" data-a="autoRem">Remind me for timed tasks: ${c.autoRem===false?"Off":"On"}</button></div>
${EXT.drawerExtra?EXT.drawerExtra():`<div class="ds"><div class="dl">Privacy</div><p class="hint">No account, no ads, no tracking. Nothing leaves your phone unless you save a backup yourself.</p></div>`}
<div class="ds"><div class="dl">Data</div><div class="btns"><button class="chip" data-a="csv">Export to spreadsheet (CSV)</button><button class="chip dz" data-a="wipe">Start fresh (clear all data)</button></div></div>
<p class="hint" style="text-align:center">My Day · version 1.0</p>`}

/* ---------- render ---------- */
let justTick=null,lastPct=null;
function confetti(){const c=document.createElement("div");c.className="conf";const col=["#ff9a7a","#ffd166","#5fbf98","#7d8cff","#f7a8b8"];c.innerHTML=Array.from({length:60},(_,i)=>`<i style="left:${Math.random()*100}%;background:${col[i%5]};animation-delay:${Math.random()*.5}s;animation-duration:${1.2+Math.random()*.9}s"></i>`).join("");document.body.appendChild(c);setTimeout(()=>c.remove(),2600)}
function render(){
 const keep={},fa=document.activeElement,fid=fa&&fa.id;for(const el of document.querySelectorAll("#main input[id],#main textarea[id]"))if(!["nT","nB","jWin","jNote"].includes(el.id))keep[el.id]=el.value;
 document.getElementById("tabs").innerHTML=tabsNow().map(([k,l])=>`<button data-a="tab" data-k="${k}" class="${tab===k?"on":""}">${l}</button>`).join("");
 document.getElementById("drwIn").innerHTML=drawer();
 const H=document.getElementById("hero");H.hidden=tab!=="today";if(tab==="today")H.innerHTML=hero();
 const top=msg?`<div class="msg" role="status">${esc(msg)}</div>`:"";
 const nav=tab==="today"?weekStrip():(tab==="fitness"||tab==="meals")?`<div style="height:30px"></div>`+weekStrip():"";
 const v=({today:vToday,habits:vHabits,notes:vNotes,news:vNews,fitness:vFit,meals:vMeals,insights:vInsights}[tab]||vToday)();
 document.getElementById("main").innerHTML=nav+top+v+`<div style="height:24px"></div>`;
 for(const k in keep){const el=document.getElementById(k);if(el&&!el.value)el.value=keep[k]}
 if(fid&&!["nT","nB","jWin","jNote"].includes(fid)){const el=document.getElementById(fid);el&&el.focus()}
 if(justTick){const s2=`[data-id="${CSS.escape(justTick)}"]`;for(const b of document.querySelectorAll(".ck"+s2+",.hc"+s2)){if(b.classList.contains("on")){b.classList.add("pop");b.closest(".row")?.classList.add("pop")}}const p=prog(sel);if(p.b&&p.pct===100&&lastPct!==null&&lastPct<100){confetti();N.haptic()}justTick=null}
 lastPct=prog(sel).pct}

/* ---------- forms ---------- */
async function wipeAll(){for(const id of Object.keys(docs))delete docs[id];await persist();queueNotifs();render()}
function form(o){const ov=document.getElementById("ovl");
 ov.innerHTML=`<div class="ov"><form class="fm" id="fm"><h3>${esc(o.title)}</h3>${o.text?`<p>${esc(o.text)}</p>`:""}${o.fields.map(f=>f.t==="days"?`<fieldset style="border:0;padding:0;margin:0"><legend style="font-size:13px;color:var(--mute);margin-bottom:4px">${esc(f.l)}</legend><div class="seg">${WD.map((w,i)=>`<label class="chip dchip"><input type="checkbox" name="${f.k}" value="${i}"${(!f.v||!f.v.length||f.v.includes(i))?" checked":""}> ${w}</label>`).join("")}</div></fieldset>`:`<label>${esc(f.l)}${f.t==="select"?`<select name="${f.k}">${f.o.map(x=>`<option${x===f.v?" selected":""}>${esc(x)}</option>`).join("")}</select>`:f.t==="area"?`<textarea name="${f.k}">${esc(f.v)}</textarea>`:`<input name="${f.k}" type="${f.t||"text"}" value="${esc(f.v??"")}"${f.req?" required":""}${f.t==="number"?' inputmode="numeric"':""}>`}</label>`).join("")}
 ${o.extra?`<div class="xbtns">${o.extra.map((x,i)=>`<button type="button" class="chip" data-x="${i}">${x.l}</button>`).join("")}</div>`:""}<div class="act">${o.del?`<button type="button" class="del" id="fDel">${esc(o.delLabel||"Delete")}</button>`:""}${o.noCancel?"":`<button type="button" class="chip" id="fX">${esc(o.cancelLabel||"Cancel")}</button>`}<button class="go">${esc(o.okLabel||"Save")}</button></div></form></div>`;
 const close=()=>{ov.innerHTML="";if(deferred)setTimeout(softRender,60)};
 const fx=document.getElementById("fX");if(fx)fx.onclick=()=>{close();o.cancel&&o.cancel()};
 ov.firstChild.onclick=e=>{if(e.target===ov.firstChild&&!o.noCancel)close()};
 if(o.del)document.getElementById("fDel").onclick=()=>{o.del();close()};
 if(o.extra)ov.querySelectorAll("[data-x]").forEach(b=>b.onclick=()=>{close();o.extra[+b.dataset.x].f()});
 document.getElementById("fm").onsubmit=e=>{e.preventDefault();const fd=new FormData(e.target),v=Object.fromEntries(fd);for(const f of o.fields)if(f.t==="days")v[f.k]=fd.getAll(f.k).map(Number);close();o.ok(v)};
 if(o.fields.length&&!N.isNative){const f=ov.querySelector("input,textarea");f&&f.focus()}}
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

/* ---------- actions ---------- */
const A={
 menu:()=>{const d=document.getElementById("drw");d.hidden=!d.hidden;if(!d.hidden)d.querySelector(".mx").focus()},
 tab:b=>{if(b.dataset.k==="today"&&tab==="today")sel=today;if(b.dataset.k==="habits")hrId=null;tab=b.dataset.k;render();window.scrollTo(0,0)},
 day:b=>{sel=b.dataset.k;render()},
 newsCo:b=>{newsCo=b.dataset.v;render()},
 newsMore:b=>{const id=b.dataset.id;newsOpen.has(id)?newsOpen.delete(id):newsOpen.add(id);render()},
 newsRd:b=>newsMark(b.dataset.id,!newsRead().ids.includes(b.dataset.id)),
 newsSave:b=>{const sv=D("newssaved",{items:[]}),id=b.dataset.id,i=sv.items.findIndex(x=>nid(x)===id);if(i>=0)sv.items.splice(i,1);else{const x=newsFind(id);if(x)sv.items.unshift(clone(x))}save("newssaved")},
 wk:b=>{sel=add(sel,+b.dataset.n);render()},
 bk:()=>doBackup(),
 restore:()=>{const f=document.getElementById("restoreF");f.value="";f.click()},
 undoRestore:()=>undoRestore(),
 nudgeOff:()=>{cfg().nudgeOff=today;save("config")},
 wipe:()=>form({title:"Clear all your data?",okLabel:"Delete everything",text:"This deletes your schedule, tasks, habits and notes from this phone. Back up first if you might want them later.",fields:[{k:"c",l:"Type DELETE to confirm",v:""}],ok:async v=>{if(String(v.c).trim().toUpperCase()!=="DELETE"){note("Nothing was deleted. Type DELETE to confirm.");return}await wipeAll();onboarding()}}),
 name:()=>{const c=cfg();form({title:"What should we call you?",fields:[{k:"n",l:"Your first name",v:c.name||""}],ok:v=>{c.name=String(v.n).trim().slice(0,30);save("config")}})},
 tS:b=>{const d=day(sel),id=b.dataset.id;justTick=id;if(d.sched[id])delete d.sched[id];else{d.sched[id]=1;N.haptic()}save("d-"+sel)},
 addR:()=>form({title:"Add to schedule",fields:[{k:"time",l:"Start",t:"time",v:""},{k:"end",l:"End (optional)",t:"time",v:""},{k:"text",l:"What",v:"",req:1},{k:"note",l:"Note",v:""},{k:"rep",l:"Repeat",t:"select",o:["Weekly on the days below",`Only ${dname(sel,{weekday:"short",month:"short",day:"numeric"})}`],v:"Weekly on the days below"},{k:"days",l:"Days",t:"days",v:null}],
  ok:v=>{const it={id:uid8(),time:v.time,end:v.end,text:v.text,note:v.note};if(v.rep.startsWith("Weekly")){if(!v.days.length){note("Pick at least one day.");return}if(v.days.length<7)it.days=v.days;cfg().routine.push(it);save("config")}else{day(sel).extra.push(it);save("d-"+sel)}}}),
 edR:b=>{const c=cfg(),d=day(sel),id=b.dataset.id,inR=byId(c.routine,id),x=inR||byId(d.extra,id);if(!x)return;const doc=inR?"config":"d-"+sel,arr=inR?c.routine:d.extra;
  form({title:inR?"Edit repeating step":"Edit step (this day)",extra:sel===today&&!d.sched[id]?[{l:ICON.timer+" Focus on this",f:()=>startFocus(x.text,{t:"s",id})}]:null,fields:[{k:"time",l:"Start",t:"time",v:x.time},{k:"end",l:"End (optional)",t:"time",v:x.end||""},{k:"text",l:"What",v:x.text,req:1},{k:"note",l:"Note",v:x.note},...(inR?[{k:"days",l:"Days",t:"days",v:x.days}]:[])],ok:v=>{if(inR){if(!v.days.length){note("Pick at least one day.");return}if(v.days.length<7)x.days=v.days;else delete x.days;delete v.days}Object.assign(x,v);save(doc)},del:()=>{rm(arr,id);save(doc)}})},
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
 addK:()=>{const t=document.getElementById("tTx");if(!t.value.trim()){t.focus();return}const q=parseTask(t.value);const nt={id:uid8(),text:q.text,time:q.time,pri:q.pri,done:false};if(q.time&&cfg().autoRem!==false&&N.canRemind){nt.rem=true;askNotif()}t.value="";
  if(q.rep){const c=cfg();c.rtasks=c.rtasks||[];c.rtasks.push({...nt,done:undefined,...mkRep(q.rep,q.date)});msg="Repeats "+repLabel(mkRep(q.rep,q.date)).toLowerCase()+".";save("config");setTimeout(()=>document.getElementById("tTx")?.focus());return}
  day(q.date).tasks.push(nt);if(q.date!==sel)msg="Added to "+dname(q.date,{weekday:"long",month:"short",day:"numeric"})+".";save("d-"+q.date);setTimeout(()=>document.getElementById("tTx")?.focus())},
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
 delNote:b=>form({title:"Delete this page?",okLabel:"Delete",fields:[],ok:()=>{rm(D("notes",{pages:[]}).pages,b.dataset.id);noteSel=null;save("notes")}}),
};

/* ---------- events ---------- */
document.addEventListener("click",e=>{const b=e.target.closest("[data-a]");if(!b)return;e.preventDefault();if(!ready)return;if(b.closest("#drw")&&!["menu","mode","accent"].includes(b.dataset.a))document.getElementById("drw").hidden=true;if(msg)msg="";A[b.dataset.a]&&A[b.dataset.a](b)});
document.addEventListener("submit",e=>{if(e.target.id==="taskF"){e.preventDefault();if(ready)A.addK()}if(e.target.id==="itemF"){e.preventDefault();if(!ready)return;const G=D("groceries",{lists:[]}),L=G.lists.find(l=>l.id===listSel)||G.lists[0],t=document.getElementById("iTx");if(!L||!t.value.trim())return;L.items.push({id:uid8(),name:t.value.trim(),qty:document.getElementById("iQ").value,got:false});t.value="";document.getElementById("iQ").value="";save("groceries")}});
document.addEventListener("input",e=>{if(!ready)return;if(e.target.id==="jWin"||e.target.id==="jNote"){const d=day(sel);if(e.target.id==="jWin")d.win=e.target.value;else d.jr=e.target.value;save("d-"+sel,1);return}if(e.target.id==="tTx"){const h=document.getElementById("qa");if(h)h.textContent=qaHint(e.target.value);return}if(e.target.id!=="nT"&&e.target.id!=="nB")return;const NN=D("notes",{pages:[]}),P=NN.pages.find(p=>p.id===noteSel)||NN.pages[0];if(!P)return;if(e.target.id==="nT")P.title=e.target.value;else P.body=e.target.value;P.at=Date.now();save("notes",1)});
document.getElementById("restoreF").addEventListener("change",e=>{const f=e.target.files&&e.target.files[0];if(f)restoreFile(f)});
document.addEventListener("keydown",e=>{if(e.key==="Escape"){document.getElementById("drw").hidden=true;document.getElementById("ovl").innerHTML=""}});
let deferred=false;
function busy(){const a=document.activeElement;return!!(document.getElementById("ovl").innerHTML||(a&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)))}
function softRender(){if(busy()){deferred=true;return}deferred=false;render()}
document.addEventListener("focusout",()=>setTimeout(()=>{if(deferred&&!busy())softRender()},80));
/* another device changed some documents (Claude web version) */
function remote(ch){for(const[k,v]of ch){if(v===null)delete docs[k];else docs[k]=v}applyTheme();focusView();softRender()}
window.MyDay={softRender,note,remote,docs,cfg,day,peek,hNeed,hVal,save,get ready(){return ready},get today(){return today},get sel(){return sel},add,fmtT,esc,tMin};
function tickClock(){const t=key(new Date());if(t!==today){if(sel===today)sel=t;today=t;queueNotifs()}const a=document.activeElement;if(!document.getElementById("ovl").innerHTML&&!(a&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)))render()}
setInterval(tickClock,60000);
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
