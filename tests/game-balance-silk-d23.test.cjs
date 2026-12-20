"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const crypto=require("node:crypto");
const devMode=require("../js/dev-mode.js");
const root=path.resolve(__dirname,"..");

const west={x0:-102,x1:-85,y0:-210,y1:210};
const east={x0:75,x1:94,y0:-203,y1:197};
const castFrom={x:6,y:-11};
const mob=(x,y,type="ghost",extra={})=>({x,y,type,hp:50,...extra});
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const end=f=>({x:f.x+Math.cos(f.angle)*f.length,y:f.y+Math.sin(f.angle)*f.length});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const launches=fx=>fx.filter(f=>f.event==="launch");

function fixture(variant="E1",solids=[],level=5,location) {
  const manifests=[];
  const host=vm.createContext({window:{location,DEV_MODE:devMode},URLSearchParams,fetch:async file=>{
    manifests.push(file);
    return {ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(root,file),"utf8"))};
  },Image:class {
    complete=true;naturalWidth=512;naturalHeight=32;
  }});
  for (const file of ["game-skill-fields","game-silk-art","game-skill-expansion"]) {
    vm.runInContext(fs.readFileSync(path.join(root,"js",file+".js"),"utf8"),host,{filename:file+".js"});
  }
  const {GAME_SKILL_EXPANSION:game,GAME_SKILL_FIELDS:review,GAME_SILK_ART:api}=host.window;
  const blocked=(x,y,r)=>solids.some(b=>x+r>b.x0 && x-r<b.x1 && y+r>b.y0 && y-r<b.y1);
  const spec=game.spec("spider_silk",level);
  const area=review.webArea({player:castFrom,solids,blocked},spec);
  const options={variant,area,castFrom,level,solids,blocked};
  const plan=api.create(options);
  return {game,api,review,area,plan,options,manifests,show:(age,actors=[])=>api.visuals(plan,age,actors,.60)};
}

test("E2 chooses three distinct legal, non-collinear native face contacts in a lane",()=>{
  const {plan,options,api}=fixture("E2",[west,east]);
  assert.equal(plan.variant,"E2");
  const [a,b,c]=plan.tips;
  assert.ok(Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x))>1);
  for (const p of plan.tips) {
    assert.ok(!options.blocked(p.x,p.y,2));
    assert.ok(options.solids.some(w=>p.y>=w.y0 && p.y<=w.y1 &&
      (p.x===w.x0-3 || p.x===w.x1+3) || p.x>=w.x0 && p.x<=w.x1 &&
      (p.y===w.y0-3 || p.y===w.y1+3)));
  }
  assert.deepEqual(api.create({...options,solids:[east,west]}).tips,plan.tips);
  assert.equal(api.create({...options,variant:"E1"}).variant,"E1");
});

test("E2 falls back to the same E1 drawing for open ground, one face, blocked or unverified contacts",()=>{
  for (const solids of [[],[west],[west,east]]) {
    const {options,api}=fixture("E2",solids);
    // A single long face supplies several contacts, but they are collinear.
    // For the two-wall case accept exactly two real sites.
    const filtered=solids.length===2 ? {...options,blocked:(x,y)=>!(x===east.x0-3 && [east.y0,east.y1].includes(y))} : options;
    const plan=api.create(filtered),baseline=api.create({...filtered,variant:"E1"});
    assert.equal(plan.variant,"E1");
    for (const t of [0,.20,.41,.8]) assert.deepEqual(api.visuals(plan,t,[],.60),api.visuals(baseline,t,[],.60));
    assert.equal(api.create({...options,blocked:undefined}).variant,"E1");
  }
});

test("the D2.2 control polygon and affected population survive every reveal and the raster cache",()=>{
  const {area,review,show}=fixture("E2",[east,west]);
  const original=JSON.stringify(area),actors=[];
  for (let x=area.x0-15;x<=area.x1+15;x+=17)
    for (let y=area.y0-15;y<=area.y1+15;y+=26) actors.push(Object.freeze(mob(x,y)));
  const expected=actors.filter(e=>review.insideWeb(area,e));
  const stages=[];
  for (const t of [0,.20,.41,.8]) {
    const fx=show(t,actors),layer=fx[0].area;
    assert.equal(fx[0].ground,true);
    assert.equal(layer.nodes,area.nodes);
    assert.notEqual(layer,area);
    // Simulate the owning renderer retaining the raster on the visual clone.
    layer.layer={};stages.push(layer);
    assert.deepEqual(Array.from(fx.filter(f=>f.event==="bind"),e=>[e.x,e.y]),expected.map(e=>[e.x,e.y]));
    assert.equal(JSON.stringify(area),original);
    assert.equal(show(t+.001)[0].area,layer);
  }
  assert.ok(stages.every((s,i)=>i===0 || s.strands.length>stages[i-1].strands.length));
  assert.ok(stages.slice(0,-1).every(s=>!s.layer));
});

