/* Do any of the War Machine's arms or weapons pass through it as it moves? (run with `npm run check:arms`)
   Prints how deep each overlap goes, in units, and when, for every move; fails if any is deeper than 2. */
import { createServer } from 'vite';
const s=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
const w=await s.ssrLoadModule('/src/game/warShape.ts');
const SL=[[-13,7,6,6],[-5,10,8,8],[3,15,10,10],[12,19,11,12],[18,16,10,11],[22,8,7,8]];
/* how deep a ball (p,r) is in a box */
const box=(p,r,b)=>{const d=[0,1,2].map(i=>Math.max(b[i][0]-p[i],p[i]-b[i][1]));const o=Math.hypot(...d.map(v=>Math.max(0,v)));return o>0?r-o:r-Math.max(...d)};
const torso=(p,r)=>{const y=Math.max(-13,Math.min(22,p[1]));let i=0;while(i<4&&y>SL[i+1][0])i++;const a=SL[i],c=SL[i+1],k=(y-a[0])/(c[0]-a[0]),[W,F,K]=[1,2,3].map(j=>a[j]+(c[j]-a[j])*k),x=Math.abs(p[0]);
 const dy=Math.max(-13-p[1],p[1]-22,0);
 /* octagon: sides, front, back, and the cut corners */
 const cut=(x0,z0,x1,z1)=>{const nx=Math.abs(z1-z0),nz=Math.abs(x1-x0),l=Math.hypot(nx,nz);return[(x-x0)*nx/l,nz/l]};
 const f=cut(W,F*.45,W*.55,F),bk=cut(W,K*.5,W*.6,K);
 const d=Math.max(x-W,-p[2]-F,p[2]-K,f[0]+(-p[2]-F*.45)*f[1],bk[0]+(p[2]-K*.5)*bk[1]);
 return r-(d>0?Math.hypot(d,dy):Math.max(d,dy))};
const seg=(a,b,r,n=14)=>Array.from({length:n+1},(_,i)=>[a.map((v,j)=>v+(b[j]-v)*i/n),r]);
const X=(q,a,c)=>q>0?[a,c]:[-c,-a];
const parts=(b,k)=>{const {sh,el,ha}=w.warArm(b,k),g=k<2?1.12:1,h=(p)=>w.inHand(b,k,p);
 const arm=[...seg(sh,el,4.2*g).slice(5),...seg(el,ha,4.4*g)];
 const wp=k===0?[...seg(h([0,0,6]),h([0,0,-18]),4.2)]:k===1?seg(h([0,0,8]),h([0,0,-30]),3.6,20):k===2?[...seg(h([0,0,8]),h([0,0,-8]),1.6),...seg(h([-8,0,-13]),h([8,0,-13]),6)]:seg(h([0,0,7]),h([0,0,-43]),2.2,30);
 return {arm,wp}};
const obst=[['torso',torso],
 ...[1,-1].flatMap(q=>[['guard'+(q>0?'R':'L'),(p,r)=>Math.max(...[0,1,2].map(k=>box(p,r,[X(q,14.5+k,26.5+k*2),[17.1-k*3.6,20.7-k*3.6],[-8+k,8-k]])))],
 ['mbox'+(q>0?'R':'L'),(p,r)=>box(p,r,[X(q,17.6,28.4),[21,30],[-3,10.5]])],
 ['skirt'+(q>0?'R':'L'),(p,r)=>box(p,r,[X(q,2,12),[-30,-9],[-11,-8]])],['skirtB'+(q>0?'R':'L'),(p,r)=>box(p,r,[X(q,2,12),[-30,-9],[8,11]])]]),
 ['head',(p,r)=>box(p,r,[[-6,6],[23,38],[-10,4]])],['spine',(p,r)=>box(p,r,[[-5,5],[-38,-13],[-4,6]])]];
