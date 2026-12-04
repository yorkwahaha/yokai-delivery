"use strict";

const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { parseArgs } = require("node:util");
const stages = require("../../docs/STAGE_PATHS.json").stages;
const activeIds = ["katana", "barrier", "fire", "boom", "thunder", "needle", "ink_trail", "seal_nail",
  "shikigami", "hamaya", "spider_silk", "ice_ball", "wind_hole"];
const mean = values => values.length ? values.reduce((a,b) => a + b, 0) / values.length : null;
const rounded = value => value == null ? null : Number(value.toFixed(3));
const key = row => row.stage + ":" + row.seed;
const fraction = (n,d) => d > 0 ? rounded(n/d) : null;
function quantile(array, q) {
  if (!array.length) return null;
  const sorted = [...array].sort((a,b) => a-b);
  const index=(sorted.length-1)*q, low=Math.floor(index);
  return rounded(sorted[low]+(sorted[Math.ceil(index)]-sorted[low])*(index-low));
}
const count = (rows, select) => rows.reduce((totals, row) => {
  const id = select(row);
  if (id) totals[id] = (totals[id] || 0) + 1;
  return totals;
}, {});
const fmt = n => n == null ? "—" : String(rounded(n));
const pct = n => n == null ? "—" : (n*100).toFixed(1) + "%";
const fmtCounts = row => Object.entries(row || {}).map(([id,n]) => id + " " + n).join("／") || "—";
const markdown = rows => rows.map(row => "| " + row.map(cell => String(cell ?? "—").replaceAll("|", "\\|").replace(/[\r\n]/g," ")).join(" | ") + " |").join("\n");
function timeWindow(rows, end, seconds=30) {
  return (rows || []).filter(row => (row.elapsed ?? row.time ?? row.t) >= end - seconds && (row.elapsed ?? row.time ?? row.t) <= end + .001);
}
function cleanTerminal(row) { return ["won", "died", "timeout", "stuck"].includes(row.outcome) && !row.errors?.length; }
function readResults(source) {
  const list = [];
  const read = json => JSON.parse(fs.readFileSync(json, "utf8"));
  const livePath = path.join(source,"live.json");
  const published = fs.existsSync(livePath) ? new Set(Object.keys(read(livePath).finished)) : null;
  for (const dir of fs.readdirSync(source, { withFileTypes:true })) {
    if (published && !published.has(dir.name)) continue;
    if (!dir.isDirectory() || !fs.existsSync(path.join(source,dir.name,"result.json"))) continue;
    const result = read(path.join(source,dir.name,"result.json"));
    const inputs = read(path.join(source,dir.name,"inputs.json"));
    assert.equal(result.seed,inputs.seed);
    assert.equal(result.stage,inputs.stage);
    const run = { ...result, variant: result.variant || inputs.variant || "v1",
      strategy: result.strategy || "expert", config: inputs.config, sources: inputs.sources,
      operations: inputs.operations };
    list.push(run);
  }
  return list.sort((a,b) => a.stage.localeCompare(b.stage) || a.seed-b.seed || a.variant.localeCompare(b.variant));
}
function auditRun(run, inputs = run) {
  const end = run.gameSeconds;
  const actions = timeWindow(inputs.operations, end);
  const trace = timeWindow(run.last30, end);
  const checkpoints = timeWindow(run.checkpoints, end);
  const tail = timeWindow(run.tail,end).filter(row => !["lampout","victory"].includes(row.reason));
  const points = trace.length ? trace : [...checkpoints, ...tail].sort((a,b)=>
    (a.elapsed ?? a.t)-(b.elapsed ?? b.t) || a.wall-b.wall);
  const stepBounds = points.slice(1).map((row,i) => Math.hypot(row.position.x-points[i].position.x, row.position.y-points[i].position.y));
  const delivery = timeWindow(run.stats?.deliveryRoutes, end);
  const hits = Array.isArray(run.stats?.hits) ? timeWindow(run.stats.hits, end) : null;
  const finalBosses = run.checkpoints?.at(-1)?.bosses || [];
  const observedNonterminal = actions.filter(action => !["victory","lampout"].includes(action.reason));
  const heldMovement = trace.flatMap((row,index) => {
    const previous=trace[index-1], dt=row.elapsed-(previous?.elapsed ?? row.elapsed);
    if (!previous || dt<.2 || row.dash || previous.dash || !row.keys?.length ||
        row.keys.join("")!==previous.keys?.join("")) return [];
    return [{
      time:row.elapsed, speed:Math.hypot(row.position.x-previous.position.x,row.position.y-previous.position.y)/dt,
      nearSolid:!!row.terrain?.length
    }];
  });
  const wallRatio = fraction(end, run.wallSeconds);
  const bossHistory = run.stats?.bosses || [];
  const defeated = bossHistory.filter(boss => boss.defeatedAt != null);
  const finalDefeated = defeated.some(boss => boss.final);
  const checkpoints120 = timeWindow(run.checkpoints,end,120);
  const firstThreat = checkpoints120[0]?.bosses || [];
  const finalHP = finalBosses.find(boss => boss.final);
  const startHP = firstThreat.find(boss => boss.final);
  const unmet = bossHistory.filter(boss=>boss.defeatedAt==null).map(boss=>boss.wave);
  const endReason = run.outcome !== "timeout" ? null :
    !finalDefeated && bossHistory.some(b => b.final) ? "final-boss-alive" :
    finalDefeated && unmet.length ? "earlier-boss-alive" :
    !finalDefeated && bossHistory.length ? "final-wave-gate" : "insufficient-terminal-evidence";
  const beforeWindow = inputs.operations?.findLast(row=>row.t<end-30);
  const continuousInput = beforeWindow ? [beforeWindow,...actions] : actions;
  const actionSeconds = {};
  let reversals=0;
  for (const [index, action] of continuousInput.entries()) {
    const next=continuousInput[index+1];
    const from=Math.max(0,end-30,action.t), to=Math.min(end,next?.t ?? end);
    if (action.reason && to>from) actionSeconds[action.reason]=(actionSeconds[action.reason] || 0)+(to-from);
    const flipped = [["w","s"],["a","d"]].some(([forward,back]) =>
      action.keys?.includes(forward) && next?.keys?.includes(back) || action.keys?.includes(back) && next?.keys?.includes(forward));
    if (flipped) reversals++;
  }
  const source=run.stats?.death?.lastHit?.source;
  const damage=run.stats?.death?.reason==="damage";
  const ordinary=damage && ["runner","ghost","tank","shooter"].includes(source);
  const observedMechanism=run.cause==="delivery-timeout" ? "delivery-deadline" :
    run.cause==="oil-depleted" ? "passive-lantern-depletion" :
    damage ? ordinary ? "ordinary-enemy-hit" : "damage" : "none-at-terminal";
  const botCandidate=endReason && unmet.length ? "boss-progress-insufficient" :
    ordinary ? "crowd-survival-audit-candidate" :
    run.cause==="delivery-timeout" || run.cause==="oil-depleted" ? "routing-and-oil-recovery-audit-candidate" : "unconfirmed";
  return {
    stage:run.stage, seed:run.seed, outcome:run.outcome, elapsed:end, wallSeconds:run.wallSeconds, cause:run.cause,
    inputEvents:actions.length, dashCommands:actions.filter(a => a.dash).length,
    actions:count(observedNonterminal,a=>a.reason), commandedGameSeconds:Object.fromEntries(Object.entries(actionSeconds).map(([k,v])=>[k,rounded(v)])),
    reversals, trace, checkpoints, tail, wallRatio,
    sampleStrength:trace.length ? "0.5-wall-second-trace-with-game-timestamps" : "sparse-checkpoints-and-input-changes",
    density:trace.length ? { median220:quantile(trace.map(x=>x.enemies220),.5),
      max100:Math.max(...trace.map(x=>x.enemies100)), max220:Math.max(...trace.map(x=>x.enemies220)) } : null,
    terrain:trace.length ? { nearbySolidSamples:trace.filter(row=>row.terrain?.length).length,
      boundedSamples:trace.filter(row=>row.bounds && Object.keys(row.bounds).length).length,
      heldMovementSegments:heldMovement.length,
      nearSolidLowMotionSegments:heldMovement.filter(row=>row.nearSolid && row.speed<50).length } : null,
    positionChordLowerBound:points.length >= 2 ? rounded(stepBounds.reduce((a,b)=>a+b,0)) : null,
    oilSamples:points.map(row=>[row.elapsed ?? row.t,row.oil]),
    gameplayHits:hits, lastHit:run.stats?.death?.lastHit ?? null, delivery,
    deliveryReadingSamples:trace.length ? trace.filter(row=>row.job?.reading).length : null,
    weaponLevels:Object.fromEntries(Object.entries(run.weaponLevels || {}).filter(([,rank])=>rank>0)),
    passives:run.passives, mutations:run.build?.mutations || [], perf:run.perf, bosses:bossHistory, defeated:defeated.length,
    timeoutDiagnosis:endReason && { primary:endReason, unmetWaves:unmet,
      liveBosses:finalBosses.map(boss=>({wave:boss.wave,hp:rounded(boss.hp),max:boss.max,shield:boss.shield})),
      finalBossLastHp:finalHP?.hp ?? null, finalBossMaxHp:finalHP?.max ?? null,
      recentHpChange:startHP && finalHP ? rounded(finalHP.hp-startHP.hp) : null, lastPosition:points.at(-1)?.position ?? null,
      clockFreezeEvidence:run.outcome==="stuck", environmentEvidence:run.errors?.length ? run.errors : [] },
    attribution:{ bot:botCandidate, gameMechanism:observedMechanism, mechanicsDefect:"unconfirmed",
      numericImbalance:"not-identifiable-from-terminal-observations",
      environment:run.errors?.length ? "runner-errors-recorded" :
        run.perf?.fps >= 55 && wallRatio >= .8 ? "game-clock-advanced-with-stable-average-fps" : "limited-performance-evidence" }
  };
}
function pairRuns(v1,v2) {
  const pairs = new Map(v1.map(row=>[key(row),row]));
  return v2.filter(row=>pairs.has(key(row))).map(row=>({stage:row.stage,seed:row.seed,v1:pairs.get(key(row)),v2:row}));
}
function replaceFailed(original, replacements) {
  const runs=original.filter(cleanTerminal);
  const failed=original.filter(row=>!cleanTerminal(row));
  const replacementKeys=new Set();
  const used=[];
  for (const r of replacements.filter(cleanTerminal)) {
    const old=failed.find(row=>key(row)===key(r) && row.strategy===r.strategy && row.variant===r.variant);
    if (!old || replacementKeys.has(key(r))) continue;
    assert.deepEqual(r.config,old.config);
    for (const file of ["js/game.js","js/game-skill-expansion.js","tools/lab/autoplay-policy.cjs","tools/lab/autoplay-v2.cjs"]) {
      assert.equal(r.sources?.[file],old.sources?.[file],"Replacement source differs at "+file);
    }
    runs.push(r);
    used.push({stage:r.stage,seed:r.seed,invalidOutcome:old.outcome,invalidCause:old.cause,errors:old.errors,outcome:r.outcome});
    replacementKeys.add(key(r));
  }
  return { runs, failed, used };
}
function winCI(wins,n) {
  if (!n) return null;
  const p=wins/n, z=1.96, center=(p+z*z/(2*n))/(1+z*z/n);
  const width=z*Math.sqrt((p*(1-p)+z*z/(4*n))/n)/(1+z*z/n);
  return [rounded(Math.max(0,center-width)),rounded(Math.min(1,center+width))];
}
function normalizeCard(id) {
  const [type, skill, key] = id.split(":");
  return type==="weapon" ? "weapon:"+skill : type==="mutation" ? "mutation:"+key : id;
}
function skillReport(runs) {
  const cards = {}, skills = {}, builds = {};
  let damageAll=0;
  for (const id of activeIds) skills[id] = { acquired:0, wins:0, first:[], rank5:[], damage:0, kills:0, bossDamage:0, bossKills:0, seconds:0 };
  for (const run of runs) {
    const terminal = run.weaponLevels || {};
    const selected = run.stats?.selections || [];
    const start = Object.fromEntries(activeIds.filter(id=>id==="katana" && terminal[id]>0).map(id=>[id,0]));
    const built = selected.find(row => row.weapons.length===4)?.time;
    if (built != null) run.formationTime = built;
    for (const row of selected) {
      const chosen = normalizeCard(row.chosen);
      for (const id of new Set(row.offered.map(normalizeCard))) (cards[id] ||= { offered:0, chosen:0, first:[] }).offered++;
      const card = cards[chosen] ||= { offered:0, chosen:0, first:[] };
      card.chosen++;
      if (!selected.some(other => other.time<row.time && normalizeCard(other.chosen)===chosen)) card.first.push(row.time);
      const [type,id,rank] = row.chosen.split(":");
      if (type!=="weapon" || !skills[id]) continue;
      start[id] ??= row.time;
      if (+rank===5) skills[id].rank5.push(row.time);
    }
    const build = activeIds.filter(id=>terminal[id]>0).sort().join("+");
    const group = builds[build] ||= {runs:0,wins:0,formation:[]};
    group.runs++;
    group.wins += +(run.outcome==="won");
    if (built != null) group.formation.push(built);
    damageAll += Object.values(run.stats?.skills || {}).reduce((sum,s)=>sum+s.damage,0);
    for (const id of activeIds.filter(id=>terminal[id]>0)) {
      const data=skills[id], damage=run.stats?.skills?.[id] || {};
      data.acquired++;
      data.wins += +(run.outcome==="won");
      if (start[id] != null) {
        data.first.push(start[id]);
        data.seconds += Math.max(0,run.gameSeconds-start[id]);
      }
      for (const name of ["damage","kills","bossDamage","bossKills"]) data[name]+=damage[name] || 0;
    }
  }
  for (const [id,s] of Object.entries(skills)) {
    const offers = cards["weapon:"+id];
    skills[id] = { ...s, first: undefined, rank5: undefined, damage:rounded(s.damage), bossDamage:rounded(s.bossDamage),
      acquireRate:fraction(s.acquired,runs.length), offerPicks:offers?.chosen ?? 0, offers:offers?.offered ?? 0,
      pickRate:fraction(offers?.chosen,offers?.offered), firstPickMedian:quantile(s.first,.5), rank5Median:quantile(s.rank5,.5),
      effectiveDps:fraction(s.damage,s.seconds), damageShare:fraction(s.damage,damageAll), observedWinRate:fraction(s.wins,s.acquired) };
  }
  for (const [id,c] of Object.entries(cards)) cards[id]={offered:c.offered,chosen:c.chosen,firstPickMedian:quantile(c.first,.5),pickRate:fraction(c.chosen,c.offered)};
  for (const [id,b] of Object.entries(builds)) builds[id]={runs:b.runs,wins:b.wins,winRate:fraction(b.wins,b.runs),
    interval95:winCI(b.wins,b.runs),formationMedian:quantile(b.formation,.5)};
  return {skills,cards,builds};
}

