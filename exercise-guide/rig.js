// The 3D figure, its equipment and the pose engine.
// World: metres, y up, the athlete faces +z, their left side is +x.
const Rig=(()=>{
THREE.ColorManagement.legacyMode=false; // treat hex colours as sRGB
const T=THREE,V=(a=[0,0,0])=>new T.Vector3(a[0],a[1],a[2]),D=Math.PI/180,Y=V([0,1,0]);
const L={thigh:.44,shin:.42,upper:.3,fore:.26,grip:.07};
const C={work:0xff5340,steel:0xc4c8ce,pole:0x8b8f97,rope:0x9a9da3,gear:0x24262a,plate:0xe3c22c,iron:0x303338,edge:0x8f9298,mat:0x45484f,line:0x3a3c42,black:0x1d1f23,lime:0xc3da2e,cord:0xd4d6d8,white:0xd8d6cf,panel:0x9b9ea3,wood:0x6b5a48};
const mat=(c,r=.7,m=0)=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m});
const mats={};for(const k in C)mats[k]=mat(C[k],k==='steel'?.32:k==='gear'||k==='iron'?.5:.75,k==='steel'?.35:0);
const mesh=(g,m,p)=>{const o=new T.Mesh(g,typeof m==='string'?mats[m]:m);o.castShadow=o.receiveShadow=true;if(p)o.position.set(...p);return o};
const ball=(r,m,p,s)=>{const o=mesh(new T.SphereGeometry(r,24,18),m,p);if(s)o.scale.set(...s);return o};
const lathe=(pts,m,sz=1)=>{if(pts[0][1]>pts[pts.length-1][1])pts=[...pts].reverse();const o=mesh(new T.LatheGeometry(pts.map(p=>new T.Vector2(p[0],p[1])),28),m);o.scale.z=sz;return o};
const box=(x,y,z,m,p)=>mesh(new T.BoxGeometry(x,y,z),m,p);
const cyl=(r,h,m,p,ax)=>{const o=mesh(new T.CylinderGeometry(r,r,h,24),m,p);if(ax==='x')o.rotation.z=Math.PI/2;if(ax==='z')o.rotation.x=Math.PI/2;return o};
// a black weight plate with a pale ring on each face, on a bar along x
const disc=(r,w,x)=>[cyl(r,w,'iron',[x,0,0],'x'),...[1,-1].map(s=>{const t=mesh(new T.TorusGeometry(r*.8,.0035,6,40),'edge',[x+s*w/2,0,0]);t.rotation.y=Math.PI/2;t.castShadow=false;return t})];
const canvas=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.anisotropy=4;return t},GRIP=new T.Quaternion().setFromAxisAngle(V([1,0,0]),Math.PI/2);
// a rod re-aimed between two points each frame
const rod=(r,m)=>{const o=mesh(new T.CylinderGeometry(r,r,1,10),m);o.aim=(a,b)=>{const d=b.clone().sub(a),l=d.length()||1e-4;o.position.copy(a).addScaledVector(d,.5);o.scale.y=l;o.quaternion.setFromUnitVectors(Y,d.multiplyScalar(1/l))};return o};

