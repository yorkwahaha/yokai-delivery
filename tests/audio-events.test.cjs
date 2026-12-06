const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

test('provided cues request their authored MP3s while unreleased/silent cues skip requests and cache failures', async () => {
  const requested = [];
  class Audio {
    constructor(src) { requested.push(src); this.error = { code: 4 }; }
    addEventListener() {}
    play() { return Promise.reject(Object.assign(new Error('missing'), { name: 'NotSupportedError' })); }
    pause() {}
  }
  const location = { hostname: 'public.example' };
  const env = { window: { location, DEV_MODE: require('../js/dev-mode.js') }, Audio, console, setTimeout, clearTimeout };
  vm.runInNewContext(fs.readFileSync('js/audio.js', 'utf8'), env);
  const cues = [
    ['shikigami_attack', 'assets/audio/sfx/skills/shikigami/shikigami__attack.mp3'],
    ['bambooCutWarn', 'assets/audio/sfx/enemies/bamboo-warden/bamboo-warden__cut-warning.mp3'],
    ['kyoto_warning', 'assets/audio/sfx/enemies/kyoto-bell-runner/kyoto-bell-runner__warning.mp3']
  ];
  for (const [name, path] of cues) env.window.AUDIO.playOptionalCue(name, path, .3);
  assert.deepEqual(requested, [cues[0][1], cues[1][1]]);
  await Promise.resolve();
  location.hostname='localhost';
  for (const [name, path] of cues) env.window.AUDIO.playOptionalCue(name, path, .3);
  await Promise.resolve();
  for (const [name, path] of cues) env.window.AUDIO.playOptionalCue(name, path, .3);
  assert.deepEqual(requested, [cues[0][1], cues[1][1], cues[2][1]]);
  for (const mp3 of [
    'assets/audio/sfx/enemies/ikari-umibozu/ikari-umibozu__tsunami-warn.mp3',
    'assets/audio/sfx/enemies/ikari-umibozu/ikari-umibozu__tsunami-impact.mp3',
    'assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__rush-warn.mp3',
    'assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__rush-cast.mp3',
    'assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__feather-warn.mp3',
    'assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__feather-cast.mp3',
    'assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__root-warn.mp3',
    'assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__root-impact.mp3',
    'assets/audio/sfx/enemies/bamboo-warden/bamboo-warden__cut-warning.mp3',
    'assets/audio/sfx/enemies/bamboo-warden/bamboo-warden__cut-impact.mp3',
    'assets/audio/sfx/enemies/bamboo-warden/bamboo-warden__shoots-warning.mp3',
    'assets/audio/sfx/enemies/bamboo-warden/bamboo-warden__shoots-impact.mp3',
    'assets/audio/sfx/skills/ink-trail/ink-trail__awaken__lv05.mp3',
    'assets/audio/sfx/skills/seal-nail/seal-nail__drop.mp3',
    'assets/audio/sfx/skills/seal-nail/seal-nail__burst.mp3',
    'assets/audio/sfx/skills/seal-nail/seal-nail__awaken__lv05.mp3',
    'assets/audio/sfx/world/rain-port__heavy-rain.mp3',
    'assets/audio/sfx/skills/shikigami/shikigami__summon.mp3',
    'assets/audio/sfx/skills/shikigami/shikigami__attack.mp3',
    'assets/audio/sfx/skills/shikigami/shikigami__hurt.mp3',
    'assets/audio/sfx/skills/shikigami/shikigami__vanish.mp3',
    'assets/audio/sfx/barrier-lv1-4.mp3'
  ]) {
    assert.ok(fs.existsSync(mp3) && fs.statSync(mp3).size > 1000, mp3);
  }
  env.window.AUDIO.inkTrailDrop();
  env.window.AUDIO.inkTrailHit();
  env.window.AUDIO.inkTrailEcho();
  env.window.AUDIO.rainPortWaterSlamWarn();
  env.window.AUDIO.rainPortWaterSlamImpact();
  assert.deepEqual(requested, [cues[0][1], cues[1][1], cues[2][1]]);
  for (const [fn, expected] of [
    ['inkTrailAwaken', 'assets/audio/sfx/skills/ink-trail/ink-trail__awaken__lv05.mp3'],
    ['sealNailBurst', 'assets/audio/sfx/skills/seal-nail/seal-nail__burst.mp3'],
    ['sakuraRushWarn', 'assets/audio/sfx/enemies/sakura-tengu/sakura-tengu__rush-warn.mp3'],
    ['rainPortFanWarn', 'assets/audio/sfx/enemies/ikari-umibozu/ikari-umibozu__fan-warn.mp3'],
    ['rainPortTideWarn', 'assets/audio/sfx/enemies/ikari-umibozu/ikari-umibozu__tsunami-warn.mp3'],
    ['rainPortHeavyRain', 'assets/audio/sfx/world/rain-port__heavy-rain.mp3']
  ]) {
    env.window.AUDIO[fn]();
    assert.equal(requested.at(-1), expected);
    assert.ok(fs.existsSync(expected) && fs.statSync(expected).size > 0, expected);
  }
});

