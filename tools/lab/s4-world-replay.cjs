'use strict';
// Run from project root: node tools/lab/s4-world-replay.cjs
// Isolated diagnostic. No server, persistent profile, screenshots or game URL.
// Replay CPU includes restoring the original HUD pixels, not gameplay or UI paint.
const fs = require('node:fs');

// Preregistered before launch. No retries or window selection by result.
const plan=Object.freeze({preFrames:600, warm:10, loops:24, calibration:2});
function instrument(src) {
  const {patch}=require('./s4-ordered-gpu.cjs');
  // Use the G sizing rule only. Setting renderCase on one arm would also
  // turn on periodic CPU profiling, quad sampling and coverage statistics.
  const runtime = fs.readFileSync('js/hd2d/runtime.mjs','utf8');
  if (!runtime.includes("const scale=renderCase==='G' ? .75 : 1;") ||
      !runtime.includes('Math.round(ui.width*scale),Math.round(ui.height*scale)')) throw Error('G contract changed');
  src = patch(src,'const timed = extension','const timed = false && extension');
  src = patch(src,'ledger[reason]=(ledger[reason]||0)+bytes;',
    `ledger[reason]=(ledger[reason]||0)+bytes;
     entry.firstTransfer ??= {frame,kind,reason,bytes,revision};
     window.lab.uploads.push([kind,reason,bytes,revision]);`);
  // Use the final cache key after subrect, replacement and resize handling.
  src = patch(src,'entry.map.userData._texKey=key;',`
    if(window.lab.tracing)window.lab.trace.push(window.lab.keys.get(key) || 0,entry.revision);
    entry.map.userData._texKey=key;`);
  src = patch(src,'lastOracle = { view,','window.lab.uploads=[]; window.lab.trace=[]; lastOracle = { view,');
  return patch(src,'return {render,preload,dispose,',`
    window.lab={gl,renderer,camera,readCanvasPixels,diffPixels,uploads:[],
      keys:new Map(), trace:[], tracing:false,
      beforeCapture(){
        this.tracing=true;
        this.keys.clear();
        const entries=[];
        for(const [key,e] of textures){
          const id=entries.length+1;
          this.keys.set(key,id);
          entries.push({id,first:e.firstTransfer,revision:e.revision,bytes:e.bytes,w:e.sourceW,h:e.sourceH});
        }
        return {frame,entries};
      },
      get snap(){return lastOracle},
      get other(){return c2HazeOn||c2ProtectOn||c2FrontOn||gpuOptEnabled},
      get total(){return totalUploads}, seed(){shadows="";},
      draw(view,w,h){
        oracleAmbientFreeze=view.meta.ambientTime;
        try{return render(view,w,h)}finally{oracleAmbientFreeze=null}
      }};
    return {render,preload,dispose,`);
}