// ---------- figure: a skinned human mesh (human.js) driven by the pose solver ----------
const fig=new T.Group(),H=HUMAN,B={},bones=[],inv=[];
const m4=(q,p)=>new T.Matrix4().compose(p,q,new T.Vector3(1,1,1));
for(const n of H.seg){const b=new T.Bone(),r=H.bind[n].r,q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().set(r[0],r[1],r[2],0,r[3],r[4],r[5],0,r[6],r[7],r[8],0,0,0,0,1));b.rest=q;b.o=V(H.bind[n].o);b.position.copy(b.o);b.quaternion.copy(q);B[n]=b;bones.push(b);fig.add(b);inv.push(m4(q,b.o).invert())}
Object.assign(L,{thigh:H.L.thigh,shin:H.L.shin,upper:H.L.upper,fore:H.L.fore,grip:.085});
const skel=new T.Skeleton(bones,inv);
const raw=(s,A)=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return new A(u.buffer)};
const waits=[],tex=k=>{const im=new Image(),t=new T.Texture(im);t.encoding=T.sRGBEncoding;t.anisotropy=4;waits.push(new Promise(r=>{im.onload=()=>{t.needsUpdate=true;r()};im.onerror=r}));im.src=H.tex[k];return t};
// skin and shorts take a coral tint where a muscle is working
const tint=(o,cut)=>{const mt=new T.MeshStandardMaterial(o);mt.onBeforeCompile=sh=>{sh.vertexShader='attribute float hot;attribute float ao;varying float vHot;varying float vAo;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvHot=hot;vAo=ao;');sh.fragmentShader='varying float vHot;varying float vAo;\n'+sh.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.085,.045),vHot*'+(cut?'.42':'.72')+')*vAo;')};if(cut){const f=mt.onBeforeCompile;mt.onBeforeCompile=sh=>{f(sh);sh.vertexShader='varying float vRest;\n'+sh.vertexShader.replace('vHot=hot;','vHot=hot;vRest=position.y;');sh.fragmentShader='varying float vRest;\n'+sh.fragmentShader.replace('#include <map_fragment>',`if(vRest<${cut[0].toFixed(4)}||vRest>${cut[1].toFixed(4)})discard;\n#include <map_fragment>`)};mt.customProgramCacheKey=()=>'cut'}return mt};
// photo textures become stone: keep their light and dark, drop their colour
const STONE=0xb1aea8,grey=(o,glsl,key)=>{const mt=new T.MeshStandardMaterial(o);mt.onBeforeCompile=sh=>{sh.vertexShader='varying vec3 vR;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvR=position;');sh.fragmentShader='varying vec3 vR;\n'+sh.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\nfloat lum=dot(diffuseColor.rgb,vec3(.3,.6,.1));'+glsl)};mt.customProgramCacheKey=()=>key;return mt};
const look={body:tint({color:STONE,roughness:.62}),shorts:tint({color:0x17181b,roughness:.62,side:T.DoubleSide},H.cut),
 shoes:grey({map:tex('shoes'),roughness:.6},'float sock=smoothstep(.108,.112,vR.y);float heel=(1.-smoothstep(.0,.05,vR.z+(vR.y-.05)*.6))*(1.-smoothstep(.074,.08,vR.y));diffuseColor.rgb=mix(mix(vec3(.012+lum*lum*.85),vec3(.86,.085,.045)*(.5+lum),heel),vec3(.505,.49,.46),sock);','shoe'),
 hair:grey({map:tex('hair'),roughness:.7,alphaTest:.35,side:T.DoubleSide},'diffuseColor.rgb=vec3(.52,.505,.475)*clamp(.35+lum*9.,.3,1.1);','hair'),eyes:new T.MeshStandardMaterial({color:0xa09d98,roughness:.35}),brows:grey({map:tex('brows'),roughness:.8,alphaTest:.3,side:T.DoubleSide},'diffuseColor.rgb=vec3(.3,.29,.27);','brow')};
const skin={};
for(const k in H.mesh){const d=H.mesh[k],g=new T.BufferGeometry(),n=d.n,p=new Float32Array(raw(d.p,Int16Array)).map(v=>v/10000),nm=new Float32Array(raw(d.nm,Int8Array)).map(v=>v/127);
 g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('normal',new T.BufferAttribute(nm,3));if(d.uv)g.setAttribute('uv',new T.BufferAttribute(raw(d.uv,Uint16Array),2,true));if(d.ao)g.setAttribute('ao',new T.BufferAttribute(raw(d.ao,Uint8Array),1,true));g.setAttribute('skinIndex',new T.BufferAttribute(raw(d.j,Uint8Array),4));g.setAttribute('skinWeight',new T.BufferAttribute(raw(d.w,Uint8Array),4,true));g.setIndex(new T.BufferAttribute(raw(d.i,Uint16Array),1));
 if(d.m){g.setAttribute('hot',new T.BufferAttribute(new Uint8Array(n),1,true));g.masks=raw(d.m,Uint8Array)}
 g.p0=p.slice();g.n0=nm.slice();for(const a of['fist','soft'])if(d[a])g[a]={i:raw(d[a].i,Uint16Array),p:raw(d[a].p,Int16Array),n:raw(d[a].nm,Int8Array)};
 const o=new T.SkinnedMesh(g,look[k]);o.bind(skel,new T.Matrix4());o.frustumCulled=false;o.castShadow=k!=='brows'&&k!=='eyes';o.receiveShadow=true;fig.add(o);skin[k]=g}
let handNow='';
const hands=k=>{if(k===handNow)return;handNow=k;const g=skin.body,P=g.attributes.position,N=g.attributes.normal;P.array.set(g.p0);N.array.set(g.n0);const a=g[k];if(a)a.i.forEach((v,j)=>{for(let c=0;c<3;c++){P.array[v*3+c]=a.p[j*3+c]/10000;N.array[v*3+c]=a.n[j*3+c]/127}});P.needsUpdate=N.needsUpdate=true};
const HOLD=/^(bar|trap|db|db1|kb|rig|dip|trx|rope|sled|rower|ski|bike|band|rail)$/;
// ---------- poses ----------
const mir=v=>[-v[0],v[1],v[2]],two=(o,k)=>{if(k in o){const v=o[k];o[k+'l']??=v;o[k+'r']??=Array.isArray(v)?mir(v):v;delete o[k]}};
const base={p:[0,.945,0],r:[0,0,0],s:[0,0,0],n:[0,0,0],f:[.11,.08,0],k:[.12,0,1],h:[.25,.82,.05],e:[.25,0,-1],t:0,a:0,y:8,d:[0,0,0]};
const pose=o=>{o={...o};const b={...base};for(const k of['f','k','h','e','t','a','y','d']){two(o,k);two(b,k)}return{...b,...o}};
const flip=(q,dz)=>{const o={...q};for(const k of['f','k','h','e','t','a','y','d']){const l=q[k+'l'],r=q[k+'r'];o[k+'l']=Array.isArray(r)?mir(r):r;o[k+'r']=Array.isArray(l)?mir(l):l}
 o.p=mir(q.p);for(const k of['r','s','n'])o[k]=[q[k][0],-q[k][1],-q[k][2]];if(q.b)o.b=mir(q.b);return shift(o,dz)};
const shift=(q,dz)=>{if(!dz)return q;const o={...q};for(const k of['p','fl','fr','b',...(q.hs==='c'?[]:['hl','hr'])])if(o[k])o[k]=[o[k][0],o[k][1],o[k][2]+dz];return o};
const cat=(a,b,c,d,t)=>{const f=(p,q,r,s)=>.5*(2*q+(r-p)*t+(2*p-5*q+4*r-s)*t*t+(3*q-p-3*r+s)*t*t*t),o={hs:b.hs};for(const k in b)if(k!=='hs'){const x=b[k];o[k]=Array.isArray(x)?x.map((v,i)=>f(a[k][i],v,c[k][i],d[k][i])):typeof x==='number'?f(a[k],x,c[k],d[k]):x}return o};
const q3=(e)=>new T.Quaternion().setFromEuler(new T.Euler(e[0]*D,e[1]*D,e[2]*D,'YXZ'));
const spine=q=>{const pq=q3(q.r),h=q3(q.s.map(v=>v/2)),p=V(q.p);const wq=pq.clone().multiply(h),w=p.clone().add(V([0,.1,0]).applyQuaternion(pq));const cq=wq.clone().multiply(h),c=w.clone().add(V([0,.16,0]).applyQuaternion(wq));return{p,pq,w,wq,c,cq}};
// A hand or foot travelling past its own shoulder or hip swings round in front of the body, not straight through it.
const arcs=x=>{const n=x.K.length;x.K.forEach((k,i)=>{if(x.cut&&i===n-1)return;k.arc={};for(const c of k.q.hs==='w'?['hl','hr','fl','fr']:['fl','fr']){const leg=c[0]==='f',sd=c[1]==='l'?1:-1,R=leg?.44:.36,D=[],E0=[];
  for(let j=0;j<=20;j++){const q=seg(x,i,j/20),b=spine(q),L=leg?H.L.hip:H.L.sho,m=V([sd*L[0],L[1],L[2]]).applyQuaternion(leg?b.pq:b.cq).add(leg?b.p:b.c),v=V(q[c]).sub(m),fw=V([0,0,1]).applyQuaternion(leg?b.pq:b.cq);D.push(v.length());E0.push([v,fw,V(q[c])])}
  const mn=Math.min(...D),j=D.indexOf(mn);if(mn>=Math.min(R,D[0]-.04,D[20]-.04)||E0[0][2].distanceTo(E0[20][2])<.3)continue;
  const[v,fw]=E0[j];if(leg&&fw.y<-.3)continue;const a=v.dot(fw),need=-a+Math.sqrt(Math.max(0,a*a+R*R-mn*mn)),w=Math.sin(Math.PI*j/20)**2;k.arc[c]=fw.multiplyScalar(Math.min(.4,need/Math.max(.35,w))).toArray()}})};
const build=x=>{if(x.K)return x;x.adv=x.adv||0;let ks=x.keys.map(k=>({d:k[0],q:pose(k[1]),t:k[2]||'',e:k[3]||'s'}));
 const allC=ks.every(k=>k.q.hs==='c');
 for(const k of ks){const q=k.q;if(q.hs==='p')for(const h of['hl','hr'])q[h]=q[h].map((v,i)=>v+q.p[i]);
  if(q.hs==='c'&&!allC){const b=spine(q);for(const h of['hl','hr'])q[h]=V(q[h]).applyQuaternion(b.cq).add(b.c).toArray();for(const h of['el','er'])q[h]=V(q[h]).applyQuaternion(b.cq).toArray()}
  if(q.hs!=='c'||!allC)q.hs='w'}
 if(x.mir!==undefined){ks=ks.concat(ks.map(k=>({...k,q:flip(k.q,x.mir)})));x.adv=2*x.mir}
 x.K=ks;x.T=ks.reduce((s,k)=>s+k.d,0);if(!x.gait)arcs(x);return x};
// Flow through the positions: speed carries across each one, and only drops to zero where the movement really stops or turns.
// (Monotone cubic, so planted hands and feet stay planted and nothing overshoots.)
const slope=(a,b,da,db)=>a*b<=0?0:(2*db+da+db+2*da)/((2*db+da)/a+(db+2*da)/b);
const flow=(a,b,c,d,da,db,dc,u)=>{const f=(w,x,y,z)=>{if(x===y)return x;const m=(y-x)/db,l=slope((x-w)/da,m,da,db)*db,r=slope(m,(z-y)/dc,db,dc)*db,u2=u*u,u3=u2*u;return x+(3*u2-2*u3)*(y-x)+(u3-2*u2+u)*l+(u3-u2)*r},o={hs:b.hs};
 for(const k in b)if(k!=='hs'){const x=b[k],w=a[k]??x,y=c[k]??x,z=d[k]??y;o[k]=Array.isArray(x)?x.map((v,i)=>f(w[i],v,y[i],z[i])):typeof x==='number'?f(w,x,y,z):x}return o};
const seg=(x,i,u)=>{const K=x.K,n=K.length,g=j=>{const w=Math.floor(j/n);return shift(K[j-w*n].q,w*x.adv)},d=j=>K[(j+n)%n].d;
 if(x.gait)return cat(g(i-1),g(i),g(i+1),g(i+2),u);
 const q=flow(x.cut&&!i?g(i):g(i-1),g(i),g(i+1),x.cut&&i===n-2?g(i+1):g(i+2),d(i-1),d(i),d(i+1),u),A=K[i].arc,w=Math.sin(Math.PI*u)**2;for(const c in A)q[c]=q[c].map((v,j)=>v+w*A[c][j]);return q};
const sample=(x,ph)=>{const K=x.K,n=K.length;let t=((ph%1)+1)%1*x.T,i=0;while(i<n-1&&t>=K[i].d){t-=K[i].d;i++}
 return{q:x.cut&&i===n-1?K[i].q:seg(x,i,Math.min(1,t/K[i].d)),t:K[i].t}};
// the head trails the body slightly, and the ribs breathe
const at=(x,ph)=>{const a=sample(x,ph);if(x.rec)return a;const q={...a.q},l=sample(x,ph-(x.cut?0:.06/x.T)).q,c=Math.max(1,Math.round(x.T/3.4)),br=Math.sin(ph*c*2*Math.PI);q.n=l.n;q.s=[q.s[0]-.7*br,q.s[1],q.s[2]];return{q,t:a.t}};
// two-bone IK -> joint and end positions
const ik=(a,t,l1,l2,pole)=>{const d=t.clone().sub(a);let l=d.length();const mx=(l1+l2)*.9985;if(l>mx){d.multiplyScalar(mx/l);l=mx}const mn=Math.abs(l1-l2)+.02;if(l<mn){d.setLength(mn);l=mn}const u=d.clone().multiplyScalar(1/l);
 let n=pole.clone().addScaledVector(u,-pole.dot(u));if(n.lengthSq()<1e-6)n.set(0,0,1).addScaledVector(u,-u.z);n.normalize();const c=(l1*l1+l*l-l2*l2)/(2*l),h=Math.sqrt(Math.max(0,l1*l1-c*c));
 return{j:a.clone().addScaledVector(u,c).addScaledVector(n,h),e:a.clone().add(d),n}};
const orient=(g,a,b,front)=>{const y=a.clone().sub(b).normalize(),z=front.clone().addScaledVector(y,-front.dot(y));if(z.lengthSq()<1e-6)z.set(0,0,1).addScaledVector(y,-y.z);z.normalize();const x=new T.Vector3().crossVectors(y,z);g.position.copy(a);g.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));return z};
const J={},qi=new T.Quaternion(),UP=V([0,1,0]);
const put=(n,p,q)=>{B[n].position.copy(p);B[n].quaternion.copy(q)};
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
// angle of a direction around a limb frame's own length
const about=(q,v)=>{const w=v.clone().applyQuaternion(q.clone().invert());return Math.atan2(w.x,w.z)};
const restTwist={},restArm={};for(const s of['l','r']){const r=B['fa1'+s].rest;restTwist[s]=about(r,V([0,0,1]).applyQuaternion(B['ha'+s].rest));restArm[s]=V([0,-1,0]).applyQuaternion(B['ua1'+s].rest)}
const frame=(y,front)=>{const z=front.clone().addScaledVector(y,-front.dot(y));if(z.lengthSq()<1e-4)z.set(.01,.02,1).addScaledVector(y,-(y.x*.01+y.y*.02+y.z));z.normalize();return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3().crossVectors(y,z),y,z))};
const apply=(q,g,P)=>{const b=spine(q),up=(o,f)=>o.clone().applyQuaternion(f);
 put('pelvis',b.p,b.pq);put('waist',b.w,b.wq);put('chest',b.c,b.cq);
 const nq=q3(q.n),nk=b.c.clone().add(up(V(H.L.neck),b.cq)),kq=b.cq.clone().multiply(qi.clone().identity().slerp(nq,.5)),hp=nk.clone().add(up(V(H.L.head).sub(V(H.L.neck)),kq)),hq=b.cq.clone().multiply(nq);put('neck',nk,kq);put('head',hp,hq);
 J.p=b.p;J.c=b.c;J.cq=b.cq;J.hd=hp.clone().add(up(V([0,.19,0]),hq));
 for(const s of['l','r']){const x=s==='l'?1:-1;
  const hip=b.p.clone().add(up(V([x*H.L.hip[0],H.L.hip[1],H.L.hip[2]]),b.pq)),kp=P?P['k'+s]:V(q['k'+s]),l=ik(hip,V(q['f'+s]),L.thigh,L.shin,kp);
  orient(B['th'+s],hip,l.j,l.n);orient(B['sh'+s],l.j,l.e,l.n);
  const w=q3([q['t'+s],x*q['y'+s],0]),rel=B['sh'+s].quaternion.clone().multiply(q3([q['t'+s],0,0])),F=B['ft'+s];F.position.copy(l.e);F.quaternion.copy(w).slerp(rel,Math.max(0,Math.min(1,q['a'+s])));
  // shoulder blade: the joint rises and glides forward as the arm reaches
  const tg=V(q['h'+s]),pl=V(q['e'+s]);if(q.hs==='c'){tg.applyQuaternion(b.cq).add(b.c);pl.applyQuaternion(b.cq)}if(P)pl.copy(P['e'+s]);
  const s0=V([x*H.L.sho[0],H.L.sho[1],H.L.sho[2]]),aim=tg.clone().sub(b.c.clone().add(up(s0,b.cq))).applyQuaternion(b.cq.clone().invert()),far=smooth(.25,.6,aim.length());aim.normalize();
  const el=smooth(-.1,.95,aim.y)*far;s0.add(V([-x*.028*el,.05*el,.022*smooth(.2,1,aim.z)*far-.012*el]));
  const sh=b.c.clone().add(up(s0,b.cq)),cl=V([x*H.L.cla[0],H.L.cla[1],H.L.cla[2]]),rs=V([x*H.L.sho[0],H.L.sho[1],H.L.sho[2]]).sub(cl).normalize();
  const cq=b.cq.clone().multiply(new T.Quaternion().setFromUnitVectors(rs,s0.clone().sub(cl).normalize()));put('cl'+s,b.c.clone().add(up(cl,b.cq)),cq);
  // arm: solve, find which way the palm faces, then solve again so the object sits in the palm
  const d=V(q['d'+s]),flat=d.length()>.5;if(flat)d.normalize();let a,dir,th,hq2,palm=V(),T0=tg.clone();
  for(let i=0;i<2;i++){T0.copy(tg).addScaledVector(palm,g.hold==='fist'?-.024:0);
   if(flat){a=ik(sh,T0.clone().addScaledVector(d,-L.grip),L.upper,L.fore,pl);dir=d.clone()}else{a=ik(sh,T0,L.upper,L.fore+L.grip,pl);dir=a.e.clone().sub(a.j).normalize();a.e=a.j.clone().addScaledVector(dir,L.fore)}
   th=g.thumb?V([x*g.thumb[0],g.thumb[1],g.thumb[2]]):V([-x*.25,dir.z,-dir.y]);if(q.hs==='c'&&g.thumb)th.applyQuaternion(b.cq);
   hq2=frame(dir.clone().negate(),th);palm=up(V([-x,0,0]),hq2)}
  const fr=a.n.clone().negate();orient(B['ua2'+s],sh,a.j,fr);orient(B['fa1'+s],a.j,a.e,fr);put('ha'+s,a.e,hq2);
  // spread the shoulder's and forearm's twist along the limb, as real joints do
  const ad=a.j.clone().sub(sh).normalize(),loc=ad.clone().applyQuaternion(b.cq.clone().invert()),sw=b.cq.clone().multiply(new T.Quaternion().setFromUnitVectors(restArm[s],loc)).multiply(B['ua1'+s].rest);put('ua1'+s,sh,sw.slerp(B['ua2'+s].quaternion,.5));
  const fq=B['fa1'+s].quaternion;let tw=about(fq,up(V([0,0,1]),hq2))-restTwist[s];tw=Math.atan2(Math.sin(tw),Math.cos(tw));put('fa2'+s,a.j,fq.clone().multiply(new T.Quaternion().setFromAxisAngle(UP,tw*.62)));fq.multiply(new T.Quaternion().setFromAxisAngle(UP,tw*.18));
  J['h'+s]=a.e.clone().addScaledVector(dir,L.grip).addScaledVector(palm,g.hold==='fist'?.024:0);J['q'+s]=hq2;
  J['nk'+s]=l.n;J['uk'+s]=l.e.clone().sub(hip).normalize();J['ne'+s]=a.n;J['ue'+s]=a.e.clone().sub(sh).normalize();J['s'+s]=sh;J['e'+s]=a.j;J['w'+s]=a.e;J['k'+s]=l.j;J['f'+s]=l.e;J['o'+s]=F.position.clone().add(V([0,-.07,.19]).applyQuaternion(F.quaternion))}
 return J};