test('public Night Town finale plays only canonical approved C3 recordings', () => {
  const requested = [];
  class Audio { constructor(src) { requested.push(src); } addEventListener() {} pause() {} play() { return Promise.resolve(); } }
  const env = {window:{location:{hostname:'yorkwahaha.github.io'},DEV_MODE:require('../js/dev-mode.js')},Audio,console,setTimeout,clearTimeout};
  vm.runInNewContext(fs.readFileSync('js/audio.js','utf8'),env);
  const approved = [['c3a-v2-oni','warning'],['c3a-v2-oni','phase'],['c3a-v2-oni','impact'],['c3a-oni-rush','impact'],['c3a-oni-spin','impact']];
  const paths = approved.map(([id,role])=>`assets/audio/sfx/enemies/${id}/${id}__${role}.mp3`);
  approved.forEach(([id,role],i)=>{assert.ok(fs.existsSync(paths[i]));env.window.AUDIO.playOptionalCue(`c3a_${id}_${role}`,paths[i],.3);});
  env.window.AUDIO.playOptionalCue('c3a_candidate_impact','assets/audio/sfx/enemies/candidate.mp3',.3);
  env.window.AUDIO.playOptionalCue('c3a_c3a-v2-oni_warning','art/dev-runtime/audio/sfx/enemies/c3a-v2-oni/c3a-v2-oni__warning.mp3',.3);
  assert.deepEqual(requested,paths);
});

test('original katana and needle MP3s remain active while barrier-lv1-4 routes to its authored MP3', async () => {
  const requested = [];
  class Audio {
    constructor(src) { requested.push(src); }
    addEventListener() {}
    pause() {}
    play() { return Promise.resolve(); }
  }
  const env = {window:{}, Audio, console, setTimeout, clearTimeout};
  vm.runInNewContext(fs.readFileSync('js/audio.js','utf8'),env);
  const {AUDIO}=env.window;
  for(let i=0;i<2;i++) { AUDIO.slash(2); AUDIO.needle(2); AUDIO.needle(5); AUDIO.barrier(3); }
  assert.deepEqual(requested,Array.from({length:2},()=>[
    'assets/audio/sfx/slash.mp3',
    'assets/audio/sfx/needle.mp3',
    'assets/audio/sfx/needle.mp3',
    'assets/audio/sfx/barrier-lv1-4.mp3'
  ]).flat());
});

test('muting during a speech ramp cannot leave stale music volume after unmute',()=>{
  const ramps=new Map();let next=0;
  class Audio {constructor(){this.paused=true;this.volume=0.27;}addEventListener(){}play(){this.paused=false;return Promise.resolve();}pause(){this.paused=true;}}
  const track=new Audio(),env={window:{BGM:track},Audio,console,setTimeout,clearTimeout,performance:{now:()=>0},requestAnimationFrame:cb=>{ramps.set(++next,cb);return next;},cancelAnimationFrame:id=>ramps.delete(id)};
  vm.runInNewContext(fs.readFileSync('js/audio.js','utf8'),env);
  const a=env.window.AUDIO;a.updateBgm(0.01,'play',0,600);a.speak('ねこ');a.toggleMute();a.toggleMute();
  assert.equal(ramps.size,0);assert.equal(track.volume,0.27);assert.equal(track.paused,false);
});

test('repeated buffered shield effects replace the previous voice',async()=>{
  const f=bufferedAudioFixture();f.a.breakShield();f.load();await drainAudio();
  f.a.breakShield();await drainAudio();
  assert.equal(f.sources.length,2);assert.equal(f.sources[0].stopped,true);
});

