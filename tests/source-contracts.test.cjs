const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const game = fs.readFileSync("js/game.js", "utf8");
const ui = fs.readFileSync("js/ui.js", "utf8");
const html = fs.readFileSync("index.html", "utf8");

test("fire orbit render count matches combat count", () => {
  // Both the combat and rendering paths now resolve the same fire spec.
  const needle = "const count = fireSpec.count;";
  const escaped = needle.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
  assert.equal((game.match(new RegExp(escaped, "g")) || []).length, 2);
});

test("MAX katana wave crosses buildings and has a fixed world-distance limit", () => {
  assert.match(game, /EVOLUTIONS\.move\(wave,\s*dt,\s*null,\s*12\)/);
  assert.ok(!game.includes("blockBlade"), "Lv5 katana should not collide with houses or walls");
  assert.match(game, /const cap = wave\.maxTravel \|\| 720/);
});

test("independent boss controller loads before the real game runtime", () => {
  assert.ok(html.indexOf('js/boss-ai.js')>=0);
  assert.ok(html.indexOf('js/boss-ai.js')<html.indexOf('js/game.js'));
  assert.match(game,/BOSS_AI\?\.step/);
});

test("the active level-up renderer and pointer hitboxes use the same layout API", () => {
  const trial = fs.readFileSync("js/ui-upgrade-trial.js", "utf8");
  assert.match(game,/const custom = typeof UI\.levelUpLayout === "function" \? UI\.levelUpLayout\(choices\.length\)/);
  assert.match(game,/return \{ card, reroll, cards: custom\?\.cards \}/);
  assert.match(game,/levelUpCardIndex\(p, cards, card, choices\.length\)/);
  assert.match(trial,/const L=UI\.levelUpLayout\(choices\.length\)/);
  assert.match(trial,/L\.cards\.forEach\(\(r,k\)=>drawChoice\(ctx,choices\[k\],r,/);
});

test("listening delivery offers one automatic prompt and no replay or reveal controls", () => {
  const listeningUI = fs.readFileSync("js/ui-delivery-listening.js", "utf8");
  assert.doesNotMatch(game, /replayDelivery|triggerHint|voiceAttempt|parcel\.revealed/);
  assert.doesNotMatch(listeningUI, /重聽|看提示|actions\.(replay|hint)/);
  assert.doesNotMatch(html, /聽辨時 R 重聽/);
  const calls = [...game.matchAll(/\bplayDeliveryPrompt\(/g)];
  assert.equal(calls.length, 2, "one definition and one call");
  assert.ok(calls[1].index > game.indexOf("function interact()"));
  assert.ok(calls[1].index < game.indexOf("const nearestPickup"));
});

test("interface fonts keep one full Noto answer face plus subset decorative faces", () => {
  const links = html.match(/https:\/\/fonts\.googleapis\.com\/css2\?[^"]+/g) || [];
  assert.equal(links.length, 3);
  const fullAnswerFace = links.find(link => link.includes("family=Noto+Sans+JP") && !link.includes("&text="));
  const subsetLinks = links.filter(link => link.includes("&text="));
  assert.ok(fullAnswerFace, "answers need a complete Noto Sans JP face to prevent per-glyph fallback");
  assert.equal(subsetLinks.length, 2);
  assert.ok(subsetLinks.every(link => link.includes("family=Noto+Sans+JP")));
  const subset = subsetLinks.map(link=>new URL(link).searchParams.get('text')).join('');
  for(const char of '王直接抽玩↻橫向遊設定完成返回↑↓') assert.ok(subset.includes(char),`missing font character: ${char}`);
});

test("answer pads paint on the ground before the player and monsters", () => {
  const pad = game.indexOf("ctx.arc(p.x, p.y, 36, 0, 6.28)");
  const actors = game.indexOf("actors.sort");
  assert.ok(pad > 0 && actors > pad);
});

test("listening answers use the same ground pads and dwell as text deliveries", () => {
  const listeningUI = fs.readFileSync("js/ui-delivery-listening.js", "utf8");
  assert.doesNotMatch(listeningUI, /delivery-listening-choices|actions\.answer/);
  assert.match(game, /if \(deliveryPadsReady\(\) && job\.lock <= 0 && toDist < 270\)/);
  assert.match(game, /if \(job\.hold >= READ_DWELL\) resolve\(idx\)/);
  assert.match(game, /listening\.drawPicture\(ctx, picture, p\.x, p\.y - 10, 70\)/);
});

test("the listening parcel uses one carry anchor and the delivery reading pose remains opaque", () => {
  const cargo = game.slice(game.indexOf("function drawCargo"), game.indexOf("function drawShiomeWave"));
  assert.doesNotMatch(cargo, /barrierTimer|\.reading|readClosed/);
  assert.equal([...cargo.matchAll(/listening\.drawCrate/g)].length, 1);
  assert.match(game, /const combatBlink = job\?\.reading \? 0 : P\.inv/);
  assert.match(game, /RENDERER\.drawPlayer\(P, dashT > 0, combatBlink,/);
  assert.match(game, /if \(!safeRead\) P\.inv = Math\.max\(0, P\.inv - dt\)/);
});

test("dormant reverse-delivery rendering retains its text branch; live orders stay forward", () => {
  assert.match(game, /job\.rev \? job\.ans\[i\]\.zh : job\.ans\[i\]\.jp/);
  assert.match(game, /const gain = 10/);
});