test("staggered shoulder casts extend, sag and tighten to the same endpoint at each camera tilt",()=>{
  for (const [variant,solids] of [["E1",[]],["E2",[west,east]]]) {
    const {api,plan}=fixture(variant,solids);
    for (const tilt of [.60,1]) {
      const at=t=>launches(api.visuals(plan,t,[],tilt));
      const start=at(0);
      const origin={x:castFrom.x,y:castFrom.y-25/tilt},tip=plan.tips[0];
      assert.ok(gap(start[0],origin)<1e-8);
      assert.ok(gap(origin,end(start[0]))<gap(origin,tip)*.16);
      assert.ok(at(.17).length>start.length);
      const loose=at(.29).slice(0,4),tight=at(.54).slice(0,4);
      for (const curve of [loose,tight]) {
        for (let i=1;i<curve.length;i++) close(gap(end(curve[i-1]),curve[i]),0);
        close(gap(end(curve.at(-1)),tip),0);
      }
      const straightY=(origin.y+tip.y)/2;
      assert.ok(end(loose[1]).y>straightY+3 && end(tight[1]).y<end(loose[1]).y);
      assert.ok(at(.8).every(f=>gap(f,origin)>1e-8));
    }
  }
});

test("Lv5 adds visible ribs, rings and heavier launch ribbons to the Lv3 web",()=>{
  for (const variant of ["E1","E2"]) {
    const low=fixture(variant,[east,west],3),high=fixture(variant,[east,west],5);
    assert.ok(high.show(.8)[0].area.strands.length>low.show(.8)[0].area.strands.length);
    assert.ok(launches(high.show(.15))[0].threadWidth>launches(low.show(.15))[0].threadWidth);
  }
});

test("foreground wraps follow living targets by body size and disappear on exit or immunity",()=>{
  const {show}=fixture();
  const actors=[mob(5,8),mob(12,21,"tank"),mob(-11,4,"boss"),mob(0,4,"ghost",{r:29}),
    mob(555,5),mob(7,9,"mis"),mob(7,0,"ghost",{hp:0}),mob(0,0,"ghost",{shield:true})];
  const wraps=()=>show(.8,actors).filter(f=>f.event==="bind");
  const [light,heavy,boss,large]=wraps();
  assert.equal(wraps().length,4);
  assert.ok(wraps().every(f=>f.foreground && !f.ground));
  assert.ok(light.visualWidth<heavy.visualWidth && heavy.visualWidth<boss.visualWidth);
  assert.ok(large.visualHeight>light.visualHeight && boss.opacity<light.opacity);
  actors[0].x+=13;assert.equal(wraps()[0].x,actors[0].x);
  actors[0].x=600;actors[1].dying=true;assert.equal(wraps().length,2);
});

test("native expansion paint resolves the registered transparent thread and bind rasters for both variants",async()=>{
  const publicManifest="assets/img/skills/expansion-manifest.json";
  const locales=[[new URL("https://example.com/"),publicManifest]];
  const localRoot="art/skill-expansion-10-13";
  if (fs.existsSync(path.join(root,localRoot))) {
    locales.push([new URL("http://127.0.0.1:8860/?dev=1&skillLab=expansion"),localRoot+"/manifest.json"]);
  }
  for (const [location,manifestPath] of locales) for (const variant of ["E1","E2"]) {
    const {game,show,manifests}=fixture(variant,[west,east],5,location);
    assert.equal(await game.loadArt(),true);
    assert.deepEqual(manifests,[manifestPath]);
    const effects=show(.36,[mob(12,17)]),seen=new Set();
    const ctx={globalAlpha:1,save(){},restore(){},translate(){},scale(){},rotate(){},beginPath(){},
      moveTo(){},lineTo(){},closePath(){},clip(){},drawImage(img,...args){
        assert.ok(args.every(Number.isFinite));
        assert.ok(args.at(-2)>0 && args.at(-1)>0);
        seen.add(img.src);
      }};
    for (const f of effects) game.paint(ctx,f,false,null,f.ground ? 1 : .60);
    const assets=JSON.parse(fs.readFileSync(path.join(root,manifestPath),"utf8")).assets;
    const paths=[];
    for (const event of ["thread","bind"]) {
      const key="spider_silk:"+event, row=assets[key], file=game.artPath(key);
      assert.equal(file,row.path);
      assert.equal(row.labUse,true);
      paths.push(file);
      const bytes=fs.readFileSync(path.join(root,file));
      assert.equal(bytes.toString("ascii",8,12),"WEBP");
      if (manifestPath===publicManifest) {
        assert.equal(file,`assets/img/vfx/skills/spider-silk/spider-silk__${event}.webp`);
        assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"),row.sha256,file);
      }
    }
    assert.deepEqual([...seen].sort(),paths.sort());
  }
});