test('Web Audio output shares compression and ducks effects while speech plays',()=>{
  const gains=[],compressors=[];
  class Context extends PlaybackTestContext {
    createGain(){const n=super.createGain();n.gain.value=1;gains.push(n);return n;}
    createDynamicsCompressor(){const n={connect(){}};for(const k of ['threshold','knee','ratio','attack','release'])n[k]={value:0};compressors.push(n);return n;}
  }
  class Audio {constructor(){}addEventListener(){}pause(){}play(){return Promise.resolve();}}
  const env={window:{AudioContext:Context},Audio,console,setTimeout:()=>0,clearTimeout};
  vm.runInNewContext(fs.readFileSync('js/audio.js','utf8'),env);
  const a=env.window.AUDIO;a.pickup();assert.equal(compressors.length,1);assert.equal(compressors[0].ratio.value,12);
  a.speak('ねこ');const ducked=gains.filter(n=>n.gain.value===0.3);assert.equal(ducked.length,1);a.stopSpeech();assert.equal(ducked[0].gain.value,1);
});

test('the listening prompt and feedback leave the current music and effects gain intact', () => {
  const clips = [], gains = [], ramps = [];
  class Audio {
    constructor(src) { this.src = src; this.volume = 0.27; this.paused = true; clips.push(this); }
    addEventListener() {}
    pause() { this.paused = true; }
    play() { this.paused = false; return Promise.resolve(); }
  }
  class Context extends PlaybackTestContext {
    createGain() { const node = super.createGain(); node.gain.value = 1; gains.push(node); return node; }
    createDynamicsCompressor() {
      return { connect() {}, threshold: {}, knee: {}, ratio: {}, attack: {}, release: {} };
    }
  }
  const track = new Audio("bgm");
  const env = { window: { BGM: track, AudioContext: Context }, Audio, console, setTimeout: () => 0,
    clearTimeout, performance: { now: () => 0 }, requestAnimationFrame: callback => ramps.push(callback) };
  vm.runInNewContext(fs.readFileSync('js/audio.js', 'utf8'), env);
  const a = env.window.AUDIO;
  a.updateBgm(0.01, 'play', 0, 600);
  a.pickup();
  a.slash(1);
  const effects = clips.at(-1);
  const current = () => [track.volume, effects.volume, gains.map(node => node.gain.value), ramps.length];
  const before = current();
  assert.ok(gains.length >= 2);
  const outcomes = [];
  a.speakRecorded('assets/audio/delivery/night-town/12.mp3', status => outcomes.push(status));
  assert.deepEqual(current(), before);
  clips.at(-1).onended();
  assert.deepEqual(outcomes, ['heard']);
  assert.deepEqual(current(), before);
  a.speak('ねこ', { duck: false });
  assert.deepEqual(current(), before);
  clips.at(-1).onended();
  assert.deepEqual(current(), before);
});
test('blocked BGM attempts once until a user gesture retries it', async()=>{
  let attempts=0;const track={paused:true,volume:0,pause(){},play(){attempts++;return Promise.reject(new Error('NotAllowedError'));}};
  class Audio {addEventListener(){} pause(){} play(){return Promise.resolve();}}
  const env={window:{BGM:track,AudioContext:class {}},Audio,console,setTimeout,clearTimeout};
  vm.runInNewContext(fs.readFileSync('js/audio.js','utf8'),env);
  const a=env.window.AUDIO;for(let i=0;i<60;i++)a.updateBgm(0.016,'play',0,600);
  await Promise.resolve();assert.equal(attempts,1);a.init();assert.equal(attempts,2);
});

test('preparing the next music track starts synchronously and restart preserves its pending playback',()=>{
  const track=()=>({paused:true,volume:0,currentTime:0,attempts:0,pause(){this.paused=true;},play(){this.paused=false;this.attempts++;return Promise.resolve();}});
  const bgm=track(),map=track();
  const env={window:{BGM:bgm,MAP_BGM:map},Audio:class {addEventListener(){}},console,setTimeout,clearTimeout};
  vm.runInNewContext(fs.readFileSync('js/audio.js','utf8'),env);const a=env.window.AUDIO;
  a.prepareMusic('overworld');assert.equal(map.attempts,1);assert.equal(bgm.attempts,0);
  a.restartMusic();assert.equal(map.paused,false);a.updateBgm(0.016,'overworld',0,600);
  assert.equal(map.attempts,1);
  a.prepareMusic('play');assert.equal(bgm.attempts,1);a.restartMusic();
  assert.equal(bgm.paused,false);assert.equal(map.paused,true);
});

