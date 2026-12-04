"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const v1 = require("../tools/lab/autoplay-policy.cjs");
const { createV2, crowdEscape } = require("../tools/lab/autoplay-v2.cjs");
const { timeWindow, auditRun, pairRuns, replaceFailed } = require("../tools/lab/balance-audit.cjs");

test("V2 takes an open escape and respects a delivery reading barrier", () => {
  const p = {x:0,y:0};
  const scene = { state:"play", player:p, speed:190, dashCd:0, inv:0, oil:60, maxOil:100,
    bounds:{}, solids:[{x0:20,y0:-350,x1:100,y1:350}], bullets:[], hazards:[],
    enemies:[{x:0,y:55,type:"runner",speed:150},{x:10,y:-60,type:"ghost",speed:90}] };
  const escape = crowdEscape({...scene,dashCd:1}, v1.presets.expert, new Map());
  assert.ok(escape.keys.includes("a"));
  assert.ok(!escape.keys.includes("d"));
  assert.equal(crowdEscape({...scene,job:{reading:true}}, v1.presets.expert, new Map()), null);
  assert.equal(createV2(11, v1.presets.expert).decide({...scene,tutorial:true}).press, "Escape");
});

test("analysis replaces only the matching invalid stage and seed and preserves its failure receipt", () => {
  const base={stage:"rain-port",seed:41,strategy:"expert",variant:"v2",config:{accuracy:1},sources:{"js/game.js":"hash"}};
  const failed={...base,outcome:"error",cause:"browser-error",errors:["resource"]};
  const good={...base,outcome:"died",errors:[]};
  const replacement=replaceFailed([failed],[{...good,seed:42},good,good]);
  assert.deepEqual(replacement.runs,[good]);
  assert.equal(replacement.failed[0].errors[0],"resource");
  assert.equal(replacement.used.length,1);
  assert.throws(()=>replaceFailed([failed],[{...good,sources:{"js/game.js":"changed"}}]),/Replacement source/);
});

test("audit reports unknown V1 density and joins paired rows by stage and seed", () => {
  const legacy = { stage:"one", seed:1, outcome:"died", gameSeconds:34, stats:{death:{reason:"damage"}}, checkpoints:[], tail:[] };
  const a = auditRun(legacy, { operations:[{t:1},{t:7,keys:["w"]},{t:32,keys:[]}] });
  assert.equal(a.density, null);
  assert.equal(a.inputEvents, 2);
  const recent = [{elapsed:1},{elapsed:4},{elapsed:34}];
  assert.deepEqual(timeWindow(recent,34), recent.slice(1));
  const paired = pairRuns([legacy], [{...legacy,outcome:"won"},{...legacy,seed:2}]);
  assert.equal(paired.length,1);
  assert.equal(paired[0].v2.outcome,"won");
});
test("resume keeps valid receipts and archives unfinished attempts", async () => {
  const fs = require("node:fs/promises");
  const os = require("node:os");
  const path = require("node:path");
  const { checkpoints } = require("../tools/lab/batch-state.cjs");
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "yokai-lab-resume-"));
  const tasks = [1201, 1202, 1203].map(seed => ({ stage: "night-town", seed, variant: "v1" }));
  const plan = { tasks, strategy: "expert" };
  await checkpoints(root, plan, false);
  for (const [index, task] of tasks.entries()) {
    const dir = path.join(root, task.stage + "-" + task.seed);
    await fs.mkdir(dir);
    if (index < 2) await fs.writeFile(path.join(dir, "result.json"), JSON.stringify({
      ...task, outcome: index ? "stopped" : "sample-complete", errors: [], artifacts: path.basename(dir)
    }));
  }
  await assert.rejects(checkpoints(root, { ...plan, strategy: "normal" }, true), /plan/i);
  assert.deepEqual((await checkpoints(root, plan, true)).map(row => row.seed), [1201]);
  assert.deepEqual((await fs.readdir(path.join(root, ".attempts"))).map(name => name.slice(0, 15)).sort(),
    ["night-town-1202", "night-town-1203"]);
  assert.deepEqual((await checkpoints(root, plan, true)).map(row => row.seed), [1201]);
});