// Elbows and knees swing round gradually. Without this, a joint can snap to the other side when a limb lines up with its bend direction.
const LIMB=['kl','kr','el','er'];
const joints=x=>{if(x.J)return x.J;const M=Math.max(24,Math.round(x.T*60)),R=[];for(let i=0;i<M;i++){apply(sample(x,i/M*.99999).q,how(x));R.push(Object.fromEntries(LIMB.map(l=>[l,[J['u'+l].clone(),J['n'+l].clone()]])))}
 const W=Math.round(.16*M/x.T),out={M};for(const l of LIMB){const f=[],th=[];let F=R[0][l][1].clone(),u0=R[0][l][0],last=0;
  for(let i=0;i<3*M;i++){const[u,n]=R[i%M][l];F.applyQuaternion(new T.Quaternion().setFromUnitVectors(u0,u)).addScaledVector(u,-F.dot(u)).normalize();u0=u;let a=Math.atan2(new T.Vector3().crossVectors(F,n).dot(u),F.dot(n));a+=2*Math.PI*Math.round((last-a)/(2*Math.PI));last=a;f.push(F.clone());th.push(a)}
  out[l]=[];for(let i=0;i<M;i++){const c=M+i;let s=0,w=0;for(let j=-W;j<=W;j++){if(x.cut&&(i+j<0||i+j>=M))continue;const k=Math.exp(-4.5*(j/W)**2);s+=k*th[c+j];w+=k}out[l].push(f[c].clone().applyAxisAngle(R[i][l][0],s/w))}}
 return x.J=out};