test('restartMusic rewinds both tracks so replay and map start from the beginning',()=>{
  const mk=()=>({paused:false,volume:0,currentTime:42,pause(){this.paused=true;},play(){this.paused=false;return Promise.resolve();}});
  const bgm=mk(),map=mk();class Audio {addEventListener(){} pause(){} play(){return Promise.resolve();}}
  const env={window:{BGM:bgm,MAP_BGM:map,AudioContext:class {}},Audio,console,setTimeout,clearTimeout};
  vm.runInNewContext(fs.readFileSync('js/audio.js','utf8'),env);
  env.window.AUDIO.restartMusic();
  assert.equal(bgm.currentTime,0);assert.equal(map.currentTime,0);assert.equal(bgm.paused,true);
  env.window.AUDIO.updateBgm(0.016,'play',0,600);assert.equal(bgm.paused,false);
});

test('mute setting persists across audio reloads',()=>{
  const storage=new Map();class Audio {addEventListener(){} pause(){} play(){return Promise.resolve();}}
  const env={window:{},Audio,console,setTimeout,clearTimeout,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}};
  const source=fs.readFileSync('js/audio.js','utf8');vm.runInNewContext(source,env);
  env.window.AUDIO.toggleMute();vm.runInNewContext(source,env);assert.equal(env.window.AUDIO.isMuted(),true);
});
test('all vocabulary maps to an existing prerecorded clip, including every rain-port word', () => {
  const played = [];
  class Audio {
    constructor(src) { this.src = src; }
    addEventListener() {}
    pause() {}
    play() { played.push(this.src); return Promise.resolve(); }
  }
  const env = { window: {}, Audio, console, setTimeout, clearTimeout };
  vm.runInNewContext(fs.readFileSync('js/audio.js', 'utf8'), env);
  const words = require('../js/words.js').getAllWords();
  for (const word of words) {
    const count = played.length;
    env.window.AUDIO.speak(word.jp);
    assert.equal(played.length, count + 1, word.jp);
    assert.ok(fs.existsSync(played.at(-1)), `${word.jp}: ${played.at(-1)}`);
  }
});
test('pause lowers music and speech completion cannot restore full volume until resume', () => {
  const clips = [];
  class Audio {
    constructor() { this.volume = 0.27; this.paused = true; clips.push(this); }
    addEventListener() {}
    play() { this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
  }
  const track = new Audio();
  const env = { window: { BGM: track }, Audio, console, setTimeout, clearTimeout };
  vm.runInNewContext(fs.readFileSync('js/audio.js', 'utf8'), env);
  const audio = env.window.AUDIO;
  audio.updateBgm(0.016, 'play', 0, 600);
  assert.equal(track.volume, 0.27);
  audio.updateBgm(0.016, 'pause', 0, 600);
  assert.equal(track.volume, 0.055);
  audio.speak('かさ');
  const spoken = clips.find(clip => typeof clip.onended === 'function');
  assert.ok(spoken);
  spoken.onended();
  assert.equal(track.volume, 0.055);
  audio.updateBgm(0.016, 'play', 0, 600);
  assert.equal(track.volume, 0.27);
  audio.toggleMute(); audio.updateBgm(0.016, 'pause', 0, 600);
  assert.equal(track.paused, true);
});
test('new event clips and replaced SFX use versioned paths and respect mute', () => {
  const clips = [];
  class Audio {
    constructor(src) { this.src = src; clips.push(this); }
    addEventListener() {}
    play() { return Promise.resolve(); }
    pause() {}
  }
  const env = { window: { audioAsset: path => path + '?v=test' }, Audio, console, setTimeout, clearTimeout };
  vm.runInNewContext(fs.readFileSync('js/audio.js', 'utf8'), env);
  const audio = env.window.AUDIO;
  assert.ok(clips.every(clip => clip.preload === 'none'));
  assert.ok(clips.every(clip => clip.src.endsWith('?v=test')));
  clips.length = 0; // Vocabulary clips download only when spoken.
  for (const name of ['bossDeath', 'fanfare', 'lose', 'needle', 'dash', 'boomerang', 'sanctuary']) audio[name]();
  assert.deepEqual(clips.map(c => c.src), ['boss-death', 'fanfare', 'lose', 'needle', 'dash', 'boomerang', 'sanctuary'].map(n => `assets/audio/sfx/${n}.mp3?v=test`));
  audio.toggleMute(); audio.fanfare(); audio.lose();
  assert.equal(clips.length, 7);
});

test('suspension stops music, speech and queued ramps without a frame and stale speech cannot restart them', () => {
  const clips=[], ramps=new Map(); let next=1;
  class Audio {
    constructor(src) {this.src=src;this.paused=true;this.volume=0.27;clips.push(this);}
    addEventListener() {}
    play() {this.paused=false;return Promise.resolve();}
    pause() {this.paused=true;}
  }
  const track=new Audio('bgm');
  const env={window:{BGM:track},Audio,console,setTimeout,clearTimeout,performance:{now:()=>0},
    requestAnimationFrame: cb=>{const id=next++;ramps.set(id,cb);return id;},cancelAnimationFrame:id=>ramps.delete(id)};
  vm.runInNewContext(fs.readFileSync('js/audio.js','utf8'),env);
  const a=env.window.AUDIO;
  a.updateBgm(0.016,'play',0,600); a.speak('ねこ');
  const word=clips.find(c=>typeof c.onended==='function');
  const staleEnd=word.onended;
  assert.ok(ramps.size>0);
  a.setSuspended(true);
  assert.equal(track.paused,true); assert.equal(word.paused,true); assert.equal(ramps.size,0);
  staleEnd(); a.updateBgm(0.016,'play',0,600); a.speak('いぬ');
  a.toggleMute();a.toggleMute();
  assert.ok(clips.every(c=>c.paused));
  a.setSuspended(false); a.updateBgm(0.016,'pause',0,600);
  assert.equal(track.paused,false); assert.equal(word.paused,true);
});

test('six absent SFX synthesize immediately and never create missing-file Audio requests', () => {
  const clips=[]; let starts=0;
  class Audio {constructor(src){this.src=src;clips.push(this);}addEventListener(){}play(){return Promise.resolve();}pause(){}}
  const param={setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}};
  const node=()=>({frequency:param,gain:param,connect(){},start(){starts++;},stop(){}});
  class AudioContext {
    constructor(){this.currentTime=0;this.sampleRate=48000;this.state='running';}
    createOscillator(){return node();} createGain(){return node();} createBiquadFilter(){return node();}
    createBufferSource(){return node();} createBuffer(){return {getChannelData:()=>new Float32Array(20)};}
  }
  const env={window:{AudioContext},Audio,console,setTimeout:()=>0,clearTimeout};
  vm.runInNewContext(fs.readFileSync('js/audio.js','utf8'),env);
  const audio=env.window.AUDIO;clips.length=0;
  for (const name of ['fireball','thunder','barrier','hurt','gem','pickup']) {
    const before=starts;audio[name](); assert.ok(starts>before,name);
  }
  assert.equal(clips.length,0);
  audio.toggleMute(); const before=starts;audio.fireball(); assert.equal(starts,before);
});


