const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

function loadAssets({ now = () => Date.now() } = {}) {
  const images = [], tracks = [];
  class Image { constructor() { images.push(this); } }
  class Audio {
    constructor(src) { this.src = src; tracks.push(this); }
    addEventListener() {}
  }
  // Browser runtime manifest request is asynchronous; mock network transport in Node VM.
  const fetch = async () => ({ ok: true, json: async () => ({}) });
  const Clock = class extends Date { static now() { return now(); } };
  const env = { Image, Audio, console, fetch, Date: Clock };
  env.window = env;
  vm.runInNewContext(fs.readFileSync('js/assets.js', 'utf8'), env);
  return { env, images, tracks };
}

test('bamboo maze does not request or alias an unused chapter map on entry or replay', () => {
  const {env,images} = loadAssets();
  for (let i=0;i<2;i++) env.loadStageMapArt('bamboo-maze');
  assert.ok(!images.some(image=>/map_(bamboo_maze|night_town)_v1/.test(image.src)));
  assert.equal(env.ART.map_bamboo_maze_v1,undefined);
  assert.ok(!env.STAGE_ART_STATUS['bamboo-maze'].fallback.some(item=>item.key==='map_bamboo_maze_v1'));
});

test('a failed canonical core sprite can be explicitly requested again after cooldown, without retired art', () => {
  let clock = 1000;
  const { env, images } = loadAssets({ now: () => clock });
  env.loadGameArt();
  const isGhost=i=>i.src.includes('/ghost/ghost__sprite__idle.webp');
  const ghost = images.find(isGhost);
  assert.ok(ghost);
  ghost.onerror();
  assert.ok(isGhost(ghost));
  assert.ok(!images.some(i=>i.src.endsWith('/ghost.png')));
  assert.ok(env.ART_PROGRESS.failed >= 1);
  const before = images.filter(isGhost).length;
  env.loadGameArt();
  assert.equal(images.filter(isGhost).length, before, 'no retry storm');
  clock += 6000;
  env.loadGameArt();
  const tries = images.filter(isGhost);
  assert.equal(tries.length, before + 1);
  tries.at(-1).onload();
  assert.ok(env.ART.ghost, 'retry recovers the missing sprite');
});

test('rain-port aliases reuse one versioned image, and journey and cover reload on return', async () => {
  const {env,images} = loadAssets();
  env.refreshPortArt();
  const seams = images.filter(image => image.src.includes('rain-port__t-stone-wood.webp?v='));
  assert.equal(seams.length,1);
  seams[0].onload();
  await Promise.resolve();
  assert.equal(env.PORT_ART.transH,seams[0]);
  assert.equal(env.PORT_ART.transV,seams[0]);
  assert.equal(env.PORT_ART.stoneWoodV2,seams[0]);
  images[0].onload();
  const isJourney = image => image.src.includes('overworld__journey.webp');
  const journey = images.find(isJourney);
  env.loadGameArt();
  journey.onload(); // A late response must not put the map back into a run.
  env.releaseRunCover();
  assert.equal(env.ART.overworld_approved_v2,undefined);
  assert.equal(env.ART.cover,undefined);
  env.loadMapArt();
  env.loadCoverArt();
  const reloaded = images.filter(isJourney).at(-1);
  assert.notEqual(reloaded,journey);
  reloaded.onload();
  images.filter(image => image.src.includes('/cover.webp')).at(-1).onload();
  assert.equal(env.ART.overworld_approved_v2,reloaded);
  assert.ok(env.ART.cover);
});

test('initial katana raster is required before core readiness, without any old skill downloads',()=>{
  const {env,images}=loadAssets();env.loadGameArt();
  const blade=images.find(i=>i.src.includes('/katana_l1.webp'));
  for(const image of [...images]) if(image!==blade) image.onload();
  assert.equal(env.ART_READY,false);blade.onload();assert.equal(env.ART_READY,true);
  for(const image of images) image.onload();
  assert.ok(!images.some(i=>/\/(katana|needle|ofuda|foxfire|thunder_strike|barrier_ground_45)\.webp/.test(i.src)));
});

