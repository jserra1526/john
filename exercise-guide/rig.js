// The 3D figure, its equipment and the pose engine.
// World: metres, y up, the athlete faces +z, their left side is +x.
const Rig=(()=>{
THREE.ColorManagement.legacyMode=false; // treat hex colours as sRGB
const T=THREE,V=(a=[0,0,0])=>new T.Vector3(a[0],a[1],a[2]),D=Math.PI/180,Y=V([0,1,0]);
const L={thigh:.44,shin:.42,upper:.3,fore:.26,grip:.07};
const C={stage:0x2a3bd0,line:0x5a69ea,body:0xf0ece4,muscle:0xddd6ca,work:0xff5340,kit:0x151a4c,steel:0xc9d0e2,gear:0x10143a,plate:0xffc531,wood:0xe8b77c};
const mat=(c,r=.7,m=0)=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m});
const mats={};for(const k in C)mats[k]=mat(C[k],k==='steel'?.35:.75,k==='steel'?.3:0);
const mesh=(g,m,p)=>{const o=new T.Mesh(g,typeof m==='string'?mats[m]:m);o.castShadow=o.receiveShadow=true;if(p)o.position.set(...p);return o};
const ball=(r,m,p,s)=>{const o=mesh(new T.SphereGeometry(r,24,18),m,p);if(s)o.scale.set(...s);return o};
const lathe=(pts,m,sz=1)=>{if(pts[0][1]>pts[pts.length-1][1])pts=[...pts].reverse();const o=mesh(new T.LatheGeometry(pts.map(p=>new T.Vector2(p[0],p[1])),28),m);o.scale.z=sz;return o};
const box=(x,y,z,m,p)=>mesh(new T.BoxGeometry(x,y,z),m,p);
const cyl=(r,h,m,p,ax)=>{const o=mesh(new T.CylinderGeometry(r,r,h,24),m,p);if(ax==='x')o.rotation.z=Math.PI/2;if(ax==='z')o.rotation.x=Math.PI/2;return o};
// a rod re-aimed between two points each frame
const rod=(r,m)=>{const o=mesh(new T.CylinderGeometry(r,r,1,10),m);o.aim=(a,b)=>{const d=b.clone().sub(a),l=d.length()||1e-4;o.position.copy(a).addScaledVector(d,.5);o.scale.y=l;o.quaternion.setFromUnitVectors(Y,d.multiplyScalar(1/l))};return o};

// ---------- figure ----------
const fig=new T.Group(),mus={};
const M=(k,o)=>{(mus[k]=mus[k]||[]).push(o);return o};
const part=(...o)=>{const g=new T.Group();o.forEach(x=>g.add(x));fig.add(g);return g};
const m=(k,r,p,s)=>M(k,ball(r,'muscle',p,s));
const pelvis=part(ball(.13,'kit',[0,.0,0],[1.22,.95,.9]),m('glutes',.092,[.075,-.025,-.055],[1,1.1,1]),m('glutes',.092,[-.075,-.025,-.055],[1,1.1,1]),lathe([[.135,-.02],[.14,.03],[.128,.1],[.12,.14]],'kit',.76));
const waist=part(ball(.118,'body',[0,.06,0],[1.08,1.2,.78]),m('abs',.05,[.042,.10,.066],[1,1.9,.62]),m('abs',.05,[-.042,.10,.066],[1,1.9,.62]),m('abs',.05,[.042,.0,.068],[1,1.3,.5]),m('abs',.05,[-.042,.0,.068],[1,1.3,.5]),m('lowback',.045,[.04,.06,-.068],[1,2.2,.6]),m('lowback',.045,[-.04,.06,-.068],[1,2.2,.6]));
const chest=part(lathe([[.02,-.06],[.11,-.04],[.137,.05],[.155,.15],[.14,.22],[.08,.265],[.0,.28]],'body',.7),
 m('chest',.085,[.075,.155,.062],[1.05,.8,.62]),m('chest',.085,[-.075,.155,.062],[1.05,.8,.62]),
 m('back',.09,[.085,.09,-.055],[.85,1.45,.55]),m('back',.09,[-.085,.09,-.055],[.85,1.45,.55]),
 m('back',.08,[0,.225,-.045],[1.5,.75,.6]),lathe([[.055,.25],[.05,.35]],'body'));