class PlaybackTestContext {
 static starts=0;
 constructor(){this.currentTime=0;this.state='running';}
 createOscillator(){return this.createGain();}
 createGain(){const param={setValueAtTime(){},exponentialRampToValueAtTime(){}};return {frequency:param,gain:param,connect(){},start(){PlaybackTestContext.starts++;},stop(){}};}
}

test('delayed synthesized notes are discarded across suspend/resume and mute/unmute',()=>{
  const callbacks=[];
  class Context extends PlaybackTestContext {
    constructor(){super();this.sampleRate=1000;}
    suspend(){this.state='suspended';return Promise.resolve();}
    resume(){this.state='running';return Promise.resolve();}
    createBufferSource(){return this.createGain();}
    createBuffer(){return {getChannelData:()=>new Float32Array(40)};}
  }
  const env={window:{AudioContext:Context},Audio:class {addEventListener(){} pause(){}},console,
    setTimeout:cb=>{callbacks.push(cb);return callbacks.length;},clearTimeout(){}};
  vm.runInNewContext(fs.readFileSync('js/audio.js','utf8'),env);
  const a=env.window.AUDIO;
  for(const cancel of [()=>{a.setSuspended(true);a.setSuspended(false);},()=>{a.toggleMute();a.toggleMute();}]) {
    a.bossDeath();const before=PlaybackTestContext.starts;cancel();
    callbacks.splice(0).forEach(cb=>cb());
    assert.equal(PlaybackTestContext.starts,before);
  }
});

