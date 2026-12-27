// "Show me" viewer for the gym card: a full-screen 3D demo that opens over the day list or a running workout.
// The 3D files load quietly in the background once the card is showing, so a demo still opens if the signal drops later.
const Demo_=window.Demo_=(()=>{
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const css=el('style');css.textContent=`
#demo{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;border-radius:0;background:var(--bg);overflow:auto;overscroll-behavior:contain}
#demo:not([open]){display:none}
#demo .dt{position:sticky;top:0;z-index:2;background:#0a0a0a;color:#fff;border-bottom:6px solid #ffe600;padding:max(10px,env(safe-area-inset-top)) 16px 10px;display:flex;gap:12px;align-items:center}
#demo h2{flex:1;font-stretch:62%;font-weight:900;font-size:clamp(28px,8.5vw,42px);line-height:.95;text-transform:uppercase;overflow-wrap:anywhere}
#demo .dt button{min-height:48px;padding:0 18px;border:0;border-radius:4px;background:#ffe600;color:#0a0a0a;font-weight:700}
#demo .dv{position:relative;height:50vh;height:50svh;min-height:280px;background:#c4c8cf}
#demo canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:pan-y;cursor:grab;-webkit-user-select:none;user-select:none}
#demo .dc{position:absolute;left:12px;right:12px;bottom:8px;text-align:center;color:#0a0a0a;font-weight:700;font-size:19px;line-height:1.15;pointer-events:none;text-shadow:0 0 3px #c4c8cf,0 0 3px #c4c8cf,0 0 5px #c4c8cf,0 0 8px #c4c8cf,0 0 8px #c4c8cf}
#demo .dw{position:absolute;inset:0;display:grid;place-content:center;text-align:center;padding:24px;color:#0a0a0a;font-weight:600}
#demo .dr{display:flex;gap:8px;max-width:720px;margin:auto;padding:10px 16px 0}
#demo .dr button{flex:1;min-height:48px;border:1px solid var(--mute);border-radius:4px;background:var(--card);font-weight:600;padding:0 4px}
#demo .dr button[aria-pressed=true]{background:#0a0a0a;color:#ffe600;border-color:light-dark(#0a0a0a,#ffe600)}
#demo .dr .dp{background:#ffe600;color:#0a0a0a;border-color:#ffe600}
#demo .dx{max-width:720px;margin:auto;padding:8px 16px max(28px,env(safe-area-inset-bottom));font-size:17px}
#demo .dx p{font-size:17px;color:var(--ink);margin:10px 0}#demo .dx ol{margin:10px 0;padding-left:1.3em}#demo .dx li{margin:7px 0;padding-left:4px}
#demo .dx .no{padding:14px 16px;background:light-dark(#fff1d6,#33270d)}
.wo.big #woDemo{display:none}`;
document.head.append(css);
const D=el('dialog');D.id='demo';D.setAttribute('aria-labelledby','demoT');
const h=el('h2'),X=el('button','','Close'),top=el('div','dt'),V=el('div','dv'),cv=el('canvas'),cap=el('div','dc'),wait=el('div','dw'),tabs=el('div','dr'),ctl=el('div','dr'),views=el('div','dr'),txt=el('div','dx');
h.id='demoT';h.tabIndex=-1;X.type='button';cv.setAttribute('role','img');wait.setAttribute('role','status');top.append(h,X);V.append(cv,cap,wait);D.append(top,V,tabs,ctl,views,txt);document.body.append(D);
const btn=(t,f,c)=>{const b=el('button',c,t);b.type='button';b.onclick=f;return b};
let cur=null,ph=0,play=true,slow=false,az=1,elv=.2,want=true,raf=0,last=0,shown=null,R=null,scene,cam,sun,lines,W=0,H=0,ready=null,by=null,T,dose='',opener=null;
const bp=btn('Pause',()=>setPlay(!play),'dp'),bs=btn('Slow',()=>{slow=!slow;bs.setAttribute('aria-pressed',slow)});bs.setAttribute('aria-pressed','false');ctl.append(bp,bs);
const setPlay=p=>{play=p;bp.textContent=p?'Pause':'Play'};
const VS=[['Best',null],['Front',0],['Side',90],['Back',180]].map(([t,v])=>{const b=btn(t,()=>view(v));b.v=v;views.append(b);return b});
const mark=v=>VS.forEach(b=>b.setAttribute('aria-pressed',b.v===v));
const view=v=>{az=(v==null?cur.v:v)*Math.PI/180;elv=.2;mark(v);want=true};
const script=s=>new Promise((ok,no)=>{const e=el('script');e.src=s;e.onload=ok;e.onerror=()=>{e.remove();no(Error(s))};document.head.append(e)});
const STAGE=0xc4c8cf;
// each file loads once, whether the background or a tap asks first; a failed one can be asked for again
const FILES=['mocap.js','moves.js','three.min.js','human.js','rig.js'],got={};
const file=f=>got[f]||(got[f]=script(f).then(()=>{if(f==='moves.js'){by=Object.fromEntries(MOVES.map(m=>[m.id,m]));info()}},e=>{delete got[f];throw e}));
const files=async pause=>{for(const f of FILES){if(pause&&!got[f])await pause();await file(f)}};
const load=()=>ready||(ready=(async()=>{await files();T=window.THREE;
 try{R=new T.WebGLRenderer({canvas:cv,antialias:true,powerPreference:'low-power'})}catch(e){throw Error('gl')}
 R.outputEncoding=T.sRGBEncoding;R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;R.setPixelRatio(Math.min(devicePixelRatio||1,2));
 scene=new T.Scene();scene.background=new T.Color(STAGE);scene.fog=new T.Fog(STAGE,9,17);cam=new T.PerspectiveCamera(32,1,.1,60);
 scene.add(new T.HemisphereLight(0xffffff,0x9a9a9a,.72));sun=new T.DirectionalLight(0xfff4e6,.95);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-2.6,right:2.6,top:2.8,bottom:-2.4,near:.5,far:14});sun.shadow.bias=-.0006;sun.shadow.normalBias=.02;scene.add(sun,sun.target);
 const fl=new T.Mesh(new T.PlaneGeometry(60,60),new T.MeshBasicMaterial({color:STAGE}));fl.rotation.x=-Math.PI/2;fl.position.y=-.012;const sh=new T.Mesh(new T.PlaneGeometry(60,60),new T.ShadowMaterial({color:0x101114,opacity:.3}));sh.rotation.x=-Math.PI/2;sh.position.y=-.006;sh.receiveShadow=true;
 lines=new T.Group();scene.add(fl,sh,lines,Rig.fig);await Rig.ready})().catch(e=>{ready=null;throw e}));