const head=part(ball(.1,'body',[0,.13,.012],[.86,1.18,1]),ball(.022,'body',[0,.115,.112],[.8,1.1,1]),
 (()=>{const o=mesh(new T.SphereGeometry(.105,24,12,0,6.3,0,1.25),'kit',[0,.142,.004]);o.scale.set(.88,1.14,1.0);o.rotation.x=-.32;return o})(),ball(.045,'body',[0,.05,.04],[1,.7,1]));
const limb={};
for(const s of['l','r']){const x=s==='l'?1:-1;
 // segment groups: origin at the upper joint, -y runs down the limb, +z is the front
 limb['th'+s]=part(lathe([[.0,.03],[.075,.0],[.082,-.08],[.073,-.22],[.056,-.36],[.052,-.44],[.03,-.47]],'body'),m('quads',.062,[x*.018,-.2,.03],[.95,2.35,.85]),m('hams',.056,[0,-.22,-.032],[1.05,2.3,.8]),m('adductors',.045,[-x*.036,-.12,0],[.8,2,1]),lathe([[.09,.03],[.094,-.06],[.09,-.16],[.083,-.165]],'kit'));
 limb['sh'+s]=part(ball(.054,'body'),lathe([[.05,.0],[.053,-.06],[.052,-.15],[.04,-.27],[.031,-.38],[.034,-.42]],'body'),m('calves',.042,[.014,-.125,-.027],[.8,2.1,.95]),m('calves',.042,[-.014,-.125,-.027],[.8,2.1,.95]));
 const f=part(ball(.045,'body',[0,0,0]),lathe([[.05,-.05],[.047,-.01]],'work'));
 const sole=mesh(new T.CapsuleGeometry(.047,.16,6,16),'kit',[0,-.043,.06]);sole.rotation.x=Math.PI/2;sole.scale.set(1,1,.78);f.add(sole,box(.086,.018,.24,'body',[0,-.073,.062]));f.children[1].visible=false;limb['ft'+s]=f;
 limb['ua'+s]=part(m('delts',.068,[x*.004,.0,0],[1,1.12,1]),lathe([[.05,.02],[.052,-.06],[.046,-.18],[.038,-.28],[.03,-.31]],'body'),m('biceps',.037,[0,-.15,.018],[1,2.2,.9]),m('triceps',.038,[0,-.14,-.018],[1,2.4,.9]));
 limb['fa'+s]=part(ball(.04,'body'),lathe([[.038,.0],[.045,-.06],[.036,-.17],[.026,-.26]],'body'),m('forearms',.034,[0,-.08,.01],[1.1,2,1]));
 limb['ha'+s]=part(ball(.036,'body',[0,-.055,0],[.85,1.45,.75]),ball(.018,'body',[0,-.05,.034],[.8,1.9,.8]),ball(.03,'body',[0,-.095,.012],[1,1.1,.95]));
}
// ---------- poses ----------
const mir=v=>[-v[0],v[1],v[2]],two=(o,k)=>{if(k in o){const v=o[k];o[k+'l']??=v;o[k+'r']??=Array.isArray(v)?mir(v):v;delete o[k]}};
const base={p:[0,.945,0],r:[0,0,0],s:[0,0,0],n:[0,0,0],f:[.11,.08,0],k:[.12,0,1],h:[.25,.82,.05],e:[.25,0,-1],t:0,a:0,y:8,d:[0,0,0]};
const pose=o=>{o={...o};const b={...base};for(const k of['f','k','h','e','t','a','y','d']){two(o,k);two(b,k)}return{...b,...o}};
const flip=(q,dz)=>{const o={...q};for(const k of['f','k','h','e','t','a','y','d']){const l=q[k+'l'],r=q[k+'r'];o[k+'l']=Array.isArray(r)?mir(r):r;o[k+'r']=Array.isArray(l)?mir(l):l}
 o.p=mir(q.p);for(const k of['r','s','n'])o[k]=[q[k][0],-q[k][1],-q[k][2]];if(q.b)o.b=mir(q.b);return shift(o,dz)};