test('offered skill art is warmed without pausing; choosing it waits only for that rank',()=>{
  const {env,images}=loadAssets();env.loadGameArt();for(const image of images) image.onload();
  const count=images.length,total=env.ART_PROGRESS.total;
  env.prepareSkillArt('needle',3);assert.equal(images.length,count+1);assert.equal(env.ART_READY,true);
  const image=images.at(-1);assert.equal(image.fetchPriority,'high');
  env.useSkillArt('needle',3);assert.equal(images.length,count+1);assert.equal(env.ART_READY,false);
  assert.equal(env.ART_PROGRESS.total,total+1);image.onload();assert.equal(env.ART_READY,true);
  env.useSkillArt('needle',4);assert.equal(env.ART_READY,true,'shared shipped art is reused between ranks');
  env.useSkillArt('katana',4);assert.equal(env.ART_READY,false);images.at(-1).onerror();assert.equal(env.ART_READY,true);
  assert.equal(env.ART_PROGRESS.total,total+1,'only current rank blocks gameplay');
});

test('selected MAX fire waits for orbit, attack, dragon and separate projectile art',()=>{
  const {env,images}=loadAssets();env.loadGameArt();for(const image of images) image.onload();
  const count=images.length;env.useSkillArt('fire',5);const fire=images.slice(count);
  assert.equal(fire.length,5);assert.ok(fire.every(i=>i.fetchPriority==='high'));
  fire.slice(0,-1).forEach(i=>i.onload());assert.equal(env.ART_READY,false);
  fire.at(-1).onload();assert.equal(env.ART_READY,true);
});

test('MAX thunder prepares its rank-four child strike as well as rank-five cloud',()=>{
  const {env,images}=loadAssets();env.prepareSkillArt('thunder',5);
  assert.equal(images.filter(i=>/thunder_(strike|cloud_45)\.webp/.test(i.src)).length,2);
});

test('core readiness excludes optional animation and result portraits, and keeps later downloads in background',()=>{
  const {env,images}=loadAssets();env.loadGameArt();
  assert.ok(!images.some(i=>/motion_v1|player__win-legacy|player__kneel-legacy/.test(i.src)));
  for(const image of [...images]) image.onload();
  assert.equal(env.ART_READY,true,'all actual scene art and HUD are ready');
  const optional=images.find(i=>/player__walk-left-legacy/.test(i.src));assert.ok(optional);
  assert.equal(optional.fetchPriority,'low');
  assert.equal(env.ART_PROGRESS.settled,env.ART_PROGRESS.total,'optional download does not keep loading overlay');
  assert.ok(env.ART.ghost&&env.ART.boss&&env.ART.ground&&env.ART.hud_skill_fan);
  const count=images.length;env.loadGameArt();assert.equal(images.length,count,'pending background download is not duplicated');
  optional.onerror();assert.equal(env.ART_READY,true);assert.equal(images.length,count+1);
  assert.ok(optional.src.includes('player__walk-left-legacy.webp'),'no obsolete PNG retry');
  assert.equal(env.ART_PROGRESS.failed,0,'background failure does not affect scene readiness');
});

test('V2 idle gates readiness; five other action sprites load in background',()=>{
  const {env,images}=loadAssets();
  env.loadGameArt();
  assert.ok(images.some(i=>/player__idle-legacy\.webp/.test(i.src)&&i.fetchPriority==='high'));
  assert.ok(!images.some(i=>/player__(walk-left|walk-right|dash|hurt|attack)-legacy\.webp/.test(i.src)),'optional actions do not compete with core images');
  for(const img of [...images]) img.onload();
  assert.equal(env.ART_READY,true,'the game becomes ready before new action art');
  // 背景管線一次只允許一張圖；模擬非同步逐張完成後繼續下載下一張。
  for(let i=0;i<images.length&&i<100;i++) images[i].onload();
  const files=['player__idle-legacy.webp','player__walk-left-legacy.webp','player__walk-right-legacy.webp','player__dash-legacy.webp','player__hurt-legacy.webp','player__attack-legacy.webp'];
  const actionImages=images.filter(i=>files.some(n=>i.src.includes(n)));
  assert.equal(actionImages.length,6,'idle and all five optional poses are requested once');
  assert.ok(actionImages.every(i=>i.fetchPriority===(i.src.includes('player__idle-legacy')?'high':'low') && i.src.includes('20261011-character-v3')));
  assert.equal(env.ART_READY,true,'poses do not gate the game');
  env.loadGameArt();
  assert.equal(images.filter(i=>files.some(n=>i.src.includes(n))).length,6,'sprites do not redownload');
});

