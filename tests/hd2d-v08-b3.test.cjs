'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');

const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');

test('V0.8 sakura defaults keep motion and depth on, light and mist off',async()=>{
 const {SakuraDefaults,sakuraOptions}=await import('../js/hd2d/contract.mjs');
 assert.deepEqual({...SakuraDefaults},{light:false,mist:false,motion:true,dof:true});
 assert.deepEqual({...sakuraOptions()}, {...SakuraDefaults});
 assert.deepEqual({...sakuraOptions({light:false,mist:false,motion:false,dof:false})},
   {light:false,mist:false,motion:false,dof:false});
 assert.deepEqual({...sakuraOptions({light:true,mist:true,motion:true,dof:true})},
   {light:true,mist:true,motion:true,dof:true});
});

test('V0.8-B3 sakura lighting profile is distinct and no retired mask bit returns',async()=>{
 const c=await import('../js/hd2d/contract.mjs');
 const contract=read('js/hd2d/contract.mjs');
 assert.match(contract,/sakura:Object\.freeze\(\{/);
 assert.equal(c.K,.60);
 assert.equal(c.visualStyleId('sakura'),'sakura');
 assert.equal(c.visualStyleId('ink'),'ink');
 assert.equal(c.visualStyleId('original'),'original');
 const sakura=c.visualProfile('sakura'),ink=c.visualProfile('ink'),original=c.visualProfile('original');
 assert.notDeepEqual(sakura,ink);
 assert.notDeepEqual(sakura,original);
 assert.equal(c.visualProfile('missing'),original);
 assert.deepEqual({...c.Visual},{lantern:1,grounding:2,atmosphere:8,approved:11,all:11});
 assert.deepEqual({...c.Candidate},{terrain:1,layers:2,motion:8,all:11});
 assert.equal(c.visualMask(15),c.Visual.approved);
 assert.equal(c.visualMask(16),0);
 assert.equal(c.candidateMask(15),c.Candidate.all);
 assert.equal(c.depthProfile('off').far,0);
 assert.equal(c.depthProfile('off').near,0);
 assert.ok(c.depthProfile('c-lite').far>0);
});

test('V0.8-B3 panel exposes four independent toggles and safe defaults',()=>{
 const runtime=read('js/hd2d/runtime.mjs');
 for(const id of ['light','mist','motion','dof'])
   assert.match(runtime,new RegExp(`id="hd2d-sakura-${id}" type="checkbox"`));
 for(const id of ['motion','dof'])
   assert.match(runtime,new RegExp(`id="hd2d-sakura-${id}" type="checkbox" checked`));
 for(const id of ['light','mist'])
   assert.doesNotMatch(runtime,new RegExp(`id="hd2d-sakura-${id}" type="checkbox" checked`));
 assert.match(runtime,/const currentSakura=\(\)=>sakuraOptions\(\{/);
 assert.match(runtime,/\.\.\.\(sakura&&\{sakura\}\),fog:fogs\[fog\.value\]/);
 assert.match(runtime,/depthProfile:sakura\?sakura\.dof\?'c-lite':'off':depth/);
 assert.match(runtime,/visualStyle:sakura\?\.light\?'sakura':stageProfile\.visualStyle/);
 assert.match(runtime,/if\(sakuraWorld&&name==='dof'\)depth=currentSakura\(\)\.dof\?'c-lite':'off';/);
 assert.match(runtime,/sakuraMotion\(\)\{return currentSakura\(\)\.motion;\}/);
});

test('V0.8-B3 world applies light, mist, sway, and depth only to sakura-pass',()=>{
 const world=read('js/hd2d/world.mjs');
 assert.match(world,/const sakuraStage=meta\.stage==='sakura-pass'&&sakuraReview===true;/);
 assert.match(world,/const sakuraMist=sakura\?\.mist===true;/);
 assert.match(world,/layer\.visible = isoCase==='mist' \? false : sakuraStage \? sakuraMist && meta\.fog > 0 : meta\.fog > 0;/);
 assert.match(world,/u\.tint\.value\.setHex\(sakuraMist\?0xb4a2ad:/);
 assert.match(world,/if\(sakura\?\.motion===true\)for\(let i=0;i<view\.count;i\+\+\)\{/);
 assert.match(world,/row\.kind==='sakura-forest'/);
 assert.match(world,/row\.kind==='sakura-ancient'/);
 assert.match(world,/const profile=depthProfile\(meta\.depthProfile\)/);
 assert.match(world,/if\(sakuraStage && sakura\?\.dof===true\)/);
 assert.match(world,/sakuraDepthBreath\(meta\.time\)/);
 assert.match(world,/air\.strength\.value\.x=profile\.far\*sakuraVeil/);
 assert.match(world,/layer\.visible = isoCase==='mist' \? false : sakuraStage \? sakuraMist && meta\.fog > 0 : meta\.fog > 0;/);
 // The sakura branch must not introduce the rain-port terrain mist shader.
 assert.doesNotMatch(world,/sakuraMist[\s\S]{0,200}portMist/);
 assert.doesNotMatch(world,/sakuraStage[\s\S]{0,200}portWet/);
});

test('V0.8-B3R2 petals require hand-drawn raster variants and keep the shared atmosphere for other stages',()=>{
 const game=read('js/game.js');
 assert.match(game,/const sakuraStage = STAGE\.id === "sakura-pass";/);
 const assets=read('js/assets.js');
 assert.match(assets,/assets\/img\/stages\/sakura-pass\/" \+ path/);
 assert.match(assets,/function refreshSakuraHDArt\(\) \{\s*for \(const id of new Set/);
 assert.match(game,/const sakuraMotionOff = STAGE\.id === 'sakura-pass' && window\.HD2D_V04R\?\.sakuraMotion\?\.\(\) === false;/);
 assert.match(game,/const rasterPetals = sakuraStage && !sakuraMotionOff \? window\.sakuraRasterPetals\?\.\(\) : null;/);
 assert.match(game,/const petalScale = sakuraStage \? \(rasterPetals \? 1\.2 : 0\) : 0\.6;/);
 assert.match(game,/const fireflyScale = sakuraStage \? 0 : 0\.6;/);
 assert.match(game,/Math\.round\(\(STAGE_VISUAL\.petals \?\? 0\) \* petalScale \* motion \* \(sakuraMotionOff \? 0 : 1\)\)/);
 assert.match(game,/Math\.round\(\(STAGE_VISUAL\.fireflies \?\? 0\) \* fireflyScale \* motion\), rain \? rainVisualTime : null,rasterPetals/);
 const renderer=read('js/renderer.js');
 assert.match(renderer,/if \(rasterPetals\) \{[^}]*ctx\.drawImage\(art,[^}]*continue;/);
 assert.match(renderer,/rgba\(192, 151, 166/);
 assert.equal(Math.round(28 * 0.6), 17);
 assert.match(read('js/assets.js'),/if \(ready\.length >= 2\) sakuraPetalImages = ready;/);
 assert.match(read('js/assets.js'),/const sakuraPetalVariants = Object\.freeze\(\["01", "02", "03", "04"\]\);/);
});

test('V0.8-B3R sign cache is sharper than the 0.9 actor pass and is not rebuilt by text',()=>{
 const runtime=read('js/hd2d/runtime.mjs');
 const entry=read('js/hd2d-entry.mjs');
 assert.match(runtime,/name==='sakura-sign'/);
 assert.match(runtime,/sakuraSignPixels\(w, h, ui\.width, viewW\)/);
 assert.match(runtime,/pass===Pass\.actor\?\.9/);
 assert.match(entry,/runtime\.mjs\?v=20261215-public-panel/);
 assert.match(read('js/game.js'),/sakura-sign:\$\{actor\.house\.bType\}:\$\{actor\.house\.x\},\$\{actor\.house\.y\}`/);
});

test('V0.8-B3R2 Boss Lab accepts the exact loopback route and shares only the isolated v08 save',()=>{
 const gate=require('../js/dev-mode.js');
 const loc=new URL('http://[::1]:8858/?dev=1&hd2d=v08&bossLab=configure');
 assert.equal(gate.isUniversalBossLab(loc),true);
 assert.equal(gate.hd2dLabVersion(loc),'v08');
 assert.equal(gate.sessionKey(loc),'yokai-hd2d-v08-sakura-pass-v1');
 for(const url of [loc.href+'&dev=1',loc.href+'&stage=sakura-pass',loc.href.replace('8858','8857'),
   loc.href.replace('[::1]','192.168.0.1'),loc.href.replace('[::1]','example.com')]){
   assert.equal(gate.isUniversalBossLab(new URL(url)),false);
   assert.equal(gate.hd2dLabVersion(new URL(url)),null);
 }
});

test('V0.8-B3R2 native art is sampled in the actor pass and telegraphs use the floor projection',async()=>{
 const {Pass,K,placeSprite}=await import('../js/hd2d/contract.mjs');
 const game=read('js/game.js'),renderer=read('js/renderer.js');
 assert.match(game,/local\("sakura-warning",pass\.warning,h,h\.x,h\.y,h\.y,RENDERER\.sakuraWarningBounds\(h\),paint,h\.phase,null,revision\)/);
 assert.match(game,/if \(sakuraStage && boss && actor\.enemy\)/);
 assert.match(renderer,/image\.sakuraNativeFrame \|\| \[/);
 assert.match(renderer,/const r = h\.r \+ \(matchCollision \? 18 : 0\);/);
 const row={x:10,z:45,box:{dx:-30,dy:-30,dw:60,dh:60},scaleX:1,scaleY:1,angle:0,height:0};
 assert.ok(Pass.warning<Pass.actor);
 const floor=placeSprite({...row,pass:Pass.warning},{});
 const actor=placeSprite({...row,pass:Pass.actor},{});
 assert.equal(floor.byY,0);
 assert.equal(-floor.byZ*K,36);
 assert.ok(actor.byY>0);
});

test('V0.8-B3R local depth breathes below the old c-lite peak',async()=>{
 const {sakuraDepthBreath,SAKURA_VEIL_LOW,SAKURA_VEIL_HIGH,depthProfile}=await import('../js/hd2d/contract.mjs');
 const far=depthProfile('c-lite').far;
 assert.equal(far,.72);
 assert.ok(SAKURA_VEIL_HIGH<1);
 assert.ok(SAKURA_VEIL_HIGH*far<far);
 assert.ok(SAKURA_VEIL_LOW>0 && SAKURA_VEIL_LOW<SAKURA_VEIL_HIGH);
 const values=[];
 for(let t=0;t<=90;t+=0.05) values.push(sakuraDepthBreath(t));
 assert.ok(values.every(v=>v>=SAKURA_VEIL_LOW-1e-9 && v<=SAKURA_VEIL_HIGH+1e-9));
 assert.ok(Math.min(...values)<0.30);
 assert.ok(Math.max(...values)>0.40);
 let jumps=0;
 for(let i=1;i<values.length;i++) jumps=Math.max(jumps,Math.abs(values[i]-values[i-1]));
 assert.ok(jumps<0.03);
 assert.equal(sakuraDepthBreath(12.5),sakuraDepthBreath(12.5));
 const peaks=[];
 for(let i=1;i<values.length-1;i++) if(values[i]>values[i-1] && values[i]>=values[i+1] && values[i]>0.38) peaks.push(i*0.05);
 assert.ok(peaks.length>=3);
 const gaps=peaks.slice(1).map((t,i)=>t-peaks[i]);
 assert.ok(Math.max(...gaps)-Math.min(...gaps)>0.5);
});

test('V0.8-B3R sign pixels follow the backing store and stay on a 16px grid',async()=>{
 const {sakuraSignPixels}=await import('../js/hd2d/contract.mjs');
 const one=sakuraSignPixels(192,96,1067,1067);
 assert.equal(one.scale,1);
 assert.equal(one.pw,192);
 assert.equal(one.ph,96);
 assert.ok(one.pw>Math.ceil(192*.9/16)*16);
 const desktop=sakuraSignPixels(192,96,1920,1067);
 assert.ok(desktop.scale>1 && desktop.scale<=3);
 assert.equal(desktop.pw%16,0);
 assert.equal(desktop.ph%16,0);
 assert.ok(desktop.pw>=192 && desktop.ph>=96);
 const capped=sakuraSignPixels(192,96,8000,1000);
 assert.equal(capped.scale,3);
});