const shift=(q,dz)=>{if(!dz)return q;const o={...q};for(const k of['p','fl','fr','b',...(q.hs==='c'?[]:['hl','hr'])])if(o[k])o[k]=[o[k][0],o[k][1],o[k][2]+dz];return o};
const mix=(a,b,t)=>{const o={hs:a.hs};for(const k in a)if(k!=='hs'){const x=a[k],y=b[k]??x;o[k]=Array.isArray(x)?x.map((v,i)=>v+(y[i]-v)*t):typeof x==='number'?x+(y-x)*t:x}return o};
const cat=(a,b,c,d,t)=>{const f=(p,q,r,s)=>.5*(2*q+(r-p)*t+(2*p-5*q+4*r-s)*t*t+(3*q-p-3*r+s)*t*t*t),o={hs:b.hs};for(const k in b)if(k!=='hs'){const x=b[k];o[k]=Array.isArray(x)?x.map((v,i)=>f(a[k][i],v,c[k][i],d[k][i])):typeof x==='number'?f(a[k],x,c[k],d[k]):x}return o};
const E={s:t=>t*t*(3-2*t),l:t=>t,o:t=>1-(1-t)*(1-t),i:t=>t*t};
const q3=(e)=>new T.Quaternion().setFromEuler(new T.Euler(e[0]*D,e[1]*D,e[2]*D,'YXZ'));
const spine=q=>{const pq=q3(q.r),h=q3(q.s.map(v=>v/2)),p=V(q.p);const wq=pq.clone().multiply(h),w=p.clone().add(V([0,.1,0]).applyQuaternion(pq));const cq=wq.clone().multiply(h),c=w.clone().add(V([0,.17,0]).applyQuaternion(wq));return{p,pq,w,wq,c,cq}};
const build=x=>{if(x.K)return x;let ks=x.keys.map(k=>({d:k[0],q:pose(k[1]),t:k[2]||'',e:k[3]||'s'}));
 const allC=ks.every(k=>k.q.hs==='c');
 for(const k of ks){const q=k.q;if(q.hs==='p')for(const h of['hl','hr'])q[h]=q[h].map((v,i)=>v+q.p[i]);
  if(q.hs==='c'&&!allC){const b=spine(q);for(const h of['hl','hr'])q[h]=V(q[h]).applyQuaternion(b.cq).add(b.c).toArray();for(const h of['el','er'])q[h]=V(q[h]).applyQuaternion(b.cq).toArray()}
  if(q.hs!=='c'||!allC)q.hs='w'}
 x.adv=x.adv||0;if(x.mir!==undefined){ks=ks.concat(ks.map(k=>({...k,q:flip(k.q,x.mir)})));x.adv=2*x.mir}
 x.K=ks;x.T=ks.reduce((s,k)=>s+k.d,0)-(x.cut?0:0);return x};
const at=(x,ph)=>{const K=x.K,n=K.length;let t=((ph%1)+1)%1*x.T,i=0;while(i<n-1&&t>=K[i].d){t-=K[i].d;i++}
 const u=Math.min(1,t/K[i].d),g=j=>{const w=Math.floor(j/n);return shift(K[j-w*n].q,w*x.adv)};
 if(x.cut&&i===n-1)return{q:K[i].q,t:K[i].t};
 return{q:x.gait?cat(g(i-1),g(i),g(i+1),g(i+2),u):mix(K[i].q,g(i+1),(E[K[i].e]||E.s)(u)),t:K[i].t}};
