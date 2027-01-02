'use strict';
M7.refineHarbor=true;
(()=>{
 const L=M7;
 const clamp=x=>Math.min(1,Math.max(0,x)),PI=Math.PI;
 const clips={run:[12,210,396],idle:[12,240,410],'basic-attack':[10,216,382],'slam-charge':[8,235,438]};
 const load=src=>{const i=new Image();i.src=src;i.decode().catch(()=>{});return i};
 L.need(1,()=>{const frames=[];for(const [name,a] of Object.entries(clips))
   a.push(Array.from({length:a[0]},(_,i)=>decode('assets/img/stages/night-town/bosses/stone-lion/'+name+'/key'+String(i).padStart(2,'0')+'.webp')));function decode(src){const i=new Image();i.src=src;frames.push(i.decode());return i}return Promise.all(frames)});
 const sound={
   Bell:'enemies/kyoto-crow-bell-courier/kyoto-crow-bell-courier__rally-warning',
   Stone:'enemies/yomi-cinder-priestess/yomi-cinder-priestess__fault-line-impact',
   Scrape:'enemies/yomi-cinder-priestess/yomi-cinder-priestess__fault-line-warning',
   Crash:'system/system__shield-break',Paw:'skills/shikigami/shikigami__attack',
   Claw:'enemies/snow-mountain-lion/snow-mountain-lion__blizzard-claws-impact',
   Gather:'skills/fire/fire__cast__tier01-04',Fire:'skills/fire/fire__ball__lv05',
   Ember:'skills/seal-nail/seal-nail__burst',Leap:'world/world__dash',Land:'skills/seal-nail/seal-nail__drop',
   Slice:'skills/boomerang/boomerang__cast',Crush:'player/player__hit-heavy'
 };
 function cue(id,v=.5){
   AUDIO.playOptionalCue('M7'+id,'assets/audio/sfx/'+sound[id]+'.mp3',v);
 }
 L.roster=e=>{
   const id=e.trialBoss?.id,gate=e.bossIndex===2;
   if(id==='stone-lion'){
     e.lion95=true;
     e.trialBoss={...e.trialBoss,attacks:gate?['charge','slam']:['slam']};
   }
   if(e.stageId==='rain-port')port.roster(e);
   if(id==='bamboo-boar'&&gate)e.bambooAttack=1;
 };
 L.basic=(e,out,t)=>{
   const id=e.trialBoss?.id;
   if(out.started){
     if(e.lion95)cue('Paw');
     if(id==='ink-bamboo-witch')cue('Slice',.3);
   }
   if(e.stageId==='rain-port')port.basic(e,out);
   if(out.hit&&e.lion95)cue('Crush',.32);
 };
 // The landing point is locked once. The paw, not the middle of the torso,
 // arrives at it. Test the whole approach against scenery before committing.
 function bound(e,p,h,o){
   const off=o.bossVisualFootOffsetY,dx=p.x-e.x,dy=p.y-e.y-off;
   const d=Math.hypot(dx,dy),a=h.angle=Math.atan2(dy,dx);
   const x=Math.cos(a),y=Math.sin(a);
   let step=0;
   while(step+6<d-55&&!o.blocked(e.x+x*(step+6),e.y+y*(step+6),34)
         &&!o.escapeBlocked(e.x+x*(step+6),e.y+off+y*(step+6),18))step+=6;
   h.origin95=[e.x,e.y];h.dx95=x*step;h.dy95=y*step;
   h.x=e.x+x*Math.min(d,step+55);h.y=e.y+off+y*Math.min(d,step+55);
   h.r=112;
   cue('Bell',.42);
 }
 L.prepare=(e,p,o,dt)=>{
   if(e.stageId==='rain-port')return port.prepare(e,p,o,dt);
   const h=e.hazard;
   if(!h)return;
   if(e.lion95&&h.kind==='slam'&&h.phase==='telegraph'&&h.origin95){
     const u=clamp(((h.t+dt)/h.duration-.56)/.44);
     e.x=h.origin95[0]+u*h.dx95;e.y=h.origin95[1]+u*h.dy95;
     h.lift=68*4*u*(1-u);
   }
   // W3 circles behind the three sprouts to line up its next charge.
   if(h.flank95!=null&&h.phase==='telegraph'){
     const x=e.x+Math.cos(h.flank95)*150*dt,y=e.y+Math.sin(h.flank95)*150*dt;
     if(!o.blocked(x,y,36)){e.x=x;e.y=y}
   }
 };
 L.observe=(e,out,t,p,o,prev,phase)=>{
   const z=e.hazard,gate=e.bossIndex===2,id=e.trialBoss?.id;
   if(z&&z!==prev){
     // W3 reads the escape from the roots, commits once to an intercept
     // and never homes after the painted corridor is published.
     if(gate&&z.kind==='sakuraBloom')e.root95={x:p.x,y:p.y};
     if(gate&&z.kind==='sakuraRush'&&e.root95){
       const vx=p.x-e.root95.x,vy=p.y-e.root95.y;
       delete e.root95;
       const f=Math.min(.45,105/Math.max(1,Math.hypot(vx,vy)));
       const x=p.x+vx*f-z.x,y=p.y+vy*f-z.y;
       const angle=Math.atan2(y,x),range=Math.min(z.speed*z.activeDuration,Math.hypot(x,y)+68);
       let len=0;
       while(len+6<=range&&!o.blocked(e.x+Math.cos(angle)*(len+6),e.y+Math.sin(angle)*(len+6),32))len+=6;
       if(len>=Math.hypot(x,y)-30&&len>90){
         z.angle=e.faceAng=angle;z.length=len;
       }
     }
     if(e.lion95){
       if(z.kind==='slam')bound(e,p,z,o);
       if(z.kind==='charge'){
         z.wall95=z.length<Math.min(550,Math.hypot(p.x-z.x,p.y-z.y)+175);
         z.length=Math.min(z.length,550,Math.hypot(p.x-z.x,p.y-z.y)+175);
         cue('Scrape');
       }
     }
     if(e.cat8&&z.action==='wisp')cue('Gather');
     if(e.cat8&&z.action==='claw')cue('Slice',.35);
     if(id==='bamboo-boar'&&gate&&z.kind==='bambooShoots'){
       const a=Math.atan2(p.y-e.y,p.x-e.x);
       z.flank95=a+(o.blocked(e.x-96*Math.sin(a),e.y+96*Math.cos(a),32)?-1:1)*PI/2;
       z.from95=[e.x,e.y];
     }
   }
   if(e.cat8){
     if(out?.cast)cue('Fire');
     if(z?.action==='pounce'&&z.phase==='active'&&phase==='telegraph')cue('Leap');
     if(out?.impact){cue(z.action==='wisp'?'Ember':z.action==='pounce'?'Land':'Claw');if(z.action==='pounce')RENDERER.triggerShake(4)}
   }
   if(z?.phase==='active'&&phase==='telegraph'&&e.lion95){
     cue(z.kind==='slam'?'Stone':'Leap',.72);if(z.kind==='slam')RENDERER.triggerShake(5);
   }
   if(z?.phase==='recovery'&&phase==='active'){
     if(z.cutoff||(z.flank95!=null&&z.strike===3)){
       e.follow95=true;
     }
     if(e.stageId==='sakura-pass'&&gate&&z.kind==='sakuraBloom')e.follow95=true;
     if(e.lion95&&z.wall95){z.duration=2.1;cue('Crash');RENDERER.triggerShake(6)}
     if(!e.final&&!e.follow95&&!z.staggerNextShoot&&!z.staggerNextFan&&!z.hit)z.open95=true;
   }
   if(!z&&prev&&e.follow95){e.attackCd=.18;delete e.follow95;}
   if(z?.open95&&z.phase!=='recovery')delete z.open95;
   if(e.stageId==='rain-port')port.observe(e,out,p,o,prev,phase);
 };
 L.lion=(e,p,s,sort,off,t)=>{
   const h=e.hazard,b=e.genericBasicVisual;
   const u=h?clamp(h.t/h.duration):0;
   const run=h?.kind==='charge'&&h.phase==='active';
   const moving=run||(!h&&!b&&e.walking);
   let clip=moving?'run':'idle',frame=moving?Math.floor(t*(run?26:12))%12:Math.abs(Math.floor(t*8)%22-11);
   if(h?.phase==='telegraph'){
     clip='slam-charge';frame=Math.min(7,Math.floor(u*13));
   }else if(h?.kind==='slam'&&h.phase==='active'){clip='basic-attack';frame=5+Math.round(4*u)}
   else if(b){clip='basic-attack';frame=b.phase==='windup'?Math.floor(5*b.u):b.phase==='active'?5:6+Math.round(3*b.u)}
   if(clip!==e.clip95){e.clip95=clip}
   const [,ax,ay,frames]=clips[clip],img=frames[frame];
   const flip=Math.cos(h?.angle??(b?e.genericBasic.lockAng:e.faceAng)??0)<0?-1:1;
   const scale=.515,lift=h?.lift||0;
   s.shadow(e.x,e.y+off,54-lift*.24,19,.36);
   s.sprite(e,e.x,e.y+off,sort,img,{dx:-ax*scale,dy:-ay*scale,dw:img.width*scale,dh:img.height*scale,u:0,v:0,uw:1,vh:1},
     {kind:'boss',phase:clip,pass:s.Pass.actor,scaleX:flip,white:e.flash>0?.65:0,height:lift/.8,alpha:e.vanish??1});
 };
 // Reuse the town paintings. Only masks are geometric. Bake once using the
 // game's own composer and submit every image through the HD texture ledger.
 const town='assets/img/stages/night-town/bosses/night-town-boss/vfx/night-town-boss__';
 const brush=load(town+'charge-single-b13.webp?v=b13-single1');
 const rock=load(town+'slam-earth-warning.webp?v=20261031-charge-path1');
 const alpha=u=>.65+.30*clamp(u);
 function stamp(s,img,x,y,w,d,a,u){
   s.sprite(null,x,y,y,img,{dx:-w/2,dy:-d/2,dw:w,dh:d,u:0,v:0,uw:1,vh:1},
     {kind:'ink-warning',pass:s.Pass.warning,angle:a,alpha:alpha(u)});
 }
 L.disk=(s,z,r,u)=>stamp(s,rock,z.x,z.y,r*2.29,r*2.62,0,u);
 function strip(s,x,y,a,len,r,u){
   stamp(s,brush,x+Math.cos(a)*len/2,y+Math.sin(a)*len/2,len+2*r,2.12*r,a,u);
 }
 L.inkCell=(row)=>{
   if(!['laneBody','rayRibbon','laneCap','chevron'].includes(row.cell))return;
   if(row.cell==='laneCap'||row.cell==='chevron'||row.blend==='lighter'){row.alpha=0;return}
   row.image=brush;row.sw=0;row.h*=row.cell==='rayRibbon'?.8:.9;
 };
 const port=createHarborMoves({L,cue,stamp,strip,brush,rock,clamp,PI},L.refineHarbor);
 L.harborCurrent=port.current;
 L.warn=(e,ctx,s)=>{
   const h=e.hazard;
   if(L.refineHarbor&&s&&e.stageId==='rain-port'&&h?.kind==='harborDive'&&h.phase==='warn')
     return port.dive(s,h);
   if(!s||!h||h.trial||h.parryCharge||h.phase!=='telegraph'||h.r4)return false;
   const u=h.warningDuration?1-h.remaining/h.warningDuration:h.t/h.duration;
   const {x,y,angle:a,kind:k}=h;
   const tell=()=>{
     if(h.tell95!==h.strike+':'+h.sweepPass){
       h.tell95=h.strike+':'+h.sweepPass;
     }
     return true;
   };
   if(e.lion95&&k==='charge'){strip(s,x,y,a,h.length,h.r,u);return tell()}
   if(e.lion95&&k==='slam'){L.disk(s,h,h.r,u);return tell()}
   if(e.stageId==='rain-port')return port.warn(e,s,u,tell);
   if(k==='sakuraRush'){strip(s,x,y,a,h.length,h.r+18,u);return tell()}
   if(k==='sakuraFan'){for(const b of h.shots)if(b.limit>0)strip(s,x,y,b.angle,b.limit,h.r+18,u);return tell()}
   if(k==='sakuraBloom'){for(const m of h.marks)L.disk(s,m,h.r+18,u-m.delay);return tell()}
   if(k==='bambooShoots'&&h.zones?.length){
     for(const z of h.zones)L.disk(s,z,z.rx,u);return tell();
   }
   if(k==='bambooCut'&&h.zones?.length){
     for(const z of h.zones)stamp(s,brush,z.x,z.y,2*Math.max(z.rx,z.ry),2.12*Math.min(z.rx,z.ry),z.rx>z.ry?0:PI/2,u);
     return tell();
   }
   return false;
 };
})();