// Keep stage, variant, strategy, config, and the two other active skills fixed.
// Compare four ownership groups in each stratum; sparse groups emit no effect.
function associations(runs) {
  const rows = [];
  for (let i=1;i<activeIds.length;i++) for (let j=i+1;j<activeIds.length;j++) {
    const a=activeIds[i], b=activeIds[j], strata=new Map();
    const jointlyHeld=runs.filter(row=>row.weaponLevels?.[a]>0 && row.weaponLevels?.[b]>0);
    const jointBossDamage=jointlyHeld.map(row=>(row.stats?.skills?.[a]?.bossDamage || 0)+(row.stats?.skills?.[b]?.bossDamage || 0));
    const jointDamageShare=jointlyHeld.map(row=>{
      const total=Object.values(row.stats?.skills || {}).reduce((sum,skill)=>sum+(skill.damage || 0),0);
      return fraction((row.stats?.skills?.[a]?.damage || 0)+(row.stats?.skills?.[b]?.damage || 0),total);
    }).filter(Number.isFinite);
    for (const run of runs) {
      const owned = run.weaponLevels || {};
      const others = activeIds.filter(id=>id!==a && id!==b && owned[id]>0)
        .map(id=>id+":"+Math.min(3,owned[id])).join(",");
      const passives = run.passives || {};
      const defense = [passives.oilRegen ?? 0, Math.min(2,passives.spd ?? 0), Math.min(2,passives.shieldPicks ?? 0)].join(",");
      const stratum = [run.stage,run.variant,run.strategy,JSON.stringify(run.config),others,defense,
        (run.build?.mutations || []).sort().join(",")].join("|");
      if (!strata.has(stratum)) strata.set(stratum, Array.from({length:4},()=>[]));
      strata.get(stratum)[+(owned[a]>0)+2*+(owned[b]>0)].push(+(run.outcome==="won"));
    }
    const supported = [...strata.values()].filter(groups=>groups.every(group=>group.length>=2));
    const estimates = supported.map(groups=>mean(groups[3])-mean(groups[2])-mean(groups[1])+mean(groups[0]));
    rows.push({a,b,coOwned:jointlyHeld.length,jointDamageShareMedian:quantile(jointDamageShare,.5),
      jointBossDamageMedian:quantile(jointBossDamage,.5),matchedStrata:estimates.length,winAssociation:rounded(mean(estimates))});
  }
  return rows.sort((a,b)=>b.coOwned-a.coOwned);
}
function stageReport(runs) {
  return stages.flatMap(stage=>{
    const byStage = runs.filter(run=>run.stage===stage.id);
    if (!byStage.length) return [];
    const terminal = count(byStage,row=>row.outcome);
    const deaths = byStage.filter(row=>row.outcome==="died");
    const spawned = byStage.flatMap(row=>row.stats?.bosses || []);
    const boss = spawned.filter(b=>b.defeatedAt!=null);
    const bossByWave = [1,2,3,4].map(wave=>{
      const appeared=spawned.filter(r=>r.wave===wave).length;
      const kills=boss.filter(r=>r.wave===wave);
      return {wave,appeared,kills:kills.length,killRate:fraction(kills.length,appeared),
        elapsedToDefeatMedian:quantile(kills.map(r=>r.defeatedAt-r.appearedAt),.5)};
    });
    const deathTraces = deaths.map(row=>row.last30 || []).filter(trace=>trace.length && trace.every(s=>Number.isFinite(s.enemies220)));
    const deathWindow = deathTraces.length ? {
      samples:deathTraces.length,
      medianPeakEnemies220:quantile(deathTraces.map(trace=>Math.max(...trace.map(row=>row.enemies220))),.5),
      medianFirstOil:quantile(deathTraces.map(trace=>trace[0].oil),.5),
      nearSolidSampleShare:fraction(deathTraces.reduce((n,trace)=>n+trace.filter(row=>row.terrain?.length).length,0),
        deathTraces.reduce((n,trace)=>n+trace.length,0)),
      jobsInWindow:deathTraces.filter(trace=>trace.some(row=>row.job)).length
    } : null;
    const firstRankUp = byStage.map(row=>row.stats?.selections?.find(card=>/^weapon:.*:[2-5]$/.test(card.chosen))?.time).filter(Number.isFinite);
    const curves = [30,60,120,180,240,360,480,540,600].map(time=>{
      const samples=byStage.map(row=>row.pace?.find(point=>point.elapsed>=time && point.elapsed<=time+15)).filter(Boolean);
      return {time,samples:samples.length,levelMedian:quantile(samples.map(s=>s.level),.5),
        oilMedian:quantile(samples.map(s=>s.oil),.5),deliveredMedian:quantile(samples.map(s=>s.delivered),.5)};
    });
    return [{ id:stage.id, stage:stage.order, runs:byStage.length, terminal, winRate:fraction(terminal.won || 0, byStage.length),
      winCI:winCI(terminal.won||0,byStage.length), medianDelivery:quantile(byStage.map(r=>r.delivered).filter(Number.isFinite),.5),
      medianLevel:quantile(byStage.map(r=>r.level).filter(Number.isFinite),.5),
      formationMedian:quantile(byStage.map(r=>r.formationTime).filter(Number.isFinite),.5),
      firstRankUp:{ samples:firstRankUp.length, median:quantile(firstRankUp,.5) },
      deathTimes:{median:quantile(deaths.map(r=>r.gameSeconds),.5),q25:quantile(deaths.map(r=>r.gameSeconds),.25),q75:quantile(deaths.map(r=>r.gameSeconds),.75)},
      deathWindow,
      deathSources:count(deaths,r=>r.cause==="damage" ? r.stats?.death?.lastHit?.source || "unknown-hit" : r.cause),
      bossKills:boss.length,bossDefeatMedian:quantile(boss.map(b=>b.defeatedAt-b.appearedAt),.5), bossByWave, curves }];
  });
}
function summarizePairs(runs) {
  const paired = pairRuns(runs.filter(row=>row.variant==="v1"),runs.filter(row=>row.variant==="v2"));
  for (const p of paired) {
    assert.equal(p.v1.strategy,p.v2.strategy);
    assert.deepEqual(p.v1.config,p.v2.config);
  }
  return paired.map(p=>({
    stage:p.stage,seed:p.seed,
    v1:auditRun(p.v1),v2:auditRun(p.v2),
    deltaDeaths:+(p.v2.outcome==="died")-+(p.v1.outcome==="died"),
    deltaWon:+(p.v2.outcome==="won")-+(p.v1.outcome==="won"),
    deltaBossKills:(p.v2.stats?.bosses?.filter(b=>b.defeatedAt!=null).length || 0)-(p.v1.stats?.bosses?.filter(b=>b.defeatedAt!=null).length || 0),
    deltaDelivered:(p.v2.delivered || 0)-(p.v1.delivered || 0)
  }));
}
function benchmark(source) {
  const summaries=fs.readdirSync(source,{withFileTypes:true}).filter(d=>d.isDirectory())
    .map(d=>path.join(source,d.name,"summary.json")).filter(p=>fs.existsSync(p))
    .map(p=>JSON.parse(fs.readFileSync(p,"utf8")));
  const metrics=summaries.map(row=>{
    const valid=row.runs.filter(r=>r.outcome==="sample-complete" && r.perf);
    const totalGame=valid.reduce((a,r)=>a+r.gameSeconds,0);
    return { mode:row.mode, jobs:row.jobs, planned:row.planned, valid:valid.length, sampleGameSeconds:row.sampleGameSeconds,
      batchWallSeconds:row.wallSeconds, gameSecondsPerWallSecond:fraction(totalGame,row.wallSeconds),
      medianRunWall:quantile(valid.map(r=>r.wallSeconds),.5),
      gameWallRatio:rounded(mean(valid.map(r=>r.gameSeconds/r.wallSeconds))),
      medianFps:quantile(valid.map(r=>r.perf.fps),.5), minFps:quantile(valid.map(r=>r.perf.fps),0),
      p95FrameMsAcrossRuns:quantile(valid.map(r=>r.perf.p95FrameMsBucket),.5),
      longFramesPerWallMinute:rounded(mean(valid.map(r=>60*r.perf.longAnimationFrames/r.wallSeconds))),
      peakLongFrameMs:quantile(valid.map(r=>r.perf.maxLongAnimationFrameMs),1) };
  }).sort((a,b)=>a.mode.localeCompare(b.mode) || a.jobs-b.jobs);
  const baseline=metrics.find(row=>row.mode==="headless" && row.jobs===1 && row.valid===1);
  const usable=baseline && metrics.filter(r=>r.mode==="headless" && r.valid===r.planned &&
    r.minFps>=.9*baseline.minFps && r.gameWallRatio>=.95*baseline.gameWallRatio &&
    r.p95FrameMsAcrossRuns <= baseline.p95FrameMsAcrossRuns+5);
  const selected=usable?.reduce((best,r)=>!best || r.gameSecondsPerWallSecond>best.gameSecondsPerWallSecond ? r : best,null);
  return { metrics, recommendedJobs:selected?.jobs ?? null,
    criteria:"Full samples, minimum FPS ≥90% of single headless, game/wall ≥95%, median per-run p95 frame within +5 ms; maximize aggregate game seconds per wall second." };
}