// two-bone IK -> joint and end positions
const ik=(a,t,l1,l2,pole)=>{const d=t.clone().sub(a);let l=d.length();const mx=(l1+l2)*.9985;if(l>mx){d.multiplyScalar(mx/l);l=mx}const mn=Math.abs(l1-l2)+.02;if(l<mn){d.setLength(mn);l=mn}const u=d.clone().multiplyScalar(1/l);
 let n=pole.clone().addScaledVector(u,-pole.dot(u));if(n.lengthSq()<1e-6)n.set(0,0,1).addScaledVector(u,-u.z);n.normalize();const c=(l1*l1+l*l-l2*l2)/(2*l),h=Math.sqrt(Math.max(0,l1*l1-c*c));
 return{j:a.clone().addScaledVector(u,c).addScaledVector(n,h),e:a.clone().add(d),n}};
const orient=(g,a,b,front)=>{const y=a.clone().sub(b).normalize(),z=front.clone().addScaledVector(y,-front.dot(y));if(z.lengthSq()<1e-6)z.set(0,0,1).addScaledVector(y,-y.z);z.normalize();const x=new T.Vector3().crossVectors(y,z);g.position.copy(a);g.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));return z};
const J={};
const apply=q=>{const b=spine(q);const set=(g,p,r)=>{g.position.copy(p);g.quaternion.copy(r)};
 set(pelvis,b.p,b.pq);set(waist,b.w,b.wq);set(chest,b.c,b.cq);const nk=b.c.clone().add(V([0,.31,0]).applyQuaternion(b.cq));set(head,nk,b.cq.clone().multiply(q3(q.n)));
 J.p=b.p;J.c=b.c;J.cq=b.cq;J.hd=nk.clone().add(V([0,.22,0]).applyQuaternion(head.quaternion));
 for(const s of['l','r']){const x=s==='l'?1:-1;
  const hip=b.p.clone().add(V([x*.09,-.01,0]).applyQuaternion(b.pq)),kp=V(q['k'+s]),g=ik(hip,V(q['f'+s]),L.thigh,L.shin,kp);
  orient(limb['th'+s],hip,g.j,g.n);const sf=orient(limb['sh'+s],g.j,g.e,g.n);
  const w=q3([q['t'+s],x*q['y'+s],0]);
  const rel=limb['sh'+s].quaternion.clone().multiply(q3([q['t'+s],0,0]));const F=limb['ft'+s];F.position.copy(g.e);F.quaternion.copy(w).slerp(rel,Math.max(0,Math.min(1,q['a'+s])));
  const sh=b.c.clone().add(V([x*.185,.215,0]).applyQuaternion(b.cq));let tg=V(q['h'+s]),pl=V(q['e'+s]);if(q.hs==='c'){tg.applyQuaternion(b.cq).add(b.c);pl.applyQuaternion(b.cq)}
  const d=V(q['d'+s]);let a;if(d.length()>.5){d.normalize();a=ik(sh,tg.addScaledVector(d,-L.grip),L.upper,L.fore,pl);J['h'+s]=a.e.clone().addScaledVector(d,L.grip)}
  else{a=ik(sh,tg,L.upper,L.fore+L.grip,pl);J['h'+s]=a.e.clone();a.e=a.j.clone().add(a.e.sub(a.j).multiplyScalar(L.fore/(L.fore+L.grip)))}
  const fr=a.n.clone().negate();orient(limb['ua'+s],sh,a.j,fr);orient(limb['fa'+s],a.j,a.e,fr);orient(limb['ha'+s],a.e,J['h'+s],fr);
  J['s'+s]=sh;J['e'+s]=a.j;J['w'+s]=a.e;J['k'+s]=g.j;J['f'+s]=g.e;J['o'+s]=F.position.clone().add(V([0,-.07,.18]).applyQuaternion(F.quaternion))}
 return J};
const paint=ks=>{for(const k in mus)for(const o of mus[k])o.material=mats[ks.includes(k)?'work':'muscle']};