const poles=(x,ph)=>{const P=joints(x),t=((ph%1)+1)%1*P.M,i=Math.floor(t)%P.M,j=x.cut?Math.min(P.M-1,i+1):(i+1)%P.M;return Object.fromEntries(LIMB.map(l=>[l,P[l][i].clone().lerp(P[l][j],t-Math.floor(t))]))};
const GR={pro:[-1,0,0],sup:[1,0,0]};
const how=x=>x.how||(x.how={hold:x.hand||((x.eq||[]).some(e=>HOLD.test(Array.isArray(e)?e[0]:e))?'fist':x.keys.some(k=>k[1].d||k[1].dl)?'open':'soft'),thumb:typeof x.g==='string'?GR[x.g]:x.g});
const paint=x=>{hands(how(x).hold);for(const g of[skin.body,skin.shorts]){const h=g.attributes.hot,n=h.count;h.array.fill(0);for(const k of x.m){const o=H.muscles.indexOf(k)*n;for(let i=0;i<n;i++)if(g.masks[o+i]>h.array[i])h.array[i]=g.masks[o+i]}h.needsUpdate=true}};

// ---------- equipment: each returns {o:[objects], u:update(J,q,phase), x:[points to keep in frame]} ----------
const mid=(a,b)=>a.clone().add(b).multiplyScalar(.5);
const grp=(...o)=>{const g=new T.Group();o.forEach(x=>g.add(x));return g};
const barbell=(pr=.225,len=2)=>{const g=grp(cyl(.014,len,'steel',null,'x'));for(const x of[1,-1]){g.add(...disc(pr,.05,x*(len/2-.17)),cyl(pr*.45,.06,'gear',[x*(len/2-.17),0,0],'x'),cyl(.026,.3,'steel',[x*(len/2-.15),0,0],'x'))}return g};
const dumb=()=>grp(cyl(.014,.26,'steel',null,'x'),cyl(.058,.09,'gear',[.11,0,0],'x'),cyl(.058,.09,'gear',[-.11,0,0],'x'),cyl(.05,.012,'plate',[.158,0,0],'x'),cyl(.05,.012,'plate',[-.158,0,0],'x'));
const kbell=()=>{const h=mesh(new T.TorusGeometry(.05,.013,10,24),'steel',[0,-.03,0]);return grp(h,ball(.095,'plate',[0,-.16,0]),cyl(.055,.02,'gear',[0,-.25,0]))};
const post=(x,z,h,r=.03)=>cyl(r,h,'gear',[x,h/2,z]);
const mat_=(z=0,l=2,w=.8)=>box(w,.02,l,'mat',[0,.0,z]);
const rig=(y,z=0)=>[post(.75,z,y+.05),post(-.75,z,y+.05),cyl(.018,1.5,'steel',[0,y,z],'x')];
const eq={
 bar:a=>{const g=barbell(a?.r,a?.len);return{o:[g],u:J=>{const c=a?.at==='e'?mid(J.el,J.er).add(V([0,.045,.05])):a?.at==='c'?V(a.p).applyQuaternion(J.cq).add(J.c):mid(J.hl,J.hr);g.position.copy(c)}}},
 floorbar:a=>({o:[(()=>{const g=barbell(.225,1.9);g.position.set(0,.225,a.z);return g})()],x:[[.9,.2,a.z],[-.9,.2,a.z]]}),
 trap:()=>{const g=grp();const pts=[[.3,.32],[.62,0],[.3,-.32],[-.3,-.32],[-.62,0],[-.3,.32]];pts.forEach((p,i)=>{const n=pts[(i+1)%6],r=rod(.015,'steel');r.aim(V([p[0],0,p[1]]),V([n[0],0,n[1]]));g.add(r)});for(const x of[1,-1])g.add(cyl(.014,.56,'steel',[x*.3,0,0],'z'),...disc(.225,.09,x*.78),cyl(.1,.1,'gear',[x*.78,0,0],'x'),cyl(.022,.36,'steel',[x*.8,0,0],'x'));return{o:[g],u:J=>g.position.copy(mid(J.hl,J.hr))}},
 db:a=>{const l=dumb(),r=dumb();return{o:[l,r],u:J=>{for(const[g,s]of[[l,'l'],[r,'r']]){g.position.copy(J['h'+s]);g.quaternion.copy(J['q'+s]);g.rotateY(Math.PI/2)}}}},
 db1:()=>{const g=dumb();return{o:[g],u:J=>{g.position.copy(mid(J.hl,J.hr));g.rotation.set(0,0,Math.PI/2)}}},
 dbfeet:()=>{const g=dumb();return{o:[g],u:J=>g.position.copy(mid(J.fl,J.fr)).add(V([0,-.06,.05]))}},
 kb:()=>{const l=kbell(),r=kbell();return{o:[l,r],u:J=>{for(const[g,s]of[[l,'l'],[r,'r']]){const h=J['h'+s];g.position.copy(h);const up=Math.max(0,Math.min(1,(h.y-J['e'+s].y+.15)/.3)),back=J['w'+s].clone().sub(h).normalize().multiplyScalar(.75).add(V([s==='l'?.6:-.6,0,-.25])).normalize();const d=V([0,-1,0]).lerp(back,up).normalize();g.quaternion.setFromUnitVectors(V([0,-1,0]),d)}}}},
 bag:()=>{const g=mesh(new T.CapsuleGeometry(.115,.52,8,18),'gear');const s1=cyl(.118,.05,'plate',[0,.17,0]),s2=cyl(.118,.05,'plate',[0,-.17,0]);g.add(s1,s2);return{o:[g],u:J=>{g.position.copy(V([0,.3,-.135]).applyQuaternion(J.cq).add(J.c));g.quaternion.copy(J.cq).multiply(q3([0,0,90]))}}},
 pack:()=>{const g=grp(box(.27,.36,.15,'plate',[0,.08,-.17]),box(.22,.13,.07,'gear',[0,.02,-.27]));return{o:[g],u:J=>{g.position.copy(J.c);g.quaternion.copy(J.cq)}}},
 // black medicine ball with a pale laced band
 mball:()=>{const g=ball(.17,'black'),t=canvas(512,64,(c,w,h)=>{c.fillStyle='#dedbd2';c.fillRect(0,0,w,h);c.fillStyle='#8d8a82';c.fillRect(0,0,w,3);c.fillRect(0,h-3,w,3);c.strokeStyle='#1a1b1d';c.lineWidth=5;for(let x=0;x<w;x+=32){c.beginPath();c.moveTo(x+7,15);c.lineTo(x+25,h-15);c.moveTo(x+25,15);c.lineTo(x+7,h-15);c.stroke()}});
  g.material=new T.MeshStandardMaterial({color:C.black,roughness:.42});const b=mesh(new T.SphereGeometry(.1722,40,8,0,Math.PI*2,Math.PI*.4,Math.PI*.2),new T.MeshStandardMaterial({map:t,roughness:.7}));b.castShadow=false;g.add(b);
  return{o:[g],u:(J,q)=>{g.position.set(...q.b);g.rotation.set(.12,.3,0)}}},
 // open rig with two hanging target plates per bay: the black one at 3 m, the grey one below it
 target:a=>{const z=a.z+.1,o=[],plate=(m,y,x)=>{const S=new T.Shape(),w=.17,h=.17,c=.035;S.moveTo(-w+c,-h);S.lineTo(w-c,-h);S.lineTo(w,-h+c);S.lineTo(w,h-.09);S.lineTo(w-.03,h-.06);S.lineTo(w-.03,h);S.lineTo(-w+.03,h);S.lineTo(-w+.03,h-.06);S.lineTo(-w,h-.09);S.lineTo(-w,-h+c);const p=mesh(new T.ExtrudeGeometry(S,{depth:.03,bevelEnabled:false}),m,[x,y,a.z]);o.push(p);
   for(const s of[1,-1]){const k=box(.17,.009,.006,m==='black'?'panel':'black',[x,y,a.z-.003]);k.rotation.z=s*.95;k.castShadow=false;o.push(k)}};
  for(const x of[-.78,.78,2.34])o.push(box(.075,3.55,.075,'black',[x,1.775,z+.04]),box(.075,.02,.5,'black',[x,.01,z+.04]));
  for(const y of[2.42,3.42])o.push(box(3.2,.07,.05,'black',[.78,y,z+.04]));
  for(const x of[0,1.56]){plate('black',3.05,x);plate('panel',2.7,x);o.push(box(.1,.035,.006,'lime',[x+.03,3.19,a.z-.004]));for(const e of[-.07,.07])o.push(box(.02,1.02,.02,'black',[x+e,2.92,a.z+.06]))}
  return{o,x:[[0,3.5,a.z],[.78,3.4,a.z+.1],[-.78,3.4,a.z+.1]]}},
 box:a=>({o:[box(.75,a.h,.55,'wood',[0,a.h/2,a.z])],x:[[.4,0,a.z+.25]]}),
 bench:a=>({o:a.side?[box(1,.08,.3,'gear',[0,a.h-.04,a.z]),post(.4,a.z,a.h-.06),post(-.4,a.z,a.h-.06)]:[box(.3,.09,1.35,'gear',[0,.40,a.z]),post(0,a.z-.55,.36),post(0,a.z+.5,.36),box(.5,.04,.08,'gear',[0,.02,a.z-.55]),box(.5,.04,.08,'gear',[0,.02,a.z+.5])]}),
 rig:a=>({o:rig(a.y,a.z||0),x:[[.75,a.y+.05,0],[-.75,0,0]]}),
 dip:()=>({o:[1,-1].flatMap(x=>[cyl(.02,.8,'steel',[x*.28,1.1,0],'z'),post(x*.28,.36,1.1),post(x*.28,-.36,1.1)]),x:[[.3,0,.4],[-.3,0,-.4]]}),
 wall:a=>({o:[box(1.5,2.2,.06,'line',[0,1.1,a.z+.03])],x:[[0,2,a.z]]}),
 door:()=>({o:[box(.1,2.15,.1,'wood',[.58,1.07,.09]),box(.1,2.15,.1,'wood',[-.58,1.07,.09]),box(1.26,.1,.1,'wood',[0,2.2,.09])],x:[[.6,2.25,0],[-.6,0,0]]}),
 pole:a=>({o:[box(.08,2.2,.08,'gear',[a.x||0,1.1,a.z]),box(.5,.05,.5,'gear',[a.x||0,.025,a.z])],x:[[0,1.9,a.z]]}),
 rail:a=>({o:a.f?[cyl(.022,1.3,'steel',[0,1.05,a.f],'x'),post(.6,a.f,1.05),post(-.6,a.f,1.05)]:[cyl(.022,1.3,'steel',[a.x,1.05,.1],'z'),post(a.x,.7,1.05),post(a.x,-.5,1.05)],x:[a.f?[.6,0,a.f]:[a.x,0,.6]]}),
 mat:a=>({o:[mat_(a?.z||0,a?.l,a?.w)]}),
 band:a=>{const n=a.k==='press'?2:a.k==='gm'?4:1,r=[...Array(n)].map(()=>rod(.012,'plate'));const o=[...r];if(a.k==='press')o.push(box(.12,.06,.06,'gear',a.at));return{o,x:a.at?[a.at]:[],u:J=>{if(a.k==='apart')r[0].aim(J.hl,J.hr);if(a.k==='press'){r[0].aim(V(a.at),J.hl);r[1].aim(V(a.at),J.hr)}if(a.k==='gm'){const n=x=>V([x,.27,-.1]).applyQuaternion(J.cq).add(J.c);r[0].aim(J.fl.clone().setY(.02),J.hl);r[1].aim(J.fr.clone().setY(.02),J.hr);r[2].aim(J.hl,n(.06));r[3].aim(J.hr,n(-.06))}}}},
 trx:a=>{const r=[rod(.01,'plate'),rod(.01,'plate')],h=[cyl(.016,.14,'gear',null,'x'),cyl(.016,.14,'gear',null,'x')];return{o:[...r,...h,cyl(.02,1.4,'steel',a.at,'x'),post(.7,a.at[2],a.at[1]),post(-.7,a.at[2],a.at[1])],x:[a.at],u:J=>{r[0].aim(V(a.at),J.hl);r[1].aim(V(a.at),J.hr);h[0].position.copy(J.hl);h[1].position.copy(J.hr)}}},
 rope:()=>{const N=26,r=[...Array(N)].map(()=>rod(.007,'plate'));return{o:r,x:[[0,2.15,0]],u:(J,q,ph)=>{const an=ph*4*Math.PI,c=mid(J.hl,J.hr),w=J.hl.x;let last=null;for(let i=0;i<=N;i++){const u=i/N,s=Math.sin(u*Math.PI),k=Math.pow(s,.6),pt=V([w*Math.cos(u*Math.PI)*(1+.25*s),c.y+Math.cos(an)*k*(Math.cos(an)<0?c.y-.03:1.1),c.z-Math.sin(an)*k*.85]);if(last)r[i-1].aim(last,pt);last=pt}}}},
 // HYROX race sled to scale: 1.02 m long, .6 m wide, poles to 1 m. For the pull the poles come off and a rope clips to the front.
 sled:a=>{const pl=a?.pull,Z=pl?.41:.37,X=pl?.27:.31,g=grp();for(const x of[X,-X]){g.add(box(.06,.05,.92,'gear',[x,.035,Z]));for(const e of[1,-1]){const t=box(.06,.02,.09,'gear',[x,.042,Z+e*.485]);t.rotation.x=-e*.45;g.add(t);
   g.add(cyl(.032,.1,'gear',[x,.1,Z+e*.37]));if(!pl)g.add(cyl(.024,.85,'pole',[x,.575,Z+e*.37]))}}
  for(const e of[.37,.13,-.13,-.37])g.add(box(X*2,.03,.05,'gear',[0,.05,Z+e]));for(const x of[.13,-.13])g.add(box(.04,.028,.28,'gear',[x,.05,Z]));
  g.add(cyl(.025,.8,'steel',[0,.455,Z]));for(let i=0;i<4;i++)g.add(cyl(.215,.052,'gear',[0,.095+i*.06,Z]),cyl(.15,.06,'pole',[0,.095+i*.06,Z]),cyl(.06,.062,'plate',[0,.095+i*.06,Z]));
  const N=9,M=[.5,1.1],r=[...Array(N*2+1)].map(()=>rod(.015,'rope')),mk=M.map(()=>rod(.0165,'plate')),o=[g];if(pl){const c=mesh(new T.TorusGeometry(.13,.015,8,28),'rope',[-.72,.015,-.5]),c2=mesh(new T.TorusGeometry(.1,.015,8,28),'rope',[-.69,.038,-.48]);c.rotation.x=c2.rotation.x=Math.PI/2;
   o.push(...r,...mk,c,c2,box(1.5,.006,.05,'steel',[0,.003,.5]),box(1.5,.006,.05,'steel',[0,.003,-1.75]))}
  // rope from a to b: sag is how far the middle hangs, never below the floor
  const hang=(from,a,b,sag)=>{let l=a,run=0;for(let i=1;i<=N;i++){const u=i/N,p=a.clone().lerp(b,u);p.y=Math.max(.014,p.y-4*u*(1-u)*sag);r[from+i-1].aim(l,p);const q=p.distanceTo(l);if(!from)M.forEach((d,k)=>{if(d>=run&&d<run+q)mk[k].aim(l.clone().lerp(p,(d-run)/q),l.clone().lerp(p,Math.min(1,(d-run+.05)/q)))});run+=q;l=p}if(!from)M.forEach((d,k)=>mk[k].visible=d<run-.05)};
  return{o,x:a?.pull?[[.3,.3,2.65],[-.3,0,2.65],[0,0,-1.6]]:[[.3,0,1.6],[-.3,0,1.6]],u:(J,q)=>{if(pl){g.position.set(0,0,q.b[2]);const f=J.hl.z>J.hr.z?J.hl:J.hr,b=f===J.hl?J.hr:J.hl;hang(0,V([0,.075,q.b[2]-.1]),f,q.g||0);r[N*2].aim(f,b);hang(N,b,V([-.59,.014,-.5]),.3)}else g.position.set(0,0,mid(J.hl,J.hr).z)}}},
 rower:()=>{const seat=box(.28,.05,.24,'gear'),h=cyl(.014,.5,'steel',null,'x'),c=rod(.006,'steel');return{o:[seat,h,c,box(.07,.07,1.85,'steel',[0,.29,-.05]),box(.5,.05,.07,'gear',[0,.025,-.85]),box(.06,.27,.06,'gear',[0,.14,-.85]),cyl(.25,.13,'gear',[0,.4,1.05],'x'),cyl(.17,.14,'plate',[0,.4,1.05],'x'),box(.5,.05,.07,'gear',[0,.025,1.05]),box(.05,.5,.05,'gear',[0,.72,.92]),box(.2,.15,.03,'gear',[0,1,.88]),box(.13,.02,.28,'gear',[.12,.24,.62]),box(.13,.02,.28,'gear',[-.12,.24,.62])],x:[[0,1.05,1.3],[0,0,-.9]],u:J=>{seat.position.set(0,.345,J.p.z);const m=mid(J.hl,J.hr);h.position.copy(m);c.aim(m,V([0,.52,.98]))}}},
 // tall tapered tower, flywheel low down facing the athlete, braces running back to the foot board
 ski:()=>{const top=[.135,2.13,.79],cord=[rod(.0045,'cord'),rod(.0045,'cord')],
  grip=()=>{const g=lathe([[0,-.088],[.03,-.088],[.031,-.08],[.019,-.055],[.0165,-.04],[.0165,.04],[.019,.055],[.0225,.07],[.0225,.078],[0,.078]],'lime');return g},h=[grip(),grip()],
  side=new T.Shape([[.8,.05],[1.12,.05],[1.12,.95],[1.0,2.1],[.88,2.1],[.84,.95]].map(p=>new T.Vector2(...p))),tw=mesh(new T.ExtrudeGeometry(side,{depth:.15,bevelEnabled:true,bevelSize:.008,bevelThickness:.008,bevelSegments:1}),'black',[.075,0,0]);tw.rotation.y=-Math.PI/2;
  const w=grp(cyl(.262,.13,'black',null,'z')),fan=grp();for(let i=0;i<12;i++){const b=box(.05,.15,.006,i%4?'gear':'lime',[0,.145,-.069]),p=grp(b);p.rotation.z=i*Math.PI/6;fan.add(p)}
  for(const[r,m]of[[.255,'lime'],[.21,'gear'],[.165,'gear'],[.12,'gear'],[.075,'gear']]){const t=mesh(new T.TorusGeometry(r,r>.25?.006:.0045,8,48),m,[0,0,-.076]);t.castShadow=false;w.add(t)}
  w.add(cyl(.045,.16,'black',null,'z'),cyl(.03,.165,'edge',null,'z'),fan);w.position.set(0,.36,.71);
  const leg=[1,-1].map(x=>{const r=rod(.021,'black');r.aim(V([x*.27,.05,.34]),V([x*.085,.98,.87]));return r}),
  mon=grp(box(.2,.15,.03,'black'),box(.17,.115,.004,'gear',[0,0,-.017]),box(.17,.012,.006,'lime',[0,.045,-.019]),box(.1,.035,.005,'edge',[-.02,-.005,-.019]));mon.position.set(0,1.36,.7);mon.rotation.x=.32;const arm=rod(.012,'black');arm.aim(V([0,1.33,.71]),V([0,1.22,.86]));
  const pul=[1,-1].map(x=>cyl(.034,.022,'edge',[x*top[0],top[1],top[2]+.02],'x'));
  return{o:[...cord,...h,tw,w,...leg,mon,arm,...pul,box(.34,.07,.16,'black',[0,2.12,.86]),box(.74,.024,1.36,'black',[0,-.004,.5]),box(.76,.012,1.38,'wood',[0,-.006,.5]),box(.6,.05,.07,'black',[0,.035,.34]),box(.62,.06,.09,'black',[0,.04,1.08])],x:[[0,2.2,1.05],[0,0,1.18]],
   u:(J,q,ph)=>{fan.rotation.z=ph*Math.PI*4;['l','r'].forEach((c,i)=>{h[i].position.copy(J['h'+c]);h[i].quaternion.copy(B['ha'+c].quaternion).multiply(GRIP);cord[i].aim(V([(i?-1:1)*top[0],top[1],top[2]]),J['h'+c].clone().addScaledVector(V([0,1,0]).applyQuaternion(h[i].quaternion),.078*(V([0,1,0]).applyQuaternion(h[i].quaternion).y<0?-1:1)))})}}},
 bike:a=>{const ped=[box(.1,.025,.16,'gear'),box(.1,.025,.16,'gear')],cr=[rod(.014,'steel'),rod(.014,'steel')],C0=V([0,.42,.16]),h=[rod(.018,'steel'),rod(.018,'steel')],w=grp(cyl(a.fan?.36:.24,.05,'gear',null,'x'));if(a.fan)for(let i=0;i<8;i++){const b=box(.07,.27,.03,'plate',[0,.17*Math.cos(i*Math.PI/4),.17*Math.sin(i*Math.PI/4)]);b.rotation.x=i*Math.PI/4;w.add(b)}else w.add(cyl(.17,.06,'plate',null,'x'));w.position.set(0,a.fan?.42:.36,.72);
  const o=[...ped,...cr,...h,w,box(.5,.06,.08,'gear',[0,.03,-.5]),box(.5,.06,.08,'gear',[0,.03,.95]),box(.07,.07,1.45,'steel',[0,.1,.22]),box(.22,.06,.27,'gear',[0,.905,-.17]),(()=>{const r=rod(.03,'steel');r.aim(V([0,.1,.05]),V([0,.9,-.17]));return r})(),(()=>{const r=rod(.03,'steel');r.aim(V([0,.1,.45]),V([0,1.05,.5]));return r})(),box(.2,.14,.03,'gear',[0,1.2,.55])];
  return{o,x:[[0,0,1.05],[0,1.3,.6],[0,0,-.55]],u:(J,q,ph)=>{['l','r'].forEach((s,i)=>{const x=i?-1:1,p=J['f'+s].clone().add(V([0,-.09,.09]));p.x=x*.13;ped[i].position.copy(p);cr[i].aim(V([x*.06,C0.y,C0.z]),V([x*.07,p.y,p.z]));h[i].aim(a.fan?V([x*.24,.45,.4]):V([0,1.05,.5]),J['h'+s])});w.rotation.x=ph*(a.fan?-6.283:0)}}},
};
const gear=x=>{if(x.G)return x.G;const g=new T.Group(),us=[],xs=[];for(const e of x.eq||[]){const[k,a]=Array.isArray(e)?e:[e];const r=eq[k](a||{});r.o.forEach(o=>g.add(o));if(r.u)us.push(r.u);if(r.x)xs.push(...r.x)}return x.G={g,u:(...a)=>us.forEach(f=>f(...a)),x:xs}};
const set=(x,ph)=>{build(x);const a=at(x,ph);apply(a.q,how(x),poles(x,ph));gear(x).u(J,a.q,ph);return a};
// points that must stay in frame, relative to the travelling camera
const points=x=>{const P=gear(x).x.map(V);for(let i=0;i<14;i++){const a=set(x,i/14),z=x.adv*i/14;for(const k of['p','hd','hl','hr','el','er','kl','kr','ol','or','fl','fr'])P.push(J[k].clone().add(V([0,0,-z])));const E=(x.eq||[]).map(e=>Array.isArray(e)?e:[e,{}]),b=E.find(e=>e[0]==='bar'||e[0]==='trap');if(b){const m=b[1].at==='c'?J.c:b[1].at==='e'?mid(J.el,J.er):mid(J.hl,J.hr),w=b[0]==='trap'?.95:(b[1].len||2)/2;for(const sx of[w,-w])for(const y of[.2,-.2])P.push(m.clone().add(V([sx,y,-z])))}if(E.some(e=>/^db|^kb/.test(e[0])))for(const h of[J.hl,J.hr])P.push(h.clone().add(V([0,.16,-z])))}return P};