const setLines=st=>{while(lines.children.length)lines.children[0].geometry.dispose(),lines.remove(lines.children[0]);const p=[];for(let i=-24;i<=24;i++)p.push(-9,0,i*st,9,0,i*st);const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));const l=new T.LineSegments(g,new T.LineBasicMaterial({color:0xb2b7bf}));l.position.y=-.009;lines.add(l)};
const measure=x=>{if(x.P)return x.P;const P=Rig.points(x);return x.P={P,c:new T.Box3().setFromPoints(P).getCenter(new T.Vector3())}};
const swap=x=>{if(shown===x)return;if(shown)scene.remove(Rig.gear(shown).g);scene.add(Rig.gear(x).g);shown=x;Rig.paint(x);const a=x.adv||0;setLines(a?a/Math.max(1,Math.round(a/.7)):.7)};
const place=(x,p,asp)=>{const{P,c}=measure(x),d=new T.Vector3(Math.sin(az)*Math.cos(elv),Math.sin(elv),Math.cos(az)*Math.cos(elv)),r=new T.Vector3(Math.cos(az),0,-Math.sin(az)),u=new T.Vector3().crossVectors(d,r),tv=Math.tan(cam.fov*Math.PI/360),th=tv*asp;let Z=1.5;
 for(const q of P){const v=q.clone().sub(c),f=v.dot(d);Z=Math.max(Z,f+Math.abs(v.dot(r))*1.06/th+.1/th,f+Math.abs(v.dot(u))*1.1/tv+.1/tv)}
 const t=c.clone();t.z+=(x.adv||0)*p;cam.aspect=asp;cam.position.copy(t).addScaledVector(d,Z);if(cam.position.y<.12)cam.position.y=.12;cam.lookAt(t);cam.updateProjectionMatrix();scene.fog.near=Z+4;scene.fog.far=Z+12;sun.target.position.set(0,.6,t.z);sun.position.set(2.4,5.2,t.z+2.6)};
const draw=()=>{const w=V.clientWidth,k=V.clientHeight;if(!w||!k)return;if(w!==W||k!==H){W=w;H=k;R.setSize(W,H,false)}swap(cur);measure(cur);const s=Rig.set(cur,ph);place(cur,cur.cut&&cur.adv?0:ph,W/H);R.render(scene,cam);if(cap.textContent!==s.t)cap.textContent=s.t};
const loop=t=>{raf=0;if(!D.open)return;raf=requestAnimationFrame(loop);const dt=Math.min(.06,(t-last)/1000||0);last=t;if(V.clientWidth!==W||V.clientHeight!==H)want=true;if(play){ph=(ph+dt*(slow?.4:1)/Rig.build(cur).T)%1;want=true}if(want&&D.scrollTop<V.offsetTop+V.offsetHeight){want=false;draw()}};
let ids=[],k=0;
const info=()=>{if(!by||!ids.length)return;const x=by[ids[k]];if(cur!==x){cur=x;ph=0}h.textContent=x.n;cv.setAttribute('aria-label','Animated 3D figure showing '+x.n);
 tabs.replaceChildren(...(ids.length>1?ids.map((id,i)=>{const b=btn(by[id].n,()=>{k=i;info()});b.setAttribute('aria-pressed',i===k);return b}):[]));tabs.hidden=ids.length<2;
 const ol=el('ol');ol.append(...x.cues.map(c=>el('li','',c)));txt.replaceChildren(...(dose?[Object.assign(el('p'),{innerHTML:''})]:[]),ol,el('p','no','Avoid: '+x.no.charAt(0).toLowerCase()+x.no.slice(1)));if(dose)txt.firstChild.append(el('b','',dose));view(null)};