// ---------- equipment: each returns {o:[objects], u:update(J,q,phase), x:[points to keep in frame]} ----------
const mid=(a,b)=>a.clone().add(b).multiplyScalar(.5);
const grp=(...o)=>{const g=new T.Group();o.forEach(x=>g.add(x));return g};
const barbell=(pr=.225,len=2)=>{const g=grp(cyl(.014,len,'steel',null,'x'));for(const x of[1,-1]){g.add(cyl(pr,.05,'plate',[x*(len/2-.17),0,0],'x'),cyl(pr*.45,.06,'gear',[x*(len/2-.17),0,0],'x'),cyl(.026,.3,'steel',[x*(len/2-.15),0,0],'x'))}return g};
const dumb=()=>grp(cyl(.014,.26,'steel',null,'x'),cyl(.058,.09,'gear',[.11,0,0],'x'),cyl(.058,.09,'gear',[-.11,0,0],'x'),cyl(.05,.012,'plate',[.158,0,0],'x'),cyl(.05,.012,'plate',[-.158,0,0],'x'));
const kbell=()=>{const h=mesh(new T.TorusGeometry(.05,.013,10,24),'steel',[0,-.03,0]);return grp(h,ball(.095,'plate',[0,-.16,0]),cyl(.055,.02,'gear',[0,-.25,0]))};
const post=(x,z,h,r=.03)=>cyl(r,h,'gear',[x,h/2,z]);
const mat_=(z=0,l=2,w=.8)=>box(w,.02,l,'plate',[0,.0,z]);
const rig=(y,z=0)=>[post(.75,z,y+.05),post(-.75,z,y+.05),cyl(.018,1.5,'steel',[0,y,z],'x')];
const eq={
 bar:a=>{const g=barbell(a?.r,a?.len);return{o:[g],u:J=>{const c=a?.at==='e'?mid(J.el,J.er).add(V([0,.045,.05])):a?.at==='c'?V(a.p).applyQuaternion(J.cq).add(J.c):mid(J.hl,J.hr);g.position.copy(c)}}},
 floorbar:a=>({o:[(()=>{const g=barbell(.225,1.9);g.position.set(0,.225,a.z);return g})()],x:[[.9,.2,a.z],[-.9,.2,a.z]]}),
 trap:()=>{const g=grp();const pts=[[.3,.32],[.62,0],[.3,-.32],[-.3,-.32],[-.62,0],[-.3,.32]];pts.forEach((p,i)=>{const n=pts[(i+1)%6],r=rod(.015,'steel');r.aim(V([p[0],0,p[1]]),V([n[0],0,n[1]]));g.add(r)});for(const x of[1,-1])g.add(cyl(.014,.56,'steel',[x*.3,0,0],'z'),cyl(.225,.09,'plate',[x*.78,0,0],'x'),cyl(.1,.1,'gear',[x*.78,0,0],'x'),cyl(.022,.36,'steel',[x*.8,0,0],'x'));return{o:[g],u:J=>g.position.copy(mid(J.hl,J.hr))}},
 db:a=>{const l=dumb(),r=dumb();return{o:[l,r],u:J=>{for(const[g,s]of[[l,'l'],[r,'r']]){g.position.copy(J['h'+s]);const d=J['h'+s].clone().sub(J['w'+s]).normalize();g.quaternion.copy(limb['ha'+s].quaternion);if(a?.ax!=='x')g.rotateY(Math.PI/2)}}}},
 db1:()=>{const g=dumb();return{o:[g],u:J=>{g.position.copy(mid(J.hl,J.hr));g.rotation.set(0,0,Math.PI/2)}}},
 dbfeet:()=>{const g=dumb();return{o:[g],u:J=>g.position.copy(mid(J.fl,J.fr)).add(V([0,-.06,.05]))}},
 kb:()=>{const l=kbell(),r=kbell();return{o:[l,r],u:J=>{for(const[g,s]of[[l,'l'],[r,'r']]){const h=J['h'+s];g.position.copy(h);const up=Math.max(0,Math.min(1,(h.y-J['e'+s].y+.15)/.3)),back=J['w'+s].clone().sub(h).normalize().multiplyScalar(.75).add(V([s==='l'?.6:-.6,0,-.25])).normalize();const d=V([0,-1,0]).lerp(back,up).normalize();g.quaternion.setFromUnitVectors(V([0,-1,0]),d)}}}},
 bag:()=>{const g=mesh(new T.CapsuleGeometry(.1,.5,8,18),'gear');const s1=cyl(.104,.05,'plate',[0,.15,0]),s2=cyl(.104,.05,'plate',[0,-.15,0]);g.add(s1,s2);return{o:[g],u:J=>{g.position.copy(V([0,.3,-.12]).applyQuaternion(J.cq).add(J.c));g.quaternion.copy(J.cq).multiply(q3([0,0,90]))}}},
 pack:()=>{const g=grp(box(.27,.36,.15,'plate',[0,.08,-.17]),box(.22,.13,.07,'gear',[0,.02,-.27]));return{o:[g],u:J=>{g.position.copy(J.c);g.quaternion.copy(J.cq)}}},
 mball:a=>{const g=ball(.17,'gear');g.add(cyl(.171,.035,'plate'));return{o:[g],u:(J,q)=>g.position.set(...q.b)}},
 target:a=>({o:[box(1.2,3.3,.06,'line',[0,1.65,a.z+.03]),cyl(.2,.02,'plate',[0,3,a.z-.01],'z'),cyl(.09,.03,'work',[0,3,a.z-.01],'z')],x:[[0,3.2,a.z]]}),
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
 sled:a=>{const g=grp(box(.62,.05,.9,'gear',[0,.05,.35]),box(.07,.09,1.05,'steel',[.28,.05,.35]),box(.07,.09,1.05,'steel',[-.28,.05,.35]),cyl(.03,.5,'steel',[0,.3,.4]));for(let i=0;i<4;i++)g.add(cyl(.225,.05,i%2?'gear':'plate',[0,.11+i*.055,.4]));if(!a?.pull)g.add(post(.22,0,1.12,.024),post(-.22,0,1.12,.024));const r=[rod(.017,'plate'),rod(.017,'plate')],o=[g];if(a?.pull)o.push(...r);
  return{o,x:a?.pull?[[.3,.3,2.1],[-.3,0,2.1]]:[[.3,0,1.6],[-.3,0,1.6]],u:(J,q)=>{if(a?.pull){g.position.set(0,0,q.b[2]);const f=J.hl.z>J.hr.z?J.hl:J.hr,b=f===J.hl?J.hr:J.hl;r[0].aim(V([0,.12,q.b[2]-.1]),f);r[1].aim(f,b)}else g.position.set(0,0,mid(J.hl,J.hr).z)}}},
 rower:()=>{const seat=box(.28,.05,.24,'gear'),h=cyl(.014,.5,'steel',null,'x'),c=rod(.006,'steel');return{o:[seat,h,c,box(.07,.07,1.85,'steel',[0,.29,-.05]),box(.5,.05,.07,'gear',[0,.025,-.85]),box(.06,.27,.06,'gear',[0,.14,-.85]),cyl(.25,.13,'gear',[0,.4,1.05],'x'),cyl(.17,.14,'plate',[0,.4,1.05],'x'),box(.5,.05,.07,'gear',[0,.025,1.05]),box(.05,.5,.05,'gear',[0,.72,.92]),box(.2,.15,.03,'gear',[0,1,.88]),box(.13,.02,.28,'gear',[.12,.24,.62]),box(.13,.02,.28,'gear',[-.12,.24,.62])],x:[[0,1.05,1.3],[0,0,-.9]],u:J=>{seat.position.set(0,.345,J.p.z);const m=mid(J.hl,J.hr);h.position.copy(m);c.aim(m,V([0,.52,.98]))}}},
 ski:()=>{const r=[rod(.006,'plate'),rod(.006,'plate')],h=[cyl(.016,.15,'gear'),cyl(.016,.15,'gear')];return{o:[...r,...h,box(.12,2.1,.1,'steel',[0,1.05,.86]),box(.6,.04,.75,'gear',[0,.0,.6]),box(.62,.07,.07,'gear',[0,2.1,.78]),cyl(.23,.14,'gear',[0,1.72,.9],'z'),cyl(.15,.15,'plate',[0,1.72,.89],'z'),box(.2,.15,.03,'gear',[0,1.33,.79])],x:[[0,2.15,.95],[0,0,.95]],u:J=>{h[0].position.copy(J.hl);h[1].position.copy(J.hr);r[0].aim(V([.24,2.09,.75]),J.hl);r[1].aim(V([-.24,2.09,.75]),J.hr)}}},
 bike:a=>{const ped=[box(.1,.025,.16,'gear'),box(.1,.025,.16,'gear')],cr=[rod(.014,'steel'),rod(.014,'steel')],C0=V([0,.42,.16]),h=[rod(.018,'steel'),rod(.018,'steel')],w=grp(cyl(a.fan?.36:.24,.05,'gear',null,'x'));if(a.fan)for(let i=0;i<8;i++){const b=box(.07,.27,.03,'plate',[0,.17*Math.cos(i*Math.PI/4),.17*Math.sin(i*Math.PI/4)]);b.rotation.x=i*Math.PI/4;w.add(b)}else w.add(cyl(.17,.06,'plate',null,'x'));w.position.set(0,a.fan?.42:.36,.72);
  const o=[...ped,...cr,...h,w,box(.5,.06,.08,'gear',[0,.03,-.5]),box(.5,.06,.08,'gear',[0,.03,.95]),box(.07,.07,1.45,'steel',[0,.1,.22]),box(.22,.06,.27,'gear',[0,.905,-.17]),(()=>{const r=rod(.03,'steel');r.aim(V([0,.1,.05]),V([0,.9,-.17]));return r})(),(()=>{const r=rod(.03,'steel');r.aim(V([0,.1,.45]),V([0,1.05,.5]));return r})(),box(.2,.14,.03,'gear',[0,1.2,.55])];
  return{o,x:[[0,0,1.05],[0,1.3,.6],[0,0,-.55]],u:(J,q,ph)=>{['l','r'].forEach((s,i)=>{const x=i?-1:1,p=J['f'+s].clone().add(V([0,-.09,.09]));p.x=x*.13;ped[i].position.copy(p);cr[i].aim(V([x*.06,C0.y,C0.z]),V([x*.07,p.y,p.z]));h[i].aim(a.fan?V([x*.24,.45,.4]):V([0,1.05,.5]),J['h'+s])});w.rotation.x=ph*(a.fan?-6.283:0)}}},
};
const gear=x=>{if(x.G)return x.G;const g=new T.Group(),us=[],xs=[];for(const e of x.eq||[]){const[k,a]=Array.isArray(e)?e:[e];const r=eq[k](a||{});r.o.forEach(o=>g.add(o));if(r.u)us.push(r.u);if(r.x)xs.push(...r.x)}return x.G={g,u:(...a)=>us.forEach(f=>f(...a)),x:xs}};
const set=(x,ph)=>{build(x);const a=at(x,ph);apply(a.q);gear(x).u(J,a.q,ph);return a};
// points that must stay in frame, relative to the travelling camera
const points=x=>{const P=gear(x).x.map(V);for(let i=0;i<14;i++){const a=set(x,i/14),z=x.adv*i/14;for(const k of['p','hd','hl','hr','el','er','kl','kr','ol','or','fl','fr'])P.push(J[k].clone().add(V([0,0,-z])));const E=(x.eq||[]).map(e=>Array.isArray(e)?e:[e,{}]),b=E.find(e=>e[0]==='bar'||e[0]==='trap');if(b){const m=b[1].at==='c'?J.c:b[1].at==='e'?mid(J.el,J.er):mid(J.hl,J.hr),w=b[0]==='trap'?.95:(b[1].len||2)/2;for(const sx of[w,-w])for(const y of[.2,-.2])P.push(m.clone().add(V([sx,y,-z])))}if(E.some(e=>/^db|^kb/.test(e[0])))for(const h of[J.hl,J.hr])P.push(h.clone().add(V([0,.16,-z])))}return P};
return{T,V,fig,C,mats,build,set,gear,paint,points,J}})();
