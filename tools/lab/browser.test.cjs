"use strict";

const { test, expect } = require("@playwright/test");
const { readFile, writeFile } = require("node:fs/promises");
const path = require("node:path");

const devScene = "/?dev=1&skillLab=expansion&skill=spider_silk";
const seed = 1201;
const snapshots = page => page.evaluate(() => window.ACTIVE_SKILL_LAB.snapshot());
const reports = new WeakMap();

test.beforeEach(async ({ page, baseURL }, testInfo) => {
  const problems = [];
  const warnings = [];
  const retiredRequests = [];
  reports.set(page, { seed, consoleWarnings: warnings, browserErrors: problems, retiredRequests });
  page.on("request", request => {
    if (new URL(request.url()).pathname === "/assets/img/ui/awaken_seal.svg") retiredRequests.push(request.url());
  });
  page.on("pageerror", error => problems.push(error.message));
  page.on("console", message => {
    if (message.type() === "error") problems.push(message.text());
    if (message.type() === "warning") warnings.push(message.text());
  });
  page.on("response", response => {
    if (response.status() >= 400) problems.push(response.status() + " " + response.url());
  });
  page.on("requestfailed", request => {
    if (request.failure()?.errorText !== "net::ERR_ABORTED") {
      problems.push(request.failure()?.errorText + " " + request.url());
    }
  });
  await page.route("**/*", route => {
    const { origin, hostname } = new URL(route.request().url());
    if (origin === baseURL) return route.continue();
    if (hostname === "fonts.googleapis.com") return route.fulfill({ contentType: "text/css", body: "" });
    return route.abort("blockedbyclient");
  });
  if (testInfo.title.startsWith("Official C2 |")) return;
  await page.goto(devScene, { waitUntil: "domcontentloaded" });
  await expect(page.locator("#active-skill-lab")).toBeVisible();
  await page.locator('#active-skill-lab input[name="seed"]').fill(String(seed));
});

test.afterEach(async ({ page }) => {
  const report = reports.get(page);
  console.log(JSON.stringify(report));
  expect(report.retiredRequests).toEqual([]);
  expect(report.browserErrors).toEqual([]);
});

test("AutoPlay and Game Feel | seeded DEV encounter, keyboard and pause", async ({ page }) => {
  const lab = page.locator("#active-skill-lab");
  await lab.getByLabel("固定敵人位置").check();
  await lab.getByRole("button", { name: "開始／重置" }).press("Enter");
  await expect.poll(async () => (await snapshots(page)).state).toBe("play");
  const initial = await snapshots(page);
  expect(initial.build.activeSkills).toEqual(["spider_silk"]);
  expect(initial.orderCount).toBe(0);

  await expect.poll(async () => {
    const { enemies, effects } = await snapshots(page);
    return enemies[0]?.hp < 48 && effects.some(effect => effect.id === "spider_silk" && effect.event === "bind");
  }, { timeout: 4_000, intervals: [25, 50, 100] }).toBe(true);

  const beforeMove = (await snapshots(page)).courier;
  await page.keyboard.down("ArrowRight");
  try {
    await expect.poll(async () => (await snapshots(page)).courier.x).toBeGreaterThan(beforeMove.x + 6);
  } finally {
    await page.keyboard.up("ArrowRight");
  }

  await page.keyboard.press("Escape");
  await expect.poll(async () => (await snapshots(page)).state).toBe("pause");
  const paused = await snapshots(page);
  expect(paused.elapsed).toBeLessThan(5);
  const officialKeys = await page.evaluate(() => Object.keys(localStorage).filter(key =>
    /^yokai-delivery-(?:v1|cards-v1)(?:$|:)/.test(key) || key === "yokai.overworld.lastNode"));
  expect(officialKeys).toEqual([]);
  console.log(JSON.stringify({
    mode: "dev-skill-lab", seed, elapsed: paused.elapsed,
    courierDx: paused.courier.x - beforeMove.x, enemyHp: paused.enemies[0]?.hp, officialKeys
  }));
});

test("Visual | static DEV controls", async ({ page, browser }) => {
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const panel = page.locator("#active-skill-lab form");
  const filename = "skill-lab-" + process.platform + "-" + browser.version() + ".png";
  await expect(panel).toHaveScreenshot(filename, { threshold: 0.1, maxDiffPixels: 0 });
});

