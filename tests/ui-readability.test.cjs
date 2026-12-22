const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
function loadUI(width = 585, simulatePaper = false) {
  const texts = [], gradient = { addColorStop() {} };
  const context = new Proxy({ fillText: (value, x, y) => texts.push({ value, x, y }), measureText: value => ({ width: [...value].length * 20 }), createLinearGradient: () => gradient, createRadialGradient: () => gradient }, { get: (o, k) => o[k] || (() => {}) });
  const env = { window: {}, document: { getElementById: () => ({ getBoundingClientRect: () => ({ width }) }) } };
  if (simulatePaper) {
    env.window.Image = class {
      constructor(){ this.naturalWidth = 0; this.naturalHeight = 0; }
      set src(value){
        this._src=value;
        const name=value.split('/').at(-1).split('?')[0];
        const dimensions={
          'pause_panel.webp':[326,349],'result_panel.webp':[587,323],
          'button_primary.webp':[396,80],'button_secondary.webp':[395,85],
          'button_danger.webp':[397,87],'title_tag.webp':[121,358]
        };
        [this.naturalWidth,this.naturalHeight]=dimensions[name]||[0,0];
        this.onload?.();
      }
      get src(){return this._src;}
    };
  }
  vm.runInNewContext(fs.readFileSync('js/ui.js', 'utf8'), env);
  return { UI: env.window.UI, context, texts, env };
}

test('button optical safe area centers the painted label and keeps short menu labels legible',()=>{
  const r=loadUI(900,true),b={id:'resume',x:310,y:180,w:280,h:44};
  const safe=r.UI.buttonTextArea(b,'primary');
  assert.ok(safe.x<b.x+b.w/2&&safe.width>185);
  r.UI.drawButton(r.context,b,'繼續夜行',{tone:'primary',size:18});
  assert.equal(r.texts.filter(t=>t.value==='繼續夜行').at(-1).x,safe.x);
  assert.ok(r.UI.buttonTextArea({id:'cards',x:615,y:22,w:125,h:38},'normal').width>95);
});
test('journey home uses Kaisei Decol engraving and arrow glyphs can rise optically',()=>{
  const r=loadUI(900,true),button={id:'map-home',x:18,y:18,w:104,h:40};
  const traces=[];
  r.context.fillText=(value,x,y)=>traces.push({value,x,y,font:r.context.font,fill:r.context.fillStyle});
  r.context.strokeText=(value,x,y)=>traces.push({value,x,y,stroke:r.context.strokeStyle});
  r.UI.drawButton(r.context,button,'← 首頁',{size:14,quiet:true,mapTypography:'title'});
  const home=traces.find(t=>t.value==='← 首頁'&&t.fill);
  assert.match(home.font,/Kaisei Decol/);
  assert.equal(home.fill,'#39261d');
  assert.ok(traces.some(t=>t.value==='← 首頁'&&t.stroke==='rgba(255,245,220,.86)'));
  traces.length=0;
  const arrow={id:'map-next',x:828,y:404,w:54,h:52};
  r.UI.drawButton(r.context,arrow,'▶',{size:19,quiet:true,mapTypography:'body'});
  const regular=traces.find(t=>t.value==='▶'&&t.fill).y;
  traces.length=0;
  r.UI.drawButton(r.context,arrow,'▶',{size:19,quiet:true,mapTypography:'body',visualOffsetY:-4});
  const raised=traces.find(t=>t.value==='▶'&&t.fill).y;
  assert.equal(raised,regular-4);
});
test('illustrated button hover and pressed render differently, disabled never depresses',()=>{
  const r=loadUI(900,true),b={id:'resume',x:310,y:180,w:280,h:44},fills=[],moves=[];
  r.context.fill=()=>fills.push(r.context.fillStyle);
  r.context.translate=(x,y)=>moves.push([x,y]);
  r.UI.setButtonHover('resume');r.UI.drawButton(r.context,b,'繼續夜行',{tone:'primary',focus:true});
  assert.ok(fills.includes('rgba(255,218,145,.15)'));
  fills.length=0;r.UI.pressButton('resume');
  r.UI.drawButton(r.context,b,'繼續夜行',{tone:'primary',focus:true});
  assert.ok(moves.some(([x,y])=>x===0&&y===2));
  assert.ok(fills.includes('rgba(53,29,22,.28)'));
  const before=moves.length;
  r.UI.drawButton(r.context,b,'繼續夜行',{tone:'primary',focus:true,disabled:true});
  assert.equal(moves.length,before);
});
test('both settlement portraits occupy two thirds of viewport height',()=>{
  const r=loadUI(900),frames=[];
  r.env.window.ART={player_win_v1:{naturalWidth:100},player_kneel_v1:{naturalWidth:100}};
  r.env.window.RENDERER={drawFrame:(...args)=>frames.push(args)};
  for(const state of ['won','lost'])r.UI.drawEndScreen(r.context,state,0,0,0,[]);
  for(const args of frames)assert.equal(args[6],400);
  assert.ok(frames[0][4]>=120,'victory portrait keeps its visible alpha bounds on-screen');
  assert.ok(frames[1][4]>=168,'kneeling portrait shifts right enough to avoid left-edge clipping');
});

test('settlement paints the character last and separates best record from delivery totals',()=>{
  const r=loadUI(900),paint=[];
  r.context.fillText=(value,x,y)=>{r.texts.push({value,x,y});paint.push(value);};
  r.env.window.ART={player_kneel_v1:{naturalWidth:100}};
  r.env.window.RENDERER={drawFrame:()=>paint.push('portrait')};
  r.UI.drawEndScreen(r.context,'lost',6570,4,0,[],0,{prevBest:52745,learning:{practiced:5,review:0,gained:4,lost:0}});
  assert.equal(paint.at(-1),'portrait');
  const best=r.texts.find(t=>t.value==='最高 52,745'),stat=r.texts.find(t=>t.value.includes('送達'));
  assert.ok(stat.y-best.y>=40);
});

test('settlement uses OFL MoonStars calligraphy for Chinese and all numerals',()=>{
  const r=loadUI(900,true),records=[];
  r.context.fillText=(value,x,y)=>records.push({value:String(value),font:r.context.font,x,y});
  r.UI.drawEndScreen(r.context,'lost',22710,29,0,[],0,{
    newBest:true,elapsedSeconds:587,
    learning:{independent:32,assisted:0,review:0}
  });
  const markers=['燈油已盡','22,710','新紀錄！','送達  29 件',
    '誤配  0 件','本局  09:47'];
  for(const label of markers){
    const rendered=records.find(t=>t.value===label);
    assert.ok(rendered,'end screen must render '+label);
    assert.match(rendered.font,/Yokai Trial MoonStars Kai T/,
      label+' should use the same calligraphic face including digits');
    assert.doesNotMatch(rendered.font,/Zen Maru Gothic/);
  }
  const learning=records.find(t=>t.value.includes('無提示答對 32 次'));
  assert.ok(learning);
  assert.match(learning.font,/Yokai Trial MoonStars Kai T/);
  const buttons=records.filter(t=>/重新開始|回旅路地圖|回首頁/.test(t.value));
  assert.ok(buttons.length>0);
  assert.ok(buttons.every(t=>t.font.includes('MoonStars Kai T')),
    'result screen buttons should not revert to rounded UI typography');
});

test('surge warning has just one short label',()=>{
  const r=loadUI(900);r.UI.drawSurgeWarning(r.context,1.2);
  assert.deepEqual([...new Set(r.texts.map(t=>t.value))],['百鬼夜行']);
});

