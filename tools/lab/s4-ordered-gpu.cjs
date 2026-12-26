'use strict';
// node tools/lab/s4-ordered-gpu.cjs [--s3 | --pixels]
// --s3 records the reference submission mix only. --pixels stops at fidelity.
// No game entry imports this lab. A completed run is evidence only, never a promotion.
// GPU lab only. Playwright intercepts every request before networking.
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../..');
if (process.cwd() !== root || fs.realpathSync('scratch') !== path.join(root,'scratch')) throw Error('project scratch required');
process.env.TEMP = process.env.TMP = path.join(root,'scratch');
const { chromium } = require('playwright');
const stage3 = process.argv.includes('--s3');
const pixelsOnly = process.argv.includes('--pixels');
const port = stage3 ? 18974 : 18973;
const origin = 'http://127.0.0.1:'+port;
const patch = (s,a,b) => { if (!s.includes(a)) throw Error(a); return s.replace(a,()=>b); };
// Injected into the real world closure in memory. Keep original meshes on
// the shadow camera. A run cannot cross a different renderOrder owner.
function makeOrderedLab() {
  const capacity=12, pool=[], frustum=new T.Frustum(), clip=new T.Matrix4();
  const state={mode:'off',groups:0,items:0,slots:0};
  function create() {
    const geometry=new T.InstancedBufferGeometry();
    geometry.setIndex(plane.index);
    for(const name of ['position','normal','uv'])geometry.setAttribute(name,plane.attributes[name]);
    geometry.instanceCount=0;
    const mat=sceneryMaterial(new T.MeshLambertMaterial({map:empty,alphaTest:.12,side:T.DoubleSide,
      transparent:true,depthWrite:false}),air);
    mat.forceSinglePass=true;
    const mesh=new T.Mesh(geometry,mat);
    mesh.frustumCulled=false;
    mesh.receiveShadow=true;
    mesh.userData.ordered=true;
    scene.add(mesh);
    const maps=Array.from({length:SLOTS},()=>({value:empty}));
    const arrays={};
    for(const [name,dim] of Object.entries({bbWorld:16,bbView:16,bbNormal:9,bbColor:4,bbFade:4,bbAir:4,bbSlot:2}))
      arrays[name]={value:new Float32Array(capacity*dim)};
    const base=mat.onBeforeCompile;
    mat.customProgramCacheKey=()=> 'ordered-lambert-lab';
    mat.onBeforeCompile=shader=>{
      base(shader);
      Object.assign(shader.uniforms,arrays);
      maps.forEach((map,i)=>shader.uniforms['bbMap'+i]=map);
      const vary='flat varying vec4 bColor,bFade,bAir; flat varying vec2 bSlot;\n';
      shader.vertexShader=vary+`
        uniform mat4 bbWorld[${capacity}],bbView[${capacity}];
        uniform mat3 bbNormal[${capacity}];
        uniform vec4 bbColor[${capacity}],bbFade[${capacity}],bbAir[${capacity}];
        uniform vec2 bbSlot[${capacity}];
        `+shader.vertexShader.replace('#include <uv_vertex>',`
          #define modelMatrix bbWorld[gl_InstanceID]
          #define modelViewMatrix bbView[gl_InstanceID]
          #define normalMatrix bbNormal[gl_InstanceID]
          bColor=bbColor[gl_InstanceID]; bFade=bbFade[gl_InstanceID];
          bAir=bbAir[gl_InstanceID]; bSlot=bbSlot[gl_InstanceID];
          #include <uv_vertex>`);
      const decl=maps.map((_,i)=>'uniform sampler2D bbMap'+i+';').join('\n');
      const sample=maps.map((_,i)=>(i?'else ':'')+'if(bSlot.x<'+(i+.5)+') diffuseColor*=textureGrad(bbMap'+i+',vMapUv,dx,dy);').join('\n');
      shader.fragmentShader=vary+decl+'\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        #define depthHaze bAir.w
        #define drAnchor bAir.xyz
        #define localFade bFade
        #define localFadeAspect bSlot.y
        diffuseColor=bColor;
        vec2 dx=dFdx(vMapUv),dy=dFdy(vMapUv);
        ${sample}`);
    };
    return {mesh,arrays,maps};
  }
  const sources=[],run=[];
  function flush(){
    if(run.length>1){
      const i=state.groups++, {mesh,maps,arrays:a}=pool[i]??=create();
      mesh.renderOrder=run[0].renderOrder;
      mesh.visible=true;
      mesh.geometry.instanceCount=run.length;
      state.items+=run.length;
      state.slots=Math.max(state.slots,sources.length);
      maps.forEach((map,j)=>map.value=sources[j]||empty);
      if(state.mode==='reverse')run.reverse();
      for(let j=0;j<run.length;j++){
        const m=run[j],b=m.material,u=b.userData;
        m.layers.set(C1A_SHADOW_LAYER);
        m.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse,m.matrixWorld);
        m.normalMatrix.getNormalMatrix(m.modelViewMatrix);
        m.matrixWorld.toArray(a.bbWorld.value,16*j);
        m.modelViewMatrix.toArray(a.bbView.value,16*j);
        m.normalMatrix.toArray(a.bbNormal.value,9*j);
        b.color.toArray(a.bbColor.value,4*j);
        a.bbColor.value[4*j+3]=b.opacity;
        u.localFade.value.toArray(a.bbFade.value,4*j);
        u.drAnchor.value.toArray(a.bbAir.value,4*j);
        a.bbAir.value[4*j+3]=u.depthHaze.value;
        a.bbSlot.value[2*j]=sources.indexOf(b.map);
        a.bbSlot.value[2*j+1]=u.localFadeAspect.value;
      }
    }
    run.length=sources.length=0;
  }
  state.prepare=()=>{
    state.groups=state.items=state.slots=0;
    for(const p of pool)p.mesh.visible=false;
    if(state.mode==='off')return;
    if(state.mode==='light')sun.intensity*=.5;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const row of ordered){
      if(row.kind!=='scenery'||!isSolid(row)){flush();continue}
      const m=solids.get(row.key).mesh;
      if(state.mode==='shadow')m.castShadow=false;
      if(state.mode==='fade')m.material.opacity*=.36;
      m.updateMatrixWorld();
      if(!frustum.intersectsObject(m))continue;
      const map=m.material.map;
      if(run.length===capacity || (sources.length===SLOTS && !sources.includes(map)))flush();
      if(!sources.includes(map))sources.push(map);
      run.push(m);
    }
    flush();
  };
  return state;
}
function instrument(src) {
  src=patch(src,'let lastOracle =', 'const bb=('+makeOrderedLab.toString()+')(); let lastOracle =');
  src=patch(src,'const shadowWouldRefresh=', 'bb.prepare(); const shadowWouldRefresh=');
  src=patch(src,'const timed = extension', 'const timed = false && extension');
  src=patch(src,'return {...(bambooSub &&', 'window.lab.live={shadowRefresh,uploadBytes}; return {...(bambooSub &&');
  return patch(src, 'return {render,preload,dispose,', `
    window.lab = {live:{},bb,readCanvasPixels,diffPixels,gl,renderer,scene,camera,batches,solids,sun,ordered,
      get snap(){return lastOracle},get timer(){return {gpu,disjoint,enabled:!!extension}},
      freeze(t){oracleAmbientFreeze=t},
      draw(s){return render(s.view,s.physicalWidth,s.physicalHeight,s.renderCase,s.isoCase)}};
    return {render,preload,dispose,`);
}
// Share only the offline browser fixture. The caller supplies its own world
// instrumentation, so the world-only probe never loads the batching patch.
async function withFixture(worldPatch, test, pageOptions={}) {
  const browser = await chromium.launch({channel:'chromium',headless:true,
    args:['--enable-gpu','--use-angle=d3d11','--disable-software-rasterizer','--ignore-gpu-blocklist']});
  const errors=[];
  try {
    const p=await browser.newPage({hasTouch:true,viewport:{width:1280,height:800},...pageOptions,serviceWorkers:'block'});
    p.on('pageerror',e=>{ errors.push(e.message); console.error(e.message.slice(0,250)); });
    p.on('console',m=>{if(m.type()==='error' && /shader|WebGL/i.test(m.text())) {errors.push(m.text());console.error(m.text().slice(0,900))}});
    await p.route('**/*',async r=>{
      const u=new URL(r.request().url()), f=decodeURIComponent(u.pathname.slice(1))||'index.html';
      if(u.origin!==origin || r.request().method()!=='GET' || !path.resolve(f).startsWith(root+path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return r.abort();
      if(f==='js/game.js'){
        const body=patch(fs.readFileSync(f,'utf8'),'function frame(now) {',
          'function frame(now) { if(window.replaying){requestAnimationFrame(frame);return}');
        return r.fulfill({body,contentType:'text/javascript'});
      }
      if(f==='js/dev-mode.js'||f==='js/hd2d/world.mjs'){
        const s=fs.readFileSync(f,'utf8');
        const body=f==='js/dev-mode.js'?s.replaceAll(stage3?'8858':'8857',String(port)):worldPatch(s);
        return r.fulfill({body,contentType:'text/javascript'});
      }
      return r.fulfill({path:f});
    });
    await p.addInitScript(()=>{let x=543; Math.random=()=>((x=(Math.imul(x,1664525)+1013904223)>>>0)/4294967296)});
    await p.goto(origin+'/?dev=1&hd2d='+(stage3?'v08&sakuraLan=1':'s4br')+'&perf=1',{waitUntil:'domcontentloaded'});
    await p.waitForFunction(()=>window.HD2D_V04R&&window.YOKAI_PERF,null,{timeout:15000});
    for(const name of ['開發選關','直接進關'])await p.getByRole('button',{name,exact:true}).click({timeout:10000});
    await p.waitForFunction(()=>YOKAI_PERF.report()?.state?.gameState==='play');
    await p.evaluate(s3=>{
      if(!s3)YOKAI_PERF.restartOverrun();
      YOKAI_PERF.configure({stressLoad:'overrun',skillSet:'preset',deliveryReading:true,gems:512,rank:5,hold:true});
    },stage3);
    await p.waitForFunction(()=>window.lab?.snap && YOKAI_PERF.report().state.perfStress?.tagged===81);
    await p.waitForTimeout(750);
    const result=await test(p,errors);
    if(errors.length)throw Error(errors[0]);
    return result;
  } finally {await browser.close()}
}
module.exports={withFixture,patch};
if(require.main===module)withFixture(instrument,async(p,errors)=>{
    console.log(JSON.stringify(await p.evaluate(()=>{
      const {gl,renderer,batches,ordered,snap,draw,timer}=lab, s=YOKAI_PERF.report().state;
      const gpu=gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
      if(!/NVIDIA|AMD|Radeon|Intel/i.test(gpu)||/SwiftShader|software|WARP|llvmpipe/i.test(gpu)||gl.getContextAttributes().antialias) throw Error(gpu);
      if(s.enemies!==81||s.perfStress.tagged!==81||s.boss.length!==1||s.fixtureGems!==512||
          gl.getParameter(gl.SAMPLES)!==0)throw Error('invalid baseline load or MSAA');
      const direct=renderer.renderBufferDirect, calls={}, runs=[], kinds={};
      renderer.renderBufferDirect=function(c,scene,g,m,o,...rest){
        const k=c!==lab.camera?'shadow':o.userData.solidEntry?.lastKind||(batches.some(b=>b.mesh===o)?'sprite':'other');
        calls[k]=(calls[k]||0)+1;
        return direct.call(this,c,scene,g,m,o,...rest);
      };
      renderer.shadowMap.needsUpdate=true;
      const r=draw(snap);
      renderer.renderBufferDirect=direct;
      let n=0;
      for(const row of ordered){
        kinds[row.kind]=(kinds[row.kind]||0)+1;
        if(row.kind==='scenery')n++; else if(n){runs.push(n);n=0}
      }
      if(n)runs.push(n);
      return {gpu,timer:timer.enabled,load:[s.enemies,s.perfStress.tagged,s.boss.length,s.fixtureGems],size:[gl.drawingBufferWidth,gl.drawingBufferHeight],calls,runs,kinds,
        batches:r.batches,breaks:r.onscreenBatchBreaks+r.offscreenBatchBreaks,texture:[r.textureBytes,r.textureBudget],camera:snap.view.meta.camera};
    })));
    if(stage3){if(errors.length)throw Error(errors[0]);return}
    const seenTicks=new Set();
    const controls={reverse:0,light:0,shadow:0,fade:0,time:0};
    await p.evaluate(()=>YOKAI_PERF.configure({...YOKAI_PERF.report().config,hold:false}));
    for(let i=0;i<6;i++){
      await p.waitForTimeout(285);
      const evidence=await p.evaluate(i=>{
        const {bb,readCanvasPixels:read,diffPixels,gl,renderer,draw,snap,freeze}=lab;
        const s=YOKAI_PERF.pollLongRun().state, meta=snap.view.meta;
        if(s.enemies!==81||s.perfStress.tagged!==81||s.bossCount!==1||s.fixtureGems!==512)throw Error(JSON.stringify(s));
        const t=meta.ambientTime;
        freeze(t);
        const paint=(mode,refresh=true)=>{
          bb.mode=mode;
          if(refresh)renderer.shadowMap.needsUpdate=true;
          const r=draw(snap);
          if(gl.getError()||!r.shadowMap||r.textureBytes>100663296||r.textureBudget!==100663296)throw Error('GL or budget');
          return read();
        };
        const ref=paint('off');
        const compare=(mode,refresh)=>diffPixels(ref,paint(mode,refresh));
        const aa=compare('off',false), ab=compare('on'), hit=compare('on',false);
        const result={tick:snap.view.tick,elapsed:s.elapsed,cam:[meta.camera.x,meta.camera.z],t,
          alphas:[...new Set(lab.ordered.filter(r=>r.kind==='scenery').map(r=>r.alpha))],groups:bb.groups,items:bb.items,slots:bb.slots,diff:[aa.diffPx,ab.diffPx,hit.diffPx],max:ab.maxDelta};
        if(aa.diffPx||ab.diffPx||hit.diffPx||!bb.groups)throw Error(JSON.stringify({...result,hits:ab.hits.slice(0,2)}));
        if(i===0 || i===5){
          result.controls={};
          for(const m of ['reverse','light','shadow','fade'])result.controls[m]=compare(m).diffPx;
          freeze(t+.8);
          result.controls.time=compare('on').diffPx;
          freeze(t);
        }
        if(compare('off').diffPx)throw Error('restore');
        freeze(null);
        return result;
      },i);
      console.log(JSON.stringify(evidence));
      seenTicks.add(evidence.tick);
      for(const k in evidence.controls)controls[k]+=evidence.controls[k];
    }
    if(Object.values(controls).some(x=>!x))throw Error('insensitive control '+JSON.stringify(controls));
    if(seenTicks.size!==6 || errors.length)throw Error(errors[0]||'repeated fidelity frame');
    if(pixelsOnly)return;
    // GPU queries surround the whole world replay. The normal periodic query
    // is disabled in instrument() to avoid nesting. No pixel reads in timing.
    const report=await p.evaluate(async()=>{
      const {gl,renderer,batches,bb,draw,freeze}=lab;
      const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
      if(!ext)throw Error('EXT_disjoint_timer_query_webgl2 required');
      const next=()=>new Promise(resolve=>requestAnimationFrame(resolve));
      const rows=[[],[],[]], categories=[], route=YOKAI_PERF.pollLongRun().state.perfStress.route;
      let lastTick=-1, refreshes=0, liveBytes=0, peak=0;
      const poses=[];
      // One replay per display callback, rotating all six positions.
      // The live frame is suspended only while its exact presentation is replayed.
      const orders=[[0,1,2],[1,2,0],[2,0,1],[2,1,0],[1,0,2],[0,2,1]];
      for(let i=-12;i<120;i++){
        await next();
        const {snap}=lab, meta=snap.view.meta;
        const s=YOKAI_PERF.pollLongRun().state;
        if(s.enemies!==81||s.perfStress.tagged!==81||s.bossCount!==1||s.fixtureGems!==512||
          JSON.stringify(s.perfStress.route)!==JSON.stringify(route))throw Error('load/route changed');
        if(lastTick===snap.view.tick)throw Error('duplicate frame');
        lastTick=snap.view.tick;
        freeze(meta.ambientTime);
        const refresh=lab.live.shadowRefresh;
        if(i>=0){
          liveBytes+=lab.live.uploadBytes;
          if(refresh)refreshes++;
          if(i%30===0)poses.push([lastTick,meta.camera.x,meta.camera.z]);
        }
        window.replaying=true;
        let stamp=await next();
        for(const j of orders[(i+12)%6]){
          const mode=j===1?'on':'off';
          bb.mode=mode;
          if(refresh)renderer.shadowMap.needsUpdate=true;
          const q=gl.createQuery();
          gl.beginQuery(ext.TIME_ELAPSED_EXT,q);
          const t=performance.now(), r=draw(snap), elapsed=performance.now()-t;
          gl.endQuery(ext.TIME_ELAPSED_EXT);
          gl.flush();
          const end=await next(), interval=end-stamp;
          stamp=end;
          if(i<0){gl.deleteQuery(q);continue}
          peak=Math.max(peak,r.textureBytes);
          if(!r.shadowMap||r.textureBytes>100663296||r.textureBudget!==100663296)throw Error('budget');
          rows[j].push({q,interval,prepare:r.prepareMs,submit:r.submitMs,world:elapsed,calls:r.calls,batches:r.batches,
            groups:bb.groups,items:bb.items,textureB:r.uploadBytes,bufferB:r.bufferBytes,reuploads:r.reuploads,evictions:r.textureEvictions});
        }
        if(i===0){
          const direct=renderer.renderBufferDirect;
          for(const mode of ['off','on']){
            const calls={};
            renderer.renderBufferDirect=function(c,scene,g,m,o,...rest){
              const k=c!==lab.camera?'shadow':o.userData.ordered?'ordered':o.userData.solidEntry?.lastKind||(batches.some(b=>b.mesh===o)?'sprite':'other');
              calls[k]=(calls[k]||0)+1;
              return direct.call(this,c,scene,g,m,o,...rest);
            };
            bb.mode=mode;
            renderer.shadowMap.needsUpdate=true;
            draw(snap);
            categories.push(calls);
          }
          renderer.renderBufferDirect=direct;
          bb.mode='off';
        }
        window.replaying=false;
        freeze(null);
      }
      const tail=rows[2].at(-1).q;
      for(let i=0;i<60&&!gl.getQueryParameter(tail,gl.QUERY_RESULT_AVAILABLE);i++)await next();
      if(gl.getParameter(ext.GPU_DISJOINT_EXT)||!gl.getQueryParameter(tail,gl.QUERY_RESULT_AVAILABLE)||gl.getError())throw Error('GPU timing unavailable');
      for(const row of rows.flat()){
        row.gpu=gl.getQueryParameter(row.q,gl.QUERY_RESULT)/1e6;
        gl.deleteQuery(row.q);
        delete row.q;
      }
      const mean=a=>a.reduce((s,x)=>s+x,0)/a.length, round=v=>+v.toFixed(4);
      const summary=rows.map(arm=>Object.fromEntries(Object.keys(arm[0]).map(k=>{
        const a=arm.map(r=>r[k]).sort((a,b)=>a-b);
        return [k,[mean(a),a[60],a[113]].map(round)];
      })));
      return {route,poses,refreshes,liveBytes,peak,categories,summary};
    });
    const [a,b,c]=report.summary;
    const drift=Object.fromEntries(['interval','world','gpu'].map(k=>[k,c[k][0]/a[k][0]-1]));
    console.log(JSON.stringify({...report,arms:['A','B','A2'],columns:['mean','p50','p95'],drift}));
    if(Object.values(drift).some(x=>!Number.isFinite(x)||Math.abs(x)>.05))throw Error('invalid baseline drift');
    if(a.calls[0]!==c.calls[0] || b.calls[0]>=a.calls[0] ||
      report.summary.some(r=>r.batches[0]!==a.batches[0]||r.reuploads[0]||r.evictions[0]) ||
      report.categories[0].shadow!==report.categories[1].shadow)throw Error('submission or resource mismatch');
    if(errors.length)throw Error(errors[0]);
}).catch(e=>{console.error(e);process.exitCode=1});
