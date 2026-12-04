'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadGame, ROOT } = require('./helpers/game-runtime.cjs');

const read = file => fs.readFileSync(path.join(ROOT, 'js', file), 'utf8');
function assetFixture({ ready = true, audioStatus = 204 } = {}) {
  const window = { Image: class { complete = ready; naturalWidth = ready ? 512 : 0; } };
  const requests = [];
  const fetch = async (url, options) => { requests.push([url, options?.method]); return {status:audioStatus}; };
  vm.runInNewContext(read('game-katana-ward-art.js'), {window,fetch});
  return { api:window.GAME_KATANA_WARD_ART, requests };
}

test('Ward art plays six and four anchored frames on the world transform and limits overlapping contacts', () => {
  const art = assetFixture().api.create();
  const paints = [];
  let angle, anchor;
  const ctx = { save(){}, restore(){}, translate(x,y){anchor=[x,y];}, rotate(a){angle=a;},
    drawImage(img,...rect){paints.push({src:img.src,alpha:this.globalAlpha,anchor,angle,rect});} };
  art.swing(210, 250, Math.PI / 4, 193, 1);
  art.contact(300, 250);
  art.contact(301, 250);
  art.contact(300, 310);
  art.contact(300, 380);
  art.paint(ctx,.99);
  assert.equal(paints.length,0);
  for (const delta of [0,.037,.073,.107,.14,.174,.21,.27,.34,.39]) art.paint(ctx,1+delta);
  const main = paints.filter(x=>x.src.includes('ward-slash'));
  const hit = paints.filter(x=>x.src.includes('ward-contact'));
  assert.equal(new Set(main.map(x=>x.src)).size,6);
  assert.equal(new Set(hit.map(x=>x.src)).size,4);
  assert.equal(new Set(hit.map(x=>x.anchor.join(','))).size,2);
  assert.ok(main.every(x=>x.anchor.join(',')==='210,250' && x.angle===Math.PI/4 && x.rect[0]===-x.rect[2]/2));
  assert.equal(main[0].rect[2]*197/512,193);
  assert.ok(hit.filter(x=>x.src.endsWith('f03.webp')).every(x=>x.alpha<1));
  const count = paints.length;
  assert.ok(main.at(-1).alpha < main.at(-2).alpha);
  art.paint(ctx,1.401);
  assert.equal(paints.length,count);
  assert.equal(assetFixture({ready:false}).api.create().swing(10,10,0,193,0),false);
});

test('Ward audio reserves the optional asset and gates a single heavy cue across the cast', async () => {
  for (const status of [204,200]) {
    const {api,requests} = assetFixture({audioStatus:status});
    const effects = [], preloads = [], dedicated = [];
    const audio = {impact:tier=>effects.push(tier),preloadOptionalCue:src=>preloads.push(src),
      playExpansionCue(spec,fallback){ dedicated.push(spec.path); fallback(); return false; } };
    await api.prepareAudio(audio);
    const sound = api.create().sounds(audio);
    sound.near('heavy');
    sound.near('crit');
    sound.wind('heavy');
    assert.deepEqual(effects,['heavy','normal','normal']);
    assert.deepEqual([requests.length,preloads.length,dedicated.length],[0,0,0]);
  }
});

test('Katana ratio trial enlarges the near raster at the same anchor and retains the narrow wind', () => {
  const {api} = assetFixture();
  const original = api.create(), trial = api.create(true);
  const paints = [];
  const ctx = {save(){},restore(){},translate(){},rotate(){},scale(){},
    drawImage(image,x,y,w,h){paints.push({image,x,y,w,h,alpha:this.globalAlpha});}};
  for (const art of [original,trial]) {
    art.swing(100,120,Math.PI/4,193,1);
    art.contact(130,150);
    art.paint(ctx,1);
  }
  const [baseline,contact,ink,main,newContact] = paints;
  assert.equal(main.image,baseline.image);
  assert.ok(main.w >= baseline.w*1.20 && main.h > baseline.h);
  assert.equal(main.x,-main.w/2);
  assert.equal(main.y,-main.h/2);
  assert.deepEqual(newContact,contact);
  assert.equal(ink.image,main.image);
  assert.ok(ink.w<main.w && ink.alpha<main.alpha);
  paints.length=0;
  trial.paint(ctx,1,true);
  assert.equal(paints.length,2);
  assert.ok(paints.every(p=>p.alpha===.58));

  paints.length=0;
  const windImage={naturalWidth:1254,naturalHeight:1254};
  const window={skillVfxArt:()=>windImage};
  vm.runInNewContext(read('skillfx.js'),{window,FX:{allowsMotion:()=>false}});
  const wind=Object.freeze({x:100,y:120,ang:Math.PI/4,size:360});
  window.SKILLFX.paint(ctx,'wind',5,wind);
  window.SKILLFX.paint(ctx,'wind',5,wind,true);
  assert.equal(paints[0].w,360);
  assert.equal(paints[1].h,442);
  assert.equal(paints[1].w,160);
  assert.equal(paints[1].x,-80);
});

