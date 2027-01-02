'use strict';
(()=>{
 const L=window.M7;
 const {pool,mark,band,rush,crest,lance,lip,pulse,seal}=L.paint;
 const PI=Math.PI,TAU=PI*2,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const sat=x=>Math.max(0,Math.min(1,x)),smooth=x=>sat(x)**2*(3-2*sat(x));
 const file=k=>'assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__rain-'+k+'.wav';
 function cue(k,gain=.63){
   AUDIO.playOptionalCue('M7R5'+k,file(k),gain);
 }
 // The same radius-18 traversal used for the three memory sites must also
 // reach beyond the sword. Search before committing, never move the target.
 function exitLane(z,blocked){
   for(let i=0;i<24;i++){
     const a=i*PI/12,dx=Math.cos(a),dy=Math.sin(a);
     let j=8;
     for(;j<=304;j+=8)if(blocked(z.x+j*dx,z.y+j*dy,18))break;
     if(j>304)return {dx,dy};
   }
   return null;
 }
 function planR4(p, turn, blocked, footY = 0) {
    const isBlocked = typeof blocked === 'function' ? blocked : () => false;
    const pt = (a, rad, ang) => ({ x: a.x + Math.cos(ang) * rad, y: a.y + Math.sin(ang) * rad });
    const lineClear = (a, b, r = 18) => {
      const n = Math.max(1, Math.ceil(dist(a, b) / 8));
      for (let i = 1; i <= n; i++) {
        if (isBlocked(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n, r)) return false;
      }
      return true;
    };
    const spin = turn * 2.15 + Math.floor(p.x / 95) * 0.43 + Math.floor(p.y / 95) * 0.77;
    const dir = turn % 2 === 0 ? 1 : -1;

    // Tiered open triangles: prefer generous visualR=72 (2.56x area of R3's r=45!)
    const tiers = [
      { triR: 112, visualR: 72, shift: 0 },
      { triR: 108, visualR: 70, shift: 78 },
      { triR: 102, visualR: 66, shift: 118 },
      { triR: 96, visualR: 62, shift: 136 },
      { triR: 92, visualR: 58, shift: 150 },
    ];
    for (const { triR, visualR, shift } of tiers) {
      for (let k = 0; k < 24; k++) {
        const a = spin + k * (PI / 12);
        const center = pt(p, shift, a);
        const sites = [0, 1, 2].map(i => pt(center, triR, a + (i - 1) * dir * (TAU / 3)));
        // Ensure site 0 is reachable within 1.0s normal walk (<=205u) and not right under player so player must move
        const d0 = dist(p, sites[0]);
        if (d0 < 52 || d0 > 205) continue;
        // Ensure consecutive centers are clearly separated (> visualR * 2.08) so memory is required
        if (dist(sites[0], sites[1]) < visualR * 2.08 || dist(sites[1], sites[2]) < visualR * 2.08) continue;
        // Require ample open ground clearance (48u) so the safe sanctuary sits cleanly on walkable ground, not half-buried in a shrine!
        const clearR = Math.min(48, Math.round(visualR * 0.68));
        if (sites.some((s, i) => isBlocked(s.x, s.y, clearR) || !lineClear(i ? sites[i - 1] : p, s, 18))) continue;
        const land = sites[2];
        if (!exitLane(land,isBlocked) || isBlocked(land.x, land.y - footY, 34)) continue;
        return { sites, visualR, hitTolerance: 8, land };
      }
    }

    // Fallback chain for narrow alleys — still enforces minimum visualR=58 and clear walking links
    const nodes = [];
    for (const rad of [118, 162, 198, 86, 230]) {
      for (let j = 0; j < 24; j++) {
        const s = pt(p, rad, spin + j * (PI / 12));
        if (!isBlocked(s.x, s.y, 24) && lineClear(p, s, 18)) nodes.push(s);
      }
    }
    for (const a of nodes) {
      for (const b of nodes) {
        const dab = dist(a, b);
        if (dab < 138 || dab > 215 || !lineClear(a, b, 18)) continue;
        const c = nodes.find(q =>
          !isBlocked(q.x, q.y - footY, 30) &&
          dist(a, q) >= 132 &&
          dist(b, q) >= 138 && dist(b, q) <= 215 &&
          lineClear(b, q, 18) && exitLane(q,isBlocked)
        );
        if (c) return { sites: [a, b, c], visualR: 58, hitTolerance: 8, land: c };
      }
    }
    return null;
  }

  function layoutR4(e, p, options = {}) {
    const turn = e.v3Turn || 0;
    const footY = options.bossVisualFootOffsetY || 0;
    const layout = planR4(p, turn, options.escapeBlocked || options.blocked, footY);
    if (!layout) return null;
    const { sites, visualR, hitTolerance, land } = layout;
    const cue = 0.72;        // Each memory beacon stays clear for 0.72s (3 beats = 2.16s)
    const fallDur = 0.21;    // Fast accelerating heavy quill plunge
    const impactTimes = [
      3 * cue + 0.85,        // Wave 1: 3.16s (plenty of casual walk time into Zone 1)
      3 * cue + 1.90,        // Wave 2: 4.46s (1.30s walk window -> easily covers 185u at 230 u/s)
      3 * cue + 2.85,        // Wave 3: 5.64s (1.18s slightly tighter climactic beat, still normal-walkable)
    ];

    const waves = [];
    const marks = [];
    for (let v = 0; v < 3; v++) {
      const s = sites[v];
      const impactAt = impactTimes[v];
      const wave = {
        x: s.x, y: s.y, volley: v,
        warnAt: cue * v,
        fallStart: impactAt - fallDur,
        impactAt,
        warnSounded: false,
        diveSounded: false,
        done: false,
      };
      waves.push(wave);

      // 26 heavy weighted quills strictly OUTSIDE safe sanctuary (visualR + 12..300u)
      // Inner surround ring (10) frames the sanctuary edge dramatically; outer storm (16) fills screen.
      for (let i = 0; i < 26; i++) {
        const inner = i < 10;
        const count = inner ? 10 : 16;
        const idx = inner ? i : i - 10;
        const theta = idx * (TAU / count) + v * 0.48 + (inner ? 0 : 0.21) + turn * 0.25;
        const radius = inner
          ? (visualR + 28 + 12 * Math.sin(idx * 2.3))
          : (visualR + 124 + 58 * Math.cos(idx * 1.9 + v));
        // Slight per-quill stagger (-0.05..+0.02s) for dense multi-layered cascade feel
        const jitter = ((i % 5) - 2) * 0.016;
        marks.push({
          volley: v,
          x: s.x + Math.cos(theta) * radius,
          y: s.y + Math.sin(theta) * radius,
          fallStart: wave.fallStart + jitter,
          impactAt: wave.impactAt + jitter,
          tilt: ((i % 3) - 1) * 0.07,
          scale: inner ? 1.08 : 0.92 + (i % 3) * 0.10,
          done: false,
        });
      }
    }

    const rainDur = waves[2].impactAt + 0.34;
    const crouchDur = 0.62;
    const ascendDur = 0.34;
    const landWarnDur = 0.64;
    const plungeDur = 0.26;
    const recoverDur = 1.45;

    return {
      trial: 'enso', v4: true, r4Neon: true,
      kind: 'v4FeatherRain', sakura: true,
      phase: 'crouch', t: 0, rainT: 0,
      crouchDur, ascendDur, rainDur, landWarnDur, plungeDur, recoverDur,
      fallDur, cue, maxLift: 480,
      duration: crouchDur + ascendDur + rainDur + landWarnDur + plungeDur + recoverDur,
      x: e.x, y: e.y + footY,
      originX: e.x, originY: e.y,
      footOffsetY: footY,
      r: visualR,
      visualR,
      hitTolerance,
      safeR: visualR + hitTolerance,
      slamR: 92,
      damage: 14,
      landDamage: 16,
      waves, marks, land,
      crouchSounded: false,
      landHitDone: false,
      hit: false,
      volleyHits: [false, false, false],
    };
  }


 function r6Land(p,h){
    const b=h.r6Blocked;
    const ok=(x,y)=>!b||(!b(x,y,18)&&!b(x,y-h.footOffsetY,32)&&!!exitLane({x,y},b));
    if(ok(p.x,p.y))return{x:p.x,y:p.y};
    for(const rad of [12,24,36,48,64,80,96,120,150,180])for(let i=0;i<24;i++){
      const a=i*PI/12,x=p.x+rad*Math.cos(a),y=p.y+rad*Math.sin(a);
      if(ok(x,y))return{x,y};
    }
    return{x:p.x,y:p.y};
  }
  function build(e,p,o){
   const h=layoutR4(e,p,o);
   if(!h)return null;
   delete h.r4Neon;
   for(const m of h.marks){
     const w=h.waves[m.volley];
     m.fallStart=w.fallStart;m.impactAt=w.impactAt;
   }
   return Object.assign(h,{r5:true,crouchDur:.46,ascendDur:.26,landWarnDur:.82,plungeDur:.29,
     braceDur:.24,windDur:.76,riseDur:.6,spinR:h.slamR*3,duration:.46,recoverDur:1.15,damage:6,landDamage:7,r6Blocked:o.escapeBlocked||o.blocked||null,landCap:null,
     side:p.x>=e.x?1:-1,escape:exitLane(h.land,o.escapeBlocked||o.blocked)});
 }
 function step(e,h,p,dt,out){
   const phase=(id,d)=>{h.phase=id;h.duration=d;h.t=0};
   const strike=(kind,at,hit,damage,shake)=>{
     if(hit){out.hit={kind,damage,x:at.x,y:at.y};h.hit=true}
     out.events.push({shake});
   };
   let z=h.land;
   e.rainAlpha=0;
   if(!h.crouchSounded){cue('coil',.53);h.crouchSounded=true}
   h.t=Math.min(h.duration,h.t+dt);
   const done=h.t>=h.duration-1e-7,u=h.t/h.duration;
   e.slamT=h.phase==='recovery'?0:Math.max(.01,h.duration-h.t);
   switch(h.phase){
     case 'crouch':
       if(done){phase('ascend',h.ascendDur);cue('lift');out.events.push({shake:3})}
       break;
     case 'ascend':
       e.rainLift=h.maxLift*(1-(1-u)**1.6);
       if(done)phase('rain',h.rainDur);
       break;
     case 'rain':
       h.rainT=h.t;
       for(const w of h.waves){
         if(!w.warnSounded&&h.t>=w.warnAt)w.warnSounded=true;
         if(!w.diveSounded&&h.t>=w.fallStart){w.diveSounded=true;cue('pierce')}
         if(!w.done&&h.t>=w.impactAt){
           w.done=true;
           const hit=h.volleyHits[w.volley]=dist(p,w)>h.safeR;
           strike(h.kind,w,hit,h.damage,3);cue('quill');
         }
       }
       if(done){
         phase('landWarn',h.landWarnDur);h.landCap={x:p.x,y:p.y};z=r6Land(p,h);h.land=z;
         e.x=z.x;e.y=z.y-h.footOffsetY;h.side=p.x>=z.x?1:-1;
       }
       break;
     case 'landWarn':
       if(done){phase('plunge',h.plungeDur);cue('dive')}
       break;
     case 'plunge':
       e.rainLift=h.maxLift*(1-u**1.7);
       if(done){
         phase('brace',h.braceDur);e.rainLift=0;
         h.landHitDone=true;h.landHit=dist(p,z)<=h.slamR;
         strike('v4FeatherRainLand',z,h.landHit,h.landDamage,6);cue('crash',.78);
       }
       break;
     case 'brace':
       if(done)phase('wind',h.windDur);
       break;
     case 'wind':
       if(!h.drawn&&h.t>=h.windDur-.3){h.drawn=true;cue('draw',.57)}
       if(done){
         phase('rise',h.riseDur);h.swordHit=dist(p,z)<=h.spinR;
         strike('r5SkyCut',z,h.swordHit,8,5);cue('spiral',.76);
       }
       break;
     case 'rise':
       if(done){
         phase('recovery',h.recoverDur);e.slamT=0;
         if(!h.swordHit)h.open95=true;
       }
       break;
     case 'recovery':
       e.slamRecoverT=h.duration-h.t;
       if(done){
         for(const k of ['hazard','rainLift','rainAlpha','trialPose','untargetable','invulnerable'])delete e[k];
         e.slamT=e.slamRecoverT=0;e.attackCd=.95;e.pose='idle';out.finished=true;
         return;
       }
   }
   e.untargetable=e.invulnerable=(e.rainLift||0)>66;
 }

 window.TENGU_RAIN={build,step};
 // Paint the selected Astra family in the existing HD-2D passes. Do not
 // paint a path for boar charge, close attacks, or the mirage feint.
 const old=L.warn,cell=L.inkCell;
 L.inkCell=row=>{
   if(L.index!==3)return cell(row);
   if(row.cell==='aoeRing'||row.cell==='aoeCharge'){
     row.image=row.cell==='aoeRing'?seal():pulse();row.sw=0;return;
   }
   if(!['laneBody','laneCap','chevron','rayRibbon'].includes(row.cell))return;
   if(row.blend==='lighter'){row.alpha=0;return}
   row.image=row.cell==='chevron'?crest():row.cell==='laneCap'?lip():row.cell==='rayRibbon'?lance():band('lane');
   row.sw=0;
 };
 function path(s,x,y,a,d,r,u,back){
   if(d<=8)return;
   const dx=Math.cos(a),dy=Math.sin(a);
   mark(s,back?lance():band('lane'),x+dx*d*.5,y+dy*d*.5,d,r*2,a,.83);
   mark(s,crest(),x+dx*d*u,y+dy*d*u,r,r*1.6,a,.96);
 }
 L.warn=(e,c,s)=>{
   const h=e.hazard;
   if(!s||!h)return old(e,c,s);
   if(h.r5){render(s,e,h);return true}
   const tel=h.phase==='telegraph',act=h.phase==='active';
   const u=sat(h.warningDuration?1-h.remaining/h.warningDuration:h.t/h.duration);
   if(h.s3Neon){
     if(h.basic||h.kind==='w2MirageStep')return true;
     if(tel)h.inkLead=h.duration;
     if(h.nodes||h.spots){
       for(const [i,z] of (h.nodes||h.spots).entries()){
         if(!tel&&!(act&&h.t<z.delay))continue;
         const t=(tel?h.t:h.inkLead+h.t)/(h.inkLead+z.delay);
         const r=z.r+16;
         pool(s,z,r,r,t,h.kind);
         if(h.nodes)mark(s,crest(),z.x,z.y,r*.55,r,h.angle,.87);
         else if(h.kind==='w3SnareCorral')mark(s,lance(),z.x,z.y,r*1.55,r*.5,i*2.4,.86);
       }
     }else if(h.kind==='w2BoomerangFans'){
       for(const f of h.fans){
         if(tel)path(s,f.startX,f.startY,f.angle,f.maxLen,h.r+16,u);
         if(act&&h.t>=h.outDur&&h.t<h.outDur+h.hoverDur){
           const x=h.returnAnchorX-f.apexX,y=h.returnAnchorY-f.apexY;
           path(s,f.apexX,f.apexY,Math.atan2(y,x),Math.hypot(x,y),h.r+16,(h.t-h.outDur)/h.hoverDur,true);
         }
       }
     }else if(tel&&h.kind==='w3InterceptCharge')rush(s,e,{...h,r:h.r+16},u);
     return true;
   }
   if(L.index===4&&tel&&!h.r4&&!h.parryCharge&&h.zones?.length&&['bambooShoots','bambooCut'].includes(h.kind)){
     for(const z of h.zones){
       if(h.kind==='bambooShoots')pool(s,z,z.rx,z.ry,u,'shoots');
       else{
         const r=h.boarCut||h.inkGate?18:0;
         const w=2*(Math.max(z.rx,z.ry)+r),d=2*(Math.min(z.rx,z.ry)+r),a=z.rx>=z.ry?0:PI/2;
         mark(s,band('cut'),z.x,z.y,w,d,a);
         mark(s,lance(),z.x,z.y,w*u,d*.65,a);
       }
     }
     return true;
   }
   return old(e,c,s);
 };
 // One-time raster cuts in source sheet coordinates. Every moving part
 // inherits its parent's joint; the lower leg remains planted on compression.
 const art={};
 L.need(3,()=>{const waits=[];
   const base='assets/img/stages/sakura-pass/bosses/sakura-tengu/sakura-tengu__sprite__';
   const fx='assets/img/vfx/';
   for(const [k,path] of Object.entries({idle:base+'idle__native',fly:base+'attack__native',
     plume:fx+'enemies/sakura-tengu/sakura-tengu__wind-blade',rock:fx+'enemies/sakura-tengu/sakura-tengu__earth-break',
     arc:fx+'skills/katana/katana__ward-slash__lv05__f03',surf:fx+'skills/katana/katana__slash__lv05',
     spiral:fx+'skills/wind-hole/wind-hole__field'})){
     const img=art[k]=new Image();img.src=path+'.webp';waits.push(img.decode());
   }
   waits.push(...SAKURA_ENCOUNTERS.preload());
     const warm=()=>{for(const key of ["coil","lift","pierce","quill","dive","crash","draw","spiral"])AUDIO.preloadOptionalCue(file(key))};
     warm();addEventListener('pointerdown',warm,{once:true,capture:true});
   return Promise.all(waits);
 });
 const blade=[258,232,288,220,390,233,390,390,300,390,292,316,274,278,254,257];
 const wing=[0,120,102,132,121,164,108,191,140,218,95,241,60,354,51,390,0,390];
 const legs=[98,390,133,333,157,320,174,332,219,317,245,308,251,359,272,390];
 const pinion=[0,0,150,0,135,95,111,106,130,145,159,177,142,195,125,217,50,241,0,237];
 function tile(k,w,h,fn){
   return DEV_BOSS_TRIALS.bake('r5-'+k,w,h,g=>{
     g.imageSmoothingQuality='high';fn(g,w,h);
   });
 }
 function puppet(id,mask,exclude=[]){
   return tile(id,244,244,g=>{
     g.scale(244/390,244/390);
     const poly=a=>{g.moveTo(a[0],a[1]);for(let i=2;i<a.length;i+=2)g.lineTo(a[i],a[i+1]);g.closePath()};
     g.beginPath();
     if(mask)poly(mask);else g.rect(0,0,390,390);
     for(const a of exclude)poly(a);
     g.clip('evenodd');
     if(id==='flight'||id==='pinion')g.drawImage(art.fly,0,32,390,326);
     else g.drawImage(art.idle,12,0,366,390);
   });
 }
 function ink(id){
   const w={rock:288,arc:300,plume:144,surf:390,spiral:320}[id];
   return tile(id,w,id==='plume'?65:id==='rock'?196:w,(g,x,y)=>{
     if(id==='spiral')g.filter='hue-rotate(185deg) saturate(170%)';
     g.drawImage(art[id],0,0,x,y);
   });
 }
 function refuge(){
   return tile('jade',240,240,g=>{
     g.filter='hue-rotate(136deg) saturate(135%) brightness(1.32)';
     g.drawImage(seal(),0,0,240,240);
   });
 }
 function air(s,img,x,y,lift,w,h,a=0,alpha=1,side=1,px=.5,py=.5,white=0){
   if(alpha<=.01||w<=0||h<=0)return;
   s.sprite(null,x,y,y,img,{dx:-px*w,dy:-py*h,dw:w,dh:h,u:0,v:0,uw:1,vh:1},
     {kind:'tengu-r5',pass:s.Pass.air,height:lift/.8,angle:a,alpha:sat(alpha),scaleX:side,white});
 }
 function body(s,e,h){
   const k=h.phase,u=h.t/h.duration,dir=h.side,fly=k==='ascend'||k==='plunge',fall=k==='plunge';
   const y=e.y+h.footOffsetY,l=e.rainLift||0;
   if(k==='rain'||k==='landWarn')return;
   if(fly){
     const x=e.x+dir*(fall?-86*(1-u):36*Math.sin(PI*u));
     const tilt=dir*(fall?.69-.35*u:-.4+.26*u),wingA=dir*(fall?-.64+.85*u:.8-1.55*smooth(u));
     const size=175;
     air(s,ink('arc'),x,y,l+74,175,337,tilt+dir*(fall?.52:-.48),.78,dir);
     air(s,puppet('pinion',pinion),x-18*dir,y,l+80,size,size,wingA,1,dir,.39,.44);
     air(s,puppet('flight',null,[pinion]),x,y,l+80,size,size,tilt,1,dir,.5,.44);
     return;
   }
   const up=k==='rise',wind=k==='wind',kneel=k==='brace';
   const bend=k==='crouch'?smooth(u):kneel?.25+.75*Math.sin(u*PI*.86):
     wind?.57+.35*smooth(u):up?.9*(1-smooth(u*4)):k==='recovery'?.5*(1-smooth(u*2)):0;
   const roll=up?Math.sin(PI*u):0,twist=wind?smooth(u):up?1-smooth(u*3):0;
   const tip=up?smooth(u*3)*(1-smooth((u-.54)*2.2)):0;
   const size=153,v=size/390;
   const x=e.x+dir*(6*bend-16*twist+13*roll),hip=23-12*bend+84*roll;
   const lean=dir*(.46*bend-.42*roll-.32*twist);
   const joint=(a,b)=>{
     const dx=(a-188)*v*dir,dy=(b-330)*v;
     return [x+dx*Math.cos(lean)-dy*Math.sin(lean),hip-dx*Math.sin(lean)-dy*Math.cos(lean)];
   };
   const [wx,wy]=joint(110,194),[bx,by]=joint(267,246);
   air(s,puppet('wing',wing),wx,y,wy,size,size,lean+dir*(.8*bend+.35*twist+.68*roll),1,dir,110/390,194/390);
   air(s,puppet('legs',legs),x,y,hip,size,size*(1-.5*bend),-.21*dir*roll,1,dir,188/390,330/390);
   air(s,puppet('breast',null,[wing,legs,blade]),x,y,hip,size,size,lean,1,dir,188/390,330/390,e.flash>0?.5:0);
   air(s,puppet('blade',blade),bx,y,by,size,size,lean+dir*(.42*twist-.44*bend-2.72*tip),1,dir,267/390,246/390,tip*.45);
   if(wind&&u>.52)air(s,ink('arc'),bx+dir*16,y,by-6,50+50*u,29,-.12,.9*smooth((u-.52)*3),dir);
 }
 function storm(s,h){
   const t=h.rainT,r=h.visualR;
   for(const w of h.waves){
     const age=(t-w.warnAt)/h.cue;
     if(age>=0&&age<1||t>=w.fallStart&&t<w.impactAt+.16){
       const beat=age<1?Math.sin(PI*(age*(w.volley+1)%1)):1;
       mark(s,refuge(),w.x,w.y,r*256/118,r*256/118,0,.92);
       const d=r*(1.2+.72*beat);
       mark(s,refuge(),w.x,w.y,d,d,-age*.25,.34+.44*beat);
       if(age<1)for(let j=0;j<=w.volley;j++)
         air(s,ink('plume'),w.x+(j-w.volley*.5)*19,w.y,49+beat*9,43,19,-1.07,.99,1,.5,.5,.8);
     }
   }
   for(const m of h.marks){
     const u=(t-m.fallStart)/h.fallDur;
     if(u<0||t>m.impactAt+.36)continue;
     const f=sat(u),z=540*(1-f**2.45),a=m.tilt+.1*(m.volley-1)+.24*Math.sin(m.x);
     const tail=sat((t-m.impactAt)/.36),w=(90+19*Math.sin(m.y))*m.scale;
     const x=m.x+Math.sin(a)*z;
     if(u<1)air(s,ink('surf'),x,m.y,z+110,66,246,.17+a,.61);
     else{
       const hit=tail**.56;
       air(s,ink('rock'),x,m.y,3,84*hit,55*hit,0,1-tail,1,.5,.77);
     }
     air(s,ink('plume'),x,m.y,z-11*tail,w,w*.45,1.92+a,1-tail*tail,1,.96,.18,.42*(1-f));
   }
 }
 function render(s,e,h){
   const k=h.phase,t=h.t,u=t/h.duration,z=h.land;
   if(k==='rain'){storm(s,h);return}
   if(k==='landWarn'||k==='plunge'){
     pool(s,z,h.slamR,h.slamR,(t+(k==='plunge'?h.landWarnDur:0))/(h.landWarnDur+h.plungeDur),'plunge');
     if(k==='landWarn')air(s,ink('plume'),z.x,z.y,138-65*u,88,40,-1.23,.94,1,.08,.74);
   }
   if(k==='brace'||k==='wind'){
     const p=(t+(k==='wind'?h.braceDur:0))/(h.braceDur+h.windDur);
     pool(s,z,h.spinR,h.spinR,p,'skyCut');
     mark(s,ink('spiral'),z.x,z.y,552,552,p*5,.24+.25*p);
     if(k==='brace')air(s,ink('rock'),z.x,z.y,0,228+80*u,154,0,1-u*u,1,.5,.8);
     if(k==='wind')for(let j=0;j<3;j++){
       const a=j*TAU/3+p*8,r=210*(1-p)+36;
       air(s,ink('plume'),z.x+Math.cos(a)*r,z.y+Math.sin(a)*r,12+56*p,68,28,a+1.47,.81);
     }
   }
   if(k==='ascend')air(s,ink('rock'),e.x,e.y+h.footOffsetY,0,148+136*u,116,0,1-u,1,.5,.8);
   if(k==='rise'){
     // The first scythe contacts the full marked footprint on this tick.
     // Successive engraved crests climb behind and in front of the blade.
     mark(s,ink('spiral'),z.x,z.y,552,552,u*5,1-smooth(u*2));
     air(s,ink('arc'),z.x,z.y,76+240*u,374,311,-u*3,1-smooth(u*1.65),h.side);
     for(let i=0;i<5;i++){
       const f=(u-i*.077)*1.45;if(f<0||f>1)continue;
       const a=f*9+i*1.45,side=i%2?-1:1;
       const w=120+210*f,l=36+f*365;
       const alpha=1-smooth((f-.54)*2.2);
       air(s,ink('spiral'),z.x+Math.sin(a)*20,z.y+side*6,l,w,103+f*118,
         -.26+Math.sin(a)*.12,alpha*.93,side);
       if(i<3)air(s,ink(i===1?'surf':'arc'),z.x+Math.cos(a)*w*.28,z.y+9,
         l+26*Math.sin(a),w*.76,95+f*86,-.36+.23*Math.sin(a),alpha,Math.cos(a)>0?1:-1);
     }
   }
   body(s,e,h);
 }
})();