// Kept outside the browser so missing metrics and failed comparisons can
// also be exercised without a GPU. Drift uses unrounded values.
function verdict(report) {
  const {arms,frames,negativePx,timer}=report;
  const invalid=[];
  const count=10*plan.loops;
  const {resident,calibration}=report;
  if(!timer || !Number.isInteger(resident?.frame) || resident.frame<plan.preFrames ||
      !resident.entries?.length || !Number.isFinite(calibration?.clockMs) || calibration.clockMs<=0 ||
      calibration.queries!==11*plan.calibration || !Number.isFinite(calibration.gpuMs) || calibration.gpuMs<=0 ||
      !Number.isInteger(calibration.waitFrames) || calibration.waitFrames<0 || calibration.waitFrames>60)
    throw Error('missing residency or calibration');
  for(const [i,e] of resident.entries.entries()){
    if(e.id!==i+1 || !Number.isInteger(e.first?.frame) || e.first.frame>resident.frame ||
       !e.first.kind || !['cold','resize','switch','reupload'].includes(e.first.reason) ||
       ![e.first.revision,e.revision].every(Number.isFinite) ||
       ![e.w,e.h,e.bytes].every(n=>Number.isInteger(n)&&n>0) || e.first.bytes!==e.bytes)
      throw Error('missing first transfer');
  }
  if (!Array.isArray(frames) || frames.length!==11 || !Number.isInteger(negativePx) || negativePx<=0 ||
      typeof timer!=='boolean' || arms?.map(a=>a.id).join('/')!=='A/G/A2') throw Error('incomplete evidence');
  if (report.msaa!==0 || report.v1MistOff!==true || report.budget!==96*1024*1024 ||
      report.warm!==plan.warm || report.loops!==plan.loops || !report.gpu || report.seed!==543 ||
      String(report.css)!=='1026,685,2,1762,1177,0,0,1026,685,0,0,1026,685') throw Error('fixture evidence');
  const sha=h=>/^[0-9a-f]{64}$/.test(h);
  if (!frames[0].refresh || !frames.slice(1).some(f=>f.uploads.some(([k])=>/^bamboo(Cut|Shoots)$/.test(k))))
    throw Error('no shadow seed or hazard upload');
  for(const [i,f] of frames.entries()) {
    if(!f.trace?.length || f.trace.length%2 || f.trace.some((v,j)=>j%2?!Number.isFinite(v):
        !Number.isInteger(v)||v<1||v>resident.entries.length))throw Error('unproven source');
    if(f.liveUploads.some(([,reason])=>!['update','resize'].includes(reason)))invalid.push('not resident:'+i);
    if(f.index!==i || f.tick!==frames[0].tick+i || !sha(f.hash) || !sha(f.shadowOrder) ||
       !Array.isArray(f.sheets) || !f.sheets.length || f.tile?.length!==2 || !f.tile.every(Number.isFinite) ||
       ![f.shadowDraws,f.calls,f.batches,f.instances,f.triangles,f.buffer,f.texture].every(n=>Number.isInteger(n)&&n>=0) ||
       !!f.shadowDraws!==f.refresh || f.texture>report.budget || !f.texture || !f.byKind || !Array.isArray(f.liveUploads))
      throw Error('incomplete frame '+i);
    if(JSON.stringify(f.liveUploads)!==JSON.stringify(f.uploads))invalid.push('live uploads:'+i);
    if (!Number.isInteger(f.tick) || ![f.camera?.x,f.camera?.z,f.camera?.width,f.camera?.height].every(Number.isFinite) ||
        typeof f.refresh!=='boolean' || !Array.isArray(f.uploads) || f.liveDiff!==0 || f.restoreDiff!==0)
      throw Error('frame evidence');
    const totals={};
    for(const [kind,reason,bytes,revision] of f.uploads){
      if (!kind || !['cold','update','resize','switch','reupload'].includes(reason) ||
          !Number.isInteger(bytes) || bytes<=0 || !Number.isFinite(revision))throw Error('upload fields');
      totals[kind]=(totals[kind]||0)+bytes;
    }
    if(JSON.stringify(totals)!==JSON.stringify(f.byKind))throw Error('upload totals');
  }
  for(const arm of arms){
    if(!Number.isInteger(arm.waitFrames) || arm.waitFrames<0 || arm.waitFrames>60 ||
       String(arm.target)!==(arm.id==='G'?'1322,883':'1762,1177') || String(arm.hud)!=='1762,1177' ||
       arm.dpr!==2 || !Array.isArray(arm.samples) || arm.samples.length!==count ||
       arm.samples.some((s,i)=>s.i!==1+i%10))throw Error('arm evidence');
  }
  const drift={};
  for(const key of ['interval','callback','outside','world','prepare','submit',...(timer?['gpu']:[])]){
    for (const arm of arms) {
      const stats=arm[key];
      const values=arm.samples.map(s=>s[key]).sort((a,b)=>a-b);
      if (arm.n!==count || values.some(v=>!Number.isFinite(v)||v<0) || !stats ||
          stats.mean!==values.reduce((sum,n)=>sum+n,0)/count || stats.p50!==values[count/2-1] || stats.p95!==values[Math.ceil(.95*count)-1])
        throw Error('missing or inconsistent timing '+key);
    }
    const [a,,c]=arms.map(arm=>arm[key].mean);
    drift[key]=(c-a)/a;
    if (!Number.isFinite(drift[key]) || Math.abs(drift[key])>.05) invalid.push('drift:'+key);
  }
  const fpsDrift=(arms[0].interval.mean-arms[2].interval.mean)/arms[2].interval.mean;
  if (!Number.isFinite(fpsDrift)||Math.abs(fpsDrift)>.05) invalid.push('drift:fps');
  return {valid:!invalid.length,invalid,drift,fpsDrift};
}

