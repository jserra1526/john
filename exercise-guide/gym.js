// Gym tools: set ticks, weight and result log, rest timer.
const Gym=(()=>{
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const get=k=>{try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}},put=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}};
// ---------- the log: {day:{rowKey:{n,id,done:[0/1],kg,res,t}}} ----------
let log=get('hx-log')||{},dirty=new Set(get('hx-dirty')||[]),col=null,ready=false,busy=false,gone=false,timer=0,refresh=[],info=()=>null;
const local=put('hx-try',1),status=el('p','rest');status.setAttribute('role','status');
const say=t=>{if(status.textContent!==t)status.textContent=t};
const tell=()=>{if(gone)say(local?'Saved on this phone only. Sign in to Claude to keep it on your account.':'Your log isn’t being saved. Sign in to Claude, then open this page again.');
 else if(!dirty.size)say(ready?'Log saved to your Claude account.':'Loading your log…');
 else if(busy&&navigator.onLine)say('Saving…');
 else say(local?'Kept on this phone. It will save to your account when you’re back online.':'Not saved yet. Keep this page open until you’re back online.')};
const keep=()=>{put('hx-log',log);put('hx-dirty',[...dirty])};
const later=ms=>{clearTimeout(timer);timer=setTimeout(flush,ms)};
const flush=async()=>{if(!ready||busy||gone||!dirty.size)return tell();const day=[...dirty][0];dirty.delete(day);busy=true;
 const sent=JSON.parse(JSON.stringify(log[day]||{}));dirty.add(day);tell();let wait=0;
 try{await col.doc(day).set({rows:sent});if(JSON.stringify(log[day])===JSON.stringify(sent))dirty.delete(day)}
 catch(e){const c=e&&e.code;if(['invalid_argument','quota_exceeded','revoked','not_granted','capability_disabled','capability_removed'].includes(c))gone=true;else wait=6000+Math.random()*3000}
 busy=false;keep();tell();if(dirty.size&&!gone)later(wait||50)};
const change=(day,key,base,patch)=>{const d=log[day]=log[day]||{};d[key]={done:[],kg:'',res:'',...d[key],...base,...patch,t:Date.now()};dirty.add(day);keep();tell();later(700)};
const merge=snap=>{let moved=false;for(const s of snap.docs){const rows=(s.data()||{}).rows||{},d=log[s.id]=log[s.id]||{};for(const k in rows)if(!d[k]||rows[k].t>d[k].t){d[k]=JSON.parse(JSON.stringify(rows[k]));moved=true}}
 if(!snap.metadata.fromCache){ready=true;const by={};snap.docs.forEach(s=>by[s.id]=(s.data()||{}).rows||{});
  for(const day in log)for(const k in log[day])if(!by[day]||!by[day][k]||by[day][k].t<log[day][k].t)dirty.add(day)}
 keep();if(moved)refresh.forEach(f=>f());tell();if(ready&&dirty.size)later(300)};
(async()=>{try{const c=window.claude;if(!c||!c.use)throw 0;const[db,user]=await Promise.all([c.use('db'),c.use('user')]);const id=db&&user&&await user.id();if(!id)throw 0;
 col=db.collection('data/users/'+id);const slow=setTimeout(()=>{if(!ready&&!gone)say('Can’t reach your saved log yet. You can still tick sets'+(local?'; they’re kept on this phone.':'.'))},10000);
 col.onSnapshot(s=>{if(!s.metadata.fromCache)clearTimeout(slow);merge(s)},()=>{clearTimeout(slow);gone=true;tell()})}catch(e){gone=true;tell()}})();