test("AutoPlay telemetry | loopback standard DEV only, with detached snapshots", async ({ page }) => {
  for (const query of ["?autoplay=1", "?autoplay=1&dev=1"]) {
    await page.goto("/" + query, { waitUntil: "domcontentloaded" });
    expect(await page.evaluate(() => typeof window.YOKAI_AUTOPLAY)).toBe("undefined");
  }
  await page.goto("/?autoplay=1&dev=1&deliveryTrial=1", { waitUntil: "domcontentloaded" });
  const proof = await page.evaluate(() => {
    const api = window.YOKAI_AUTOPLAY;
    const snapshot = api.snapshot();
    snapshot.player.x = -99999;
    snapshot.weaponLevels.katana = 99;
    snapshot.stats.invalid = true;
    const fresh = api.snapshot();
    return {
      standard: fresh.standardRun, playerDetached: fresh.player.x !== -99999,
      buildDetached: fresh.weaponLevels.katana !== 99, statsDetached: !fresh.stats.invalid,
      readonly: Object.isFrozen(api) && Object.keys(api).join(",") === "snapshot"
    };
  });
  expect(proof).toEqual({ standard: true, playerDetached: true, buildDetached: true, statsDetached: true, readonly: true });
});

test("Official C2 | standard URL, combat, approved art and night codex", async ({ page }) => {
  const manifest = JSON.parse(await readFile(path.resolve(__dirname,
    "../../assets/img/skills/skill-refinements-manifest.json"), "utf8"));
  const expected = manifest.assets.filter(asset=>!asset.path.includes("/seal-nail/")).map(asset => "/" + asset.path);
  const loaded = new Set();
  const devRequests = [];
  page.on("response", response => {
    if (response.ok()) loaded.add(new URL(response.url()).pathname);
  });
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.pathname.startsWith("/art/dev-runtime/") || /dev-(?:active-skill-lab|katana-ward-art)/.test(url.pathname))
      devRequests.push(url.pathname);
  });
  await page.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    const play = AudioBufferSourceNode.prototype.start;
    window.c2Probe = { art: [], audio: [], foot: null };
    CanvasRenderingContext2D.prototype.drawImage = function(image, ...rect) {
      const src = image.src;
      if (src && /ward-(?:slash|contact)|katana__slash__lv05|ink-howl-ring/.test(src))
        c2Probe.art.push({ src, rect, alpha:this.globalAlpha, matrix:this.getTransform().toJSON() });
      return draw.call(this, image, ...rect);
    };
    AudioBufferSourceNode.prototype.start = function(...args) {
      if (this.buffer) c2Probe.audio.push(this.buffer.duration);
      return play.apply(this, args);
    };
  });
  await page.route("**/js/game.js?*", async route => {
    const response = await route.fetch();
    const source = await response.text();
    const drawWard = "    officialKatanaArt?.paint(ctx, elapsed, bossWarningVisible);";
    expect(source).toContain(drawWard);
    const end = source.lastIndexOf("})();");
    const hook = `
      const testMob = (dx, dy, type="ghost") => ({
        x:P.x+dx, y:P.y+dy, hp:500, max:500, speed:0, flash:0, wob:0, type
      });
      function pickTestSkill(id) {
        WL[id] = 4;
        for (let attempt=0; attempt<64; attempt++) {
          const card = getEligibleChoices().find(card => card.choiceId === "weapon:"+id+":5");
          if (card?.f()) return card.d;
        }
        throw new Error("Failed to offer "+id);
      }
      function testDraw() {
        ctx.save();
        ctx.setTransform(1,0,0,1,0,0);
        drawWorld();
        ctx.restore();
      }
      window.c2Official = {
        boot() {
          start("night-town");
          state = "pause";
          WL.barrier = WL.fire = WL.thunder = 5;
          const katanaCard = pickTestSkill("katana");
          WL.thunder = 0;
          const wolfCard = pickTestSkill("shikigami");
          WL.barrier = WL.fire = 0;
          window.c2Probe.cards = [katanaCard,wolfCard];
          solids.length = 0;
        },
        slash(angle, warning) {
          state = "play";
          WL.shikigami = 0;
          elapsed += 1;
          winds = [];
          crosscuts = [];
          P.faceAng = angle;
          const mob = testMob(90*Math.cos(angle),90*Math.sin(angle),warning ? "boss" : "ghost");
          if (warning) mob.hazard = {kind:"ring",phase:"telegraph",x:mob.x,y:mob.y,r:80};
          enemies = [mob];
          wT.katana = 0;
          weapons(1/60);
          c2Probe.art.length = 0;
          testDraw();
          state = "pause";
          return { damage:500-mob.hp, foot:c2Probe.foot, art:c2Probe.art.slice() };
        },
        wolves() {
          state = "play";
          winds = [];
          WL.katana = 0;
          WL.shikigami = 5;
          const near = testMob(96,0), tank = testMob(116,35,"tank"), other = testMob(143,-24);
          enemies = [near,tank,other];
          const samples = [];
          let feared = false;
          for (let tick=0; tick<172; tick++) {
            elapsed += 1/60;
            weapons(1/60);
            feared ||= shikigami.isFeared(near);
            const {howlPulse,howlAge}=shikigami.snapshot();
            if (!howlPulse || tick%3) continue;
            c2Probe.art.length = 0;
            testDraw();
            const ring = c2Probe.art.find(frame => frame.src.includes("ink-howl-ring"));
            if (ring) samples.push({pulse:howlPulse.pulse,age:howlAge,...ring});
          }
          state = "pause";
          return {feared,samples};
        },
        codex() { openCodex("cards"); }
      };
    `;
    const patched = (source.slice(0,end) + hook + source.slice(end)).replace(drawWard,
      "    window.c2Probe.foot = ctx.getTransform().transformPoint(P).toJSON();\n" + drawWard);
    await route.fulfill({ response,body:patched });
  });
  await page.goto("/", { waitUntil:"domcontentloaded" });
  await page.evaluate(() => document.addEventListener("keydown", c2Official.boot, {once:true}));
  await page.keyboard.press("F8");
  await expect.poll(() => expected.filter(url => !loaded.has(url)), {timeout:8000}).toEqual([]);
  await page.evaluate(async paths => Promise.all(paths.filter(url => url.endsWith(".webp")).map(url => {
    const image = new Image(); image.src = url; return image.decode();
  })), expected);
  expect(await page.evaluate(() => [location.search, typeof window.ACTIVE_SKILL_LAB, ...c2Probe.cards])).toEqual([
    "", "undefined", expect.stringContaining("82%"), expect.stringContaining("三波狼嚎")
  ]);
  for (let direction=0; direction<8; direction++) {
    const angle = direction*Math.PI/4, warning = direction===0;
    const cast = await page.evaluate(({angle,warning}) => c2Official.slash(angle,warning), {angle,warning});
    expect(cast.damage).toBeGreaterThan(6);
    const slash = cast.art.find(frame => frame.alpha === (warning ? .42 : .90) && frame.src.includes("ward-slash"));
    expect(slash.src).toMatch(/\/assets\/img\/.+ward-slash__lv05__f01\.webp$/);
    expect(slash.rect[2]*197/512).toBeCloseTo(193*1.24*1.5,6);
    expect(slash.rect[3]*197/512).toBeCloseTo(193*1.08*1.5,6);
    expect(slash.matrix.a).toBeCloseTo(Math.cos(angle),6);
    expect(slash.matrix.b).toBeCloseTo(Math.sin(angle)*.60,6);
    expect(slash.matrix.e).toBeCloseTo(cast.foot.x,6);
    expect(slash.matrix.f).toBeCloseTo(cast.foot.y,6);
    const wind = cast.art.find(frame => frame.src.includes("katana__slash__lv05"));
    expect(wind.rect.slice(-2)).toEqual([160,442]);
    if (warning) expect(cast.art.filter(frame => frame.src.includes("ward-slash"))).toHaveLength(1);
  }
  const wolves = await page.evaluate(() => c2Official.wolves());
  expect(wolves.feared).toBe(true);
  const rim = [187,194,207,218,230,224];
  for (const pulse of [1,2,3]) {
    const wave = wolves.samples.filter(sample => sample.pulse===pulse).map(sample => ({
      radius:sample.rect[2]*rim[Number(sample.src.match(/__f0(\d)\.webp/)[1])-1]/512,
      alpha:sample.alpha
    }));
    expect(wave.length).toBeGreaterThan(8);
    expect(wave.every((point,i) => !i || point.radius>wave[i-1].radius && point.alpha<wave[i-1].alpha)).toBe(true);
    expect(wave.at(-1).radius).toBeGreaterThan(350);
  }
  await expect.poll(() => page.evaluate(() => c2Probe.audio.filter(seconds => Math.abs(seconds-2.3776)<.001).length)).toBe(1);
  await page.evaluate(() => c2Official.codex());
  await page.getByRole("tab",{name:"秘術卡片"}).click();
  await page.getByRole("button",{name:/式神・召喚/}).click();
  await expect(page.locator(".yc-levels li").nth(2)).toContainText("召喚黑狼");
  await expect(page.locator(".yc-levels li").nth(4)).toContainText("三波狼嚎");
  await page.getByRole("button",{name:/妖刀斬/}).click();
  await expect(page.locator(".yc-levels li").nth(4)).toContainText("82%");
  expect(devRequests).toEqual([]);
  console.log(JSON.stringify({ mode:"official", approvedAssets:expected.length, katanaDirections:8, howlPulses:3 }));
});