test('interrupted iPad audio contexts are resumed instead of left silent',()=>{
  let resumes=0;
  class Context extends PlaybackTestContext {constructor(){super();this.state='interrupted';}resume(){resumes++;this.state='running';return Promise.resolve();}}
  const env={window:{AudioContext:Context},Audio:class {addEventListener(){}},console,setTimeout,clearTimeout};
  vm.runInNewContext(fs.readFileSync('js/audio.js','utf8'),env);
  env.window.AUDIO.init();assert.equal(resumes,1);
});

test('blocked MP3 effects use the unlocked synthesizer and still retry the MP3',async()=>{
  const before=PlaybackTestContext.starts;let calls=0;
  class Audio {constructor(){}addEventListener(){}pause(){}play(){calls++;return Promise.reject(Object.assign(new Error('blocked'),{name:'NotAllowedError'}));}}
  const env={window:{AudioContext:PlaybackTestContext},Audio,console,setTimeout,clearTimeout};
  vm.runInNewContext(fs.readFileSync('js/audio.js','utf8'),env);
  env.window.AUDIO.dash();await Promise.resolve();env.window.AUDIO.dash();await Promise.resolve();
  assert.equal(calls,2);assert.equal(PlaybackTestContext.starts-before,2);
});

function bufferedAudioFixture() {
  const requested=[],sources=[];let mediaPlays=0,decodes=0,finishLoad;
  class Audio {constructor(src){this.src=src;}addEventListener(){}pause(){}play(){mediaPlays++;return Promise.reject(Object.assign(new Error('policy'),{name:'NotAllowedError'}));}}
  class Context extends PlaybackTestContext {
    suspend(){this.state='suspended';return Promise.resolve();}
    resume(){this.state='running';return Promise.resolve();}
    createBufferSource(){const s={playbackRate:{value:1},connect(){},start(){sources.push(this);},stop(){this.stopped=true;this.onended?.();}};return s;}
    decodeAudioData(){decodes++;return Promise.resolve({duration:0.4});}
  }
  const env={window:{AudioContext:Context,audioAsset:p=>p+'?v=test'},Audio,console,setTimeout,clearTimeout,
    fetch:src=>{requested.push(src);return new Promise(resolve=>{finishLoad=()=>resolve({ok:true,arrayBuffer:()=>Promise.resolve(new ArrayBuffer(8))});});}};
  vm.runInNewContext(fs.readFileSync('js/audio.js','utf8'),env);
  return {a:env.window.AUDIO,requested,sources,load:()=>finishLoad(),counts:()=>({mediaPlays,decodes})};
}
const drainAudio=async()=>{for(let i=0;i<10;i++)await Promise.resolve();};

test('recorded skill tiers route to their authored filenames and fall back to legacy audio',()=>{
  const tracks=[];
  class Audio {constructor(src){this.src=src;this.handlers={};tracks.push(this);}addEventListener(k,fn){this.handlers[k]=fn;}pause(){}play(){return Promise.resolve();}}
  const env={window:{},Audio,console,setTimeout,clearTimeout};
  vm.runInNewContext(fs.readFileSync('js/audio.js','utf8'),env);
  for(const [method,id] of [['slash','katana'],['barrier','barrier'],['needle','needle'],['boomerang','boom'],['fireball','fire'],['thunder','thunder']]) {
    for(const level of [1,4,5]) {
      if ((id==='katana'||id==='barrier')&&level!==5 || id==='needle') continue;
      env.window.AUDIO[method](level);
      assert.equal(tracks.at(-1).src,`assets/audio/sfx/${id}-${(id==='fire'||level!==5)?'lv1-4':'lv5'}.mp3`);
    }
  }
  for(const [method,file] of [['fireDragon','fire-lv5-dragon'],['fireDragonBall','fire-lv5-ball'],['fireGround','fire-lv5']]){
    env.window.AUDIO[method]();
    assert.equal(tracks.at(-1).src,`assets/audio/sfx/${file}.mp3`);
  }
  env.window.AUDIO.slash(5);const failed=tracks.at(-1);failed.error={code:4};failed.handlers.error();
  assert.equal(tracks.at(-1).src,'assets/audio/sfx/slash.mp3');
  env.window.AUDIO.slash(5);assert.equal(tracks.at(-1).src,'assets/audio/sfx/slash.mp3');
});