function main() {
  const {values}=parseArgs({options:{ legacy:{type:"string"}, paired:{type:"string",multiple:true}, batch:{type:"string"},
    replacement:{type:"string",multiple:true}, perf:{type:"string"}, out:{type:"string"}, help:{type:"boolean"} }});
  if (values.help) { console.log("lab:audit -- [--legacy DIR] [--paired DIR] [--batch DIR] [--replacement DIR] [--perf DIR] --out DIR"); return; }
  if (!values.out) throw new Error("--out is required");
  const prior = values.legacy ? readResults(values.legacy).filter(cleanTerminal) : [];
  const paired = (values.paired || []).flatMap(source=>summarizePairs(readResults(source).filter(cleanTerminal))
    .map(pair=>({...pair,cohort:path.basename(source)})));
  const batch = values.batch ? readResults(values.batch) : [];
  const batchLive = values.batch && path.join(values.batch,"live.json");
  const planned = batchLive && fs.existsSync(batchLive) ? JSON.parse(fs.readFileSync(batchLive,"utf8")).total : batch.length;
  const replacement = (values.replacement || []).flatMap(readResults);
  const { runs, failed, used } = replaceFailed(batch,replacement);
  const perf = values.perf ? benchmark(values.perf) : null;
  const bySkill = runs.length ? skillReport(runs) : null;
  const report = { schema:2, prior:prior.map(row=>auditRun(row)), priorStages:stageReport(prior), paired, perf,
    batch:{ total:batch.length, planned, excluded:batch.length-runs.length,
      invalidAttempts:failed.map(r=>({stage:r.stage,seed:r.seed,outcome:r.outcome,cause:r.cause,errors:r.errors})),
      replacementAttempts:replacement.length,replacements:used,stages:stageReport(runs), bySkill,
      skillByStage:Object.fromEntries(stages.map(stage=>[stage.id,runs.filter(run=>run.stage===stage.id)])
        .filter(([,rows])=>rows.length).map(([id,rows])=>[id,skillReport(rows)])),
      terminalAudits:runs.filter(run=>run.outcome!=="won").map(run=>{
        const { trace, checkpoints, tail, bosses, ...observations }=auditRun(run);
        return observations;
      }),
      synergy:runs.length ? associations(runs) : [] } };
  const stageTable = group => markdown([["關卡","完成","勝","死","超時","卡死","勝率 95% 區間","死亡時間中位數","Boss 擊殺","配送中位數","死亡來源"],
    ["---","---:","---:","---:","---:","---:","---:","---:","---:","---:","---"],
    ...group.map(s=>[s.id,s.runs,s.terminal.won||0,s.terminal.died||0,s.terminal.timeout||0,s.terminal.stuck||0,
      s.winCI?.map(pct).join("–"),fmt(s.deathTimes.median),s.bossKills,fmt(s.medianDelivery),fmtCounts(s.deathSources)])]);
  const lines=["# AutoPlay Lab V2 平衡分析","",
    "遊戲秒來自原生遊戲時鐘。勝率為此樣本的觀察值，死亡與牆鐘截尾分列。技能、選卡與組合是觀察性資料，配對只控制可觀測條件。"];
  if (prior.length) lines.push("", "## A3 舊資料", "", stageTable(report.priorStages),"",
    "依輸入變更與 20 秒檢查點重建末段。位移是稀疏採樣點的連線下界。敵群密度、逐次傷害、局部地形及閱讀結界在舊批次未記錄，JSON 留空。",
    "", markdown([["關卡","seed","結局","死／逾時秒","末次受擊","末段衝刺指令","末段主要操作","末段配送","遊戲/牆鐘","Boss 戰況"],
      ["---","---:","---","---:","---","---:","---","---:","---:","---"],
      ...report.prior.filter(r=>r.outcome!=="won").map(r=>[r.stage,r.seed,r.outcome,fmt(r.elapsed),r.lastHit?.source || r.cause || "—",
        r.dashCommands,fmtCounts(Object.fromEntries(Object.entries(r.actions).sort((a,b)=>b[1]-a[1]).slice(0,3))),r.delivery.length,fmt(r.wallRatio),
        r.timeoutDiagnosis ? r.timeoutDiagnosis.primary+" / "+fmt(r.timeoutDiagnosis.finalBossLastHp) : r.defeated+"/"+r.bosses.length])]));
  if (paired.length) lines.push("", "## 同種子 V1／V2", "",
    markdown([["批次","關卡","Seed","V1 結果／遊戲秒","V2 結果／遊戲秒","Boss 擊殺差","配送差"],["---","---","---:","---","---","---:","---:"],
      ...paired.map(p=>[p.cohort,p.stage,p.seed,p.v1.outcome+" · "+fmt(p.v1.elapsed),p.v2.outcome+" · "+fmt(p.v2.elapsed),p.deltaBossKills,p.deltaDelivered])]),
    "", "按關卡與 seed 配對，兩側使用相同策略等級與設定。真實瀏覽器的幀、讀題時序與隨機呼叫順序仍會分岔。");
  if (perf) lines.push("", "## 平行效能", "",
    markdown([["模式","平行","有效/預定","批次牆鐘 s","遊戲秒／牆鐘秒","最低 FPS","中位 FPS","中位 P95 幀 ms","長幀／牆鐘分"],
      ["---","---:","---:","---:","---:","---:","---:","---:","---:"],
      ...perf.metrics.map(m=>[m.mode,m.jobs,m.valid+"/"+m.planned,fmt(m.batchWallSeconds),fmt(m.gameSecondsPerWallSecond),fmt(m.minFps),
        fmt(m.medianFps),fmt(m.p95FrameMsAcrossRuns),fmt(m.longFramesPerWallMinute)])]),
    "", "合格設定中吞吐最高為 " + (perf.recommendedJobs ?? "未驗證") + " 個平行。門檻見 JSON。可見單頁列為效能驗收樣本。");
  if (runs.length) lines.push("", "## 擴大樣本", "", "已結算 " + batch.length + "／" + planned + " 局，納入平衡分析 " + runs.length + " 局。",
    "", "原始無效收據 " + failed.length + " 份，同條件補跑替補 " + used.length + " 份。",
    "", stageTable(report.batch.stages), "",
    markdown([["關卡","首個武器升級秒","首升樣本","死亡末段樣本","末段峰值敵群220中位數","末段初次燈油中位數"],
      ["---","---:","---:","---:","---:","---:"],
      ...report.batch.stages.map(s=>[s.id,fmt(s.firstRankUp.median),s.firstRankUp.samples,s.deathWindow?.samples,
        s.deathWindow?.medianPeakEnemies220,s.deathWindow?.medianFirstOil])]), "",
    "有效 DPS 以首次持有後的遊戲秒為分母。選取率以實際成交的卡面為分母。妖刀起手記為 0 秒。等級或構築晚才成型會有存活偏差。",
    "", markdown([["技能","持有","選取／出現","首取秒","Lv5 秒","有效 DPS","傷占","擊殺","Boss 傷害","Boss 擊殺"],
      ["---","---:","---:","---:","---:","---:","---:","---:","---:","---:"],
      ...Object.entries(bySkill.skills).map(([id,s])=>[id,s.acquired,s.offerPicks+"/"+s.offers,fmt(s.firstPickMedian),fmt(s.rank5Median),
        fmt(s.effectiveDps),pct(s.damageShare),s.kills,fmt(s.bossDamage),s.bossKills])]), "",
    "### 最常採用的被動與變異", "",
    markdown([["卡片","選取","出現","選取率","首選中位秒"],["---","---:","---:","---:","---:"],
      ...Object.entries(bySkill.cards).filter(([id])=>/^(passive|mutation|late):/.test(id)).sort((a,b)=>b[1].chosen-a[1].chosen)
        .slice(0,16).map(([id,c])=>[id,c.chosen,c.offered,pct(c.pickRate),fmt(c.firstPickMedian)])]), "",
    "### 技能組合", "",
    markdown([["技能 A","技能 B","共現局數","共現傷占中位數","共現 Boss 傷害中位數","可比較分層","勝率交互差"],
      ["---","---","---:","---:","---:","---:","---:"],
      ...report.batch.synergy.filter(row=>row.coOwned>0).slice(0,10).map(row=>[row.a,row.b,row.coOwned,
        pct(row.jointDamageShareMedian),fmt(row.jointBossDamageMedian),row.matchedStrata,pct(row.winAssociation)])]),
    "", "完整卡面、構築組別、死亡時間分位、難度曲線和配對分層保留在 JSON。組合的四個比較組各至少兩局才計算差值。留空表示同條件下缺少比較樣本。");
  fs.mkdirSync(values.out,{recursive:true});
  fs.writeFileSync(path.join(values.out,"summary.json"),JSON.stringify(report,null,2));
  fs.writeFileSync(path.join(values.out,"report.md"),lines.join("\n")+"\n");
  console.log(JSON.stringify({ legacy:prior.length,pairs:paired.length,perf:perf?.recommendedJobs,batch:batch.length,usableBatch:runs.length }));
}
if (require.main===module) main();
module.exports={auditRun,timeWindow,pairRuns,benchmark,replaceFailed};