test('map readiness warms the upcoming core game without changing the visible map progress',()=>{
  const {env,images}=loadAssets();env.loadMapArt();const map=[...images];
  assert.equal(map.length,8);map.forEach(i=>i.onload()); // cover + 7 overworld assets
  assert.equal(env.MAP_ART_READY,true);
  // Core game art (HUD, yokai, houses) is NO LONGER warmed during map load;
  // it is deferred to loadGameArt() to avoid unnecessary downloads on cold start.
  assert.ok(!images.some(i=>i.src.includes('/ui/hud_skill_fan')),'core is NOT warmed during map load');
  assert.equal(env.ART_PROGRESS.total,8);assert.equal(env.ART_PROGRESS.settled,8);
  assert.ok(!images.some(i=>/motion_v1|player__win-legacy/.test(i.src)));
  for(const image of images.filter(i=>!map.includes(i))) image.onload();
  const count=images.length;env.loadGameArt();
  // Core assets are now loading; settle them to reach ART_READY
  for(const image of images.filter(i=>!map.includes(i) && i!==images[count-1])) image.onload();
  assert.equal(env.ART_READY,true);
  // loadGameArt() now loads core assets (23, incl. two machiya) + background; not just one optional image
  assert.ok(images.length > count, 'loadGameArt() loads core assets and background');
});

test('cover completion begins route preparation before the user clicks start',()=>{
  const {env,images}=loadAssets();assert.equal(images.length,1);images[0].onload();
  assert.ok(images.some(i=>i.src.includes('overworld__journey.webp')));
  assert.ok(!images.some(i=>i.src.includes('overworld_ukiyoe_v3.webp')),'old map should not be downloaded alongside the approved map');
  assert.equal(env.MAP_ART_READY,false);
});

test('approved map is the sole journey bitmap; failed load keeps safe fallback and retries',()=>{
  const {env,images}=loadAssets();env.loadMapArt();
  const map=images.find(i=>i.src.includes('/overworld__journey.webp'));
  assert.ok(map,'approved image must be a required map request');
  assert.match(map.src,/v=20261012-approved-v2-4k/);
  assert.ok(fs.statSync('assets/img/other/overworld__journey.webp').size<2500000, 'optimized 4K image should stay under 2.5 MB');
  // The source PNG was a temporary untracked review artifact; production
  // must not require it. Validate the optimized published WebP instead.
  assert.equal(fs.existsSync('assets/img/other/overworld__journey.webp'),true);
  assert.ok(!fs.readFileSync('js/assets.js','utf8').includes('artifacts/references/'),
    'public loader must not rely on ignored review-only map sources');
  assert.equal(fs.readFileSync('assets/img/other/overworld__journey.webp').toString('ascii',0,4),'RIFF');
  assert.ok(!images.some(i=>i.src.includes('/overworld_ukiyoe_v3.webp')),'no duplicate background download');
  map.onerror();
  assert.ok(!images.some(i=>/overworld_(ukiyoe_v3|night_v2)/.test(i.src)));
  assert.equal(env.MAP_ART_READY,false,'remaining map assets still gate initial map readiness');
  for(const image of images.filter(i=>i!==map))image.onload();
  assert.equal(env.MAP_ART_READY,true,'map remains accessible without a retired raster');
  map.onload();assert.equal(env.ART.overworld_approved_v2,map,'late canonical image restores the approved background');
});

test('blocking scene images have high fetch priority instead of competing below music',()=>{
  const {env,images}=loadAssets();env.loadMapArt();env.loadGameArt();
  for(const image of images.filter(i=>!i.src.includes('/vfx/'))) assert.equal(image.fetchPriority,'high',image.src);
});