test('warning sound uses original playback rate in buffer and media fallback',async()=>{
  const f=bufferedAudioFixture();f.a.warningPulse(3);f.load();await drainAudio();
  assert.equal(f.sources[0].playbackRate.value,1);
  const tracks=[];
  class Audio {constructor(src){this.src=src;this.playbackRate=1;tracks.push(this);}addEventListener(){}pause(){}play(){return Promise.resolve();}}
  const env={window:{},Audio,console,setTimeout,clearTimeout};
  vm.runInNewContext(fs.readFileSync('js/audio.js','utf8'),env);
  env.window.AUDIO.warningPulse(3);assert.equal(tracks.at(-1).playbackRate,1);
});

test('cold word audio fetches once, decodes once and reuses unlocked buffer playback',async()=>{
  const f=bufferedAudioFixture();f.a.speak('あめ');f.load();await drainAudio();
  assert.equal(f.sources.length,1);assert.equal(f.counts().mediaPlays,0);
  f.a.speak('あめ');await drainAudio();
  assert.equal(f.sources.length,2);assert.equal(f.sources[0].stopped,true);
  assert.equal(f.requested.length,1);assert.equal(f.counts().decodes,1);
  assert.equal(f.requested[0],'assets/audio/words/ame.mp3?v=test');
});

test('late decoded audio never starts after suspension or a replaced word',async()=>{
  for(const action of ['suspend','mute','replace']) {
    const f=bufferedAudioFixture();f.a.speak('あめ');
    if(action==='suspend')f.a.setSuspended(true);
    else if(action==='mute')f.a.toggleMute();
    else f.a.speak('あめ');
    f.load();await drainAudio();assert.equal(f.sources.length,action==='replace'?1:0,action);
  }
});

test('buffered audio stops immediately on mute or suspension and does not replay on wake',async()=>{
  for(const action of ['suspend','mute']) {
    const f=bufferedAudioFixture();f.a.speak('あめ');f.load();await drainAudio();
    assert.equal(f.sources.length,1);
    if(action==='suspend'){f.a.setSuspended(true);f.a.setSuspended(false);}else{f.a.toggleMute();f.a.toggleMute();}
    assert.equal(f.sources[0].stopped,true);assert.equal(f.sources.length,1);
  }
});
test('temporary playback cancellation and policy rejection never permanently disable an MP3', async () => {
 for (const name of ['AbortError','NotAllowedError','NetworkError']) {
 const clips=[]; let calls=0;
 class Audio {constructor(src){this.src=src;this.error=null;clips.push(this);}addEventListener(){}pause(){}play(){calls++;return calls===1?Promise.reject(Object.assign(new Error(name),{name})):Promise.resolve();}}
 const env={window:{AudioContext:PlaybackTestContext},Audio,console,setTimeout,clearTimeout};vm.runInNewContext(fs.readFileSync('js/audio.js','utf8'),env);
 clips.length=0;env.window.AUDIO.dash();await Promise.resolve();env.window.AUDIO.dash();await Promise.resolve();
 assert.equal(clips.length,2,name);assert.equal(calls,2,name);
 }
 });
test('ofuda launch and burst use separate clips, replace voices, and respect mute/suspension',()=>{
  const tracks=[];
  class Audio {
    constructor(src){this.src=src;this.paused=false;tracks.push(this);}
    addEventListener(){} play(){return Promise.resolve();} pause(){this.paused=true;}
  }
  const env={window:{audioAsset:p=>p+'?v=test'},Audio,console,setTimeout,clearTimeout};
  vm.runInNewContext(fs.readFileSync('js/audio.js','utf8'),env);
  const a=env.window.AUDIO;
  for(const level of [1,2,3,4,5]){
    a.ofudaLaunch(level);
    const launch=tracks.at(-1);
    assert.equal(launch.src,'assets/audio/sfx/ofuda.mp3?v=test');
    a.ofudaLaunch(level);
    assert.equal(launch.paused,true,'repeated launches replace the previous launch voice');
    const currentLaunch=tracks.at(-1);
    a.ofudaBurst(level);
    assert.equal(tracks.at(-1).src,`assets/audio/sfx/boom-${level===5?'lv5':'lv1-4'}.mp3?v=test`);
    assert.equal(currentLaunch.paused,false,'burst must not replace the launch voice');
    const burst=tracks.at(-1);
    a.ofudaBurst(level);
    assert.equal(burst.paused,true,'repeated bursts replace the previous burst voice');
  }
  const count=tracks.length;
  a.toggleMute(); a.ofudaLaunch(1); a.ofudaBurst(5);
  assert.equal(tracks.length,count);
  a.toggleMute(); a.setSuspended(true); a.ofudaLaunch(1); a.ofudaBurst(5);
  assert.equal(tracks.length,count);
  a.setSuspended(false); a.ofudaLaunch(1);
  assert.equal(tracks.at(-1).src,'assets/audio/sfx/ofuda.mp3?v=test');
});