addEventListener('online',()=>later(200));addEventListener('offline',tell);
// ---------- rest timer ----------
let end=get('hx-rest')||0,ac=null,lock=null,over=0;
const bar=el('div');bar.id='rest';bar.setAttribute('role','region');bar.setAttribute('aria-label','Rest timer');
const clock=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
const face=el('strong'),idle=el('div','row'),run=el('div','row'),live=el('span','sr');live.setAttribute('role','status');
const wake=()=>{try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();if(ac.state!=='running')ac.resume()}catch(e){}};
const beep=()=>{try{[0,.28,.56].forEach((d,i)=>{const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+d;o.frequency.value=i===2?1175:880;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.5,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.24);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+.26)})}catch(e){}try{navigator.vibrate&&navigator.vibrate([200,100,200])}catch(e){}};
const awake=async on=>{try{if(on&&!lock&&navigator.wakeLock){lock=await navigator.wakeLock.request('screen');lock.addEventListener('release',()=>lock=null)}else if(!on&&lock){lock.release();lock=null}}catch(e){}};
const tick=()=>{const left=Math.ceil((end-Date.now())/1000);if(end&&left<=0){const late=Date.now()-end;end=0;put('hx-rest',0);awake(false);if(late<120000){over=Date.now()+15000;beep();live.textContent='Rest over'}}
 const on=!!end,o=!on&&Date.now()<over;idle.hidden=on||o;run.hidden=!(on||o);bar.classList.toggle('over',o);const t=on?clock(left):o?'Rest over. Go!':'';if(face.textContent!==t)face.textContent=t;plus.hidden=!on;stop.textContent=on?'Stop':'OK'};
const start=s=>{wake();end=Date.now()+s*1000;over=0;live.textContent='Rest started, '+clock(s);put('hx-rest',end);awake(true);tick()};
const btn=(t,f,l)=>{const b=el('button','b',t);b.type='button';if(l)b.setAttribute('aria-label',l);b.onclick=f;return b};
const plus=btn('+30 s',()=>{end+=30000;put('hx-rest',end);tick()},'Add 30 seconds'),stop=btn('Stop',()=>{end=0;over=0;put('hx-rest',0);awake(false);tick()});
idle.append(el('span','','Rest'),...[60,90,120,180].map(s=>btn(clock(s),()=>start(s),'Start a '+clock(s)+' rest')));run.append(face,plus,stop);bar.append(idle,run,live);
setInterval(tick,250);document.addEventListener('visibilitychange',()=>{if(!document.hidden){tick();if(end)awake(true)}});
// ---------- reading the plan ----------
const secs=t=>{const m=/(\d+)(?:\s*–\s*\d+)?\s*(s\b|min)/.exec(t||'');return m?m[1]*(m[2]==='s'?1:60):0};
const LOAD=new Set('sled-push sled-pull farmers sandbag-lunge wall-ball trap-deadlift zercher-lunge back-lunge weighted-rlunge split-squat step-up good-morning db-rdl db-deadlift front-squat bench paused-bench weighted-pull-up shoulder-press push-press tricep-ext overhead-tricep reverse-raise power-clean kb-clean-jerk db-snatch db-hang-clean'.split(' '));
const isRest=r=>/^rest$/i.test(r[0])||/rest$/i.test(r[1]),isTick=r=>!isRest(r)&&r[0]!=='Repeat'&&!!(r[1]||r[3].length);
const sets=(r,rounds,h)=>{const[n,d]=r;if(rounds&&!/after round/i.test(n)){const m=/(\d+)–(\d+) rounds/.exec(h);return m?+m[2]:rounds}
 let m=/^(?:\d+–)?(\d+) x /.exec(d)||/^(\d+) (?:sets|rounds)/.exec(d);if(m)return Math.min(20,+m[1]);if(/^\d+, then \d/.test(d))return d.split(/, then |, /).length;return 1};