const start=()=>{wait.hidden=false;wait.textContent='Loading the 3D demo…';
 load().then(()=>{wait.hidden=true;want=true;if(D.open&&!raf){last=performance.now();raf=requestAnimationFrame(loop)}},e=>{wait.textContent='';wait.append(el('p','',e.message==='gl'?'This phone can’t show 3D right now. The written steps still work.':'The demo didn’t load. Check your signal.'));if(e.message!=='gl')wait.append(btn('Try again',start))})};
const open=(list,d)=>{ids=list;k=0;dose=d||'';h.textContent='Loading…';txt.replaceChildren();tabs.hidden=true;cap.textContent='';slow=false;bs.setAttribute('aria-pressed','false');setPlay(!matchMedia('(prefers-reduced-motion:reduce)').matches);if(by)info();opener=document.activeElement;D.showModal();D.scrollTop=0;h.focus({preventScroll:true});start()};
X.onclick=()=>D.close();D.addEventListener('close',()=>{cancelAnimationFrame(raf);raf=0;if(opener&&opener.isConnected)opener.focus({preventScroll:true})});
let grab=null;cv.addEventListener('pointerdown',e=>{if(grab&&grab.id!==e.pointerId)return;grab={id:e.pointerId,x:e.clientX,y:e.clientY};try{cv.setPointerCapture(e.pointerId)}catch(_){}});
cv.addEventListener('pointermove',e=>{if(!grab||grab.id!==e.pointerId)return;az-=(e.clientX-grab.x)*.011;if(e.pointerType==='mouse')elv=Math.max(-.05,Math.min(1.35,elv+(e.clientY-grab.y)*.008));grab.x=e.clientX;grab.y=e.clientY;mark('');want=true});
for(const n of['pointerup','pointercancel'])cv.addEventListener(n,e=>{if(grab&&grab.id===e.pointerId)grab=null});
// ---------- buttons in the card ----------
const plain=s=>String(s||'').replace(/<[^>]+>/g,'').trim(),esc=s=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const find=(n,i,j,r)=>{const m=typeof DEMOS!=='undefined'&&DEMOS[n+'.'+i+'.'+j];return m&&m[0]===plain(r[0])?m[1]:[]};
const tag=(a,d,name)=>a.length?`<button type="button" class="rp" data-demo="${a.join()}" data-dose="${esc(plain(d))}" aria-label="Show me: ${esc(plain(name))}">Show me</button>`:'';
document.addEventListener('click',e=>{const b=e.target.closest('[data-demo]');if(b)open(b.dataset.demo.split(','),b.dataset.dose)});
// ---------- load ahead ----------
const idle=()=>new Promise(ok=>window.requestIdleCallback?requestIdleCallback(ok,{timeout:3000}):setTimeout(ok,250));
let ahead='',tries=0;
const early=()=>{if(ahead||navigator.onLine===false||document.hidden)return;ahead='on';files(idle).then(()=>{ahead='done'},()=>{ahead='';if(tries<4)setTimeout(early,4000*3**tries++)})};
const begin=()=>setTimeout(early,1200);document.readyState==='complete'?begin():addEventListener('load',begin);
addEventListener('online',()=>{tries=0;early()});document.addEventListener('visibilitychange',early);
return{open,button:(n,i,j,r)=>tag(find(n,i,j,r),r[1],r[0]),
 // for a guided-workout step: its own row, or every exercise in a timed block
 step:(n,items,s)=>{if(!s||s.ii==null||!items[s.ii])return'';const rows=items[s.ii].rows;if(s.isRest)return'';const j=rows.findIndex(r=>plain(r[0])===plain(s.name));if(j>=0)return tag(find(n,s.ii,j,rows[j]),rows[j][1],s.name);return tag([...new Set(rows.flatMap((r,q)=>find(n,s.ii,q,r)))],s.dose,s.name)},
 _:()=>({cur:cur&&cur.id,ph,W,H,ahead})}})();
