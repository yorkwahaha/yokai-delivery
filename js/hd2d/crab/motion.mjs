// Source pixels, y down. Affines are global rest → posed, including IK.
const tau=2*Math.PI, clamp=x=>Math.min(1,Math.max(0,x)),ease=x=>(1-Math.cos(Math.PI*clamp(x)))/2
const len=([x,y],[a,b])=>Math.hypot(x-a,y-b)
const angle=([x,y],[a,b])=>Math.atan2(b-y,a-x)
export const apply=([a,b,c,d,x,y],[u,v])=>[a*u+c*v+x,b*u+d*v+y]
const joint=([x,y],[X,Y],r,k=1)=>{
 const a=k*Math.cos(r),b=k*Math.sin(r)
 return [a,b,-b,a,X-a*x+b*y,Y-b*x-a*y]
}
function solve(chain,H,T){
 const {hip:h,knee:k,toe:t}=chain
 const a=len(h,k),b=len(k,t),d=len(H,T),sign=Math.sign((k[0]-h[0])*(t[1]-h[1])-(k[1]-h[1])*(t[0]-h[0]))||1
 // Never add a hinge at full extension. Absorb unreachable travel as foreshortening.
 const stretch=Math.max(1,d/(a+b)),u=a*stretch,v=b*stretch
 const along=(u*u-v*v+d*d)/(2*d),rise=sign*Math.sqrt(Math.max(0,u*u-along*along))
 const x=(T[0]-H[0])/d,y=(T[1]-H[1])/d,K=[H[0]+x*along+y*rise,H[1]+y*along-x*rise]
 return [joint(h,H,angle(H,K)-angle(h,k),stretch),joint(k,K,angle(K,T)-angle(k,t),stretch)]
}
export function action(p){
 if(p.basic)return 'basic'
 if(['tide','rainVortex','tidalFan','tidalFan-reverse'].includes(p.move))return p.phase==='windup'?'charge':'cast'
 return p.move
}
export function track(r,s,e,t,mirror){
 if(s.time===t)return s
 const dt=t-s.time,valid=dt>0&&dt<.25,dx=e.x-s.x,dy=e.y-s.y
 const dist=valid?Math.hypot(dx,dy):0
 const step=dist<Math.max(12,dt*350)?dist:0
 s.phase=((s.phase||0)+step/r.stride)%1
 const blend=valid?1-Math.exp(-dt*18):1
 s.speed=(s.speed||0)+(Math.min(1,step/(dt*46||1))-(s.speed||0))*blend
 if(step>.01){s.dx=dx/step*mirror;s.dy=dy/step}
 s.dt=valid?dt:0;s.x=e.x;s.y=e.y;s.time=t
 return s
}
export function envelope(p){
 const u=clamp(p.u||0),a=action(p)
 if(a==='hurt')return [0,0,Math.sin(Math.PI*Math.sqrt(u)),0]
 if(!['basic','charge','cast'].includes(a))return [0,0,0,0]
 const charge=p.phase==='windup'?ease(u):p.phase==='active'?1-ease(u/.36):0
 const thrust=p.phase==='active'?ease(u/.32)*(1-.62*ease((u-.32)/.68)):p.phase==='recovery'?.38*(1-ease(u)):0
 return [charge,thrust,0,a==='basic'?charge+thrust:0]
}
// B2. Rest-relative channels in the original NB3 bind space. Shoulder and
// palm headings are measured from the shell, the moving jaw from its palm.
// weight, shell x/y/roll, near shoulder/palm/jaw, far shoulder/palm/jaw.
const rest=[0,0,0,0,0,0,0,0,0,0]
const draw=[1,-31,21,-.064,.55,.72,-.71,-.21,-.38,.20]
const reach=[1,43,-9,.071,-.44,-.94,-.47,-.28,-.72,.26]
const bite=[1,57,10,.088,-.53,-1.06,.176,-.33,-.88,.17]
const brake=[1,33,18,.048,-.37,-.84,.15,-.21,-.55,.07]
const load=[1,-9,28,.016,1.05,2.92,-.50,-1.03,-2.79,.45]
const crest=[1,-15,14,-.036,.97,2.65,-.33,-.59,-1.66,.30]
const fan=[1,36,13,.061,-.29,-.65,.15,-.48,-1.01,-.14]
const wave=[1,24,26,.024,-.19,-.38,.15,.15,.36,-.14]
const whirl=[1,9,7,-.018,.44,.98,-.12,-.42,-1.21,.16]
const blend=(a,b,f)=>a.map((v,i)=>v+(b[i]-v)*f)
function arc(u,...keys){
 for(let i=1;i<keys.length;i++){
  const [t,a]=keys[i-1],[end,b]=keys[i]
  if(u<=end)return blend(a,b,ease((u-t)/(end-t)))
 }
 return keys.at(-1)[1]
}
export function strike(p){
 const u=clamp(p.u||0),wind=p.phase==='windup',active=p.phase==='active'
 if(p.basic){
  if(wind)return arc(u,[0,rest],[.57,draw],[1,reach])
  if(active)return arc(u,[0,reach],[.46,bite],[.78,bite],[1,brake])
  return arc(u,[0,brake],[.74,[1,-8,-4,-.02,.09,.15,-.09,.05,.07,.05]],[1,rest])
 }
 const reverse=p.move==='tidalFan-reverse',vortex=p.move==='rainVortex',tide=p.move==='tide'
 if(!reverse&&!vortex&&!tide&&p.move!=='tidalFan')return rest
 const end=tide?wave:vortex?whirl:reverse?[1,-23,15,-.052,.18,.42,.13,.36,.61,-.14]:fan
 if(wind){
  if(reverse)return blend(fan,[1,9,21,.05,.45,.6,-.31,-.79,-2.12,.41],ease(u))
  return arc(u,[0,rest],[.18,[1,0,17,.021,-.06,-.14,-.12,.07,.11,.12]],[.72,crest],[1,load])
 }
 if(active){
  if(reverse)return arc(u,[0,strike({...p,phase:'windup',u:1})],[.63,end],[1,end])
  if(tide)return arc(u,[0,load],[.23,[1,32,-23,-.03,.54,1.32,-.43,-.56,-1.44,.44]],[.46,end],[1,end])
  if(vortex)return arc(u,[0,load],[.28,[1,17,-14,.09,.36,.58,-.36,-1,-2.6,.45]],[.62,[1,-22,8,-.08,.91,2.01,-.34,-.2,-.43,.12]],[1,end])
  return arc(u,[0,load],[.35,[1,15,-14,-.052,.86,2.25,-.53,.13,.43,-.14]],[.81,end],[1,end])
 }
 return blend(end,rest,ease(u/.89))
}
// B3. Fitted to real A motion-manifest key poses & rhythms (zero generic double-claw raise).
// Channels: [weight, shellDx, shellDy, shellRoll, armL, palmL_shellRel, jawL, armR, palmR_shellRel, jawR]
// Near claw = L (side +1): +CW swings outward-left/up (shoulder ~9:30 at +0.98/+2.10, overhead ~11:00 at +1.34/+2.82),
//                          -CCW sweeps across chest/face (~-0.78/-1.42); jawL - opens, + shuts.
// Far  claw = R (side -1): -CCW extends outward-right (~3:00 at -0.84/-1.82) or up by right brow (~2:00 at -1.18/-2.45),
//                          +CW tucks inward/low; jawR + opens, - shuts.
const b3FanPrep0   =[1, -6,  4,-.014,  .28,  .56,-.10,  .04,  .06,-.02]
const b3FanPrep1   =[1,-16,  8,-.038,  .84, 1.82,-.26,  .08,  .12,-.04]
const b3FanPrep2   =[1,-24, 10,-.054, 1.02, 2.22,-.32,  .12,  .16,-.04]
const b3FanLaunch  =[1,-14,  8,-.036,  .96, 2.08,-.28,  .06,  .08,-.02]
const b3FanSweep   =[1, 34, 15, .072, -.78,-1.44, .14, -.18, -.26, .06]
const b3FanEnd     =[1, 38, 17, .078, -.82,-1.52, .16, -.20, -.28, .04]