test('The enlarged red slash scales both axes by 1.5 and keeps contact art at its own anchor',()=>{
  const {api}=assetFixture();
  for(const warning of [false,true]){
    const draw=(scale)=>{
      const frames=[];
      const ctx={save(){},restore(){},translate(x,y){this.anchor=[x,y];},rotate(a){this.angle=a;},
        drawImage(img,x,y,w,h){frames.push({src:img.src,x,y,w,h,anchor:this.anchor,angle:this.angle,alpha:this.globalAlpha});}};
      const art=api.create(true,scale);
      art.swing(100,120,Math.PI/4,193,1);
      art.contact(140,140);
      art.paint(ctx,1,warning);
      return frames;
    };
    const current=draw(1), enlarged=draw(1.5);
    assert.equal(current.length,enlarged.length);
    assert.deepEqual(current.at(-1),enlarged.at(-1));
    for(const [i,old] of current.slice(0,-1).entries()){
      const next=enlarged[i];
      assert.deepEqual(next.anchor,old.anchor);
      assert.equal(next.angle,old.angle);
      assert.ok(Math.abs(next.w/old.w-1.5)<1e-10);
      assert.ok(Math.abs(next.h/old.h-1.5)<1e-10);
      assert.equal(next.x,-next.w/2);
      assert.equal(next.y,-next.h/2);
    }
    if(warning)assert.ok(enlarged[0].alpha<current[0].alpha);
  }
});

test('The approved art always starts the slash and contacts on the near damage tick', () => {
  const marker = '  const W = 900, H = 600;';
  const source = read('game.js').replace(marker,`
    window.wardEvents = [];
    window.DEV_ACTIVE_SKILL_LAB = { mount(_api, actions) {window.katanaActions=actions;} };
    window.GAME_KATANA_WARD_ART = { prepare(){}, prepareAudio(){}, create(){ return {
      swing(...args){ window.wardEvents.push(['swing',elapsed,args]); return true; },
      contact(x,y){ window.wardEvents.push(['contact',elapsed,window.enemyUnderTest.hp,x,y]); },
      sounds(){return {};}
    }; } };
  `+marker);
  for (const [mode, flag, offsets] of [['v2-82',true,[185]],['v2-82',false,[175,185]],
    ['v2-90',true,[185]],['v2-82',false,[330]]]) {
    const game = loadGame({location:{hostname:'localhost',search:'?dev=1&skillLab=expansion&review=c2b'+(flag?'&katanaArt=1':'')},gameSource:source});
    game.env.katanaActions.start({scene:'empty',seed:1201,tilt:.6,stationary:true,katanaMode:mode,
      loadout:[{id:'katana',rank:5,mutations:[]}]});
    const enemies = offsets.map(offset => {
      const enemy = game.addMob({type:'ghost'});
      enemy.x += offset;
      return enemy;
    });
    const [enemy] = enemies;
    game.env.enemyUnderTest = enemy;
    game.armWeapons();
    game.setElapsed(1);
    game.weapons(1/60);
    const events=game.env.wardEvents;
    assert.equal(events.filter(e=>e[0]==='swing').length,1);
    assert.equal(events[0][0],'swing');
    assert.equal(events[0][1],1);
    assert.equal(game.snapshot().winds.length,1);
    if(offsets[0]<300) {
      assert.equal(events.length,1+offsets.length);
      assert.equal(events[1][1],1);
      assert.equal(events[1][2],enemy.hp);
      assert.ok(enemy.hp<500);
    } else {
      assert.equal(events.length,1);
      assert.equal(enemy.hp,500);
    }
  }
});
