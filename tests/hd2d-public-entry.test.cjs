'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
test('public HD-2D default and exact opt-in never grant DEV authority or change save key',async()=>{
  const {shouldUseHD2D}=await import('../js/hd2d-entry.mjs');
  const gate=require('../js/dev-mode.js');
  for(const search of ['?renderer=canvas','?renderer=hd2d&dev=1','?renderer=hd2d&renderer=hd2d','?dev=1&hd2d=v04r','?renderer=HD2D','?renderer=canvas&utm_source=class','?dev=0','?hd2d=v04r']){
    const loc={hostname:'school.example',search,port:'443',pathname:'/yokai-delivery/'};
    assert.equal(shouldUseHD2D(loc,gate),false);assert.equal(gate.sessionKey(loc),'yokai-delivery-v1');
  }
  const loc={hostname:'school.example',search:'?renderer=hd2d',port:'443',pathname:'/yokai-delivery/'};
  assert.equal(shouldUseHD2D(loc,gate),true);assert.equal(gate.isDevMode(loc),false);assert.equal(gate.sessionKey(loc),'yokai-delivery-v1');
  assert.equal(shouldUseHD2D(loc,{isDevMode:()=>true}),false);
  for(const hostname of ['127.0.0.1','192.168.50.107','school.example']){
    for(const search of ['', '?renderer=hd2d','?renderer=canvas','?renderer=hd2d&dev=1','?renderer=hd2d&renderer=hd2d']){
      const l={hostname,search,port:'8856',pathname:'/'};
      assert.equal(gate.isPublicHD2D(l),search===''||search==='?renderer=hd2d');
      assert.equal(shouldUseHD2D(l,gate),gate.isPublicHD2D(l));
    }
  }
  for(const search of ['?v=64abcfa','?renderer=hd2d&utm_source=class','?fbclid=share','?utm_source=class&renderer=hd2d']){
    const l={hostname:'school.example',search,port:'443',pathname:'/yokai-delivery/'};
    assert.equal(shouldUseHD2D(l,gate),true);assert.equal(gate.sessionKey(l),'yokai-delivery-v1');
  }
  const html=fs.readFileSync('index.html','utf8');
  assert.match(html,/hd2d-boot-status/);assert.match(html,/HD2D_BOOT_STATUS/);
  const renderer=fs.readFileSync('js/renderer.js','utf8');
  assert.match(renderer,/isPublicHD2D\?\.\(window\.location\) === true/);
  assert.match(renderer,/getContext\("2d", \{ alpha: transparentHUD \}\)/);
});
test('static pinned Three build has isolated RNG and license, no lab imports',()=>{
  const pkg=require('../package.json'),lock=require('../package-lock.json');
  assert.equal(pkg.dependencies.three,'0.187.0');assert.equal(lock.packages['node_modules/three'].version,'0.187.0');
  assert.ok(lock.packages['node_modules/three'].integrity.startsWith('sha512-'));
  for(const file of ['three.module.js','three.core.js']){
    const body=fs.readFileSync('js/hd2d/vendor/'+file,'utf8');
    assert.match(body,/import \{ visualRandom \} from '\.\.\/random\.mjs'/);
    assert.match(body,/const Math=Object.create\(globalThis.Math\); Math.random=visualRandom/);
  }
  assert.match(fs.readFileSync('js/hd2d/vendor/LICENSE','utf8'),/MIT License/);
  for(const file of ['runtime.mjs','world.mjs','environment.mjs','batches.mjs']){
    const src=fs.readFileSync('js/hd2d/'+file,'utf8');
    assert.doesNotMatch(src,/\/hd2d-v04r\/|\/hd2d-dev\/|fixed-lab\.html|scratch\//);
  }
  const entry=fs.readFileSync('js/hd2d-entry.mjs','utf8');
  assert.match(entry,/if\(typeof window!==['"]undefined['"]&&shouldUseHD2D/);
  assert.match(entry,/import\('\.\/hd2d\/runtime\.mjs'\)/);
});
test('approved derived player atlases are registered in inventory and media cache',()=>{
  const inv=require('../docs/ASSET_INVENTORY.json');
  const sw=fs.readFileSync('service-worker.js','utf8');
  for(const kind of ['idle','run','attack']){
    const p='assets/img/player-actions/player__hd2d-'+kind+'.webp',data=fs.readFileSync(p);
    const hash=crypto.createHash('sha256').update(data).digest('hex'),row=inv.files.find(r=>r.path===p);
    assert.equal(row?.status,'canonical');assert.equal(row?.sha256,hash);
    assert.ok(sw.includes(JSON.stringify(p)+': '+JSON.stringify(hash.slice(0,24))));
  }
});
test('formal pillar halo cache has 17 bounded phases and retains native impact window',async()=>{
  const {pillarGlowSample}=await import('../js/hd2d/contract.mjs');
  const p={hits:1,broken:false,impactAt:1};assert.equal(pillarGlowSample(p,2),null);
  const bins=new Set();
  for(let i=0;i<600;i++){const t=3+i/60,s=pillarGlowSample(p,t);bins.add(s.bucket);
    assert.ok(Math.abs(Math.sin(t*4)-Math.sin(s.sampleTime*4))<=1/16+1e-9);
  }
  assert.equal(bins.size,17);
});
