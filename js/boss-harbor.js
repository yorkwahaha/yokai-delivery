'use strict';
window.createHarborMoves = function({L,cue,stamp,strip,brush,rock,clamp,PI}, refined){
 const crab='tide-crab',ship='shipwreck-princess';
 const sounds={
   Clack:'skills/hamaya/hamaya__impact',
   Oar:'enemies/ferry-ferryman/ferry-ferryman__oar-sweep-warning',
   Row:'enemies/ferry-ferryman/ferry-ferryman__oar-sweep-impact',
   Ghost:'enemies/ferry-drowned-maiden/ferry-drowned-maiden__spirit-tide-warning',
   Breaker:'stages/rain-port/rain-port__shore-impact'
 };
 const path=k=>'assets/audio/sfx/'+sounds[k]+'.mp3';
 function play(k,v){
   AUDIO.playOptionalCue('M7Port'+k,path(k),v);
 }
 function roster(e){
   const id=e.trialBoss?.id;
   if(e.final||!(id===crab||id===ship))return;
   const gate=e.bossIndex===2;
   if(!refined){
     if(gate||id===ship)e.trialBoss={...e.trialBoss,attacks:gate?['tide','tidalFan']:['rainVortex','tide']};
     return;
   }
   e.trialBoss={...e.trialBoss,attacks:[id===ship?'rainVortex':gate?'tide':'tidalFan']};
   for(const k of id===ship?['Ghost','Row','Oar']:gate?['Breaker','Clack','Oar']:['Clack','Oar'])
     AUDIO.preloadOptionalCue(path(k));
 }
 function basic(e,out){
   if(e.trialBoss?.id===ship){
     if(out.started)refined?play('Oar',.38):cue('Slice',.3);
     if(refined&&out.hit)play('Row',.4);
   }else if(e.trialBoss?.id===crab){
     if(out.started)play('Oar',e.bossIndex===2&&refined ? .55 : .36);
     if(out.hit)play('Clack',.5);
   }
 }
 // Test the whole route, including the hull, before publishing a lock.
 function course(e,dx,dy,o){
   const n=Math.ceil(Math.hypot(dx,dy)/8);
   let i=0;
   while(i<n&&!o.blocked(e.x+dx*(i+1)/n,e.y+dy*(i+1)/n,36))i++;
   return {x:e.x,y:e.y,dx:dx*i/(n||1),dy:dy*i/(n||1)};
 }
 function lock(e,h,p,o){
   const c=Math.cos(h.angle),s=Math.sin(h.angle);
   const gap=Math.hypot(e.x-p.x,e.y-p.y);
   e.faceAng=h.angle;
   if(h.kind==='tidalFan'){
     // Both passes share a fixed origin and heading. Never turn to catch
     // someone who committed to moving behind the raised pincer.
     h.r=286;
     play('Clack',.34);
   }else if(h.kind==='rainVortex'){
     // A fast hull trails three delayed spouts. Only the painted wake hurts.
     // At the quay turn broadside instead. Lock the row parallel to
     // the chosen course, never rotate it after displaying the first mark.
     const dist=gap+148;
     h.route=course(e,dist*c,dist*s,o);
     let ax=c,ay=s;
     if(Math.hypot(h.route.dx,h.route.dy)<gap+48){
       for(const side of [1,-1]){
         const lateral=course(e,-s*side*200,c*side*200,o);
         if(Math.hypot(lateral.dx,lateral.dy)>Math.hypot(h.route.dx,h.route.dy)){
           h.route=lateral;ax=-s*side;ay=c*side;
         }
       }
     }
     e.faceAng=Math.atan2(ay,ax);
     const marks=[];
     for(const along of [-92,0,92]){
       const x=p.x+ax*along,y=p.y+ay*along;
       if(along&&(Math.hypot(x-e.x,y-e.y)<40||o.blocked(x,y,18)))continue;
       marks.push({x,y,r:32,hit:false});
     }
     h.vortexes=marks;
     h.duration=1.02;
     play('Ghost',.42);
   }else if(h.kind==='tide'){
     // Pick a walkable bank BEFORE showing ink. The crab cuts diagonally
     // to the mouth, leaving contact harmless until a real basic windup.
     let offset=h.safeOffset;
     const free=b=>!o.escapeBlocked(p.x-s*b,p.y+c*b,18,p.x,p.y);
     if(!free(offset))offset=free(-offset)?-offset:0;
     h.safeOffset=offset;
     const advance=Math.min(220,Math.max(0,gap-84));
     h.route=course(e,c*advance-s*offset,s*advance+c*offset,o);
   }
 }
 function prepare(e,p,o,dt){
   const h=e.hazard;
   if(!refined){
     if(!h?.cutoff||h.phase!=='active')return;
     const side=h.safeOffset+Math.sin(h.angle)*(e.x-h.x)-Math.cos(h.angle)*(e.y-h.y);
     const step=Math.sign(side)*Math.min(Math.abs(side),dt*185);
     const x=e.x-Math.sin(h.angle)*step,y=e.y+Math.cos(h.angle)*step;
     if(!o.blocked(x,y,36)){e.x=x;e.y=y}
     return;
   }
   if(!h){
     // Finish the body tell before casting. A short pincer cannot threaten
     // from across the screen, so keep walking until it is in reach.
     if(e.genericBasic?.phase==='windup'||e.genericBasic?.phase==='recovery'||
        (e.bossIndex===0&&Math.hypot(e.x-p.x,e.y-p.y)>302))
       e.attackCd=Math.max(e.attackCd||0,dt+.01);
     return;
   }
   if(!h.route||h.phase!=='active')return;
   const r=h.route,u=clamp((h.t+dt)/h.duration);
   const f=h.kind==='rainVortex'?1-(1-u)**2:u*u*(3-2*u);
   const x=r.x+r.dx*f,y=r.y+r.dy*f;
   if(!o.blocked(x,y,36)){e.x=x;e.y=y}
 }
 function observe(e,out,p,o,prev,phase){
   const h=e.hazard;
   if(!h)return;
   if(e.final){
     if(refined&&h!==prev&&h.kind==='harborChase')play('Breaker',.45);
     return;
   }
   if(!refined){
     if(h!==prev&&e.bossIndex===2&&h.kind==='tide'){h.cutoff=true;h.from95=[e.x,e.y]}
     return;
   }
   if(h!==prev)lock(e,h,p,o);
   if(out?.hit)h.connected=true; // includes pass one and individual spouts
   if(h.phase==='active'&&phase==='telegraph'){
     if(h.kind==='rainVortex'){h.duration=1.27;play('Row',.48)}
     if(h.kind==='tide')play('Breaker',.44);
     if(h.kind==='tidalFan'&&h.sweepReverse)play('Clack',.56);
   }
   if(h.phase==='recovery'&&phase==='active'&&!h.staggerNextFan){
     h.duration=h.kind==='tidalFan'?1.22:h.kind==='rainVortex'?1.16:.55;
     h.open95=!h.connected;
   }
 }
 function warn(e,s,u,tell){
   const h=e.hazard,{x,y,angle:a,kind:k}=h;
   if(k==='tidalFan'){
     const sheet=DEV_BOSS_TRIALS.bake('town-fan',384,672,g=>{
       g.beginPath();g.moveTo(0,336);g.arc(0,336,381,-PI/3,PI/3);g.closePath();g.clip();
       g.globalAlpha=.52;g.drawImage(rock,-430,-500,860,1000);
       g.globalAlpha=1;
       for(const sign of [-1,1]){
         g.save();g.translate(0,336);g.rotate(sign*PI/3);
         g.drawImage(brush,0,sign>0?-27:-3,384,30);g.restore();
       }
     });
     const r=h.r+30,w=r*384/381;
     stamp(s,sheet,x+Math.cos(a)*w/2,y+Math.sin(a)*w/2,w,r*672/381,a,u);
     const turn=a+(h.sweepReverse?1:-1)*(1-clamp(u)*.28)*PI/3;
     strip(s,x+20*Math.cos(turn),y+20*Math.sin(turn),turn,r-40,19,u);return tell();
   }
   if(k==='tide'){
     // Empty channel is exactly safeWidth wide, with the surge heading down both banks.
     const c=Math.cos(a),d=Math.sin(a);
     for(const sign of [-1,1]){
       const b=h.safeOffset+sign*(h.safeWidth/2+338);
       const wash=DEV_BOSS_TRIALS.bake('town-current',320,320,g=>{
         g.globalAlpha=.53;
         for(let i=0;i<5;i++)g.drawImage(brush,0,6,brush.naturalWidth,brush.naturalHeight-12,0,i*64-2,320,68);
       });
       stamp(s,wash,x-b*d,y+b*c,680,676,a,u);
       const edge=h.safeOffset+sign*(h.safeWidth/2+25);
       stamp(s,brush,x-edge*d,y+edge*c,680,53,a,u);
     }return tell();
   }
   if(k==='rainVortex'){
     for(const [i,v] of h.vortexes.entries()){
       const beat=refined&&!e.final?clamp(2*u-i*.45):u;
       L.disk(s,v,v.hitRadius??v.r+20,beat);
     }
     return tell();
   }

   return false;
 }
 // A tsunami enters along the edge. The faster chase passes in pairs.
 // Keep the corners and central banner clear even during the pulse.
 function current(ctx,h,area,scale,v){
   const chase=h.kind==='harborChase';
   if(!chase&&h.kind!=='harborTsunami')return;
   const d=h.direction,a={right:0,left:PI,down:PI/2,up:-PI/2}[d];
   const horizontal=d==='right'||d==='left',positive=d==='right'||d==='down';
   const period=chase ? .48 : .9,t=(h.t%period)/period;
   const size=Math.min(74,Math.max(42,Math.min(area.width,area.height)*.10));
   const n=chase?2:1,w=brush.naturalWidth/3;
   ctx.save();
   ctx.setTransform(scale,0,0,scale,v.offsetX*scale,v.offsetY*scale);
   ctx.globalAlpha=.58+.36*Math.sin(PI*t);
   for(const f of chase?[.26,.42,.58,.74]:horizontal?[.31,.43,.55,.67]:[.22,.32,.68,.78]){
     const inset=(.62+t*.55)*size;
     const x=chase?area.left+area.width*f+(positive?1:-1)*(t-.5)*size:
       horizontal?(positive?area.left+inset:area.right-inset):area.left+area.width*f;
     const y=chase?area.top+area.height*.42:
       horizontal?area.top+area.height*f:(positive?area.top+inset:area.bottom-inset);
     ctx.save();ctx.translate(x,y);ctx.rotate(a);
     ctx.drawImage(brush,0,0,n*w,brush.naturalHeight,-n*size*.44,-size*.27,n*size*.88,size*.54);
     ctx.restore();
   }
   ctx.restore();
 }
 function dive(s,h){
   stamp(s,rock,h.x,h.y,h.radius*2.29,h.radiusY*2.62,0,h.t/h.warn);
   return true;
 }
 return {roster,basic,prepare,observe,warn,current,dive};
};