// ---------- a dark gym: pool of light on the floor, striped barriers on all four sides, lights that keep the muscles modelled from any angle ----------
const stage=(scene,o={})=>{const BG=0x0e0f11,pic=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.anisotropy=4;return t};
 scene.background=new T.Color(BG);scene.fog=new T.Fog(BG,8,17);
 const hemi=new T.HemisphereLight(0xe6ebf2,0x2a2826,.34),sun=new T.DirectionalLight(0xfff6ea,1.02),rimA=new T.DirectionalLight(0xdfe9ff,.95),rimB=new T.DirectionalLight(0xffe9cf,.5);
 sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-2.6,right:2.6,top:2.8,bottom:-2.4,near:.5,far:14});sun.shadow.bias=-.0006;sun.shadow.normalBias=.02;
 const pool=new T.Mesh(new T.PlaneGeometry(26,26),new T.MeshBasicMaterial({map:pic(512,512,(g,w)=>{const r=g.createRadialGradient(w/2,w/2,0,w/2,w/2,w/2);r.addColorStop(0,'#5b5b5e');r.addColorStop(.12,'#4b4b4e');r.addColorStop(.3,'#2d2d30');r.addColorStop(.6,'#17181a');r.addColorStop(1,'#0e0f11');g.fillStyle=r;g.fillRect(0,0,w,w)})}));pool.rotation.x=-Math.PI/2;pool.position.y=-.012;
 const sh=new T.Mesh(new T.PlaneGeometry(26,26),new T.ShadowMaterial({color:0x000000,opacity:.62}));sh.rotation.x=-Math.PI/2;sh.position.y=-.006;sh.receiveShadow=true;
 const HALF=4.7,LEN=2.35,HI=1,board=()=>pic(512,218,(g,w,h)=>{g.fillStyle='#17181a';g.fillRect(0,0,w,h);g.fillStyle='#d9bd2b';g.fillRect(10,8,w-20,7);for(let x=10;x<w-20;x+=26){g.beginPath();g.moveTo(x+6,h-8);g.lineTo(x+20,h-8);g.lineTo(x+14,h-18);g.lineTo(x,h-18);g.fill()}g.fillStyle='#050506';g.fillRect(0,0,4,h);g.fillRect(w-4,0,4,h);
  g.font='italic 900 80px "Arial Black",Impact,Arial,sans-serif';g.textAlign='center';const L=o.label||['RACE','READY'];g.fillStyle='#b9b9b6';g.fillText(L[0],w/2,96,w-60);g.fillStyle='#c9ae2a';g.fillText(L[1],w/2,176,w-60)});
 const room=new T.Group(),wall=(x,z,ry)=>{const t=board();t.wrapS=T.RepeatWrapping;t.repeat.x=HALF*2/LEN;const m=new T.Mesh(new T.PlaneGeometry(HALF*2,HI),new T.MeshBasicMaterial({map:t,color:0x9a9a9a}));m.position.set(x,HI/2-.01,z);m.rotation.y=ry;room.add(m);return t};
 const right=wall(HALF,0,-Math.PI/2),left=wall(-HALF,0,Math.PI/2);wall(0,HALF,Math.PI);wall(0,-HALF,0);
 const lines=new T.Group();scene.add(hemi,sun,sun.target,rimA,rimA.target,rimB,rimB.target,pool,sh,room,lines);
 const put=(l,t,a,r,y)=>{l.target.position.set(t.x,.8,t.z);l.position.set(t.x+Math.sin(a)*r,y,t.z+Math.cos(a)*r)};
 let was=0,run=0;
 return{BG,lines,
  setLines:st=>{while(lines.children.length)lines.children[0].geometry.dispose(),lines.remove(lines.children[0]);const p=[];for(let i=-24;i<=24;i++)p.push(-HALF,0,i*st,HALF,0,i*st);const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));const l=new T.LineSegments(g,new T.LineBasicMaterial({color:0x55565a}));l.position.y=-.009;lines.add(l)},
  // t: what the camera looks at, a: its angle round the figure, Z: its distance, adv: ground covered per loop, p: place in the loop
  follow:(t,a,Z,adv=0,p=0)=>{if(p<was)run+=adv;was=p;pool.position.x=sh.position.x=room.position.x=0;pool.position.z=sh.position.z=room.position.z=t.z;const z=adv?t.z+run:t.z;right.offset.x=(z/LEN)%1;left.offset.x=(-z/LEN)%1;
   put(sun,t,a+.85,3.2,4.6);put(rimA,t,a+2.55,3.4,3);put(rimB,t,a-2.2,3.6,2.2);scene.fog.near=Z+3.2;scene.fog.far=Z+11}}};
return{stage,ready:Promise.all(waits),T,V,fig,C,mats,build,set,gear,paint,points,J}})();