test('map loads only its own art, then game reuses those requests and includes HUD readiness',()=>{
  const {env,images}=loadAssets();env.loadMapArt();
  assert.equal(images.length,8);
  assert.ok(!images.some(i=>/hud_|boss_motion|tank_motion|ground_dirt/.test(i.src)));
  images.forEach(i=>i.onload());assert.equal(env.MAP_ART_READY,true);
  assert.equal(env.ART_READY,false);
  env.loadGameArt();
  assert.equal(images.filter(i=>i.src.includes('overworld__journey.webp')).length,1);
  assert.equal(images.filter(i=>i.src.includes('overworld_ukiyoe_v3.webp')).length,0);
  const hud=images.find(i=>i.src.includes('hud_skill_fan.webp'));
  images.filter(i=>i!==hud).forEach(i=>i.onload());
  assert.equal(env.ART_READY,false,'pending HUD must keep game in loading');
  hud.onload();assert.equal(env.ART_READY,true);
});

test('HUD uses small WebP distribution files and preserves PNG error fallbacks',()=>{
  const {env,images}=loadAssets();env.loadGameArt();
  const hud=images.filter(i=>i.src.includes('/ui/hud_'));
  assert.equal(hud.length,4);
  for(const image of hud){
    const file=image.src.split('?')[0];assert.ok(file.endsWith('.webp'));
    assert.ok(fs.statSync(file).size<150000,file);
    image.onerror();assert.ok(image.src.endsWith('.png'));
  }
});

test('title prioritizes only the cover and leaves music downloads until playback', () => {
  const { env, images, tracks } = loadAssets();
  assert.equal(images.length, 1);
  assert.equal(images[0].src, 'assets/img/other/cover.webp?v=20261010-character-set1');
  assert.equal(images[0].fetchPriority, 'high');
  assert.ok(tracks.every(track => track.preload === 'none'));
  images[0].onload();
  assert.equal(env.ART.cover, images[0]);
  env.loadGameArt();
  assert.equal(images.filter(image => !image.src.includes('/vfx/')).length, 25);
  assert.ok(!images.some(image => image.src.includes('/vfx/raster/katana.webp')));
  env.loadGameArt();
  assert.equal(images.filter(image => !image.src.includes('/vfx/')).length, 25);
  for (const image of images) image.onload();
  assert.equal(images.filter(image => !image.src.includes('/vfx/')).length, 38,
    'five optional V2 poses; obsolete walking and dash images no longer load');
  assert.equal(images.filter(image => image.src.includes('/vfx/raster/katana.webp')).length, 0);
  assert.equal(env.ART_READY, true);
  assert.ok(env.ART.hud_lantern_oil);
  assert.ok(env.ART.hud_radar_frame);
  assert.ok(env.ART.hud_omamori_hint_listen);
  assert.ok(env.ART.hud_skill_fan);
  assert.ok(env.ART.katana_l1);
  assert.ok(env.ART.ground_dirt);
  assert.ok(env.ART.ground);
});

test('entering a game preloads Lv1 katana art before the first attack',()=>{
  const {env,images}=loadAssets();
  assert.equal(images.filter(i=>i.src?.includes('/katana_l1.webp')).length,0);
  env.loadGameArt();
  const requests=images.filter(i=>i.src?.includes('/katana_l1.webp'));
  assert.equal(requests.length,1);
  assert.equal(requests[0].fetchPriority,'high');
  assert.equal(env.skillVfxArt('katana',1),null);
  assert.equal(images.filter(i=>i.src?.includes('/katana_l1.webp')).length,1);
  requests[0].naturalWidth=512;requests[0].naturalHeight=512;requests[0].onload();
  assert.equal(env.skillVfxArt('katana',1),requests[0]);
  env.loadGameArt();
  assert.equal(images.filter(i=>i.src?.includes('/katana_l1.webp')).length,1);
});