async function replay(plan){
  const hd=window.HD2D_V04R, api=window.YOKAI_PERF, lab=window.lab;
  const {gl,renderer,camera}=lab, hud=document.getElementById('game'), world=gl.canvas;
  const next=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  const check=(ok,why)=>{if(!ok)throw Error(why)};
  const same=(a,b,why)=>check(JSON.stringify(a)===JSON.stringify(b),why);
  const gpu=gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
  const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const budget=96*1024*1024, N=11, {warm,loops}=plan;
  check(ext,'GPU query required');
  const css=()=>[innerWidth,innerHeight,devicePixelRatio,hud.width,hud.height,
    ...[hud,world].flatMap(c=>{const r=c.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})];
  check(/NVIDIA|Radeon|Intel/.test(gpu)&&!/SwiftShader|WARP|software/i.test(gpu),'hardware GPU required');
  check(hd.setV1MistOff(true)?.ok,'V1 gate');
  const initial=css(), W=hud.width,H=hud.height;
  same(initial.slice(0,5),[1026,685,2,1762,1177],'fixture');
  const bounds=scale=>[Math.round(W*scale),Math.round(H*scale)];
  const report={gpu,timer:!!ext,css:initial,seed:543,v1MistOff:true,msaa:0,budget,warm,loops,frames:[],arms:[]};
  const hashes=new Map(), ids=new Map(), frames=[], sources=[], versions=new Map();
  let bytes=0;
  function reserve(n){
    bytes+=n;
    check(bytes<=240*1024*1024,'CPU capture bound');
  }
  function pixels(c){
    reserve(c.width*c.height*4);
    const copy=document.createElement('canvas');
    copy.width=c.width;
    copy.height=c.height;
    copy.getContext('2d',{willReadFrequently:true});
    blit(copy,c);
    return copy;
  }
  // Preserve premultiplied channels. A get/putImageData round trip can
  // change low-alpha pixels even when the source never changed.
  function blit(dst,src){
    const g=dst.getContext('2d');
    g.save();
    g.resetTransform();
    g.globalAlpha=1;
    g.globalCompositeOperation='copy';
    g.imageSmoothingEnabled=false;
    g.shadowColor='transparent';
    g.filter='none';
    g.drawImage(src,0,0);
    g.restore();
  }
  function raw(c){
    return c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  }
  function snapshot(view){
    // The presentation and mutable sheet sources are both pooled. Preserve
    // image identity so texture revisions still exercise the real cache.
    const sheets=new Map();
    const rows=view.rows.slice(0,view.count).map(row=>{
      const img=row.image;
      if(!ids.has(img)){ids.set(img,sources.length);sources.push(img)}
      const image=ids.get(img);
      if(img instanceof HTMLCanvasElement){
        const key=[image,img.width,img.height,row.revision].join('/');
        if(!versions.has(key))versions.set(key,pixels(img));
        check(!sheets.has(image)||sheets.get(image)===key,'aliased revision');
        sheets.set(image,key);
      }else check(!img||img instanceof HTMLImageElement&&img.complete&&img.naturalWidth>0,'unknown source');
      return {...row,image};
    });
    const data=structuredClone({tick:view.tick,meta:view.meta,count:view.count,rows});
    return {data,sheets,hud:pixels(hud)};
  }
  function guard(c){
    check(!document.hidden && !gl.isContextLost() && c.glAttrs?.samples===0 && c.textureBudget===budget &&
      c.textureBytes>0 && c.textureBytes<=budget && c.v1MistOff===true && c.mistLayers===0 &&
      lab.other===false && c.c1aOn===false && c.c1bOn===false && c.c2On===false && c.culledSolids===0 &&
      c.shadowMap===true && !c.isoCase && !c.renderCase && !c.bambooSub && c.depthProfile==='bamboo-lite','render gate');
  }
  // Allow asynchronous warm uploads to drain before capturing. Validate
  // the lifetime counter too, including uploads between render calls.
  // A fixed live lead-in exercises the real FX canvases and texture uploads.
  // No fabricated warm entries, cache resets or recapture on a miss.
  for(let i=0;i<plan.preFrames;i++)await next();
  let total;
  function ledger(c){
    check(c.uploadBytes===lab.uploads.reduce((n,u)=>n+u[2],0) && c.uploaded===lab.uploads.length &&
      c.totalUploads===lab.total && (total===undefined||total+c.uploaded===lab.total),'extra or missing upload');
    total=lab.total;
  }
  // The first shadow refresh anchors the cyclic shadow cache. Include
  // this seed in every lap, so no window inherits a different last tile.
  for(let i=0;i<120 && frames.length<N;i++){
    if(!frames.length)report.resident=lab.beforeCapture();
    await next();
    const s=hd.summary(), c=s.lastCounters, v=lab.snap.view;
    if(!frames.length && (!c.shadowRefresh || !v.rows.slice(0,v.count).some(r=>/^bamboo(Cut|Shoots)$/.test(r.kind))))continue;
    const p=api.pollLongRun().state;
    check(s.backend==='HD-2D' && !s.losses && !s.releases && p.gameState==='play' && p.enemies===81 &&
      p.perfStress.tagged===81 && p.bossCount===1 && p.fixtureGems===512,'live load');
    guard(c);
    ledger(c);
    same(css(),initial,'live CSS');
    check(c.tick===v.tick && (!frames.length||frames.at(-1).data.tick+1===v.tick),'live tick');
    const f=snapshot(v);
    reserve(W*H*4);
    f.live=lab.readCanvasPixels();
    f.refresh=c.shadowRefresh;
    f.key=c.shadowKeyOrder;
    f.liveTile=c.shadowTile;
    same(c.glAttrs.backing,bounds(1),'live backing');
    f.liveUploads=lab.uploads;
    f.trace=lab.trace;
    check(f.trace.length>0,'no cache trace');
    if(f.trace.some((v,j)=>j%2===0&&!v) || f.liveUploads.some(([,r])=>!['update','resize'].includes(r)))
      throw Error('not resident before capture '+JSON.stringify({start:frames[0]?.data.tick??v.tick,
        before:report.resident.frame,keys:report.resident.entries.length,tick:v.tick,uploads:f.liveUploads}));
    frames.push(f);
  }
  check(frames.length===N,'no complete hazard sequence');
  window.replaying=true; // The isolated browser is closed even on rejection.
  report.captureBytes=bytes;
  const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)))
    .map(n=>n.toString(16).padStart(2,'0')).join('');
  const hash=json=>digest(new TextEncoder().encode(JSON.stringify(json)));
  for(const [key,im] of versions)hashes.set(key,await digest(raw(im)));
  for(const f of frames){
    const rows=f.data.rows;
    const images=[...new Set(rows.map(r=>r.image))].map(id=>[id,sources[id]?.src||hashes.get(f.sheets.get(id))||null]);
    f.hash=await hash([f.data,images,await digest(raw(f.hud))]);
    f.view={...f.data,meta:structuredClone(f.data.meta),rows:rows.map(r=>({...r,image:sources[r.image]}))};
    check(Number.isFinite(f.data.meta.ambientTime)&&Number.isFinite(f.data.meta.time),'time');
  }
  check(new Set(frames.map(f=>f.data.meta.camera.x+','+f.data.meta.camera.z)).size>1,'static camera');
  const applied=new Map();
  function restore(f,verify){
    for(const [id,key] of f.sheets){
      const c=sources[id], im=versions.get(key);
      // Match runtime.mjs: resize the same pooled canvas, never resample
      // its image or assign a fresh texture identity for each frame.
      if(c.width!==im.width)c.width=im.width;
      if(c.height!==im.height)c.height=im.height;
      if(applied.get(id)!==key){
        blit(c,im);
        applied.set(id,key);
      }
      if(verify)equalPixels(c,im,'sheet '+key);
    }
    blit(hud,f.hud);
    if(verify)equalPixels(hud,f.hud,'HUD');
  }
  const proof=document.createElement('canvas');
  proof.getContext('2d',{willReadFrequently:true});
  function equalPixels(canvas,im,name){
    proof.width=im.width;
    proof.height=im.height;
    blit(proof,canvas);
    const x=new Uint32Array(raw(proof).buffer), y=new Uint32Array(raw(im).buffer);
    for(let i=0;i<x.length;i++)if(x[i]!==y[i])throw Error(name+' pixel '+i);
  }
  let sample=null,shadowDraws=0;
  const direct=renderer.renderBufferDirect, render=renderer.render;
  renderer.renderBufferDirect=function(c,...args){
    if(c!==camera)shadowDraws++;
    return direct.call(this,c,...args);
  };
  renderer.render=function(...args){
    if(!ext||!sample)return render.apply(this,args);
    check(!sample.q,'extra render');
    sample.q=gl.createQuery();
    gl.beginQuery(ext.TIME_ELAPSED_EXT,sample.q);
    try{return render.apply(this,args)}finally{gl.endQuery(ext.TIME_ELAPSED_EXT)}
  };
  function paint(i,target,verify){
    const f=frames[i];
    restore(f,verify);
    if(!i)lab.seed();
    shadowDraws=0;
    const c=lab.draw(f.view,...target);
    guard(c);
    same(c.glAttrs.backing,target,'backing');
    same([gl.drawingBufferWidth,gl.drawingBufferHeight],target,'drawing buffer');
    same(f.view.meta.camera,f.data.meta.camera,'camera');
    check(c.shadowRefresh===f.refresh && c.shadowKeyOrder===f.key && !!shadowDraws===f.refresh,'shadow '+i);
    ledger(c);
    same(c.shadowTile,f.liveTile,'tile');
    check(lab.trace.length===f.trace.length && lab.trace.every((v,j)=>v===f.trace[j]),
      'texture identity/revision '+i);
    const evidence={index:i,tick:f.view.tick,hash:f.hash,camera:f.view.meta.camera,refresh:c.shadowRefresh,
      tile:c.shadowTile,shadowDraws,calls:c.calls,batches:c.batches,instances:c.instances,
      triangles:c.triangles,buffer:c.bufferBytes,texture:c.textureBytes,uploads:lab.uploads,byKind:c.uploadByKind};
    if(f.expected)same(evidence,f.expected,'unpaired frame '+i);
    return {c,evidence};
  }
  // Untimed preflight. Exact original-vs-A and A2-vs-original RGBA.
  // Never let readPixels, CPU hashing or shader compilation enter timing.
  const first=frames[0];
  restore(first,true);
  lab.seed();
  first.view.meta.camera.x+=12;
  ledger(lab.draw(first.view,W,H));
  report.negativePx=lab.diffPixels(first.live,lab.readCanvasPixels()).diffPx;
  first.view.meta.camera.x=first.data.meta.camera.x;
  check(report.negativePx>0,'insensitive pixel control');
  for(let i=0;i<N;i++)paint(i,bounds(1),false);
  for(const [arm,scale] of [['A',1],['G',.75],['A2',1]]){
    for(let i=0;i<N;i++){
      const f=frames[i], {evidence}=paint(i,bounds(scale),true);
      const actual=lab.readCanvasPixels();
      same([actual.w,actual.h],bounds(scale),'readback size');
      if(arm==='A'){
        f.expected=evidence;
        const diff=lab.diffPixels(f.live,actual);
        check(diff.diffPx===0,'live mismatch '+i+' '+JSON.stringify(diff.hits.slice(0,2)));
        report.frames.push({...evidence,liveDiff:diff.diffPx,liveUploads:f.liveUploads,
          trace:f.trace,sheets:[...f.sheets.values()],shadowOrder:await hash(f.key)});
      }else if(arm==='A2'){
        const diff=lab.diffPixels(f.live,actual);
        check(diff.diffPx===0,'restore mismatch '+i);
        report.frames[i].restoreDiff=diff.diffPx;
      }
    }
  }
  check(gl.getError()===gl.NO_ERROR,'GL preflight');
  for(const f of report.frames)
    same(f.liveUploads,f.uploads,'live uploads '+JSON.stringify({tick:f.tick,original:f.liveUploads,
      replay:f.uploads,keys:report.resident.entries.length,negativePx:report.negativePx}));
  // Submit all queries before asking for results. Never poll or read
  // pixels during a timed arm. Drain the separate oracle work first.
  async function collect(rows){
    let wait=0;
    while(wait<60&&!gl.getQueryParameter(rows.at(-1).q,gl.QUERY_RESULT_AVAILABLE)){
      await next();
      wait++;
    }
    check(!gl.getParameter(ext.GPU_DISJOINT_EXT),'disjoint');
    for(const r of rows){
      check(r.q&&gl.getQueryParameter(r.q,gl.QUERY_RESULT_AVAILABLE),'timer missing');
      r.gpu=gl.getQueryParameter(r.q,gl.QUERY_RESULT)/1e6;
      gl.deleteQuery(r.q);
      check(Number.isFinite(r.gpu)&&r.gpu>0,'invalid GPU time');
    }
    return wait;
  }
  gl.finish();
  const start=performance.now();
  let clockMs=0;
  for(let k=0;k<100000&&!clockMs;k++)clockMs=performance.now()-start;
  check(clockMs>0,'no CPU clock');
  const probes=[];
  for(let k=0;k<plan.calibration*N;k++){
    await next();
    sample={};
    paint(k%N,bounds(1),false);
    probes.push(sample);
    sample=null;
  }
  const waitFrames=await collect(probes);
  report.calibration={clockMs,waitFrames,queries:probes.length,
    gpuMs:probes.reduce((t,r)=>t+r.gpu,0)/probes.length};
  check(gl.getError()===gl.NO_ERROR,'GL calibration');
  const stats=arr=>{
    check(arr.length===(N-1)*loops && arr.every(n=>Number.isFinite(n)&&n>=0),'invalid samples');
    arr.sort((x,y)=>x-y);
    const p=q=>arr[Math.ceil(arr.length*q)-1];
    return {mean:arr.reduce((s,n)=>s+n,0)/arr.length,p50:p(.5),p95:p(.95)};
  };
  for(const [id,scale] of [['A',1],['G',.75],['A2',1]]){
    const target=bounds(scale), rows=[], warmRows=[];
    let stamp=await next();
    for(let cycle=-warm;cycle<loops;cycle++){
      for(let i=0;i<N;i++){
        const t=performance.now();
        // Index 0 restores the preceding state at the loop boundary.
        // It is paired across arms but never counted as steady-state work.
        sample=i>0?{i}:null;
        const {c}=paint(i,target,false);
        const callback=performance.now()-t;
        const row=sample;
        sample=null;
        const end=await next(),interval=end-stamp;
        stamp=end;
        if(row){
          check(interval>0&&interval<1000,'stall');
          (cycle<0?warmRows:rows).push(Object.assign(row,{interval,callback,outside:Math.max(0,interval-callback),
            prepare:c.prepareMs,submit:c.submitMs,world:c.prepareMs+c.submitMs}));
        }
      }
      same(css(),initial,'HUD/CSS/DPR');
    }
    check(warmRows.length===warm*(N-1),'warm samples');
    const waitFrames=await collect([...warmRows,...rows]);
    const arm={id,waitFrames,target:[gl.drawingBufferWidth,gl.drawingBufferHeight],hud:[hud.width,hud.height],dpr:devicePixelRatio,n:rows.length,gpu:null,
      samples:rows.map(({q,...r})=>r)};
    for(const key of ['interval','callback','outside','prepare','submit','world',...(ext?['gpu']:[])])
      arm[key]=stats(rows.map(r=>r[key]));
    report.arms.push(arm);
    check(gl.getError()===gl.NO_ERROR && !hd.summary().losses && !hd.summary().releases,'context');
  }
  check(lab.total===total,'late upload');
  return report;
}

if(require.main===module){
  const {withFixture}=require('./s4-ordered-gpu.cjs');
  withFixture(instrument,p=>p.evaluate(replay,plan),{viewport:{width:1026,height:685},deviceScaleFactor:2})
    .then(report=>{
      const result=verdict(report);
      console.log(JSON.stringify({...report,...result}));
      if(!result.valid)process.exitCode=1;
    }).catch(e=>{console.error(e);process.exitCode=1});
}
module.exports={verdict};