const T={null:6.9,slam:3.1,sweep:3,lance:3,wake:2.8,rage:2.4};const lines=[];let deep=0;
for(const [a,len] of Object.entries(T)){const best={};
 for(let t=0;t<=len;t+=.05)for(const yw of [-.5,0,.5])for(const e of [-.35,0,.25]){
  const b={t:t+(a==='null'?0:2),halo:0,hsp:0,wa:a==='null'?undefined:{k:a,t},segs:Array.from({length:12},(_,i)=>({i,yw,el:e}))};
  const P=[0,1,2,3].map(k=>parts(b,k));
  const put=(k,v)=>{if(v>deep)deep=v;if(v>0.3&&v>(best[k]?.[0]??0))best[k]=[+v.toFixed(1),+t.toFixed(2)]};
  for(let k=0;k<4;k++)for(const kind of ['arm','wp']){
   for(const [n,f] of obst){if(kind==='arm'&&k<2&&n===(k?'guardL':'guardR'))continue;for(const [p,r] of P[k][kind])put(kind+k+'>'+n,f(p,r))}
   for(let j=k+1;j<4;j++)for(const kj of ['arm','wp'])for(const [p,r] of P[k][kind])for(const [q,u] of P[j][kj])put(kind+k+'x'+kj+j,r+u-Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]))}}
 lines.push(a+': '+(Object.entries(best).sort((x,y)=>y[1][0]-x[1][0]).slice(0,14).map(([k,v])=>`${k} ${v[0]}@${v[1]}`).join(', ')||'clear'))}
/* its second shape: claws, cannons and legs, standing, walking, striking and stamping */
for(const [a,len] of Object.entries({stand:2,'stab right':2.2,'stab left':2.2,stomp:2.1,leap:1})){const best={};
 for(let t=0;t<=len;t+=.05)for(const yw of [-1,-.5,0,.5,1])for(const go of [[0,-1],[1,0],[-1,0],[0,1]]){
  const b={t:t+2,xf:1,hgt:33+(a==='leap'?17:0),gt:t%1,stp:go,leap:a==='leap'?1:0,cnY:yw,cnE:0,halo:1,hsp:0,wa:a.startsWith('stab')?{k:'stab',t,i:a.endsWith('right')?12:13}:a==='stomp'?{k:'stomp',t}:undefined,segs:Array.from({length:20},(_,i)=>({i,yw,el:0}))};
  const put=(k,v)=>{if(v>deep)deep=v;if(v>0.3&&v>(best[k]?.[0]??0))best[k]=[+v.toFixed(1),+t.toFixed(2)]};
  const P={};for(const k of [0,1]){const c=w.warClaw(b,k);P['claw'+k]=[...seg(c.root,c.el,3.2).slice(4),...seg(c.el,c.ha,2.8)];P['cannon'+k]=seg(w.inCannon(b,k,[0,0,-4]),w.inCannon(b,k,[0,0,-30]),2.8)}
  for(const k of [0,1])P['turret'+k]=[-3,3].flatMap(x=>seg(w.inCannon(b,k,[x,9.4,-3]),w.inCannon(b,k,[x,9.4,5]),3.6,4));for(const k of [0,1,2,3]){const l=w.warLeg(b,k);P['leg'+k]=[...seg(l.root,l.knee,3.6).slice(5),...seg(l.knee,l.foot,3.4)];P['knee'+k]=[[w.kneeGun(b,k),4]]}
  const n=Object.keys(P);for(const k of n){for(const [o,f] of [obst[0],['head',(p,r)=>box(p,r,[[-6,6],[23,38],[-10,4]])]])for(const [p,r] of P[k])put(k+'>'+o,f(p,r));
   for(const j of n)if(j>k&&j.at(-1)+k.at(-1)&&!(k.startsWith('knee')&&j==='leg'+k.at(-1)))if(!(k.startsWith('knee')&&j==='leg'+k.at(-1))&&!(j.startsWith('leg')&&k==='knee'+j.at(-1))&&!(k.startsWith('leg')&&j==='knee'+k.at(-1)))for(const [p,r] of P[k])for(const [q,u] of P[j])put(k+'x'+j,r+u-Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]))}}
 lines.push(a+': '+(Object.entries(best).sort((x,y)=>y[1][0]-x[1][0]).slice(0,10).map(([k,v])=>`${k} ${v[0]}@${v[1]}`).join(', ')||'clear'))}
console.log(lines.join('\n'));await s.close();process.exit(deep>2?1:0)
