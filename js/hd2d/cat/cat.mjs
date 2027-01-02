import {previewPose} from './motion.mjs?v=20270102';
import {apply,poseFromChannels} from './rig-pose.mjs?v=20270102';
const load=async src=>{const im=new Image();im.src=src;await im.decode();return im};
export async function init(s){
 const [rig,im,ink,flame]=await Promise.all([
  fetch('assets/img/stages/night-town/bosses/dual-lantern-nekomata/rig.json').then(r=>r.json()),load('assets/img/stages/night-town/bosses/dual-lantern-nekomata/rig-atlas.webp'),
  load('assets/img/stages/sakura-pass/bosses/sakura-tengu/sakura-tengu__telegraph-atlas.webp'),
  load('assets/img/vfx/raster/fire_orbit_l2.webp')]);
 const scale=148/rig.visible, size=1024*scale;
 im.rig8={rig};
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const point=(a,d,theta)=>({x:a.x+d*Math.cos(theta),y:a.y+d*Math.sin(theta)});
 const clamp=u=>Math.min(1,Math.max(0,u));
 // Only the two special casts share the W2 special cooldown. The two paws are one basic.
 s.step=(e,p,dt,o)=>{
   const out={};
   if(o.paused||e.hp<=0||e.dying||e.shield)return out;
   const off=o.bossVisualFootOffsetY,f={x:e.x,y:e.y+off},gap=dist(f,p);
   const b=window.BOSS_BASIC_ATTACK.profile(e);
   const clear=(a,z,r)=>!o.escapeBlocked(z.x,z.y,r,a.x,a.y);
   let h=e.hazard;
   e.attackCd=Math.max(0,e.attackCd-dt);
   e.pawCd=Math.max(0,(e.pawCd||0)-dt);
   if(!h){
     if(gap>340)return out;
     const angle=Math.atan2(p.y-f.y,p.x-f.x),flip=p.x<f.x?-1:1;
     let action,targets,r,duration,damage;
     if(e.attackCd<=0){
       if(!e.fireNext){
         let z=f;
         for(let d=5;d<=Math.min(gap+64,310);d+=5){
           const next=point(f,d,angle);
           if(o.blocked(next.x,next.y-off,32)||o.escapeBlocked(next.x,next.y,22))break;
           z=next;
         }
         if(dist(f,z)>=62){
           action='pounce';targets=[z];duration=1.35;r=76;damage=18;
         }
       }
       if(!action){
         action='wisp';duration=1.4;r=57;damage=20;
         // Paired, locked destinations. Rotate around the target to avoid walls.
         for(let j=0;j<8&&!targets;j++){
           const a=angle+Math.PI*.5+j*Math.PI/8;
           const pair=[point(p,-46,a),point(p,46,a)];
           if(pair.every(z=>!o.escapeBlocked(z.x,z.y,10)))targets=pair;
         }
         targets??=[{x:p.x,y:p.y},point(p,Math.min(42,gap),angle+Math.PI)];
         if(o.escapeBlocked(targets[1].x,targets[1].y,10))targets[1]={...targets[0]};
       }
       e.fireNext=action==='pounce';
     }else if(!e.pawCd&&gap<=b.reach&&clear(f,p,6)){
       action='claw';duration=1.15;damage=b.damage;r=55;
       const center=point(f,43,angle);
       targets=[point(center,12,angle+Math.PI/2),point(center,-12,angle+Math.PI/2)];
     }else return out;
     e.faceAng=angle;
     e.hazard={kind:'cat-'+action,cat:true,action,phase:'telegraph',t:0,duration,u:0,angle,flip,targets,r,damage,f,off,beats:0,
       times:action==='claw'?[.44,.66]:[action==='pounce'?.8:.87]};
     out.started=true;return out;
   }
   h.t+=dt;
   const u=h.u=clamp(h.t/h.duration);
   const {action,targets}=h;
   h.phase=u<(action==='claw'?.24:action==='pounce'?.3:.48)?'telegraph':u<h.times.at(-1)+.06?'active':'recovery';
   if(action==='pounce'){
     const a=clamp((u-.30)/.50),t=a*a*(3-2*a);
     e.x=h.f.x+(targets[0].x-h.f.x)*t;
     e.y=h.f.y+(targets[0].y-h.f.y)*t-h.off;
     h.lift=58*Math.sin(Math.PI*a);
   }
   if(action==='wisp'&&u>=.66&&!h.fired){
     h.fired=true;out.cast=true;
     const pose=previewPose(rig,'wisp',.66);
     h.sources=['lantern_L','lantern_R'].map((id,i)=>{
       const [x,y]=apply(pose.m[id],i?[597,263]:[132,365]);
       return {x:h.f.x+h.flip*(x-rig.anchor[0])*scale,y:h.f.y,height:(rig.anchor[1]-y)*scale};
     });
   }
   while(h.beats<h.times.length&&u>=h.times[h.beats]){
     const i=h.beats++;
     const zones=action==='claw'?[targets[i]]:targets;
     out.impact=true;
     if(!h.hit&&zones.some(z=>dist(z,p)<=h.r)&&(action!=='claw'||clear(h.f,p,6))){
       h.hit=true;
       out.hit={kind:h.kind,damage:h.damage,x:zones[0].x,y:zones[0].y};
     }
   }
   if(u>=1){
     if(action==='claw')e.pawCd=b.cooldown;
     else e.attackCd=3.5;
     delete e.hazard;out.finished=true;
   }
   return out;
 };
 s.publish=(e,p,spatial,sort,off)=>{
   if(e.dying||e.hp<=0)return;
   const h=e.hazard;
   const dx=e.x-(e.lastX8??e.x),dy=e.y-(e.lastY8??e.y);
   e.lastX8=e.x;e.lastY8=e.y;
   if(!h)e.stride8=((e.stride8||0)+Math.hypot(dx,dy)/(scale*116/rig.duty))%1;
   const flip=h?.flip??(Math.abs(dx)>.01?Math.sign(dx):p.x<e.x?-1:1);
   const act=h?.action||(e.walking?'chase':'neutral');
   let pose=previewPose(rig,act,Math.min(.99999,h?.u??e.stride8??0));
   if(s.variant==='C'&&act!=='neutral'){
     const look=Math.atan2((p.y-e.y-off)*.60,Math.abs(p.x-e.x)+48);
     pose=poseFromChannels(rig,{...pose.channels,head:(pose.channels.head||0)+look*.18+(h?-.12*Math.sin(h.u*Math.PI):0)},pose);
   }
   im.rig8.current=pose;im.rig8.flip=flip;
   const lift=h?.lift||0,k=1-lift/180;
   spatial.shadow(e.x,e.y+off,52*k,21*k,.38*k);
   spatial.sprite(e,e.x,e.y+off,sort,im,{
     dx:-size/2+(512-rig.anchor[0])*scale*flip,dy:-rig.anchor[1]*scale,dw:size,dh:size,u:0,v:0,uw:1,vh:1
   },{kind:'boss',phase:act,pass:spatial.Pass.actor,white:e.flash>0?.75:0,height:lift/.8,alpha:e.vanish??1});
 };
 s.effects=(e,spatial)=>{
   const h=e.hazard;
   if(!h?.cat||e.hp<=0||e.dying)return;
   const {targets,action,u,r}=h;
   const sprite=(z,img,w,opts,box={})=>spatial.sprite(null,z.x,z.y,z.y,img,
     {dx:-w/2,dy:-w/2,dw:w,dh:w,...box},{kind:'cat-effect',phase:action,pass:spatial.Pass.warning,...opts});
   const cell=(z,col,w,opts)=>sprite(z,ink,w,opts,{u:col/4,v:.5,uw:.25,vh:.5});
   for(let i=0;i<targets.length;i++){
     const z=targets[i],t=h.times[action==='claw'?i:0],age=u-t;
     if(age<0){if(action==='wisp')window.M7.disk(spatial,z,r,u/t);
     }else if(age<.125){
       cell(z,3,r*2.25,{pass:spatial.Pass.air,angle:h.angle+(i?-.9:.9),alpha:1-age/.125,white:.36});
       if(action==='wisp')sprite(z,flame,118,{pass:spatial.Pass.air,height:28,alpha:1-age/.125});
     }
     if(action==='wisp'&&h.fired&&age<0){
       const a=h.sources[i],t=clamp((u-.66)/.21);
       for(const lag of [.12,.06,0]){
         const q=clamp(t-lag),f={x:a.x+(z.x-a.x)*q,y:a.y+(z.y-a.y)*q};
         // Diverging arcs clear the face; both terminate on the locked circles.
         const arch=Math.sin(Math.PI*q);
         f.x+=(i?1:-1)*h.flip*30*arch;
         sprite(f,flame,50-166*lag,{pass:spatial.Pass.air,height:(a.height*(1-q)+(i?134:96)*arch)/.8,alpha:1-lag*5});
       }
     }
   }
 };
}