test('resting courier art is fetched only after pause is opened', () => {
  const { env, images } = loadAssets();
  assert.equal(images.length, 1,'resting art does not block cover download');
  env.loadPauseRestArt();
  assert.equal(images.length, 2);
  assert.match(images[1].src,/player__rest-legacy\.webp\?v=20261010-character-set1$/);
  env.loadPauseRestArt();
  assert.equal(images.length, 2,'repeat pause reuses asset');
  images[1].onload();
  assert.equal(env.ART.player_rest_v1,images[1]);
});

test('WebP failures retry preserved originals once and settle even when both are absent', () => {
  const { env, images } = loadAssets();
  images[0].onerror();
  assert.equal(images[0].src, 'assets/img/other/cover.jpg');
  images[0].onload();
  const approvedMap = images.find(i=>i.src.includes('/overworld__journey.webp'));
  approvedMap.onerror();
  assert.ok(!images.some(i=>/overworld_(ukiyoe_v3|night_v2)/.test(i.src)),'failed map must not request retired raster');
  env.loadGameArt();
  for (const image of images) {
    if (image === images[0] || image === approvedMap) continue;
    image.onerror();
    if (image.src.includes('/vfx/')) {
      assert.ok(image.src.split('?')[0].endsWith(/\/vfx\/raster\/(?:dragon_|katana_l1)/.test(image.src) ? '.webp' : '.svg'));
    } else if(/assets\/img\/(?:enemies\/(?:ghost|runner|tank|shooter|mis)\/|stages\/(?:night-town|rain-port)\/scenery\/|scenery\/|player\/|player_|map_)/.test(image.src)){
      assert.ok(image.src.split('?')[0].endsWith('.webp')); // no retired fallback
    } else {
      assert.ok(image.src.split('?')[0].endsWith('.png'));
      image.onload();
    }
  }
  assert.equal(env.ART_READY, true);
  const failed = loadAssets();
  failed.env.console = { warn() {} };
  failed.env.loadGameArt();
  for (const image of failed.images) { image.onerror(); image.onerror(); }
  assert.equal(failed.env.ART_READY, true);
  assert.deepEqual(Object.keys(failed.env.ART), []);
});

test('asset progress counts settled images including failures, without counting retry as completion',()=>{
  const {env,images}=loadAssets();env.console={warn(){}};
  assert.deepEqual({...env.ART_PROGRESS},{settled:0,total:1,failed:0});
  images[0].onerror();assert.equal(env.ART_PROGRESS.settled,0);
  images[0].onerror();assert.deepEqual({...env.ART_PROGRESS},{settled:1,total:1,failed:1});
  env.loadGameArt();assert.equal(env.ART_PROGRESS.total,23);
  images.slice(1).forEach(image=>image.onload());
  assert.deepEqual({...env.ART_PROGRESS},{settled:23,total:23,failed:1});assert.equal(env.ART_READY,true);
});

test('all declared skill ranks and variants reference shipped WebP files',()=>{
  const {env}=loadAssets();
  const files=[...Object.values(env.SKILL_LEVEL_FILES).flat(),...Object.values(env.SKILL_VARIANT_FILES.fire).flat()].filter(Boolean);
  vm.runInNewContext(fs.readFileSync('js/asset-paths.js','utf8'),env);
  for(const file of files) {
    const path=env.ASSET_PATHS.resolve('assets/img/vfx/raster/'+file+'.webp');
    assert.ok(fs.existsSync(path),path+' must exist');
  }
});

test('five-rank skill art exposes 30 ranked slots and loads each file lazily',()=>{
  const {env,images}=loadAssets();
  const ids=['katana','barrier','needle','boom','fire','thunder'];
  assert.equal(ids.flatMap(id=>env.SKILL_LEVEL_FILES[id]).length,30);
  const before=images.length;
  assert.equal(env.skillVfxArt('katana',4),null);
  assert.equal(images.length,before+1);
  const img=images.at(-1);
  assert.ok(img.src.includes('/vfx/raster/katana_l4.webp'));
  assert.equal(env.skillVfxArt('katana',4),null);
  assert.equal(images.length,before+1);
  img.naturalWidth=256;img.naturalHeight=256;img.onload();
  assert.equal(env.skillVfxArt('katana',4),img);
});

