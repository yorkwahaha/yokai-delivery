const test = require("node:test");
const assert = require("node:assert/strict");
const dev = require("../js/dev-mode.js");

const rect = (x0,y0,x1,y1) => ({x0,y0,x1,y1});
const wall = rect(0,-95,175,95);
const bounds = {minX:-500,maxX:700,minY:-450,maxY:450};
const options = {radius:16,footOffset:0,engage:78,bounds,solids:[wall]};
const api = () => require("../js/boss-pursuit.js");

function simulate(from, target, layout, seconds = 6) {
  const {create,clear} = api();
  const pursuit = create();
  let plans = 0, stopped = 0, reversals = 0, previousX = 0, previousY = 0;
  const positions = [];
  let last = {...from};
  const distance = 210/60;
  for (let frame = 0; frame < seconds*60; frame++) {
    const player = typeof target === "function" ? target(frame) : target;
    const report = pursuit.next(last,player,frame/60,layout);
    plans += Number(report.planned);
    const goal = report.point === undefined ? player : report.point;
    const gap = goal ? Math.hypot(last.x-goal.x,last.y-goal.y) : 0;
    const step = Math.min(distance,Math.max(0,gap-(report.point === undefined ? layout.engage : 0)));
    const x = gap ? (goal.x-last.x)*step/gap : 0;
    const y = gap ? (goal.y-last.y)*step/gap : 0;
    if (x*previousX+y*previousY < -3) reversals++;
    if (!step) stopped++;
    const next = {x:last.x+x,y:last.y+y};
    assert.ok(Math.hypot(x,y) <= distance+1e-9);
    assert.ok(clear(last,next,layout.radius,layout.solids,layout.bounds), JSON.stringify({last,next}));
    positions.push(next);
    previousX=x; previousY=y; last=next;
  }
  return {last,positions,plans,stopped,reversals};
}

test("C3-B4 only enables the isolated, approved B3/D3 encounter", () => {
  const search = "?dev=1&stageLab=1&stage=night-town&c3a=v2&bossMotion=1&oniMoves=1&c3b=2&oniDuel=1&bossLab=1&bossWave=4&oniR4=1&oniR41=1&oniRefill=3&oniB3=all";
  const loc = {hostname:"127.0.0.1",search};
  assert.equal(dev.nightTownOniB4(loc),null);
  for (const mode of ["all","chase","radar"]) {
    assert.equal(dev.nightTownOniB4({...loc,search:search+"&oniB4="+mode}),mode);
  }
  for (const override of [{hostname:"game.example.org"}, {search:search.replace("oniB3=all","oniB3=down")+"&oniB4=all"},
    {search:search.replace("oniRefill=3","oniRefill=2")+"&oniB4=all"},{search:search.replace("night-town","rain-port")+"&oniB4=all"}]) {
    assert.equal(dev.nightTownOniB4({...loc,search:search+"&oniB4=all",...override}),null);
  }
  const lan = {hostname:"192.168.50.107",search:search+"&oniB4=radar&oniPhase=2&oniPillarQuick=1"};
  assert.equal(dev.nightTownOniB4(lan),"radar");
  assert.equal(dev.sessionKey(lan),dev.DEV_KEY);
  assert.equal(dev.nightTownOniB4({...lan,search:lan.search+"&skillLab=1"}),null);
  assert.equal(dev.nightTownOniB4({...lan,search:search}),null);
});

test("open pursuit uses the original direct route and never schedules a plan", () => {
  const pursuit = api().create();
  assert.deepEqual(pursuit.next({x:-200,y:0},{x:-100,y:0},0,options),{point:undefined,planned:false});
});

for (const [name,from,target,solids] of [
  ["opposite sides", {x:-80,y:0},{x:260,y:0},[wall]],
  ["inside a wall corner", {x:-20,y:-55},{x:270,y:30},[wall,rect(-160,-108,-33,-75)]],
  ["multiple buildings", {x:-80,y:0},{x:440,y:0},[wall,rect(200,-160,350,40),rect(15,125,250,220)]],
  ["narrow legal lane", {x:-80,y:-5},{x:250,y:-75},[rect(0,-230,170,-25),rect(0,9,170,235)]]
]) {
  test("B4 pursuit closes distance without crossing " + name, () => {
    const result = simulate(from,target,{...options,solids},8);
    assert.ok(Math.hypot(result.last.x-target.x,result.last.y-target.y) <= 79);
    assert.ok(result.plans > 0 && result.plans < 16);
    assert.ok(result.reversals < 3);
    if (name === "narrow legal lane") {
      assert.ok(result.positions.some(p=>p.x>80 && p.x<90 && p.y>=-9 && p.y<=-7));
    }
  });
}

test("a player-width opening stays closed to a wider body", () => {
  const {clear} = api();
  const solids = [rect(0,-200,110,-19),rect(0,19,110,200)];
  assert.equal(clear({x:-50,y:0},{x:180,y:0},18,solids,bounds),true);
  assert.equal(clear({x:-50,y:0},{x:180,y:0},22,solids,bounds),false);
});

test("pursuit uses the bounded shoreline axis and can cross unbounded world X", () => {
  const coast={minY:-210,maxY:210};
  const from={x:-120,y:0}, target={x:360,y:0};
  const {clear}=api();
  assert.equal(clear(from,{x:-100,y:0},16,[wall],coast),true);
  assert.equal(clear(from,{x:-100,y:200},16,[wall],coast),false);
  const result=simulate(from,target,{...options,bounds:coast},8);
  assert.ok(Math.hypot(result.last.x-target.x,result.last.y-target.y)<=79);
});

test("the route updates when the player rounds successive corners", () => {
  const target = i => {
    const t = i/60;
    if (t < .8) return {x:260,y:-75+220*t};
    if (t < 2.3) return {x:260-205*(t-.8),y:101};
    return {x:-48,y:101-115*Math.min(1,t-2.3)};
  };
  const result = simulate({x:-100,y:0},target,options,5);
  const end = target(300);
  assert.ok(Math.hypot(result.last.x-end.x,result.last.y-end.y) <= 79);
  assert.ok(result.plans > 0 && result.plans < 11);
  assert.ok(result.reversals < 5);
});

test("a newly blocked waypoint invalidates the cache and replans at a bounded rate", () => {
  const {create,clear} = api();
  const pursuit = create(), from={x:-80,y:0}, player={x:260,y:0};
  const first = pursuit.next(from,player,0,options);
  assert.ok(first.planned && first.point);
  const point = first.point;
  const layout = {...options,solids:[wall,rect(point.x-8,point.y-8,point.x+8,point.y+8)]};
  assert.deepEqual(pursuit.next(from,player,.10,layout),{point:null,planned:false});
  const replacement = pursuit.next(from,player,.6,layout);
  assert.ok(replacement.planned && replacement.point);
  assert.ok(clear(from,replacement.point,16,layout.solids,bounds));
});
