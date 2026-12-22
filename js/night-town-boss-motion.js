// A presentation-only reader of the live Night Town V2 signature and phase event.
// A missing or incompatible atlas leaves the normal roster renderer in charge.
window.createNightTownBossMotion = function(official = false) {
    // Canonical atlases live under the stage boss dir for both routes; the
    // former dev-runtime enemies copy no longer exists and the old assets
    // enemies base 404ed every official request (no alias hook on Image.src).
    const base = "assets/img/stages/night-town/bosses/night-town-boss/night-town-boss__";
    const path = base+"motion.webp";
    const movesPath = base+"pursuit.webp";
    const gaitPath = base+"gait.webp?v=gemini";
    const names = ["idle","windup_slam","slam","recover_slam","windup_dash","dash","recover_dash","phase_change"];
    const counts = [5,4,3,3,4,3,3,8];
    const r4Recovery = official || !!window.DEV_MODE.nightTownOniR4?.(window.location);
    const r41 = official || window.DEV_MODE.nightTownOniR41?.(window.location);
    const b3 = official ? "all" : window.DEV_MODE.nightTownOniB3?.(window.location);
    const r3Recovery = r4Recovery || !!window.DEV_MODE.nightTownOniR3?.(window.location);
    const recoveryClips = {
      oniExhausted:{art:'night_town_oni_r4_exhausted',state:'exhausted',rows:5,enter:.45,rise:1.85,end:2.5,cycles:2,frames:[8,16,10]},
      oniDown:{art:'night_town_oni_r4_down',state:'down',rows:6,enter:.75,rise:6.15,end:7,cycles:6,frames:[16,16,16]}
    };
    if (r41) {
      Object.assign(recoveryClips.oniExhausted,{enter:.5,rise:2,file:'smash-exhausted'});
      Object.assign(recoveryClips.oniDown,{enter:1,rise:5.5,cycles:5,file:'pillar-break'});
    }
    const previewAtlases = {};
    // c3b smash/pillar-break preview files no longer exist on disk; report
    // missing instead of issuing requests that cannot succeed.
    const recoveryStatus = r41?.recoveryArt ? {exhausted:'missing',down:'missing'} : null;
    const b3Clips = {
      exhaust:{...recoveryClips.oniExhausted,file:'exhaust',rows:6,frames:[12,18,12]},
      down:{...recoveryClips.oniDown,file:'down',rows:9,frames:[20,18,30]},
      sweep:{file:'sweep',rows:4,frames:[11,4,10]},
      cleave:{file:'cleave',rows:4,frames:[14,3,9]}
    };
    const b3Keys = b3 === 'all' ? Object.keys(b3Clips) : b3 ? [b3] : [];
    const b3Atlases = {};
    const b3Status = Object.fromEntries(b3Keys.map(key=>[key,'loading']));
    const phaseDuration = .80;
    const startDistance = 63, brakeDuration = .30;
    // Source frames 33–56. Keep planted travel and use the transitions for the longer stride.
    const runSpacing = [6,5,6,7,8,8,5,5,6,6,6,6,6,4,6,6,8,9,6,4,6,6,6,6];
    let strideDistance = 0;
    const runEnds = runSpacing.map(distance => strideDistance += distance);
    // Phase matches against the first six settle poses from source frames 111–118.
    const brakeEntry = [4,4,5,5,5,0,0,0, 0,0,0,0,0,0,1,1,2,3,2,4,4,5,5,5,5,4,3,1,0,0,0,0];
    const tracks = new WeakMap();
    let image, pursuit, gait, sweep, rushAura;

    function validRecoveryAtlas(atlas,clip) {
      if (atlas.naturalWidth!==2048 || atlas.naturalHeight!==clip.rows*256) return false;
      const canvas=document.createElement('canvas');
      canvas.width=atlas.naturalWidth;canvas.height=atlas.naturalHeight;
      const context=canvas.getContext('2d',{willReadFrequently:true});
      if (!context) return false;
      context.drawImage(atlas,0,0);
      const {data}=context.getImageData(0,0,canvas.width,canvas.height);
      const frames=clip.frames.reduce((sum,count)=>sum+count,0);
      for (let frame=0;frame<frames;frame++) {
        const x0=frame%8*256, y0=Math.floor(frame/8)*256;
        let visible=0;
        for(let y=y0;y<y0+256;y+=4) for(let x=x0;x<x0+256;x+=4)
          if (data[(y*canvas.width+x)*4+3]>32) visible++;
        if (visible<16) return false;
      }
      return true;
    }

    function loadPreview(entries,status,atlases,prefix) {
      for (const [key,clip] of entries) {
        const atlas = new Image();
        atlas.decoding='async';
        atlas.onerror=()=>{ status[key]='missing'; };
        atlas.onload=()=>{
          const accept=usable=>{
            if(usable)atlases[key]=atlas;
            status[key]=usable?'ready':'invalid';
          };
          const checking=window.HD2D_V04R?.validateBossAtlas(atlas,clip);
          if(checking){checking.then(accept,()=>fallback());return;}
          fallback();
          function fallback(){
          let usable=false;
          try { usable=validRecoveryAtlas(atlas,clip); } catch { /* Keep the tested raster fallback. */ }
          accept(usable);
          }
        };
        atlas.src=`${base}${prefix}-${clip.file}.webp`;
      }
    }

    function prepareGait(){
      if(gait)return;
      gait=new Image();gait.decoding="async";gait.src=gaitPath;
      window.HD2D_V04R?.decode(gait,"boss-gait");
    }
    function prepareMotion(){
      if(image)return;
      image=new Image();image.decoding="async";image.src=path;
      window.HD2D_V04R?.decode(image,"boss-motion");
    }
    function prepareOpening(){prepareGait();prepareMotion();}
    let requestedRecovery=false;

    function sync(e, now, version) {
      if (version !== "v2" || e.stageId !== "night-town" || !e.final || e.bossIndex !== 3 ||
          e.officialWaveBoss !== true || !window.GAME_COMBAT_MATH.isOfficialWaveBoss(e) ||
          e.trialBoss?.id !== "night-town-oni" || e.hp <= 0 || e.done) return;
      prepareMotion();
      if (!requestedRecovery) {
        requestedRecovery=true;
        // recoveryStatus previews are not loaded: c3b files are absent (see above).
        if (b3) loadPreview(b3Keys.map(key=>[key,b3Clips[key]]),b3Status,b3Atlases,'c3b3');
      }
      if (!pursuit && (official || window.DEV_MODE.nightTownOniMoves(window.location))) {
        pursuit = new Image();
        pursuit.decoding = "async";
        pursuit.src = movesPath;
        prepareGait();
        sweep = new Image();
        sweep.decoding = "async";
        sweep.src = "assets/img/vfx/skills/katana/katana__ward-slash__lv05__f03.webp";
        rushAura = new Image();
        rushAura.decoding = "async";
        rushAura.src = "assets/img/stages/night-town/bosses/night-town-boss/vfx/night-town-boss__charge-aura.webp";
      }
      if ((e.shield&&!e.sealedBasicEnabled) || e.revealT > 0) return;
      let track = tracks.get(e);
      if (!track) {
        track = { idleStart:now, phaseEvent:null, phaseAge:0, lastPhaseTick:null, trail:[] };
        tracks.set(e,track);
      }
      if (e.c3aPhaseEntered && track.phaseEvent === null) track.phaseEvent = now;
      // The aura starts at the threshold. Pause the body row during a cast so
      // even a short cooldown or an out-of-range player can see all eight cells.
      if (track.phaseEvent !== null && track.phaseAge < phaseDuration) {
        if (!e.hazard && track.lastPhaseTick !== null) track.phaseAge += now - track.lastPhaseTick;
        track.lastPhaseTick = e.hazard ? null : now;
      }

      const h = e.hazard;
      const move = h?.kind === "c3aSignature" && h.moves[h.index]?.type;
      // M6-02-R2: at the 1240 rush pace the old .035s/.15s sampling spaced
      // ghosts ~43px apart; denser, slightly longer-lived ghosts read as one
      // continuous afterimage ribbon along the longer lane.
      track.trail = track.trail.filter(p => now - p.t <= .22);
      if ((move === "body-rush" || move === "oni-spin") && h.phase === "active") {
        const last = track.trail.at(-1);
        if (!last || (now-last.t >= .025 && Math.hypot(e.x-last.x,e.y-last.y) >= 3))
          track.trail.push({x:e.x,y:e.y,t:now,turn:h.spin?.turn});
      }
    }

    // Take only ordinary pursuit displacement, after terrain collision and before crowd separation.
    function advanceGait(e, dx, dy, dt, held) {
      const track = tracks.get(e);
      if (!gait || !track) return;
      if (held || e.hazard || (e.shield&&!e.sealedBasicEnabled) || e.revealT > 0 ||
          (track.phaseEvent !== null && track.phaseAge < phaseDuration)) {
        track.gait = null;
        return;
      }
      const distance = Math.hypot(dx,dy);
      const step = track.gait;
      if (distance > 0) {
        const travelled = (step?.brake === null ? step.distance : 0) + distance;
        track.gait = {
          distance: travelled < startDistance ? travelled : startDistance+(travelled-startDistance)%strideDistance,
          angle: Math.atan2(dy,dx), brake: null
        };
      } else if (step) {
        step.brake = step.brake === null ? 0 : step.brake+dt;
        if (step.brake >= brakeDuration) track.gait = null;
      }
    }

    function gaitReady() {
      return gait?.naturalWidth === 2048 && gait.naturalHeight === 1280;
    }

    function gaitPose(step, track) {
      const starting = step.distance < startDistance;
      const index = starting ? Math.floor(step.distance/startDistance*8) :
        8+Math.max(0,runEnds.findIndex(end => step.distance-startDistance < end));
      const moving = {img:gait,angle:step.angle,track,row:Math.floor(index/8),col:index%8};
      if (step.brake === null) return {...moving,state:starting?"run_start":"run"};
      if (step.brake === 0) return {...moving,state:"run_brake"};
      const first = brakeEntry[index];
      const col = first+Math.floor(step.brake/brakeDuration*(8-first));
      const mix = Math.min(1,step.brake/.065);
      return {...moving,state:"run_brake",row:4,col,blendFrom:mix<1?moving:null,mix};
    }

    function recoveryPose(h,track) {
      const key = h.kind === 'oniExhausted' ? 'exhaust' : 'down';
      const standard = recoveryClips[h.kind];
      const clip = b3Atlases[key] ? b3Clips[key] : standard;
      const atlas = b3Atlases[key] || (r41 ? previewAtlases[clip.state] : window.ART?.[clip.art]);
      if (atlas?.naturalWidth!==2048 || atlas.naturalHeight!==clip.rows*256) return null;
      const t=Math.max(0,Math.min(clip.end,h.t)), [lead,breath,rise]=clip.frames;
      let cell;
      if (t<clip.enter) cell=Math.floor(t/clip.enter*lead);
      else if (t<clip.rise) {
        const cycle=(t-clip.enter)/(clip.rise-clip.enter)*clip.cycles;
        cell=lead+Math.floor(cycle%1*breath);
      }
      else cell=lead+breath+Math.min(rise-1,Math.floor((t-clip.rise)/(clip.end-clip.rise)*rise));
      return {state:clip.state,row:Math.floor(cell/8),col:cell%8,img:atlas,angle:h.angle,track,recoveryAtlas:true};
    }

    function pose(e, now) {
      const track = tracks.get(e);
      if (!track || (e.shield&&!e.sealedBasicEnabled) || e.revealT > 0 || e.hp <= 0 || e.dying || e.done) return null;
      const h = e.hazard;
      let row = 0, progress = ((now-track.idleStart)*1.25)%1;
      if (h) {
        if (r4Recovery && recoveryClips[h.kind]) {
          const clip = recoveryPose(h,track);
          if (clip) return clip;
        }
        if (h.kind === "oniDown") {
          // Temporary unrotated recovery pose; replace only after a real fall clip is approved.
          return {state:"down",row:6,col:2,img:image,angle:h.angle,track};
        }
        if (h.kind === "oniExhausted") {
          // R3 holds the last populated recovery cell. R2 remains the original comparison.
          const col = Math.min(r3Recovery ? counts[3]-1 : 3,Math.floor(h.t*8));
          return {state:"exhausted",row:3,col,img:image,angle:h.angle,track};
        }
        if (h.kind === "oniAdvance" && gaitReady())
          return gaitPose({distance:h.distance*h.t/h.duration,angle:h.angle,brake:null},track);
        if (h.kind === "oniBreach") {
          const roar = h.phase === "telegraph" && h.t < .55;
          row = roar ? 7 : h.phase === "telegraph" ? 1 : h.t < .22 ? 2 : 3;
          progress = roar ? h.t/.55 : row === 1 ? (h.t-.55)/(h.duration-.55) :
            row === 2 ? h.t/.22 : (h.t-.22)/(h.duration-.22);
          const col = Math.min(counts[row]-1,Math.floor(progress*counts[row]));
          return {state:names[row],row,col,img:image,angle:h.angle,track,progress};
        }
        if (h.kind === "oniBasic") {
          const part = {telegraph:0,active:1,recovery:2}[h.phase];
          const progress = h.t/h.duration;
          const sweep = h.move.halfAngle > .5;
          const key = sweep ? 'sweep' : 'cleave';
          const atlas = b3Atlases[key];
          if (atlas && part !== undefined) {
            const [start,active] = b3Clips[key].frames;
            const count = b3Clips[key].frames[part];
            const first = part===0 ? 0 : part===1 ? start : start+active;
            const cell = first+Math.min(count-1,Math.floor(Math.max(0,progress)*count));
            return {state:h.phase+'_basic',row:Math.floor(cell/8),col:cell%8,img:atlas,angle:h.angle,track,recoveryAtlas:true};
          }
          row = (sweep ? 4 : 1) + part;
          const col = Math.min(counts[row]-1,Math.floor(progress*counts[row]));
          return {state:h.phase+"_basic",row,col,img:image,angle:h.angle,track,progress};
        }
        const move = h.kind === "c3aSignature" && h.moves[h.index]?.type;
        if (move === "oni-leap" || move === "oni-spin") {
          const u = Math.min(1, h.t / h.duration);
          if (move === "oni-spin") {
            if (h.phase === "telegraph") return {state:"windup_spin",row:1,col:Math.min(3,Math.floor(u*4)),img:image,angle:h.angle,track};
            const index = Math.floor(h.spin.turn * 8) % 8;
            if (h.phase === "recovery" && h.t > .32)
              return {state:"recover_spin",row:6,col:Math.min(2,Math.floor((h.t-.32)/.58*3)),
                img:image,angle:h.spin.heading,progress:(h.t-.32)/.58,track};
            return {state:h.phase === "active" ? "spin" : "recover_spin",row:Math.floor(index/4),
              col:index%4,img:pursuit,angle:0,track};
          }
          if (h.phase === "air") return {state:"air_leap",row:2,col:Math.min(3,Math.floor(u*4)),
            img:pursuit,angle:h.angle,lift:4*106*u*(1-u),track};
          if (h.phase === "telegraph") return {state:"windup_leap",row:4,col:Math.min(3,Math.floor(u*4)),img:image,angle:h.angle,track};
          row = h.phase === "active" ? 2 : 3;
          progress = u;
          const col = Math.min(counts[row]-1,Math.floor(u*counts[row]));
          return {state:names[row],row,col,img:image,angle:h.angle,track,progress};
        }
        if (move === "oni-final-slash") {
          row = {telegraph:1,active:2,recovery:3}[h.phase];
          const progress = h.t/h.duration;
          return {state:h.phase+"_final_slash",row,col:Math.min(counts[row]-1,Math.floor(progress*counts[row])),
            img:image,angle:h.angle,track,progress};
        }
        if (move !== "pound" && move !== "body-rush") return null;
        const part = {telegraph:0,active:1,recovery:2}[h.phase];
        if (part === undefined) return null;
        row = (move === "pound" ? 1 : 4) + part;
        progress = h.t / h.duration;
        // M6-02-R2: windup_dash first half is the 0.20s prep, second half is
        // the ground-warning build-up, so the two phases read differently.
        if (move === "body-rush" && h.phase === "telegraph" && h.rushPrep && h.duration > h.rushPrep)
          progress = h.t < h.rushPrep ? .5 * (h.t / h.rushPrep)
            : .5 + .5 * ((h.t - h.rushPrep) / (h.duration - h.rushPrep));
      } else if (track.phaseEvent !== null && track.phaseAge < phaseDuration) {
        row=7;
        progress=track.phaseAge/phaseDuration;
      } else if (track.gait) {
        return gaitPose(track.gait, track);
      } else if (gaitReady()) {
        return {state:"idle",row:4,col:7,img:gait,track};
      }
      const col = Math.max(0, Math.min(counts[row]-1,Math.floor(progress*counts[row])));
      return {state:names[row],row,col,progress,angle:h?.angle,img:image,track};
    }

    function frame(e, now) {
      const f = pose(e,now);
      if (f?.recoveryAtlas) return f;
      if (image?.naturalWidth !== 2048 || image.naturalHeight !== 2048) return null;
      if (gait && f?.img === gait) {
        if (gaitReady()) return f;
        const col = Math.floor(((now-f.track.idleStart)*1.25)%1*counts[0]);
        return {state:"idle",img:image,row:0,col,track:f.track};
      }
      if (!f || f.img === image || f.img?.naturalWidth === 1024 && f.img.naturalHeight === 768) return f;
      return {...f,img:image,row:f.state === "air_leap" ? 1 : 5,col:1};
    }

    function phaseAura(e, now) {
      const track = tracks.get(e);
      if (!track || e.shield || e.revealT > 0 || e.dying || e.hp <= 0 || e.done || track.phaseEvent === null) return 0;
      if (r4Recovery && recoveryClips[e.hazard?.kind]) return 0;
      const age = e.hazard ? now - track.phaseEvent : track.phaseAge;
      return age >= 0 && age < phaseDuration ? Math.sin(Math.PI*age/phaseDuration) : 0;
    }

    function drawSpinSweep(c, h, footY, facing, tilt, front, motion) {
      if (!sweep?.naturalWidth || !h?.spin || h.moves[h.index]?.type !== "oni-spin") return;
      const windup = h.phase === "telegraph";
      const opacity = windup ? .58 * (h.t/h.duration) : h.phase === "active" ? 1 : Math.max(0,1-h.t/.32);
      if (opacity <= 0) return;
      const angle = windup ? Math.atan2(tilt*Math.sin(h.spin.heading),Math.cos(h.spin.heading)) :
        h.spin.turn*2*Math.PI;
      const radius = h.shapes[0].r + 22;
      c.save();
      c.scale(facing,1);
      c.translate(0,footY-103);
      // Treat the painted crescent as a horizontal weapon trail around the shoulders.
      c.beginPath();
      c.rect(-radius-2,front ? 0 : -radius,radius*2+4,radius);
      c.clip();
      c.globalAlpha *= (front ? .91 : .65)*opacity;
      c.scale(1,.39);
      c.rotate(angle);
      c.drawImage(sweep,-radius,-radius,radius*2,radius*2);
      if (motion && !windup) {
        c.rotate(-.92);
        c.globalAlpha *= .34;
        c.drawImage(sweep,-radius,-radius,radius*2,radius*2);
      }
      c.restore();
    }

    function drawRushWake(c, h, footY, facing, tilt, motion) {
      if (!h?.oni || !h.dash || !rushAura?.naturalWidth) return;
      const recovery = h.phase === "recovery";
      const opacity = recovery ? Math.max(0,1-h.t/.20) : 1;
      if (!opacity) return;
      const a = h.dash.angle;
      c.save();
      c.scale(facing,1);
      c.translate(0,footY-91);
      c.rotate(Math.atan2(tilt*Math.sin(a),Math.cos(a)));
      const stretch = motion && !recovery ? 1+.09*Math.sin(h.t*42) : 1;
      const alpha = c.globalAlpha*opacity;
      c.globalAlpha = .63*alpha;
      c.drawImage(rushAura,-155*stretch,-83,226*stretch,167);
      if (motion && sweep?.naturalWidth) {
        // Reuse the bright painted edge of the brush arc as two longitudinal wake strokes.
        c.globalAlpha = .85*alpha;
        c.save();
        c.translate(-150*stretch,-38);
        c.rotate(Math.PI/2);
        c.drawImage(sweep,394,104,94,275,-9,-116*stretch,18,232*stretch);
        c.restore();
        c.save();
        c.translate(-122*stretch,40);
        c.rotate(Math.PI/2);
        c.drawImage(sweep,394,104,94,275,-6,-92*stretch,12,184*stretch);
        c.restore();
      }
      c.restore();
    }

    function draw(c, e, f, footY, facing, tilt, now, motion) {
      const size = 256, dx = -128, dy = footY-232-(f.lift || 0);
      const stamp = (x,y,col = f.col,row = f.row) => c.drawImage(f.img,col*size,row*size,size,size,x+dx,y+dy,size,size);
      const track = f.track;
      const spinning = f.state==="spin" || f.state==="recover_spin";
      c.save();
      if (f.state==="dash" || f.state==="recover_dash") drawRushWake(c,e.hazard,footY,facing,tilt,motion);
      if (motion && (f.state==="dash" || f.state==="recover_dash" || spinning)) {
        for (const p of track.trail) {
          if (Math.hypot(p.x-e.x,p.y-e.y)<3) continue;
          c.save();
          c.globalAlpha *= .30*Math.max(0,1-(now-p.t)/.22);
          const x=(p.x-e.x)*facing, y=(p.y-e.y)*tilt;
          if (spinning && f.img===pursuit && Number.isFinite(p.turn)) {
            const frame = Math.floor(p.turn*8)%8;
            stamp(x,y,frame%4,Math.floor(frame/4));
          } else stamp(x,y);
          c.fillStyle=spinning?"#7b4638":"#b3946c";
          const inkY = y+footY-(spinning ? 92 : 0);
          c.fillRect(x-8,inkY-3-(now-p.t)*55,5,2);
          c.fillRect(x-15,inkY-(now-p.t)*31,3,2);
          c.restore();
        }
        if (f.state==="recover_dash" || f.state==="recover_spin" && f.img===image && f.progress) {
          // Braking leans the upper body; the planted foot remains at the actual collision stop.
          const lean = -.065*Math.sin(Math.PI*Math.min(1, f.progress*3));
          c.transform(1,0,lean,1,-lean*footY,0);
        }
      }
      if (spinning || f.state==="windup_spin") drawSpinSweep(c,e.hazard,footY,facing,tilt,false,motion);
      if (f.blendFrom) {
        const baseAlpha = c.globalAlpha;
        c.globalAlpha = baseAlpha*(1-f.mix);
        stamp(0,0,f.blendFrom.col,f.blendFrom.row);
        c.globalAlpha = baseAlpha*f.mix;
        stamp(0,0);
        c.globalAlpha = baseAlpha;
      } else stamp(0,0);
      if (spinning || f.state==="windup_spin") drawSpinSweep(c,e.hazard,footY,facing,tilt,true,motion);
      c.restore();
      return {sx:f.col*size,sy:f.row*size,sw:size,sh:size,dx,dy,dw:size,dh:size};
    }
    return {prepareOpening,sync,advanceGait,pose,frame,draw,phaseAura,
      recoveryPreviewStatus:()=>recoveryStatus && {...recoveryStatus},
      b3PreviewStatus:()=>b3 && {...b3Status},get image(){return image;}};
};
if (window.DEV_MODE?.nightTownBossMotion(window.location)) {
  window.NIGHT_TOWN_BOSS_MOTION = window.createNightTownBossMotion();
}