const b3RevPrep1   =[1, 14,  8, .034, -.52, -.98,-.10, -.58,-1.22, .22]
const b3RevPrep2   =[1, 24,  8, .054, -.74,-1.36,-.16,-1.16,-2.42, .32]
const b3RevMid     =[1,  4,  8, .004, -.14, -.26,-.24, -.94,-1.96, .28]
const b3RevOut     =[1,-22, 10,-.052,  .98, 2.16,-.30, -.76,-1.64, .26]

const b3TidePrep1  =[1, -8,  0,-.026, 1.06, 2.28,-.22,  .06,  .08,-.04]
const b3TidePeak   =[1,-14,-16,-.052, 1.56, 3.24,-.30,  .08,  .12,-.06]
const b3TideDrop   =[1,  0,  4,-.010,  .96, 2.02,-.20,  .10,  .14,-.04]
const b3TideSlam   =[1, 14, 34, .038, -.22, -.34, .16,  .14,  .18,-.06]
const b3TideHold   =[1, 10, 28, .028, -.16, -.24, .12,  .12,  .14,-.04]

const b3VortTuck1  =[1,  0, 12, .000, -.32, -.60, .08,  .30,  .54,-.08]
const b3VortTuck2  =[1,  0, 18, .000, -.48, -.88, .14,  .44,  .78,-.14]
const b3VortWide   =[1,  0,-14, .000,  .98, 2.12,-.34, -.86,-1.86, .34]
const b3VortPulse  =[1,  0,-11, .000, 1.02, 2.18,-.36, -.90,-1.92, .36]

