'use strict';
// Ink plates are composed once per palette and sent through the ordered HD-2D passes.
(() => {
 const L=window.M7;
 const profiles={
   A:['焰墨','#ff4a27','#fff2c2','#471412','#ff8d39'],
   B:['霜刃','#47dcff','#f2ffff','#051d37','#91efff'],
   C:['金潮','#ffc04c','#fff9ca','#3e1e0a','#ffe085']
 };
 const set=()=>profiles[L.skin], ice=()=>L.skin==='B', gold=()=>L.skin==='C';
 const PI=Math.PI,T=2*PI,clamp=n=>Math.max(0,Math.min(1,n));
 const fade=t=>.81+.19*clamp(t);
 function bake(k,w,h,fn){
   return DEV_BOSS_TRIALS.bake('astra-'+L.skin+'-'+k,w,h,g=>{
     g.save();g.lineCap='round';g.lineJoin='round';
     fn(g,...set().slice(1));g.restore();
   });
 }
 function mark(s,img,x,y,w,h,a=0,alpha=1){
   if(w<=0||h<=0||alpha<=0)return;
   s.sprite(null,x,y,y,img,{dx:-w/2,dy:-h/2,dw:w,dh:h,u:0,v:0,uw:1,vh:1},
     {kind:'astra-warning',pass:s.Pass.warning,angle:a,alpha:clamp(alpha)});
 }
 function arc(g,r,a,b,c,width){
   g.strokeStyle=c;g.lineWidth=width;g.beginPath();g.arc(0,0,r,a,b);g.stroke();
 }
 function line(g,x,y,u,v,c,w){
   g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();
 }
 function stop(grad,...args){for(const [k,c] of args)grad.addColorStop(k,c);return grad}
 // Irregular tapered brush, confined to the inside of the authored boundary.
 function brush(g,r,a,b,width,color){
   g.fillStyle=color;g.beginPath();
   for(let i=0;i<=54;i++){
     const t=i/54,u=a+t*(b-a),d=r-.95*Math.sin(29*u)-.48*Math.cos(63*u);
     g.lineTo(Math.cos(u)*d,Math.sin(u)*d);
   }
   for(let i=54;i>=0;i--){
     const t=i/54,u=a+t*(b-a),d=r-width*Math.pow(Math.sin(t*PI),.65)*(1+.16*Math.sin(15*u));
     g.lineTo(Math.cos(u)*d,Math.sin(u)*d);
   }
   g.closePath();g.fill();
 }
 function tidePrint(g,w,h,c){
   g.lineWidth=1.8;g.strokeStyle=c;
   for(let y=-30;y<h+48;y+=24)for(let x=((y+30)/24%2)*24-48;x<w+48;x+=48){
     g.beginPath();for(let r=6;r<=24;r+=6){g.moveTo(x-r,y);g.arc(x,y,r,PI,T)}g.stroke();
   }
 }
 function lacquer(g,r,c,hot,shade){
   const stops=stop(g.createRadialGradient(0,0,0,0,0,r),
    [0,c+(ice()?'0c':'21')],[.62,c+(ice()?'26':'53')],[.93,c+'a2'],[1,shade+'cf']);
   g.fillStyle=stops;g.fillRect(-r,-r,2*r,2*r);
   if(gold()){
     g.save();g.translate(-r,-r);tidePrint(g,r*2,r*2,hot+'48');g.restore();
   }else if(!ice()){
     for(let i=0;i<58;i++){
       const a=i*2.39996,d=r*(.56+.39*((i*17)%37)/37);
       arc(g,d,a,a+(i%5+1)*.065,i%3?shade+'56':hot+'69',.7+(i%3)*.5);
     }
   }
 }
 function seal(){
   return bake('seal',256,256,(g,c,hot,shade,light)=>{
     g.translate(128,128);g.save();g.beginPath();g.arc(0,0,118,0,T);g.clip();
     lacquer(g,118,c,hot,shade);g.restore();
     arc(g,118,0,T,shade+'dc',10);arc(g,118,0,T,c,6);arc(g,118,0,T,hot,2.6);
     if(ice()){
       for(let j=0;j<4;j++){
         const a=j*PI/2;
         arc(g,108,a+.11,a+1.46,light,3);
         g.rotate(PI/2);line(g,96,0,120,0,shade,8);line(g,96,0,120,0,hot,4);
       }
     }else if(gold()){
       arc(g,106,0,T,shade,5);arc(g,106,0,T,light,2);
       for(let j=0;j<16;j++){
         g.rotate(PI/8);g.fillStyle=hot;g.beginPath();g.ellipse(111,0,2,4,0,0,T);g.fill();
       }
     }else{
       for(let j=0;j<3;j++){
         const a=T*j/3;
         brush(g,115,a,a+2,21,shade);brush(g,113,a+.07,a+1.95,14,c);
         brush(g,112,a+.29,a+1.73,5,hot);
       }
     }
   });
 }
 function pulse(){
   return bake('pulse',192,192,(g,c,hot,shade)=>{
     g.translate(96,96);
     const n=ice()?4:gold()?2:3;
     for(let i=0;i<n;i++){
       const a=T*i/n+.05,b=T*(i+1)/n-.05;
       arc(g,88,a,b,shade+'b0',9);arc(g,88,a,b,hot,4);
       if(!ice()&&!gold())brush(g,87,a,b,10,c);
     }
   });
 }
 function pool(s,z,rx,ry,u,type){
   u=clamp(u);
   mark(s,seal(),z.x,z.y,rx*256/118,ry*256/118,0,fade(u));
   // Fixed rim = contact footprint. Closing aperture / growing ripple =
   // normalized time to impact. Neither changes the hitbox.
   const f=ice()?1-.68*u:.18+.82*u;
   const run=(ice()?-1:1)*u*1.7;
   mark(s,pulse(),z.x,z.y,rx*f*192/88,ry*f*192/88,rx===ry?run:0,.56+.44*u);
   if(type==='lantern'){
     const fire=bake('wisp',64,80,(g,c,hot,shade)=>{
       g.beginPath();g.moveTo(39,2);g.bezierCurveTo(49,34,4,41,33,63);
       g.bezierCurveTo(28,48,48,44,49,27);g.bezierCurveTo(84,83,6,96,7,52);
       g.bezierCurveTo(8,31,35,25,39,2);g.fillStyle=hot;g.strokeStyle=shade;
       g.lineWidth=5;g.stroke();g.fill();
     });
     mark(s,fire,z.x,z.y,rx*.65,ry*1.1,0,.94);
   }
   if(type.startsWith('pillar')){
     mark(s,pulse(),z.x,z.y,rx*(.2+.8*u),ry*(.2+.8*u),-run,.95);
   }
 }
 function band(type){
   return bake(type,320,96,(g,c,hot,shade,light)=>{
     const safe=type==='shelter',lane=type==='lane';
     if(safe){c='#45f9a8';shade='#003f39';hot='#d8ffe0'}
     const grad=stop(g.createLinearGradient(0,0,0,96),
       [0,c+'b6'],[.18,c+'5d'],[.5,c+(ice()?'19':'37')],[.82,c+'5d'],[1,c+'b6']);
     g.fillStyle=grad;g.fillRect(0,0,320,96);
     if(gold()&&!safe)tidePrint(g,320,96,hot+'57');
     if(!ice()&&!gold()&&!safe){
       for(let i=0;i<32;i++){
         const y=(i*31)%95;
         line(g,(i*83)%217,y,191+(i*61)%129,y-1.5,i%3?shade+'59':hot+'64',i%4+.5);
       }
     }
     if(type==='water')return;
     for(const y of [2,94]){
       line(g,0,y,320,y,shade,8);line(g,0,y,320,y,hot,3);
       if(ice())line(g,0,y===2?7:89,320,y===2?7:89,c,1.6);
     }
     if(lane&&ice())for(let i=0;i<8;i++)line(g,40*i+2,48,40*i+20,48,hot+'aa',1.5);
   });
 }
 function lip(){
   return bake('lip',82,164,(g,c,hot,shade)=>{
     g.translate(0,82);g.beginPath();g.arc(0,0,80,-PI/2,PI/2);g.closePath();
     g.fillStyle=c+'53';g.fill();arc(g,80,-PI/2,PI/2,shade,8);arc(g,80,-PI/2,PI/2,hot,3);
   });
 }
 function crest(){
   return bake('crest',72,144,(g,c,hot,shade)=>{
     g.fillStyle=stop(g.createLinearGradient(0,0,72,0),[0,c+'00'],[.83,c+'ce'],[1,c+'00']);
     g.fillRect(0,0,72,144);
     for(let j=0;j<2;j++){
       g.beginPath();g.moveTo(46,2);
       if(ice())g.lineTo(46,142);
       else if(gold()){for(let i=0;i<4;i++)g.quadraticCurveTo(68,20+35*i,46,37+35*i)}
       else g.bezierCurveTo(67,26,71,102,46,142);
       g.lineWidth=j?4:9;g.strokeStyle=j?hot:shade;g.stroke();
     }
   });
 }
 function lance(){
   return bake('lance',256,56,(g,c,hot,shade)=>{
     const wing=ice()?11:gold()?22:17;
     for(const y of [-1,1]){
       g.beginPath();g.moveTo(0,28);g.quadraticCurveTo(165,28+y*wing,202,28+y*wing*.65);
       g.quadraticCurveTo(230,28+y*wing*.56,254,28);
       g.fillStyle=stop(g.createLinearGradient(0,0,250,0),[0,c+'00'],[.74,c+'cc'],[1,hot]);g.fill();
     }
     line(g,70,28,246,28,shade+'bd',7);line(g,70,28,246,28,hot,3);
     g.translate(226,28);
     for(let i=0;i<4;i++){
       g.rotate(PI/2);g.fillStyle=hot;g.beginPath();g.moveTo(-4,0);g.lineTo(0,24);g.lineTo(4,0);g.fill();
     }
   });
 }
 function rush(s,e,h,u){
   const {x,y,r,angle:a,length:d}=h,c=Math.cos(a),b=Math.sin(a);
   if(h.phase==='telegraph'){

     mark(s,band('lane'),x+c*d/2,y+b*d/2,d,2*r,a,fade(u));
     for(const t of [0,1]){
       const k=t?1:-1;
       mark(s,lip(),x+c*(d*t+k*r*41/80),y+b*(d*t+k*r*41/80),r*82/80,r*164/80,a+(t?0:PI),fade(u));
     }
     const f=(d+.88*r)*u,len=Math.min(f+r,r*2.6);
     for(const k of [-1,1]){
       const t=k*r*.73;
       mark(s,lance(),x+c*(f-len/2)-b*t,y+b*(f-len/2)+c*t,len,r*.43,a,.98);
     }
     mark(s,crest(),x+c*f,y+b*f,r*.68,r*1.65,a);
   }else if(h.phase==='active'){

     mark(s,pulse(),e.x,e.y+(h.footOffsetY||0),r*192/88,r*192/88,a);
   }
   return true;
 }
 function fan(s,h,u){
   const sheet=bake('fan',264,464,(g,c,hot,shade)=>{
     g.translate(5,232);g.save();g.beginPath();g.moveTo(0,0);g.arc(0,0,254,-PI/3,PI/3);g.closePath();g.clip();
     lacquer(g,254,c,hot,shade);
     if(gold())for(let i=-4;i<=4;i++){
       const a=i*PI/15;
       line(g,0,0,238*Math.cos(a),238*Math.sin(a),hot+'70',2);
     }
     g.restore();
     for(const [color,w] of [[shade,10],[hot,4]]){
       arc(g,254,-PI/3,PI/3,color,w);
       for(const k of [-1,1])line(g,0,0,127,k*254*Math.sin(PI/3),color,w);
     }
     if(!ice()&&!gold())brush(g,250,-1.02,1.02,13,c);
     if(ice())for(let j=-3;j<=3;j++)arc(g,240,j*.28-.11,j*.28+.11,c,5);
   });
   const r=h.r+30,a=h.angle,mid=127*r/254;

   mark(s,sheet,h.x+Math.cos(a)*mid,h.y+Math.sin(a)*mid,r*264/254,r*464/254,a,fade(u));
   // A short rehearsal starts on the same bank as the real sweep.
   const sign=h.sweepReverse?1:-1;
   const edge=a+sign*(.93-.72*u)*PI/3;
   mark(s,lance(),h.x+Math.cos(edge)*r*.54,h.y+Math.sin(edge)*r*.54,r*.92,50,edge);
   for(let i=1;i<=3;i++){
     const t=edge+sign*.058*i;
     if(Math.abs(t-a)<PI/3)mark(s,lance(),h.x+Math.cos(t)*r*.54,h.y+Math.sin(t)*r*.54,r*.89,30,t,.54-i*.1);
   }
 }
 function tide(s,h,u){
   const a=h.angle,c=Math.cos(a),b=Math.sin(a),gap=h.safeWidth/2;
   const draw=(img,along,across,w,d,alpha=1)=>mark(s,img,h.x+c*along-b*across,h.y+b*along+c*across,w,d,a,alpha);
   const preview=h.phase==='telegraph';

   // Danger is the swept crest ±60, not an infinite forward ray.
   for(const side of [-1,1]){
     const y=h.safeOffset+side*gap;
     if(preview){
       for(let i=0;i<4;i++){
         const mid=y+side*(i+.5)*272;
         draw(band('water'),0,mid,680,272,.68*fade(u));
         draw(crest(),-280+560*u,mid,86,270,.92);
       }
     }else{
       draw(crest(),h.progress+15,y+side*192,58,384,.8);
     }
   }
   draw(band('shelter'),0,h.safeOffset,680,h.safeWidth,preview ? .81 : .62);
 }
 function refuge(s,h){
   if(h.kind!=='harborTsunami')return;
   for(const z of HARBOR_TSUNAMI.safeRects(h,18)){
     const w=z.x1-z.x0,d=z.y1-z.y0,a=w>d?0:PI/2;
     mark(s,band('shelter'),(z.x1+z.x0)/2,(z.y1+z.y0)/2,Math.max(w,d),Math.min(w,d),a,.86);
   }
 }
 const oldWarn=L.warn,oldHUD=L.harborCurrent,oldDisk=L.disk;
 const clock=new WeakMap();
 L.disk=(s,z,r,u)=>L.index===1?pool(s,z,r,r,u,'lantern'):oldDisk(s,z,r,u);
 L.warn=(e,ctx,s)=>{
   const h=e.hazard;
   if(!s||!h||!['night-town','rain-port'].includes(e.stageId))return oldWarn(e,ctx,s);
   const k=h.kind,t=h.phase,u=clamp(h.t/(h.duration||h.warning||1));
   if(t==='telegraph'&&h.duration)clock.set(h,h.duration);
   if(e.stageId==='night-town'&&k==='c3aSignature'&&h.oni){
     const move=h.moves[h.index].type;
     if(move==='oni-leap'&&(t==='telegraph'||t==='air')){
       const z=h.marks[0],wind=clock.get(h)||h.moves[h.index].warning;
       pool(s,z,z.r,z.r,t==='air'?(wind+h.t)/(wind+h.duration):h.t/(wind+.42),'leap');
       return true;
     }
     if(move==='oni-spin'&&(t==='telegraph'||t==='active')){
       const z=h.shapes[0];
       if(t==='telegraph'){pool(s,z,z.r,z.r,u,'spin');return true}
       mark(s,pulse(),z.x,z.y,z.r*192/88,z.r*192/88,h.t*4);
       return false;
     }
     if(move==='body-rush'&&h.dash&&t==='telegraph'){
       const d=h.dash;
       return rush(s,e,{...d,phase:t,length:Math.hypot(d.endX-d.x,d.endY-d.y)},u);
     }
   }
   if(e.lion95&&k==='charge')return rush(s,e,h,u);
   if(e.lion95&&k==='slam'&&t==='telegraph'){pool(s,h,h.r,h.r,u,'slam');return true}
   if(e.stageId!=='rain-port')return oldWarn(e,ctx,s);
   if(k==='harborDive'&&(t==='warn'||t==='burst'&&!h.hitChecked)){
     pool(s,h,h.radius,h.radiusY,(t==='warn'?h.t:h.warn+h.t)/(h.warn+h.hitAt),'dive');
     return t==='warn';
   }
   if(k==='harborTsunami'&&(t==='telegraph'||t==='active'))refuge(s,h);
   if(k==='tidalFan'&&t==='telegraph'){fan(s,h,u);return true}
   if(k==='tide'&&(t==='telegraph'||t==='active')){tide(s,h,u);return t==='telegraph'}
   if(k==='rainVortex'&&(t==='telegraph'||t==='active')){
     // Keep later targets legible until the exact first damage tick of
     // each column. The native water painter still owns the active pass.
     const n=h.vortexes.length;
     for(const [i,v] of h.vortexes.entries()){
       const at=h.c3aMove==='harborLock'?0:.18+i*.52/Math.max(1,n-1);
       if(t==='active'&&(v.fallProgress>0||u>at))continue;
       const dur=clock.get(h)||1;
       const live=t==='active'?h.duration:e.final?1.02:1.27;
       const r=v.hitRadius??v.r+20;
       pool(s,v,r,r,(t==='telegraph'?h.t:dur+h.t)/(dur+at*live),'pillar'+i);
     }
     return t==='telegraph';
   }
   return oldWarn(e,ctx,s);
 };
 // Edge warning travels inward from the actual origin. Paired fronts
 // signal the chase, a wide breaking crest and green cover the tsunami.
 L.harborCurrent=(g,h,area,scale,v)=>{
   if(!L.port2)return oldHUD(g,h,area,scale,v);
   const fast=h.kind==='harborChase';
   if(!fast&&h.kind!=='harborTsunami')return;

   const d=h.direction,a={right:0,left:PI,down:PI/2,up:-PI/2}[d];
   const horiz=d==='right'||d==='left';
   const cx=(area.left+area.right)/2,cy=(area.top+area.bottom)/2;
   const w=horiz?area.width:area.height,H=horiz?area.height:area.width;
   const t=h.t/(fast ? .58 : .92)%1,img=crest();
   g.save();g.setTransform(scale,0,0,scale,v.offsetX*scale,v.offsetY*scale);
   g.translate(cx,cy);g.rotate(a);
   g.globalAlpha=.85+.15*Math.sin(PI*t);
   if(fast){
     for(const x of [-.28,.21]){
       const lead=(x+.14*t)*w;
       for(const side of [-1,1])g.drawImage(lance(),lead-w*.15,side*H*.045-15,w*.18,30);
       g.drawImage(img,lead-10,-H*.09,44,H*.18);
     }
   }else{
     const x=-w/2+t*44;
     for(const f of (horiz?[-.2,-.1,0,.1]:[-.3,-.21,.12,.21]))
       g.drawImage(img,x,f*H,48,H*(horiz ? .1 : .09));
   }
   g.restore();
 };
 L.paint={mark,pool,band,rush,lance,lip,crest,pulse,seal};})();