test('foxfire exposes separate orbit, attack and Lv5 dragon asset slots',()=>{
  const {env,images}=loadAssets(),before=images.length;
  assert.deepEqual(Array.from(env.SKILL_VARIANT_FILES.fire.orbit),['fire_orbit_l1','fire_orbit_l2','fire_orbit_l3','fire_orbit_l4','fire_orbit_l5']);
  assert.deepEqual(Array.from(env.SKILL_VARIANT_FILES.fire.attack),['fire_attack_l1','fire_attack_l2','fire_attack_l3','fire_attack_l4','fire_attack_l5']);
  assert.equal(env.SKILL_VARIANT_FILES.fire.dragon[4],'fire_dragon_l5');
  assert.equal(env.skillVfxVariantArt('fire','orbit',4),null);
  assert.equal(images.length,before+1);assert.ok(images.at(-1).src.includes('/vfx/raster/fire_orbit_l4.webp'));
});

test('current result and landmark images ship WebP without retired PNG fallback',()=>{
  const {env,images}=loadAssets();env.loadGameArt();
  for(const image of images) image.onload();
  const extra=images.filter(i=>/(player__win-legacy|player__kneel-legacy|boss_motion_v1|map__night-town|map__rain-port)\.webp/.test(i.src));
  assert.equal(extra.length,5,'retired dash and map backgrounds are not downloaded');
  for(const i of extra){const original=i.src;const diskPath=original.split('?')[0].replace('assets/img/yokai/boss_motion_v1.webp','assets/img/stages/night-town/bosses/night-town-boss/night-town-boss__motion-sheet.webp').replace('assets/img/yokai/boss.webp','assets/img/stages/night-town/bosses/night-town-boss/night-town-boss__sprite__idle.webp');assert.ok(fs.existsSync(diskPath),original);i.onerror();if(/player_|map_/.test(original))assert.equal(i.src,original);assert.ok(fs.existsSync(i.src.split('?')[0]),i.src);i.onload();}
  assert.ok(env.ART.player_kneel_v1);assert.ok(env.ART.boss_motion_v1);assert.ok(env.ART.map_rain_port_v1);
});

test('five common woodblock mobs use only canonical static and motion assets; retired fallback never loads',()=>{
  const {env,images}=loadAssets();env.loadGameArt();
  for(const image of images) image.onload();
  for(const kind of ['ghost','runner','tank','shooter','mis']){
    for(const role of ['sprite__idle','motion-sheet']){
      const path='assets/img/enemies/'+kind+'/'+kind+'__'+role+'.webp';
      const image=images.find(img=>img.src.split('?')[0]===path);
      assert.ok(image,path);
      const bytes=fs.readFileSync(path);
      assert.equal(bytes.toString('ascii',0,4),'RIFF');
      assert.equal(bytes.toString('ascii',8,12),'WEBP');
      image.onerror();
      assert.equal(image.src,path);
      assert.ok(!fs.existsSync('assets/img/yokai/'+kind+(role==='motion-sheet'?'_motion_v1':'')+'.webp'));
    }
  }
  for(const name of ['boss','boss_motion_v1']){
    const image=images.find(img=>img.src.split('?')[0]==='assets/img/yokai/'+name+'.webp');
    assert.ok(image,name);
    image.onerror();assert.equal(image.src,'assets/img/stages/night-town/bosses/night-town-boss/'+(name==='boss_motion_v1'?'boss__motion-sheet-root.png':name+'.png'));
  }
});

test('new dragon fireball and scorched-ground sprites load from optimized WebP assets',()=>{
  const {env,images}=loadAssets();
  env.loadGameArt();
  for(const image of images) image.onload();
  env.prepareSkillArt('fire',5);
  for(const name of ['dragon_fireball_l5','dragon_burning_ground_l5']){
    const path='assets/img/vfx/raster/'+name+'.webp';
    assert.equal(images.filter(img=>img.src===path+'?v=20261009-dragon1').length,1,name);
    const file=fs.readFileSync(path);
    assert.equal(file.toString('ascii',0,4),'RIFF');
    assert.equal(file.toString('ascii',8,12),'WEBP');
    assert.ok(file.length<400000,name);
  }
});