const wantRes=d=>/max|time|effort|\bkm\b|mile|^[1-9],000 m/i.test(d);
// ---------- one day ----------
const day=(key,date,opts)=>{info=opts.date;refresh=[];const all=[],head=el('div','prog'),b=el('b'),pb=el('progress');pb.setAttribute('aria-label','Session progress');head.append(b,pb,status);
 const count=()=>{const rows=log[key]||{};let a=0,n=0;for(const[k,m]of all){n+=m;a+=((rows[k]||{}).done||[]).slice(0,m).filter(Boolean).length}b.textContent=a+' of '+n+' sets ticked';pb.max=n||1;pb.value=a;head.hidden=!n};refresh.push(count);
 const row=(box,si,ri,sec)=>{const[h,rest,rounds,rows]=sec,r=rows[ri];if(isRest(r)){const s=secs(r[1])||secs(r[0]);if(s)box.append(Object.assign(btn('Start '+clock(s)+' rest',()=>start(s)),{className:'soft'}));return}
  if(!isTick(r))return;const k=si+'_'+ri,n=sets(r,rounds,h),id=r[3].find(i=>LOAD.has(i))||r[3][0]||'',base={n:r[0],id};all.push([k,n]);
  const cur=()=>(log[key]||{})[k]||{},w=el('div','ticks'),bs=[];
  for(let i=0;i<n;i++){const t=el('button','tick',n>1?i+1:'Done');t.type='button';t.setAttribute('aria-label',r[0]+(n>1?', '+(rounds?'round ':'set ')+(i+1):'')+' done');
   t.onclick=()=>{const d=Array.from({length:n},(_,j)=>(cur().done||[])[j]?1:0);d[i]=d[i]?0:1;change(key,k,base,{done:d});paint();count();if(d[i])auto(si,ri,i,sec)};bs.push(t);w.append(t)}
  box.append(w);const f=el('div','log'),ins=[];
  const field=(name,label,o)=>{const l=el('label','',label),x=el('input');Object.assign(x,o,{type:'text',autocomplete:'off'});x.oninput=()=>{if(name==='kg'){const v=x.value.replace(',','.').replace(/[^\d.]/g,'').replace(/(\..*)\./g,'$1');if(v!==x.value)x.value=v}change(key,k,base,{[name]:x.value.trim()})};l.append(x);f.append(l);ins.push([name,x])};
  const kg=r[3].some(i=>LOAD.has(i)),res=wantRes(r[1])||wantRes(r[0]);if(kg)field('kg','Weight, kg',{inputMode:'decimal',maxLength:6});if(res)field('res',/reps/i.test(r[1])?'Reps done':'Result',{maxLength:40,placeholder:/reps/i.test(r[1])?'':'Time or score'});
  const last=el('button','soft');last.type='button';if(kg||res){f.append(last);box.append(f)}
  const prev=()=>{const now=info(key);let best=null;for(const d in log){const at=info(d);if(!at||at>=now||d===key)continue;for(const q in log[d]){const v=log[d][q];if(v.id!==id||!(kg&&v.kg||!kg&&v.res))continue;const s=[+at,v.n===base.n?1:0,+v.kg||0];if(!best||s[0]>best.s[0]||s[0]===best.s[0]&&(s[1]>best.s[1]||s[1]===best.s[1]&&s[2]>best.s[2]))best={s,v,at}}}return best};
  const paint=()=>{const c=cur(),d=c.done||[];bs.forEach((t,i)=>{t.setAttribute('aria-pressed',!!d[i]);t.textContent=d[i]?'✓':n>1?i+1:'Done'});ins.forEach(([m,x])=>{if(document.activeElement!==x&&x.value!==(c[m]||''))x.value=c[m]||''});
   const p=prev();last.hidden=!p;if(p){const v=kg?p.v.kg+' kg':p.v.res;last.textContent='Last time: '+v+', '+p.at.toLocaleDateString('en-AU',{day:'numeric',month:'short'})+(kg?'. Use it':'');last.disabled=!kg;last.onclick=()=>{change(key,k,base,{kg:p.v.kg});paint()}}};
  refresh.push(paint);paint()};
 // which rest follows this tick?
 const auto=(si,ri,i,sec)=>{const[h,rest,rounds,rows]=sec,D=log[key]||{},has=(j,s)=>!!((D[si+'_'+j]||{}).done||[])[s],T=rows.map((r,j)=>j).filter(j=>isTick(rows[j])),full=T.every(j=>Array.from({length:sets(rows[j],rounds,h)},(_,s)=>has(j,s)).every(Boolean));
  let s=0;if(rounds){const nx=rows[ri+1];if(!/emom/i.test(h)&&nx&&isRest(nx)&&i<sets(rows[ri],rounds,h)-1)s=secs(nx[1])}else{const nx=rows[ri+1];if(nx&&isRest(nx))s=secs(nx[1])}
  if(!s&&/^rest/i.test(rest||'')){if(/between/i.test(rest)?!full:full)s=secs(rest)}
  if(s)start(s)};
 return{head,row,done:()=>{count();tell()}}};
return{day,bar,_:{sets,secs,isTick,isRest,wantRes}}})();
