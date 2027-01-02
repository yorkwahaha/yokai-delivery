'use strict';
// Public wave encounters. Stage work is joined before advancing the simulation.
// Re-entering the harbor also rejoins the motion frames released on stage exit.
window.M7 = (() => {
  const stages = ['night-town','rain-port','sakura-pass','bamboo-maze'];
  const jobs = stages.map(() => []), loaded = new Map();
  let run = 0;
  const api = {
    index:0, time:0, skin:'A', pending:false,
    mapping:Object.freeze({1:'A',2:'B',3:'A',4:'C'}),
    need(n, job) { jobs[n-1].push(job); },
    load(n) {
      if (!loaded.has(n)) loaded.set(n, Promise.all(jobs[n-1].map(fn => Promise.resolve().then(fn))));
      return loaded.get(n);
    },
    enter(id) {
      const token = ++run, n = stages.indexOf(id)+1;
      api.index=n; api.port2=n===2; api.skin=api.mapping[n]||'A';
      api.pending=!!n;
      if (!n) return;
      let timer;
      const timeout = new Promise((_,reject) => {
        timer=setTimeout(()=>reject(Error('Boss media timeout')),30000);
      });
      Promise.race([api.load(n).then(()=>n===2 ? window.TIDE_CRAB_MOTION?.load() : null),timeout])
        .then(()=>{ if (token===run) api.pending=false; })
        .catch(error=>{
          if(token!==run) return;
          console.error(error);
          window.HD2D_BOOT_STATUS?.('關卡素材載入失敗，請重試');
        }).finally(()=>clearTimeout(timer));
    }
  };
  return api;
})();
(() => {
  const L=window.M7, states=new WeakMap();
  const s=window.M7_CRAB={frames:0,draws:0,moves:{},upload:{}};
  let rig, img, mod;
  L.need(2, async () => {
    const base='assets/img/stages/rain-port/bosses/tide-crab/';
    img=new Image();
    img.src=base+'rig-atlas.webp';
    [mod,rig]=await Promise.all([
      import('./hd2d/crab/motion.mjs?v=20270102'),
      fetch(base+'rig.json').then(r=>r.json()), img.decode(), L.crabMotion
    ]);
    img.rig6={rig,variant:'B1'};
  });
  L.wrapCrab = raw => ({
    ...raw,
    frame(e,t) {
      const p=raw.frame(e,t);
      if (!p || p.move==='death' || !rig) return p;
      let state=states.get(e);
      if(!state){state={b2:false,b3:true};states.set(e,state)}
      mod.track(rig,state,e,t,Math.cos(e.faceAng||0)<0?-1:1);
      img.rig6.current=mod.livePose(rig,state,p);
      return {...p,img,cropped:false,cropEntry:null,bottom_y:rig.anchor[1],anchorX:rig.anchor[0],canvasWidth:rig.canvas[0],canvasHeight:rig.canvas[1]};
    },box(p,height=208,foot=0){
   const v=p.img?.rig6
   if(!v)return raw.box(p,height,foot)
   const r=v.rig,scale=height/r.visible
   return {sx:0,sy:0,sw:p.img.width,sh:p.img.height,dx:-r.anchor[0]*scale,dy:foot-r.anchor[1]*scale,dw:r.canvas[0]*scale,dh:r.canvas[1]*scale,scale}
    }
  });
})();
(() => {
  const L=window.M7;
  const s=window.M7_BOAR={r4:true,kit:'C',sortFix:true,frames:0,draws:0,moves:{},upload:{},audioOk:{}};
  const BOAR_AUDIO = {
    basicSwing:{p:'assets/audio/sfx/enemies/bamboo-boar/bamboo-boar__basic-swing.mp3',v:1.05,gap:220},
    basicHit:{p:'assets/audio/sfx/enemies/bamboo-boar/bamboo-boar__basic-hit.mp3',v:.95,gap:150},
    chargeWarn:{p:'assets/audio/sfx/enemies/bamboo-boar/bamboo-boar__charge-warn.mp3',v:.95,gap:700},
    chargeLaunch:{p:'assets/audio/sfx/enemies/bamboo-boar/bamboo-boar__charge-launch.mp3',v:.85,gap:500},
    hitPlayer:{p:'assets/audio/sfx/enemies/bamboo-boar/bamboo-boar__hit-player.mp3',v:.55,gap:250},
    wallStop:{p:'assets/audio/sfx/enemies/bamboo-boar/bamboo-boar__wall-stop.mp3',v:.85,gap:300},
    shootsWarn:{p:'assets/audio/sfx/enemies/bamboo-boar/bamboo-boar__shoots-warn.mp3',v:1.0,gap:200},
    shootsImpact:{p:'assets/audio/sfx/enemies/bamboo-boar/bamboo-boar__shoots-impact.mp3',v:1.25,gap:180},
  };
  const boarAudioLast = {};
  window.playBoarCue = slot => {
    const def = BOAR_AUDIO[slot];
    if (!def || !s.audioOk[slot]) return false;
    const now = L.time*1000;
    if (now - (boarAudioLast[slot] || -Infinity) < def.gap) { return true; }
    boarAudioLast[slot] = now;
    window.AUDIO?.playOptionalCue?.('bambooBoar' + slot[0].toUpperCase() + slot.slice(1), def.p, def.v);
    return true;
  };
  const checkAudio=async()=>{let ctx;try { ctx = new OfflineAudioContext(1, 44100, 44100); } catch { ctx = null; }
    for (const [slot, def] of Object.entries(BOAR_AUDIO)) {
      try {
        const r = await fetch(def.p, { cache: 'no-store' });
        if (!r.ok) throw Error('http ' + r.status);
        if (ctx) await ctx.decodeAudioData((await r.arrayBuffer()).slice(0));
        s.audioOk[slot] = true;
      } catch { s.audioOk[slot] = false; }
    }
    };L.need(4,()=>{void checkAudio()});

  let rig, atlasImg, motion, deathFrames=[];
  const states=new WeakMap();
  const ready=()=>Promise.all([
    import('./hd2d/boar/motion.mjs?v=20270102'),
    fetch('assets/img/stages/bamboo-maze/bosses/bamboo-boar/rig.json').then(r => r.json()),
    new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = 'assets/img/stages/bamboo-maze/bosses/bamboo-boar/rig-atlas.webp'; }),
    fetch('assets/img/stages/bamboo-maze/bosses/bamboo-boar/motion-manifest.json', { cache: 'no-store' }).then(r => r.json()),
  ]).then(async ([mod, r, im, manifest]) => {

    motion=mod;rig=r;atlasImg=im;atlasImg.rig7={rig};
    const base = 'assets/img/stages/bamboo-maze/bosses/bamboo-boar/';
    deathFrames = await Promise.all((manifest.clips.death.frames || []).map(f => new Promise(res => {
      const img = new Image(); img.onload = () => res({ img, bottom_y: f.bottom_y, file: f.file }); img.onerror = () => res(null); img.src = base + f.file;
    })));
    deathFrames = deathFrames.filter(Boolean);
  });

  function deathPose(e) {
    if (!deathFrames.length) return null;
    const u = Math.max(0, Math.min(1, 1 - (e.vanish ?? 1)));
    const index = Math.min(deathFrames.length - 1, Math.floor(u * deathFrames.length));
    const row = deathFrames[index];
    return { move: 'death', phase: 'collapse', u, img: row.img, index, file: row.file, bottom_y: row.bottom_y };
  }

  L.wrapBoar = raw => ({
    ...raw,
    load(){ return L.index===4 ? L.load(4).then(()=>deathFrames.length) : Promise.resolve(0); },
    frame(e,t){
      if(e.trialBoss?.id!=='bamboo-boar')return null;
      if(e.dying)return deathPose(e);
      if(!motion)return null;
      const classified=motion.classify(e);
      if(!classified || classified.move==='death')return null;
          let state = states.get(e);
          if (!state) { state = {}; states.set(e, state); }
          motion.track(rig, state, e, t, e.hazard?.r4 ? e.hazard.mirror : Math.cos(e.faceAng || 0) < 0 ? -1 : 1);
          atlasImg.rig7.current = motion.livePose(rig, state, classified);
          atlasImg.rig7.rig = rig;
          return { ...classified, img: atlasImg, cropped: false, cropEntry: null, bottom_y: rig.anchor[1], anchorX: rig.anchor[0], canvasWidth: rig.canvas[0], canvasHeight: rig.canvas[1] };
        },
        box(p, height = 206, foot = 0) {
          if (!p?.img?.rig7) return raw.box(p, height, foot);
          const r = p.img.rig7.rig, scale = height / r.visible;
          return { sx: 0, sy: 0, sw: p.img.width, sh: p.img.height, dx: -r.anchor[0] * scale, dy: foot - r.anchor[1] * scale, dw: r.canvas[0] * scale, dh: r.canvas[1] * scale, scale };
        },

  });
    s.publishShoot = (spatial, shoot, now) => {
      const art = window.BAMBOO_ART, img = art?.image?.('bambooShoots:impact');
      if (!img?.naturalWidth) return art?.paintShootBurst?.(window.RENDERER?.getCtx?.(), shoot, now);
      const age = now - shoot.born, life = 4, fade = 0.5, peak = 0.082;
      if (age < 0 || age >= life) return;
      const diameter = shoot.rx * 2, tail = Math.min(1, (life - age) / fade);
      const soil = art.image('bambooShoots:soil');
      const duration = window.BAMBOO_COMBAT?.shootsTiming?.active || 0.22;
      if (soil?.naturalWidth && age < duration) {
        const burst = Math.max(0, 1 - Math.abs(age - peak) / 0.085);
        const width = diameter * (0.76 + 0.39 * age / duration);
        const height = diameter * (0.27 + 0.08 * burst);
        spatial.sprite(shoot, shoot.x, shoot.y, shoot.y, soil, { dx: -width / 2, dy: -height / 2, dw: width, dh: height, u: 24 / soil.naturalWidth, v: 24 / soil.naturalHeight, uw: 720 / soil.naturalWidth, vh: 474 / soil.naturalHeight },
          { pass: spatial.Pass.decal, kind: 'bamboo-shoot', alpha: (0.43 + 0.41 * burst) * Math.min(1, (duration - age) / 0.085) });
      }
      const sw = img.naturalWidth - 16, sh = img.naturalHeight - 16;
      const rise = Math.min(1, age / peak), ease = 1 - (1 - rise) ** 2, root = sh * 0.94;
      const visible = root * (0.05 + 0.95 * ease) + (sh - root) * Math.max(0, (rise - 0.75) * 4);
      const stretch = 1 + 0.075 * Math.max(0, 1 - Math.abs(age - peak) / 0.057);
      const scaleY = diameter / sw * stretch, width = diameter * (0.75 + 0.25 * ease);
      const dh = visible * scaleY, dy = -Math.min(visible, root) * scaleY;
      spatial.sprite(shoot, shoot.x, shoot.y, shoot.y, img, {
        dx: -width / 2, dy, dw: width, dh,
        u: 8 / img.naturalWidth, v: 8 / img.naturalHeight, uw: sw / img.naturalWidth, vh: visible / img.naturalHeight,
      }, { pass: spatial.Pass.actor, kind: 'bamboo-shoot', alpha: tail, billboard: true });
    };
L.need(4,ready)})();

(() => {
  const L=window.M7;
  window.M7_CAT={variant:'B',draws:0,frames:0,upload:{}};
  L.need(1,()=>import('./hd2d/cat/cat.mjs?v=20270102').then(m=>m.init(window.M7_CAT)));
})();