test('surge warning uses soft edge gradients instead of a thick red frame',()=>{
  const src=fs.readFileSync('js/ui.js','utf8');
  assert.match(src,/const edgeDepth = Math\.max\(58,/);
  assert.match(src,/paintEdgeGlow\(/);
  const surge=src.slice(src.indexOf('function drawSurgeWarning'),src.indexOf('// 9. 關卡標題卡'));
  assert.doesNotMatch(surge,/strokeRect\(/);
  assert.doesNotMatch(surge,/lineWidth = 14/);
});

test('settlement offers three review words and retains the full mistake count on a small screen',()=>{
  const r=loadUI(568);r.env.window.innerWidth=568;r.env.window.innerHeight=320;
  vm.runInNewContext(fs.readFileSync('js/viewport.js','utf8'),r.env);
  const words=Array.from({length:5},(_,i)=>({jp:'かな'+i,zh:'中文'+i}));
  r.UI.drawEndScreen(r.context,'lost',0,0,5,words,0,{learning:{practiced:5,gained:0,lost:5,review:5}});
  for(const w of words.slice(0,3))assert.ok(r.texts.some(t=>t.value.includes(w.jp)),w.jp);
  for(const w of words.slice(3))assert.ok(!r.texts.some(t=>t.value.includes(w.jp)),w.jp);
  assert.ok(r.texts.some(t=>t.value.includes('共 5 字')));
  assert.equal(r.UI.reviewButtons(words).length,3);
});

test('mobile skill codex exposes every skill through pages and marks unavailable arrows',()=>{
  const r=loadUI(568);r.env.window.innerWidth=568;r.env.window.innerHeight=320;
  vm.runInNewContext(fs.readFileSync('js/viewport.js','utf8'),r.env);
  const count=Math.ceil(r.UI.CARD_LIST.length/r.UI.codexRows());
  for(let page=0;page<count;page++)r.UI.drawCodex(r.context,{get:()=>({ok:1,ng:0,box:2})},[],'cards',page);
  for(const c of r.UI.CARD_LIST)assert.ok(r.texts.some(t=>t.value===c.name),c.name);
  assert.equal(r.UI.codexButtons('cards',0,39).find(b=>b.id==='prev').disabled,true);
  assert.equal(r.UI.codexButtons('cards',count-1,39).find(b=>b.id==='next').disabled,true);
});

function mountWordGallery(env, marks) {
  env.URLSearchParams = URLSearchParams;
  env.localStorage = { getItem: () => JSON.stringify({ v: 1, marks: marks || {}, events: {} }), setItem() {} };
  env.location = { hostname: "127.0.0.1", search: "" };
  env.window.localStorage = env.localStorage;
  env.window.location = env.location;
  env.window.URLSearchParams = URLSearchParams;
  for (const file of ["words.js", "card-collection.js", "card-delivery-bridge.js", "card-gallery-model.js", "card-gallery-ui.js", "viewport.js"]) {
    vm.runInNewContext(fs.readFileSync("js/" + file, "utf8"), env);
  }
  env.window.CARD_COLLECTION = env.CARD_COLLECTION;
  env.window.CARD_DELIVERY = env.CARD_DELIVERY;
  env.window.CARD_GALLERY = env.CARD_GALLERY;
  env.window.CARD_GALLERY_UI = env.CARD_GALLERY_UI;
  if (env.VIEWPORT) env.window.VIEWPORT = env.VIEWPORT;
}

test('codex readings and translations use font-sized vertical separation',()=>{
  const r=loadUI(1920),labels=[];r.env.window.innerWidth=1920;r.env.window.innerHeight=1080;
  mountWordGallery(r.env, { "かさ": 4 });
  r.context.fillText=(value,x,y)=>labels.push({value,x,y,size:parseFloat(r.context.font.match(/([\d.]+)px/)[1])});
  r.UI.drawCodex(r.context,{get:()=>({ok:1,ng:0,box:1})},[],'words',0,false,'words',{filter:{by:'all',id:null},page:0});
  const jp=labels.find(t=>t.value==='かさ'),zh=labels.find(t=>t.value==='雨傘'&&t.y>jp.y);assert.ok(zh.y-jp.y>=zh.size);
});

test('new approved 900x1200 ending portraits render whole without stale crop',()=>{
  const r=loadUI(900),images=[];
  const won={naturalWidth:900,naturalHeight:1200},lost={naturalWidth:900,naturalHeight:1200};
  r.env.window.ART={player_win_v1:won,player_kneel_v1:lost};
  r.env.window.RENDERER={drawFrame:()=>{throw Error('new full art cannot use old crop');}};
  r.context.drawImage=(...args)=>images.push(args);
  for(const [state,art] of [['won',won],['lost',lost]]){
    images.length=0;r.UI.drawEndScreen(r.context,state,0,0,0,[]);
    const call=images.find(args=>args[0]===art);
    assert.ok(call,state+' illustration found');
    assert.equal(call.length,5,'full sprite uses uncut image');
    assert.equal(call[4],400,'correct viewport height');
    assert.ok(call[1]>=0&&call[1]+call[3]>210,'natural scroll overlap');
  }
});

test('settlement uses distinct victory and kneeling drawings, with original art fallback',()=>{
  const r=loadUI(900),images=[];r.context.drawImage=(...args)=>images.push(args);
  const base={naturalWidth:216,naturalHeight:352},won={naturalWidth:1024,naturalHeight:1536},lost={naturalWidth:1024,naturalHeight:1024};
  r.env.window.ART={player:base,player_win_v1:won,player_kneel_v1:lost};
  r.UI.drawEndScreen(r.context,'won',100,6,0,[]);assert.equal(images[0][0],won);
  images.length=0;r.UI.drawEndScreen(r.context,'lost',0,0,0,[]);assert.equal(images[0][0],lost);
  delete r.env.window.ART.player_kneel_v1;images.length=0;r.UI.drawEndScreen(r.context,'lost',0,0,0,[]);assert.equal(images[0][0],base);
  r.env.window.RENDERER={drawFrame:(ctx,img,key)=>images.push([img,key])};images.length=0;
  r.UI.drawEndScreen(r.context,'lost',0,0,0,[]);assert.equal(images[0][1],'player','fallback must use original crop coordinates');
});

test('menu loading progress and settlement star totals remain readable on compact screens',()=>{
  for(const width of [900,568]) {
    const r=loadUI(width);r.env.window.innerWidth=width;r.env.window.innerHeight=width===568?320:600;
    vm.runInNewContext(fs.readFileSync('js/viewport.js','utf8'),r.env);
    r.env.window.ART_PROGRESS={settled:4,total:18,failed:0};
    r.UI.drawMainMenu(r.context,{data:{}},0);
    assert.ok(r.texts.some(t=>t.value.includes('4 / 18')));
    r.texts.length=0;
    r.UI.drawEndScreen(r.context,'lost',100,2,2,[],0,{learning:{practiced:3,gained:1,lost:1,review:1}});
    assert.ok(r.texts.some(t=>t.value.includes('練習 3 字')&&t.value.includes('待複習 1 字')));
    assert.ok(r.texts.some(t=>t.value.includes('升星 +1')&&t.value.includes('降星 −1')));
  }
});

test('HUD bars reuse gradients and rebuild for changed transform, geometry, tone or canvas context',()=>{
  const r=loadUI(900);let made=0,m={a:1,b:0,c:0,d:1,e:0,f:0};
  const colors=[];
  r.context.getTransform=()=>m;
  r.context.createLinearGradient=()=>{made++;return {addColorStop:(p,c)=>colors.push(c)};};
  const draw=(ctx=r.context,oil=80)=>r.UI.drawHud(ctx,{x:0,y:0},oil,100,120,600,2,0,100,3,12,45,null,0,[],null,null,false,null,
    {x:810,y:420,r:38},{x:810,y:530,r:46},{x:848,y:14,w:38,h:52},{},{},{},0);
  draw();const first=made;draw();assert.equal(made,first,'unchanged bars must reuse gradients');
  draw(r.context,10);assert.equal(made,first+1);assert.ok(colors.includes('#922f36'));
  m={...m,a:2,d:2};const beforeScale=made;draw();assert.ok(made>=beforeScale+3);
  const beforeResize=made;r.env.window.innerWidth=844;r.env.window.innerHeight=390;
  vm.runInNewContext(fs.readFileSync('js/viewport.js','utf8'),r.env);draw();assert.ok(made>beforeResize);
  const other=loadUI(900).context;other.getTransform=()=>m;other.createLinearGradient=r.context.createLinearGradient;
  const beforeContext=made;draw(other);assert.ok(made>beforeContext);
});

test('pause and settlement use physical boards, buttons use chamfered wooden tags',()=>{
  const src=fs.readFileSync('js/ui.js','utf8');
  const buttons=src.slice(src.indexOf('function drawButton('),src.indexOf('function drawExitConfirm('));
  assert.match(buttons,/drawWoodTag\(ctx,b,tone,disabled,quiet\)/);
  assert.doesNotMatch(buttons,/roundRect\(/);
  assert.match(src,/drawWashiBoard\(ctx,panelX,panelY/);
  assert.match(src,/drawWashiBoard\(ctx,cardX,cardY/);
  assert.match(src,/if\(ledger\)\{/);
  const r=loadUI(568);
  let polygonSegments=0;
  r.context.lineTo=()=>polygonSegments++;
  r.UI.drawPauseMenu(r.context,false,1);
  assert.ok(polygonSegments>20,'wood placards and hand-bound noticeboard use cut-angle paths');
});

test('approved illustrated WebP art replaces procedural panels with genuine sliced illustrations',()=>{
  const r=loadUI(900,true), draws=[];
  r.context.drawImage=(...a)=>draws.push(a);
  r.UI.drawEndScreen(r.context,'lost',210,0,0,[]);
  assert.ok(draws.some(a=>a[0].src?.includes('result_panel.webp')),'settlement must draw illustrated result panel');
  assert.ok(draws.some(a=>a[0].src?.includes('button_')),'settlement buttons must use hand-painted artwork');
  draws.length=0;
  r.UI.drawPauseMenu(r.context,false,0);
  assert.ok(draws.some(a=>a[0].src?.includes('pause_panel.webp')),'pause should use the paper notice');
  assert.ok(draws.some(a=>a[0].src?.includes('button_primary.webp')),'primary action remains distinct');
});

test('approved pause composition retains the left courier and paper-menu serif',()=>{
  const r=loadUI(900,true),img={naturalWidth:720,naturalHeight:900},draws=[],fonts=[];
  r.env.window.ART={player_rest_v1:img};
  let requested=0;
  r.env.window.loadPauseRestArt=()=>requested++;
  r.context.drawImage=(...args)=>draws.push(args);
  r.context.fillText=(value,x,y)=>{if(['暫停','秘術卡片','繼續夜行'].includes(value))fonts.push({value,font:r.context.font,x,y});};
  r.UI.drawPauseMenu(r.context,false,0);
  assert.equal(requested,1,'rest art is requested lazily when pause menu opens');
  assert.ok(draws.some(a=>a[0]===img&&a[1]<470&&a[4]===455),'resting courier sits beside the paper board');
  assert.ok(!draws.some(a=>a[0].src?.includes('player_kneel_v1')),'failed-run sprite is never drawn on pause');
  assert.ok(fonts.some(t=>t.value==='暫停'&&t.font.includes('Serif TC')),'title uses calligraphic serif');
  assert.ok(fonts.some(t=>t.value==='秘術卡片'&&t.font.includes('Serif TC')),'button font remains in same family');
  assert.ok(fonts.some(t=>t.value==='暫停'&&t.x>450),'heading aligns with right-hand notice');
});

test('approved UI artwork is text-free WebP and stays under a 110 KB payload',()=>{
  const path=require('node:path');
  const dir='assets/img/ui';
  const names=['pause_panel','result_panel','button_primary','button_secondary','button_danger','title_tag'];
  let total=0;
  for(const name of names){
    const p=path.join(dir,name+'.webp');
    const bytes=fs.readFileSync(p);
    assert.equal(bytes.toString('ascii',0,4),'RIFF');
    assert.equal(bytes.toString('ascii',8,12),'WEBP');
    total+=bytes.length;
  }
  assert.ok(total<=110*1024,'new illustration payload must remain lightweight');
});

test('approved nine-slice and three-slice drawings remain valid on five device proportions',()=>{
  for(const [name,width,height] of [
    ['desktop',1440,810],['tablet-landscape',1024,768],['tablet-portrait',768,1024],
    ['phone-landscape',844,390],['phone-portrait',390,844]
  ]){
    const r=loadUI(width,true);
    r.env.window.innerWidth=width;r.env.window.innerHeight=height;
    vm.runInNewContext(fs.readFileSync('js/viewport.js','utf8'),r.env);
    const vp=r.env.window.VIEWPORT.get();
    assert.ok(vp.scale>0 && Number.isFinite(vp.scale),name+' scale');
    const draws=[];
    r.context.drawImage=(...args)=>draws.push(args);
    assert.doesNotThrow(()=>r.UI.drawPauseMenu(r.context,false,0),name+' pause');
    assert.doesNotThrow(()=>r.UI.drawEndScreen(r.context,'lost',210,0,0,[]),name+' result');
    assert.ok(draws.some(a=>a[0].src?.includes('pause_panel.webp')),name+' pause image');
    assert.ok(draws.some(a=>a[0].src?.includes('result_panel.webp')),name+' result image');
    for(const a of draws){
      if(!a[0].src?.includes('assets/img/ui/')||a.length!==9)continue;
      const [sx,sy,sw,sh,dx,dy,dw,dh]=a.slice(1);
      for(const value of [sx,sy,sw,sh,dx,dy,dw,dh])assert.ok(Number.isFinite(value),name+' finite slices');
      assert.ok(sw>0&&sh>0&&dw>0&&dh>0,name+' no degenerate slices');
      assert.ok(sx>=0&&sy>=0&&sx+sw<=a[0].naturalWidth+0.01&&sy+sh<=a[0].naturalHeight+0.01,name+' source bounds');
    }
  }
});

test('readability-first level-up only uses the scroll frame and reroll artwork across viewports',()=>{
  for (const [name,width,height] of [
    ['desktop',1440,810],['tablet-horizontal',1024,768],['tablet-vertical',768,1024],
    ['phone-horizontal',844,390],['phone-vertical',390,844]
  ]) {
    const r=loadUI(width,true),images=[];
    r.env.window.innerWidth=width;r.env.window.innerHeight=height;
    vm.runInNewContext(fs.readFileSync('js/viewport.js','utf8'),r.env);
    r.context.drawImage=(...args)=>images.push(args);
    r.UI.drawLevelUp(r.context,2,[
      {type:'weapon',id:'katana',n:'妖刀斬',s:'かたな',d:'雙刃交叉，距離 +16',levelText:'◆ 等級 1→2'},
      {type:'passive',id:'speed',n:'神足草履',s:'いどう',d:'移動速度 +15%',levelText:'◆ 體質修行'},
      {type:'passive',id:'oil',n:'添燈香油',s:'かいふく',d:'恢復燈油',levelText:'◆ 體質修行'}
    ],{katana:1},{katana:{zh:'妖刀斬'}},2,0,2,'gamepad');
    assert.ok(images.some(a=>a[0].src?.includes('result_panel.webp')),name+' main panel');
    assert.ok(!images.some(a=>a[0].src?.includes('button_primary.webp')),name+' no repeated ornate cards');
    assert.ok(images.some(a=>a[0].src?.includes('button_secondary.webp')),name+' reroll retains small painted control');
    for(const a of images.filter(a=>a[0].src?.includes('assets/img/ui/button_') || a[0].src?.includes('assets/img/ui/pause_panel') || a[0].src?.includes('assets/img/ui/result_panel') || a[0].src?.includes('assets/img/ui/title_tag'))){
      assert.equal(a.length,9,name+' source/destination slicing');
      const [sx,sy,sw,sh,dx,dy,dw,dh]=a.slice(1);
      assert.ok([sx,sy,sw,sh,dx,dy,dw,dh].every(Number.isFinite),name+' finite geometry');
      assert.ok(sw>0&&sh>0&&dw>0&&dh>0,name+' positive slice dimensions');
      assert.ok(sx>=0&&sy>=0&&sx+sw<=a[0].naturalWidth+0.1&&sy+sh<=a[0].naturalHeight+0.1,name+' source crop');
    }
  }
});

test('woodblock UI reuses a paper-wash panel instead of the old glass sheen',()=>{
  const src=fs.readFileSync('js/ui.js','utf8');
  assert.match(src,/木版畫共用框/);
  assert.match(src,/rgba\(223,199,150,\.065\)/);
  assert.doesNotMatch(src,/function sheen\(/);
  assert.match(src,/function levelUpLayout\(count\)/,'繪製與命中共用動態卡片 layout');
  const layout=loadUI(900).UI.levelUpLayout(3);
  assert.ok(layout.card.h>=44 && layout.card.y+3*layout.card.h+2*layout.card.gap<=layout.reroll.y,'三卡與重抽各自保留熱區');
  assert.doesNotMatch(src.slice(src.indexOf('function drawLevelUp('),src.indexOf('// 4.',src.indexOf('function drawLevelUp('))),/glassBox\(/);
  const illustrated=loadUI(900,true),images=[];
  illustrated.context.drawImage=(...args)=>images.push(args);
  illustrated.UI.drawLevelUp(illustrated.context,2,[
    {type:'weapon',id:'katana',n:'妖刀斬',s:'かたな',d:'向前斬擊',lv:1},
    {type:'passive',id:'shield',n:'神足草履',s:'いどう',d:'移動速度上升',lv:1}
  ],{katana:1},{katana:{zh:'妖刀斬'}},2,0,1,'gamepad');
  assert.ok(images.some(a=>a[0].src?.includes('result_panel.webp')),'level page uses approved washi scroll');
  assert.ok(!images.some(a=>a[0].src?.includes('button_primary.webp')),'no decorative full-width ribbons on choices');
  assert.ok(images.some(a=>a[0].src?.includes('button_secondary.webp')),'reroll retains a painted paper button');
  const levelPart=src.slice(src.indexOf('function drawLevelUp('),src.indexOf('// 4.',src.indexOf('function drawLevelUp(')));
  assert.match(levelPart,/levelFont\(18,"900"\)/,'名稱採可讀字級');
  assert.match(levelPart,/levelFont\(V.dSize,"700"\)/,'實際字級與量測選定值一致');
  assert.ok(illustrated.texts.some(x=>x.value.includes('左搖桿')),'Xbox button legend is visible');
  const r=loadUI(568);
  assert.doesNotThrow(()=>r.UI.drawLevelUp(r.context,2,[{type:'weapon',id:'katana',n:'妖刀斬',s:'かたな',d:'向前斬擊',lv:1}],{}, {},1));
});

test('small-screen level-up descriptions and settlement review lines keep readable spacing',()=>{
  const r=loadUI(568);r.env.window.innerWidth=568;r.env.window.innerHeight=320;
  vm.runInNewContext(fs.readFileSync('js/viewport.js','utf8'),r.env);
  const labels=[];r.context.measureText=value=>({width:[...String(value)].length*parseFloat(r.context.font.match(/([\d.]+)px/)[1])});
  r.context.fillText=(value,x,y)=>labels.push({value,x,y,size:parseFloat(r.context.font.match(/([\d.]+)px/)[1])});
  r.UI.drawLevelUp(r.context,3,[{type:'passive',id:'readability-fixture',n:'金剛結界',s:'けっかい',d:'恢復燈油並震退周圍妖怪'.repeat(6)}],{katana:1},{katana:{zh:'妖刀斬'}},2);
  const card=r.UI.levelUpLayout(1).card;
  const description=labels.filter(l=>l.x===card.x+12 && l.y>card.y && !l.value.startsWith('影響：')),name=labels.find(l=>l.value.startsWith('妖刀斬'));
  assert.ok(description.length>=2,'長效果文應真折行');
  assert.equal(description.map(l=>l.value).join(''),'恢復燈油並震退周圍妖怪'.repeat(6),'折行不得省略文案');
  for(let i=1;i<description.length;i++)assert.ok(description[i].y-description[i-1].y>=description[i-1].size,'行距不得壓住前一行');
  assert.ok(name.size*r.env.window.VIEWPORT.get().scale>=14);
  assert.ok(labels.find(l=>l.value==='金剛結界').size*r.env.window.VIEWPORT.get().scale>=14);
  labels.length=0;
  r.UI.drawEndScreen(r.context,'lost',100,2,2,Array.from({length:5},(_,i)=>({jp:'あいうえお'+i,zh:'複習字詞'})));
  // drawButton paints a shadow and foreground; inspect one label per button.
  const reviews=[...new Map(labels.filter(l=>l.value.includes('（複習字詞）')).map(l=>[l.value,l])).values()];
  assert.equal(reviews.length,3);
  for(let i=1;i<reviews.length;i++)assert.ok(reviews[i].x-reviews[i-1].x>=164);
  const buttons=r.UI.reviewButtons(Array.from({length:5},(_,i)=>({jp:'あいうえお'+i,zh:'複習字詞'})));
  assert.ok(buttons.every(b=>b.h>=44 && b.x>=0 && b.x+b.w<=900 && b.y+b.h<r.UI.END_BTNS[0].y));
});

function drawHudFixture(width, height, oil = 100, maxOil = 100, passives = {}, elapsed = 120) {
  const r = loadUI(width);r.env.window.innerWidth = width;r.env.window.innerHeight = height;
  vm.runInNewContext(fs.readFileSync('js/viewport.js','utf8'),r.env);
  const v=r.env.window.VIEWPORT,scale=v.get().scale,ctx=r.context,labels=[],rects=[],arcs=[],stack=[];
  r.env.document.getElementById=()=>({getContext:()=>ctx,getBoundingClientRect:()=>({width})});
  let state={x:0,y:0,s:1,font:'12px sans-serif',align:'left'};
  Object.defineProperty(ctx,'font',{get:()=>state.font,set:value=>state.font=value});
  Object.defineProperty(ctx,'textAlign',{get:()=>state.align,set:value=>state.align=value});
  ctx.save=()=>stack.push({...state});ctx.restore=()=>{state=stack.pop();};
  ctx.translate=(x,y)=>{state.x+=x*state.s;state.y+=y*state.s;};ctx.scale=s=>{state.s*=s;};
  const measure=value=>[...String(value)].reduce((sum,ch)=>sum+Number(state.font.match(/([\d.]+)px/)[1])*(ch.charCodeAt(0)>255?0.95:0.6),0);
  ctx.measureText=value=>({width:measure(value)});
  ctx.fillText=(value,x,y)=>{
    const w=measure(value)*state.s,left=state.x+x*state.s-(state.align==='center'?w/2:state.align==='right'?w:0);
    labels.push({value:String(value),left,right:left+w,y:state.y+y*state.s,cssSize:Number(state.font.match(/([\d.]+)px/)[1])*state.s*scale});
  };
  ctx.roundRect=(x,y,w,h)=>rects.push({x:state.x+x*state.s,y:state.y+y*state.s,w:w*state.s,h:h*state.s,fill:ctx.fillStyle});
  ctx.arc=(x,y,r)=>arcs.push({x:state.x+x*state.s,y:state.y+y*state.s,r:r*state.s});
  const bounds=v.hudBounds();
  r.UI.drawHud(ctx,{x:0,y:0},oil,maxOil,elapsed,600,1,0,50,3,12,45,null,0,[],null,null,true,null,
    {x:bounds.right-138,y:bounds.bottom-180,r:38},{x:bounds.right-138,y:bounds.bottom-70,r:46},
    {x:bounds.right-52,y:bounds.top+14,w:38,h:52},
    {katana:1,fire:4,boom:5,needle:2},{katana:{},fire:{},boom:{},needle:{}},passives,0);
  return {labels,rects,arcs,bounds,scale,quiz:r.UI.bossQuizLayout(3)};
}

test('oil numbers and bar remain prominent and low-oil warning uses capacity ratio',()=>{
  for(const [width,height] of [[900,600],[844,390],[667,375],[568,320],[800,600],[1920,1080]]) {
    const r=drawHudFixture(width,height,39,160),number=r.labels.find(t=>t.value==='39/160');
    assert.ok(number.cssSize>=18,`${width}: oil number size`);
    const bar=r.rects.find(b=>b.fill==='#1c1814');assert.ok(bar.h*r.scale>=12);assert.ok(bar.w>=180);
    assert.ok(!r.labels.some(t=>t.value==='低油！'||t.value==='燈油'),'oil is shown by icon and bar, not explanatory text');
  }
});

test('diegetic lantern grows on phone landscape, keeps tablet scale, and swings as one assembly',()=>{
  for(const [width,height,expectedH] of [[844,390,190],[1024,768,168]]) {
    const r=loadUI(width);r.env.window.innerWidth=width;r.env.window.innerHeight=height;
    vm.runInNewContext(fs.readFileSync('js/viewport.js','utf8'),r.env);
    r.env.window.UI_THEME='diegetic';
    const art={complete:true,naturalWidth:1086,naturalHeight:1448};
    r.env.window.ART={hud_lantern_oil:art};
    const images=[],turns=[],labels=[];
    r.context.drawImage=(...args)=>images.push(args);
    r.context.rotate=a=>turns.push(a);
    r.context.fillText=(value,x,y,maxWidth)=>labels.push({value:String(value),font:r.context.font,maxWidth});
    const bounds=r.env.window.VIEWPORT.hudBounds();
    r.UI.drawHud(r.context,{x:0,y:0},100,100,120,600,0,0,0,1,0,30,null,0,[],null,null,true,null,
      {x:bounds.right-138,y:bounds.bottom-180,r:38},{x:bounds.right-138,y:bounds.bottom-70,r:46},
      {x:bounds.right-52,y:bounds.top+14,w:38,h:52},{},{},{},0,6,0,1.8,false,{time:1.234,lanternHit:.7});
    const lantern=images.find(args=>args[0]===art);
    assert.ok(lantern,`${width}: lantern art is rendered`);
    assert.equal(Math.round(lantern[4]),expectedH,`${width}: responsive lantern height`);
    assert.ok(turns.some(a=>Math.abs(a)>.001),`${width}: whole lantern has secondary swing`);
    const value=labels.find(t=>t.value==='100/100'),fontSize=Number(value.font.match(/([\d.]+)px/)[1]);
    assert.ok(fontSize*r.env.window.VIEWPORT.get().scale<=15,`${width}: oil digits stay visually compact`);
  }
});

test('diegetic radar uses illustrated frame with responsive phone and tablet sizing',()=>{
  for(const [width,height,expectedSize] of [[844,390,190],[1180,820,174]]) {
    const r=loadUI(width);r.env.window.innerWidth=width;r.env.window.innerHeight=height;
    vm.runInNewContext(fs.readFileSync('js/viewport.js','utf8'),r.env);
    r.env.window.UI_THEME='diegetic';
    const lantern={complete:true,naturalWidth:1086,naturalHeight:1448};
    const radar={complete:true,naturalWidth:1254,naturalHeight:1254};
    r.env.window.ART={hud_lantern_oil:lantern,hud_radar_frame:radar};
    const images=[];r.context.drawImage=(...args)=>images.push(args);
    const bounds=r.env.window.VIEWPORT.hudBounds();
    r.UI.drawHud(r.context,{x:0,y:0,faceAng:.4},100,100,120,600,2,0,345,1,0,30,null,0,[],null,null,true,null,
      {x:bounds.right-138,y:bounds.bottom-180,r:38},{x:bounds.right-138,y:bounds.bottom-70,r:46},
      {x:bounds.right-52,y:bounds.top+14,w:38,h:52},{},{},{},0,6,0,1.8,false,{time:1.234});
    const frame=images.find(args=>args[0]===radar);
    assert.ok(frame,`${width}: illustrated radar frame is rendered`);
    assert.equal(Math.round(frame[3]),expectedSize,`${width}: radar frame width`);
    assert.equal(Math.round(frame[4]),expectedSize,`${width}: radar frame height`);
    assert.ok(r.texts.some(t=>t.value==='8:00'),`${width}: remaining time is integrated into radar`);
    assert.ok(r.texts.some(t=>t.value==='2/6'),`${width}: delivery progress sits with radar`);
    assert.ok(r.texts.some(t=>t.value==='345'),`${width}: score sits with radar`);
    const status=r.texts.filter(t=>t.value==='2/6'||t.value==='345');
    assert.ok(status.every(t=>t.y>=frame[2]+frame[4]-8),`${width}: stats tuck tightly beneath the radar without a separate panel`);
  }
});

test('diegetic radar phase 2 keeps the clock outside navigation content and preserves integrated status',()=>{
  const src=fs.readFileSync('js/ui.js','utf8');
  assert.match(src,/const ringR = size \* 0\.56/,'time marker rides beyond the decorative rim');
  assert.match(src,/const crescentTipX = mx \+ markerR \* 0\.38/,'moon uses a single-sided crescent silhouette');
  assert.match(src,/const mapR = size \* 0\.365/,'radar content fills the central aperture');
  assert.doesNotMatch(src,/for \(let i = 0; i <= 10; i\+\+\)/,'extra hour ticks are removed');
  assert.match(src,/const sweepA = \(time \* 0\.72\)/,'radar sweep is active');
  assert.match(src,/const pulsePhase = \(time \* 1\.65\) % 1/,'danger pulse is active');
  assert.match(src,/const dawnGlow = clamp\(\(dawnProgress - 0\.62\) \/ 0\.38/,'dawn glow is active');
  assert.match(src,/const DIEGETIC_QUEST_BOARD_ENABLED = false/,'placeholder quest board stays disabled');
  assert.match(src,/const DIEGETIC_SKILL_FAN_ENABLED = true/,'hand-painted skill fan is enabled');
  assert.match(src,/hud_skill_fan/,'hand-painted fan asset is preferred');
  assert.match(src,/const drawW = 220/,'fan uses a bounded responsive draw size');
  assert.match(src,/const fanBottomY = 66/,'fan is lifted clear of the EXP bar');
  assert.match(src,/const levelProgress = clamp\(lvl \/ 5, 0, 1\)/,'all five skill levels get visible ring progress');
  assert.match(src,/const levelColors = \["#9eb7c2", "#d96c55", "#6dbb91", "#6cb9d2", "#c9a7e6"\]/,'skill levels use distinct subdued Japanese color cues');
  assert.match(src,/const breathe = motion \? \(0\.5 \+ 0\.5 \* pulse/,'skill level ring has a restrained breathing glow');
  assert.match(src,/ctx\.arc\(sx, sy, levelR, levelArcStart, levelArcStart \+ levelArcSweep\)/,'skill level is drawn around the orb');
  assert.match(src,/ctx\.arc\(beadX, beadY,/,'skill level arc ends in a readable bead');
  assert.doesNotMatch(src,/roundRect\(sx - 19, sy \+ 17, 38, badgeH/,'diegetic fan no longer uses level badges');
  assert.match(src,/\[0\.783, 0\.803\]/,'fifth fan aperture is reserved');
  assert.match(src,/第五洞保留為未解鎖槽/,'fifth aperture remains locked');
  assert.match(src,/drawBossBar\(ctx,layout\.bar\.x,layout\.bar\.y,layout\.bar\.w/,'王戰血條獨立置中於答題板下方');
});

test('diegetic delivery guidance uses original radar icons and an omamori hint',()=>{
  const src=fs.readFileSync('js/ui.js','utf8');
  assert.match(src,/function drawRadarPickupIcon\(/,'pickup radar icon is custom vector art');
  assert.match(src,/function drawRadarDeliverySeal\(/,'delivery radar icon is custom vector art');
  assert.match(src,/function drawDiegeticOmamoriHint\(/,'delivery hint uses an omamori');
  assert.match(src,/hud_omamori_hint_listen/,'hand-painted omamori asset is preferred');
  assert.doesNotMatch(src,/const cost = stage === 0/,'hint cost is not permanently printed on the omamori');
  assert.match(src,/if \(diegetic && job && !bossHunt\)/,'omamori hit area only moves beside lantern for active deliveries');
  assert.match(src,/Math\.sin\(p \* Math\.PI \* 5\)/,'omamori enters with a damped multi-swing pendulum');
  assert.match(src,/const dropY = -14 \* \(1 - easeOut\)/,'omamori slides down while swinging in');
  assert.match(src,/\(nowMs - omamoriEnterAtMs\) \/ 520/,'omamori entry settles in about half a second');
  assert.match(src,/HINT_BTN\.w = compactLandscape \? 50 : 43/,'omamori is larger on phone and tablet');
  assert.match(src,/if \(!diegetic\) \{\r?\n\s*const remaining = Math\.round/,'diegetic active delivery no longer draws the legacy cargo cue or compass arrow');
  assert.match(src,/else if \(!diegetic\) \{\r?\n\s*\/\/ 沒有進行中的委託/,'classic alone keeps the old pickup arrow prompt');
});

test('HUD skill badges are readable and their labels fit their backing rectangles',()=>{
  for(const [width,height] of [[900,600],[844,390],[667,375],[568,320],[800,600],[1920,1080]]) {
    const r=drawHudFixture(width,height,160,160,{shield:6,dmg:1.9,rate:2,crit:2,spd:2,dash:2,mag:2});
    const badges=r.labels.filter(t=>/^L\d+$|^MAX$|^×\d+$/.test(t.value));assert.ok(badges.length>=4);
    for(const text of badges) {
      assert.ok(text.cssSize>=14,`${width}: ${text.value} size`);
      assert.ok(r.rects.some(b=>text.left>=b.x && text.right<=b.x+b.w+1e-8 && text.y>=b.y && text.y<=b.y+b.h),`${width}: ${text.value} backing`);
      assert.ok(text.right<=r.bounds.right-180,`${width}: control clearance`);
    }
  }
});

test('passive overflow discloses the exact hidden count and vanishes when everything fits',()=>{
  const all={shield:6,dmg:1.9,rate:2,crit:2,spd:2,dash:2,mag:2};
  for(const [width,height] of [[900,600],[844,390],[667,375],[568,320],[800,600],[1920,1080]]) {
    const r=drawHudFixture(width,height,160,160,all),shown=r.labels.filter(t=>/^×\d+$/.test(t.value)).length;
    const overflow=r.labels.find(t=>/^＋\d+$/.test(t.value));
    assert.equal(shown+(overflow?Number(overflow.value.slice(1)):0),8);
    if(width===1920)assert.equal(overflow,undefined);
    const empty=drawHudFixture(width,height);assert.ok(!empty.labels.some(t=>/^＋\d+$/.test(t.value)));
    const single=drawHudFixture(width,height,100,100,{shield:2});assert.equal(single.labels.filter(t=>/^×\d+$/.test(t.value)).length,1);
    assert.ok(!single.labels.some(t=>/^＋\d+$/.test(t.value)));
  }
});

test('opening touch joystick guidance stays above the taller skill footer',()=>{
  for(const [width,height] of [[844,390],[667,375],[568,320]]) {
    const r=drawHudFixture(width,height,100,100,{},0),hint=r.arcs.find(a=>a.r===52);
    const max=r.labels.find(t=>t.value==='MAX');
    const backing=r.rects.find(b=>max.left>=b.x && max.right<=b.x+b.w && max.y>=b.y && max.y<=b.y+b.h);
    assert.ok(hint.y+hint.r+8<=backing.y-backing.w,`${width}: hint/footer clearance`);
  }
});

test('Boss quiz and health bar clear the skill fan horizontally, even beside its tall artwork',()=>{
  for(const [width,height] of [[900,600],[844,390],[667,375],[568,320],[800,600],[1920,1080]]) {
    const r=drawHudFixture(width,height);
    assert.ok(r.quiz.x>=r.bounds.left+280,`${width}: Boss panel must clear the fan's full width`);
    assert.ok(r.quiz.bar.x>=r.bounds.left+280,`${width}: Boss bar must clear fan`);
    assert.ok(r.quiz.bar.y>=r.quiz.y+r.quiz.h+8,`${width}: quiz and bar are separate`);
    assert.ok(r.quiz.bar.y+r.quiz.bar.h<=r.bounds.bottom-50,`${width}: bar clears bottom EXP line`);
    assert.ok(r.quiz.y>=r.bounds.top);
  }
});

test('Boss quiz geometry fits the viewport above the bottom HUD with shared hit targets',()=>{
  for(const [width,height] of [[1920,1080],[844,390],[900,600],[800,600]]) for(const n of [2,3]) {
    const {UI,env}=loadUI(width);env.window.innerWidth=width;env.window.innerHeight=height;
    vm.runInNewContext(fs.readFileSync('js/viewport.js','utf8'),env);
    const bounds=env.window.VIEWPORT.hudBounds(),scale=env.window.VIEWPORT.get().scale;
    const layout=UI.bossQuizLayout(n);
    assert.ok(layout.x>=bounds.left && layout.x+layout.w<=bounds.right);
    assert.ok(layout.x>=bounds.left+280); // Keep clear of fan, even with long tassels.
    assert.ok(layout.x+layout.w<=bounds.right-208); // Keep clear of pickup/dash circles and their pointer margin.
    assert.ok(layout.y>=bounds.top && layout.y+layout.h<bounds.bottom-62);
    assert.ok(layout.bar.x>=layout.x && layout.bar.x+layout.bar.w<=layout.x+layout.w);
    assert.ok(layout.bar.y>=layout.y+layout.h+8 && layout.bar.y+layout.bar.h<=bounds.bottom-50);
    assert.equal(layout.options.length,n);
    for(const b of layout.options) {
      assert.ok(b.x>=layout.x && b.x+b.w<=layout.x+layout.w);
      assert.ok(b.y>=layout.y && b.y+b.h<=layout.y+layout.h);
      assert.ok(b.h*scale>=44);
    }
  }
});

test('readableFont uses viewport scale without DOM geometry reads',()=>{
  const {UI,env}=loadUI();env.window.VIEWPORT={get:()=>({scale:0.65})};
  env.document.getElementById=()=>{throw new Error('unnecessary DOM read');};
  assert.match(UI.readableFont(12),/22px/);
});

test('hint sentences wrap without truncation and retain readable font size',()=>{
  const {UI,context,texts}=loadUI();const sentence='さかな　さかなをたべます。';
  UI.drawHintText(context,sentence,0,0,140);
  assert.equal(texts.map(t=>t.value).join(''),sentence);assert.ok(texts.length>1);
});

test('settlement counts distinct mistaken words and discloses only truncated reviews',()=>{
  const words=Array.from({length:7},(_,i)=>({jp:`錯詞${i}`,zh:`意思${i}`}));
  for(const width of [844,1920]) for(const state of ['lost','won']) for(const count of [0,1,5,7]) {
    const {UI,context,texts}=loadUI(width);
    const misses=words.slice(0,count);
    if(count) misses.push(words[0]); // Repeated mistakes must not inflate the distinct-word total.
    UI.drawEndScreen(context,state,400,2,0,misses);
    const labels=texts.map(t=>t.value);
    if(state === 'lost') {
      if(count) {
        const expected=`今夜記錯的字：共 ${count} 字・可選三詞回聽`;
        assert.ok(labels.includes(expected),`${width}/${state}/${count}: ${expected}`);
        for(let i=0;i<Math.min(count,3);i++) assert.ok(labels.some(v=>v.includes(words[i].jp)));
        for(let i=3;i<count;i++) assert.ok(!labels.some(v=>v.includes(words[i].jp)));
        assert.equal(UI.reviewButtons(misses).length,Math.min(count,3));
      } else {
        assert.ok(!labels.some(v=>v.includes('今夜記錯')));
      }
      assert.equal(UI.endScreenButtons(state).length, 3);
    } else {
      // won 契約：只有「回旅路地圖」一顆按鈕，不揭露亦不繪製記錯字回顧列
      assert.ok(!labels.some(v=>v.includes('今夜記錯')), `${width}/${state}/${count}: won 不應顯示記錯回顧標題`);
      assert.ok(!labels.some(v=>words.some(w=>v.includes(w.jp))), `${width}/${state}/${count}: won 不應繪製回顧單字按鈕`);
      assert.equal(UI.endScreenButtons(state).length, 1);
      assert.equal(UI.endScreenButtons(state)[0].id, 'world');
      assert.equal(UI.reviewButtons(misses).length, Math.min(count,3));
    }
    assert.ok(!labels.some(v=>count<=5 && v.includes('僅顯示')));
  }
});

test('every second-stage Boss question has Chinese meaning even without Emoji support', () => {
  const content = require('../js/words.js');
  for (const word of content.getStageWords('rain-port')) {
    const { UI, context, texts } = loadUI();
    UI.drawBossQuiz(context, { word, ans: [word, word, word], lock: 0 });
    assert.ok(texts.some(t => t.value === `${word.zh}　→　？`), word.jp);
    if (word.cue !== 'emoji') assert.ok(!texts.some(t => t.value === word.icon), word.jp);
  }
});

test('settlement shows unique delivery and Boss corrections without changing misdelivery count',()=>{
  const {UI,context,texts}=loadUI(844);
  const words=[{jp:'ねこ',zh:'貓'},{jp:'あめ',zh:'雨'}];
  UI.drawEndScreen(context,'lost',0,0,1,[words[0],words[1],words[1]]);
  assert.ok(texts.some(t=>t.value==='今夜記錯的字：共 2 字・可選三詞回聽'));
  const reviewButtons=UI.reviewButtons([words[0],words[1],words[1]]);
  for(const w of words) {
    assert.equal(reviewButtons.filter(b=>b.word.jp===w.jp).length,1);
    assert.ok(texts.some(t=>t.value===`${w.jp}（${w.zh}）`));
  }
  assert.ok(!texts.some(t=>/連擊|連答|連續答對/.test(t.value)));
  assert.ok(texts.some(t=>t.value==='送達  0 件'));assert.ok(texts.some(t=>t.value==='誤配  1 件'));
});

test('direction arrows rotate in place inside the task area instead of travelling along the screen edge',()=>{
  const {UI,context}=loadUI(844);const turns=[];context.rotate=a=>turns.push(a);
  const word=require('../js/words.js').getAllWords()[0];
  const job={word,to:{x:100,y:100},hintStage:0,showMeaningT:0};
  const draw=(job,extra,hunt)=>UI.drawHud(context,{x:0,y:0},100,100,0,600,0,0,0,1,0,30,job,0,[],null,null,false,null,{x:810,y:420,r:38},{x:810,y:530,r:46},{x:848,y:14,w:38,h:52},{},{},{},0,6,1.2,1.8,hunt,extra);
  draw(job,{guideAngle:1.234},false);assert.ok(turns.includes(1.234));
  turns.length=0;draw(null,{bossAngle:-2.5},true);assert.equal(turns.filter(a=>a===-2.5).length,2);
  turns.length=0;draw(null,{},false);assert.ok(!turns.includes(undefined)&&!turns.some(Number.isNaN)); // 沒有目標時不畫箭頭
});

test('parcel icon is the system emoji and no hand-drawn house-like cargo glyph remains',()=>{
  const {UI,context,texts}=loadUI(844);UI.drawActionIcon(context,'pickup',10,10,10);
  assert.ok(texts.some(t=>t.value==='📦'));
});

test('HUD shows level as a bottom edge strip and drops combo, shield and caption boxes',()=>{
  for(const [width,height] of [[900,600],[844,390],[1920,1080]]) {
    const r=drawHudFixture(width,height);
    assert.ok(r.labels.some(t=>t.value==='Lv.3'));
    assert.ok(!r.labels.some(t=>/連擊|連續答對|結界護盾/.test(t.value)||t.value==='12/45'));
    assert.ok(!r.labels.some(t=>/pt$|取貨|配達/.test(t.value)),'icons replace caption text');
  }
});

test('every live vocabulary HUD uses meaning before hints and written correction only after explicit assistance',()=>{
  for(const word of require('../js/words.js').getAllWords()) {
    const {UI,context,texts}=loadUI(844);
    const job={word,to:{x:100,y:100},hintStage:0,showMeaningT:0};
    const draw=()=>UI.drawHud(context,{x:0,y:0},100,100,0,600,0,0,0,1,0,30,job,0,[],null,null,false,null,{x:810,y:420,r:38},{x:810,y:530,r:46},{x:848,y:14,w:38,h:52},{},{},{},0);
    draw();assert.ok(texts.some(t=>t.value===word.zh));
    assert.ok(!texts.some(t=>String(t.value).includes(word.jp)),word.jp);
    texts.length=0;job.hintStage=2;job.showMeaningT=3;job.assisted=true;draw();
    assert.ok(texts.some(t=>String(t.value).includes(word.jp)),word.jp);
  }
});

test('north and south have distinct text cues and unknown images retain meaning', () => {
  const content = require('../js/words.js');
  const { UI, context, texts } = loadUI();
  for (const jp of ['きた', 'みなみ']) UI.drawWordCue(context, content.getStageWords('rain-port').find(w => w.jp === jp), 0, 0);
  UI.drawWordCue(context, {zh:'新詞'}, 0, 0);
  assert.deepEqual(texts.map(t => t.value), ['北方', '南方', '新詞']);
});
test('mobile body text renders at approximately 14 CSS pixels', () => {
  for (const width of [480, 585, 667, 844]) {
    const { UI } = loadUI(width);
    const size = Number(UI.readableFont(12).match(/(\d+)px/)[1]);
    assert.ok(size * width / 900 >= 14);
  }
});
test('word codex pages follow delivery marks and do not print examples or emoji', () => {
  const store = { get: () => ({ ok: 9, ng: 0, box: 4 }) };
  const locked = loadUI();
  mountWordGallery(locked.env, { "ねこ": 2 });
  locked.UI.drawCodex(locked.context, store, [{ jp: "ねこ", zh: "貓", icon: "🐱", example: "れいぶん" }], "words", 0, true);
  const masked = locked.texts.map(t => t.value);
  assert.ok(masked.includes("鎖"));
  assert.ok(masked.includes("2/4"));
  assert.ok(!masked.includes("ねこ"));
  assert.ok(!masked.includes("貓"));
  assert.ok(!masked.includes("🐱"));
  assert.ok(!masked.includes("れいぶん"));
  const shown = loadUI();
  mountWordGallery(shown.env, { "ねこ": 4 });
  shown.UI.drawCodex(shown.context, store, [], "words", 0, true, "words", { filter: { by: "all", id: null }, page: 0 });
  const open = shown.texts.map(t => t.value);
  assert.ok(open.includes("ねこ"));
  assert.ok(open.includes("貓"));
  assert.ok(open.includes("4/4"));
  assert.ok(open.includes("待解鎖插畫"));
  assert.ok(!open.includes("🐱"));
  assert.ok(!open.includes("名詞"));
});
test('delivery marks open a word card and learning stars do not', () => {
  const word = { jp: 'ねこ', zh: '貓', icon: '🐱', cue: 'emoji' };
  const hidden = { get: () => ({ ok: 4, ng: 0, box: 4 }) };
  const { UI, context, texts, env } = loadUI();
  mountWordGallery(env, {});
  UI.drawCodex(context, hidden, [word], 'words', 0, true);
  const masked = texts.map(t => t.value);
  assert.ok(masked.includes('鎖'));
  assert.ok(masked.includes('0/4'));
  assert.ok(!masked.includes('ねこ'));
  assert.ok(!masked.includes('貓'));
  assert.ok(!masked.includes('🐱'));
  const shown = loadUI();
  mountWordGallery(shown.env, { 'ねこ': 4 });
  shown.UI.drawCodex(shown.context, { get: () => ({ ok: 0, ng: 0, box: 0 }) }, [word], 'words', 0, true);
  const open = shown.texts.map(t => t.value);
  assert.ok(open.includes('ねこ'));
  assert.ok(open.includes('貓'));
  assert.ok(open.includes('4/4'));
  assert.ok(!open.includes('🐱'));
});
test('emoji cues use the system emoji glyph', () => {
  const ui = fs.readFileSync('js/ui.js', 'utf8');
  assert.ok(ui.includes("'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji'"));
  for (const word of require('../js/words.js').getAllWords().filter(w => w.cue === 'emoji')) {
    const { UI, context, texts } = loadUI();
    UI.drawWordCue(context, word, 12, 12, 28);
    assert.ok(texts.some(t => t.value === word.icon), word.jp);
  }
});
test('desktop HUD exposes the same dash cooldown seconds as mobile', () => {
  const { UI, context, texts } = loadUI(1200);
  UI.drawHud(context, { x: 0, y: 0 }, 100, 100, 2, 600, 0, 0, 0, 1, 0, 30, null, 0, [], null, null, false, null, { x:810,y:420,r:38 }, { x:810,y:530,r:46 }, { x:848,y:14,w:38,h:52 }, {}, {}, {}, 0, 6, 1.2, 1.8);
  assert.ok(texts.some(t => t.value === '1.2s'));
});

test('tutorial copy follows live bindings and never embeds any current answer',()=>{
  const {UI,env}=loadUI();
  env.localStorage={getItem:()=>null,setItem(){}};
  vm.runInNewContext(fs.readFileSync('js/controls.js','utf8'),env);
  env.window.CONTROLS.preset('left');
  assert.ok(UI.tutorialCopy('pickup','keyboard')[2].includes('U取貨'));
  env.window.CONTROLS.bind('interact','KeyT');
  assert.ok(UI.tutorialCopy('pickup','keyboard')[2].includes('T取貨'));
  assert.ok(UI.tutorialCopy('listen','keyboard')[2].includes('O是答題輔助'));
  const words=require('../js/words.js').getAllWords();
  for(const mode of ['keyboard','gamepad','touch']) for(const id of ['pickup','listen','delivery','dash','boss']) {
    const text=UI.tutorialCopy(id,mode).join(' ');
    assert.ok(words.every(w=>!text.includes(w.jp)), `${id}/${mode}`);
  }
  assert.ok(UI.tutorialCopy('delivery','touch')[2].includes('0.65'));
  assert.ok(UI.tutorialCopy('listen','gamepad')[2].includes('第一階免費'));
  assert.ok(UI.tutorialCopy('listen','gamepad')[2].includes('不升星'));
  assert.ok(UI.tutorialCopy('boss','gamepad')[2].includes('LB／RB／Y'));
  assert.ok(UI.tutorialCopy('pickup','touch')[2].includes('右側取貨鈕'));
});
test('all tutorial text and buttons stay within mobile card without Emoji rendering',()=>{
  for(const id of ['pickup','listen','delivery','dash','boss']) {
    const {UI,context,texts}=loadUI(844);
    UI.drawTutorial(context,{id,replay:false,focus:0},'touch');
    assert.ok(texts.every(t=>t.y>=115 && t.y<=490));
    assert.ok(texts.filter(t=>t.y>=211&&t.y<360).every(t=>t.y<345));
    assert.ok(UI.TUTORIAL_BTNS.every(b=>b.h*390/600>=44));
    assert.ok(!texts.some(t=>/[💡👁🎴📜]/u.test(t.value)));
  }
});
test('Boss option badges follow active keyboard, gamepad or touch input',()=>{
 for(const [mode,label] of [['keyboard','1 題詞'],['gamepad','LB 題詞'],['touch','題詞']]) {
  const {UI,context,texts}=loadUI();
  UI.drawBossQuiz(context,{word:{zh:'語意',cue:'text'},ans:[{jp:'題詞'}],lock:0},mode);
  assert.ok(texts.some(t=>t.value===label),mode);
 }
});