test("C2 final | real Web Audio starts for the promoted local clips", async ({page})=>{
  await page.addInitScript(()=>{
    const arrays=new WeakMap(), buffers=new WeakMap();
    const arrayBuffer=Response.prototype.arrayBuffer;
    Response.prototype.arrayBuffer=async function(){
      const bytes=await arrayBuffer.call(this);
      arrays.set(bytes,this.url);
      return bytes;
    };
    const decode=BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData=function(bytes,...args){
      const url=arrays.get(bytes);
      return decode.call(this,bytes,...args).then(buffer=>{
        if(url)buffers.set(buffer,new URL(url).pathname);
        return buffer;
      });
    };
    const start=AudioBufferSourceNode.prototype.start;
    window.c2AudioStarts=[];
    AudioBufferSourceNode.prototype.start=function(...args){
      const result=start.apply(this,args);
      if(this.buffer && this.context.state==="running")
        c2AudioStarts.push({path:buffers.get(this.buffer),t:this.context.currentTime});
      return result;
    };
  });
  await page.goto("/?dev=1&stageLab=1&skillLab=expansion");
  const lab=page.locator("#active-skill-lab");
  const start=async (id,scene,stage="")=>{
    if(!await lab.evaluate(node=>node.open))await lab.locator("summary").click();
    await lab.locator('[name="reviewSkill"]').selectOption(id);
    await lab.locator('[name="scene"]').selectOption(scene);
    await lab.locator('[name="stage"]').selectOption(stage);
    await lab.getByLabel("固定敵人位置").check();
    await lab.getByRole("button",{name:"開始／重置"}).click();
  };
  const played=()=>page.evaluate(()=>c2AudioStarts.map(row=>row.path?.split("/").at(-1)));
  await start("needle","closeBoss");
  await expect.poll(played).toContain("needle__burst__lv05.mp3");
  await start("wind_hole","crowd");
  await expect.poll(played).toContain("wind-hole__slice.mp3");
  await start("spider_silk","crowd");
  await expect.poll(played).toEqual(expect.arrayContaining(["spider-silk__bind.mp3","spider-silk__tick.mp3"]));
  await start("ice_ball","kyoto","hyakki-kyoto");
  await expect.poll(played,{timeout:8000}).toEqual(expect.arrayContaining(["ice-ball__enemy-hit.mp3","ice-ball__wall-hit.mp3"]));
  expect((await snapshots(page)).stage).toBe("hyakki-kyoto");
  expect((await lab.locator("select").evaluateAll(nodes=>nodes.map(node=>node.name))).some(name=>/mode|hitAudio|spacingTrial/i.test(name))).toBe(false);
  console.log(JSON.stringify(await page.evaluate(()=>c2AudioStarts)));
});

test('Lv5 katana starts and resets with default collision diagnostics enabled', async ({page}) => {
  const errors=[];
  page.on('pageerror', e=>errors.push(e.message));
  page.on('console', m=>{if(m.type()==='error' && m.text().includes('遊戲迴圈發生錯誤')) errors.push(m.text());});
  await page.goto('/?dev=1&stageLab=1&skillLab=expansion&skill=katana&scene=farBoss');
  const lab=page.locator('#active-skill-lab');
  for (let i=0;i<2;i++) {
    if (!await lab.evaluate(n=>n.open)) await lab.locator('summary').click();
    await expect(lab.getByLabel('顯示碰撞診斷')).toBeChecked();
    await lab.getByRole('button',{name:'開始／重置'}).click();
    await expect.poll(async()=>{const s=await snapshots(page); return s.state==='play' && s.elapsed>0.3;},{timeout:15000}).toBe(true);
    const before=(await snapshots(page)).elapsed;
    await expect.poll(async()=>{const s=await snapshots(page); return s.state==='play' && s.elapsed>before+0.3;}).toBe(true);
    expect(errors).toEqual([]);
  }
});
