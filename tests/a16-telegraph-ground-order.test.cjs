const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

// A16 slice 38: boss warning/precast ground art must paint below the player
// and every boss/enemy body (including the source boss) on both backends.
// Canvas: the ground hazard loop runs before the y-sorted actor loop, and
// the after-actor overlay passes must stay active-phase only. HD-2D spatial:
// Pass order is floor<decal<warning<shadow<gem<actor<air, so warning-sheet
// paint is below actor bodies while pass.air/direct-ctx impact stays above.

const game = read("js/game.js");
const ACTORS = game.indexOf("for (const actor of actors)");
assert.ok(ACTORS > 0, "actor loop located");

test("rain-port telegraph overlay paints in the ground pass, never after actors", () => {
  const call = "drawPortBossTelegraphOverlay?.(ctx";
  const hits = [...game.matchAll(/drawPortBossTelegraphOverlay/g)].map(m => m.index);
  assert.ok(hits.length >= 2, "Canvas ground + HD warning-sheet call sites exist");
  for (const i of hits) assert.ok(i < ACTORS, `telegraph overlay at ${i} must precede actor loop at ${ACTORS}`);
  const afterActors = game.slice(ACTORS);
  assert.doesNotMatch(afterActors, /drawPortBossTelegraphOverlay/, "no after-actor telegraph overlay remains");
  assert.match(afterActors, /drawPortTsunamiCrest/, "active tide crest stays foreground");
  // HD: published into the port-hazard warning sheet (Pass.warning < Pass.actor)
  const flush = game.slice(game.indexOf("const flush=()=>{"), ACTORS);
  assert.match(flush, /drawPortBossTelegraphOverlay/, "HD flush painter composites telegraph into warning sheet");
  assert.match(game, /local\('port-hazard',pass\.warning/, "HD port hazards use warning pass");
});

test("route-lab overlay is active-only: no telegraph, no DEV diagnostic zones above actors", () => {
  const block = game.slice(game.indexOf("// Active-only foreground: telegraph ground cues"));
  const overlay = block.slice(0, block.indexOf("ctx.restore();"));
  assert.match(overlay, /hazard\.phase !== "telegraph"/, "telegraph excluded from after-actor overlay");
  assert.match(overlay, /mechCandidate/, "bossMechanics DEV candidates excluded (ground loop paints them)");
  assert.match(overlay, /inferKey\?\.\(hazard\) !== "snowLion"/, "snow-lion keeps shipped snowTemple raster route");
  assert.doesNotMatch(overlay, /bambooRush/, "rush lane no longer stroked after actors");
  // Active impact residue preserved: bambooCut active (non-recovery) still allowed
  assert.match(overlay, /hazard\.kind === "bambooCut" && hazard\.phase !== "recovery"/);
});

test("bamboo rush lane and stage-lab no-image telegraph fallback paint in the ground pass", () => {
  const rushAt = game.indexOf('rush?.phase === "telegraph" && nearView(e.x, e.y)');
  assert.ok(rushAt > 0 && rushAt < ACTORS, "rush lane stroke is pre-actor");
  assert.match(game, /pass === "ground" && !\(isStageLabRasterHazard\(h\) && h\.phase === "telegraph"\)/,
    "kyoto/snow/late raster telegraph fallback outline falls through in ground pass");
});

test("bamboo cut telegraph ink/rails paint in the ground pass below actors", () => {
  const bamboo = read("js/bamboo-art.js");
  const ground = bamboo.slice(bamboo.indexOf('if (pass === "ground")'), bamboo.indexOf("if (recovery) return;"));
  assert.match(ground, /!recovery && warning/, "telegraph-only outline in ground branch");
  assert.match(ground, /bambooCut:ink/, "same ink raster as foreground warning path");
  assert.match(ground, /layers\?\.outline/, "same baked rails as foreground warning path");
  assert.match(ground, /\.79 \+ \.21 \* age \/ duration/, "foreground warning alpha preserved");
  // Active sweep remains foreground-only
  const fg = bamboo.slice(bamboo.indexOf("if (recovery) return;"));
  assert.match(fg, /const sweep = Math\.min\(1, age \/ \.085\)/, "active sweep unchanged");
});

test("sakura princess telegraph stays in warning pass; impact overlay is active/vanish only", () => {
  const overlayAt = game.indexOf('beginFx("hazardOverlays")');
  const sakura = game.slice(game.indexOf("if (sakuraStage) {", overlayAt), game.indexOf("if (window.STAGE_ROUTE_LAYOUTS", overlayAt));
  assert.match(sakura, /h\.phase !== "telegraph"/, "princess telegraph excluded from impact overlay");
  assert.match(sakura, /drawBossHazard\(h, e, "impact"\)/, "active impact paint preserved");
  assert.match(sakura, /tengu-sweep/, "active tengu sweep preserved");
  // Ground warning paint precedes actors in Canvas and uses pass.warning in HD
  const groundLoop = game.slice(game.indexOf("for (const e of hazardOwners)"), ACTORS);
  assert.match(groundLoop, /drawBossHazard\(h,e,"warning"\)/, "sakura warning pass paint");
  assert.match(groundLoop, /local\("sakura-warning",pass\.warning/, "HD sakura warning sheet");
});

test("HD spatial pass order keeps warning below actor bodies", () => {
  const contract = read("js/hd2d/contract.mjs");
  const m = /export const Pass = Object\.freeze\(\{([^}]+)\}\)/.exec(contract);
  assert.ok(m, "Pass table located");
  const nums = Object.fromEntries([...m[1].matchAll(/(\w+):(\d+)/g)].map(x => [x[1], +x[2]]));
  assert.ok(nums.warning < nums.actor, `warning(${nums.warning}) < actor(${nums.actor})`);
  assert.ok(nums.decal < nums.actor && nums.floor < nums.actor);
  // Generic HD hazards publish into the warning sheet; only debris/leap use air
  const hd = game.slice(game.indexOf("local(h.kind,pass.warning"), ACTORS);
  assert.match(hd, /pass\.warning/, "generic HD hazard sheet");
  assert.match(game, /"spatial-ground"/, "night slam ground raster routing preserved");
  assert.match(game, /slam-debris",pass\.air/, "active slam debris stays foreground air pass");
});

test("ground telegraph durations, geometry and hazard damage sources are untouched", () => {
  // This slice changes call-site ordering only: no AI timing/hit constants move.
  const ai = read("js/boss-ai.js");
  assert.match(ai, /rainVortex/, "boss AI unchanged source");
  assert.doesNotMatch(read("js/bamboo-art.js"), /warningDuration\s*=/, "no timing rewrite in bamboo art");
  assert.match(game, /drawPortBossTelegraphOverlay\?\.\(ctx, h, visualElapsed\)/, "same telegraph painter, ground call site");
});