export function strikeB3(p){
 const u=clamp(p.u||0),wind=p.phase==='windup',active=p.phase==='active'
 // Preserve B2 forward-snip basic attack verbatim.
 if(p.basic)return strike(p)
 const m=p.move
 if(m==='tidalFan'){
  if(wind)return arc(u,[0,rest],[.24,b3FanPrep0],[.60,b3FanPrep1],[1,b3FanPrep2])
  if(active)return arc(u,[0,b3FanPrep2],[.36,b3FanLaunch],[.60,b3FanSweep],[1,b3FanEnd])
  return arc(u,[0,b3FanEnd],[.42,b3FanSweep],[1,rest])
 }
 if(m==='tidalFan-reverse'){
  if(wind)return arc(u,[0,rest],[.24,[1,5,4,.012,-.18,-.34,-.04,-.18,-.36,.08]],[.62,b3RevPrep1],[1,b3RevPrep2])
  if(active)return arc(u,[0,b3RevPrep2],[.46,b3RevPrep2],[.66,b3RevMid],[.84,b3RevOut],[1,b3RevOut])
  return arc(u,[0,b3RevOut],[.46,b3RevOut],[1,rest])
 }
 if(m==='tide'){
  if(wind)return arc(u,[0,rest],[.22,[1,-2,6,-.006,.18,.36,-.06,.04,.06,-.02]],[.58,b3TidePrep1],[1,b3TidePeak])
  if(active)return arc(u,[0,b3TidePeak],[.34,b3TidePeak],[.56,b3TideDrop],[.80,b3TideSlam],[1,b3TideSlam])
  return arc(u,[0,b3TideSlam],[.46,b3TideHold],[1,rest])
 }
 if(m==='rainVortex'){
  if(wind)return arc(u,[0,rest],[.26,[1,0,6,0,-.14,-.26,.04,.12,.22,-.04]],[.62,b3VortTuck1],[1,b3VortTuck2])
  if(active)return arc(u,[0,b3VortTuck2],[.18,b3VortWide],[.56,b3VortPulse],[1,b3VortWide])
  return arc(u,[0,b3VortWide],[.50,b3VortWide],[1,rest])
 }
 return rest
}
// Smooth interruptions (e.g. flash replacing recovery) without mutating simulation time.
export function livePose(r,s,p){
 if(s.sampled!==s.time){
  const goal=s.b3?[0,0,0,0]:envelope(p)
  const mix=s.dt?1-Math.exp(-s.dt*32):1
  s.envelope=goal.map((v,i)=>v*mix+(1-mix)*(s.envelope?.[i]??v))
  if(s.b3){
   const v=strikeB3(p)
   // Follow real attack keyframes directly; ease smoothly back to neutral/walk outside attacks.
   s.drive=s.drive&&s.dt&&!v[0]?blend(s.drive,v,1-Math.exp(-s.dt*22)):v
  }else if(s.b2){
   const v=strike(p)
   // Follow the short contact window exactly. Ease out only on interruption.
   s.drive=s.drive&&s.dt&&!v[0]?blend(s.drive,v,1-Math.exp(-s.dt*24)):v
  }
  s.sampled=s.time
 }
 return pose(r,s,p)
}
export function pose(r,s,p){
 const b3=!!s.b3
 const rawA=action(p)
 // B3: no standalone hurt action (hit flash never replaces attack, walk, or neutral rest).
 const a=b3&&rawA==='hurt'?(s.speed>0.05?'walk':'idle'):rawA
 const t=s.time,step=s.phase*tau,w=s.speed||0,breath=b3?0:Math.sin(t*tau/2.65)
 const [up,hit,hurt,basic]=b3?[0,0,0,0]:(s.envelope||envelope(p)),back=p.move==='tidalFan-reverse'?-1:1
 const lift=up*.60+hit
 const sway=6*w*Math.sin(step)+back*(up*-7+hit*12)-hurt*11
 const bob=breath*5*(1-w*.5)+w*9*Math.cos(2*step-.36)+up*13-hit*17-hurt*9
 let roll=.007*breath+.021*w*Math.sin(step-.35)+back*(.025*up-.033*hit)-.033*hurt
 const drive=b3?(s.drive||strikeB3(p)):s.b2?(s.drive||strike(p)):null
 const m={},shell=r.parts.find(l=>!l.parent)
 const amount=drive?.[0]||0
 roll=roll*(1-amount)+(drive?.[3]||0)
 m[shell.id]=joint(shell.pivot,[shell.pivot[0]+sway*(1-amount)+(drive?.[1]||0),shell.pivot[1]+bob*(1-amount)+(drive?.[2]||0)],roll)
 const feet=[]
 for(const leg of r.legs){
  const f=(s.phase+leg.shift)%1,D=r.duty,z=(f-D)/(1-D)
  // Equal velocity through touchdown and lift-off. Swing uses a smooth return arc.
  const q=(D/2-f+(z>0?z*z*(3-2*z):0))*w*r.stride*r.visible/r.world
  const T=[leg.toe[0]+q*(s.dx??1),leg.toe[1]+q*(s.dy??0)*.43-(z>0?Math.sin(z*Math.PI)**2*41*w:0)]
  const H=apply(m[shell.id],leg.hip)
  ;[m[leg.id],m[leg.id+'Tip']]=solve(leg,H,T)
  feet.push({id:leg.id,T,stance:z<=0})
 }
 const angles={[shell.id]:roll}
 for(const l of r.parts){
  if(m[l.id])continue
  const side=l.side,lead=side===back?1:.66
  const swing=side*w*.055*Math.sin(step-.58)
  const power=lift*(a==='basic'?lead*.55:1)
  let delta=l.channel==='socket'?0:l.channel==='bib'?-.044*breath-.092*w*Math.sin(step-.6)+.12*hit-(b3?amount*roll*1.4:0):
   l.channel==='arm'?swing+side*(.019*breath+.32*power-.055*hurt):
   l.channel==='palm'?side*(.028*Math.sin(t*2.37-.65)*(b3?0:1)+.86*power-.085*hurt)+swing*.35:
   b3?0:side*(-.023-.023*Math.sin(t*2.37-1.3)-.105*up+.031*hit+.06*basic)
  if(amount){
   const i=side===1?4:7
   if(l.channel==='arm')delta=delta*(1-amount)+drive[i]
   if(l.channel==='palm')delta=delta*(1-amount)+drive[i+1]-drive[i]
   if(l.channel==='finger')delta=delta*(1-amount)+drive[i+2]
  }
  angles[l.id]=angles[l.parent]+delta
  m[l.id]=joint(l.pivot,apply(m[l.parent],l.pivot),angles[l.id])
 }
 return {m,feet,action:a,phase:s.phase}
}