test('unsupported ofuda clips fall back to their original launch/burst synthesizers',async()=>{
  const tracks=[];
  class Audio {
    constructor(src){this.src=src;tracks.push(this);}
    addEventListener(){} pause(){}
    play(){return Promise.reject(Object.assign(new Error('unsupported'),{name:'NotSupportedError'}));}
  }
  const env={window:{AudioContext:PlaybackTestContext},Audio,console,setTimeout,clearTimeout};
  vm.runInNewContext(fs.readFileSync('js/audio.js','utf8'),env);
  const a=env.window.AUDIO;
  for(const [method,level,file] of [['ofudaLaunch',1,'ofuda'],['ofudaBurst',1,'boom-lv1-4'],['ofudaBurst',5,'boom-lv5']]){
    const starts=PlaybackTestContext.starts;
    a[method](level); await drainAudio();
    assert.equal(tracks.at(-1).src,`assets/audio/sfx/${file}.mp3`);
    assert.equal(PlaybackTestContext.starts,starts+1,'failed clip must synthesize once');
    const count=tracks.length;
    a[method](level); await drainAudio();
    assert.equal(tracks.length,count,'unsupported clip must not be requested repeatedly');
    assert.equal(PlaybackTestContext.starts,starts+2);
  }
});

test('buffered ofuda playback is replaced, stopped on suspension, and never replayed on wake',async()=>{
  const f=bufferedAudioFixture();
  f.a.ofudaLaunch(1);
  assert.deepEqual(f.requested,['assets/audio/sfx/ofuda.mp3?v=test']);
  f.load(); await drainAudio();
  f.a.ofudaLaunch(5); await drainAudio();
  assert.equal(f.sources.length,2); assert.equal(f.sources[0].stopped,true);
  f.a.setSuspended(true);
  assert.equal(f.sources[1].stopped,true);
  f.a.setSuspended(false); await drainAudio();
  assert.equal(f.sources.length,2);
});

 test('a genuine unsupported MP3 uses synthesis and suppresses repeat requests',async()=>{
 const starts=PlaybackTestContext.starts;
 let calls=0;class Audio{constructor(src){this.src=src;}addEventListener(){}pause(){}play(){calls++;return Promise.reject(Object.assign(new Error('unsupported'),{name:'NotSupportedError'}));}}
 const env={window:{AudioContext:PlaybackTestContext},Audio,console,setTimeout,clearTimeout};vm.runInNewContext(fs.readFileSync('js/audio.js','utf8'),env);
 env.window.AUDIO.dash();await Promise.resolve();env.window.AUDIO.dash();assert.equal(calls,1);assert.equal(PlaybackTestContext.starts-starts,2);
 });

test('omamori charm replacement keeps BGM audible', () => {
  class Audio {
    constructor() { this.paused=true; this.volume=.3; this.playCount=0; }
    addEventListener() {}
    play() { this.paused=false; this.playCount++; return Promise.resolve(); }
    pause() { this.paused=true; }
  }
  const bgm=new Audio();
  const env={window:{BGM:bgm},Audio,console,setTimeout,clearTimeout};
  vm.runInNewContext(fs.readFileSync('js/audio.js','utf8'),env);
  const audio=env.window.AUDIO;
  audio.updateBgm(.016,'play',100,600);
  assert.equal(bgm.paused,false,'playing BGM should start');
  audio.updateBgm(.016,'charmswap',100,600);
  assert.equal(bgm.paused,false,'choosing a fourth omamori must not pause the BGM');
  audio.updateBgm(.016,'play',100,600);
  assert.equal(bgm.paused,false,'BGM should continue after replacement');
});
