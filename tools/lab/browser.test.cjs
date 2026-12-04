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
  expect(initial.build.activeSkills).toEqual(["katana", "spider_silk"]);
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

test("C1 | all thirteen skills and the katana baseline through the same DEV form", async ({ page }) => {
  await page.goto("/?dev=1&stageLab=1&skillLab=expansion&review=c1");
  const lab = page.locator("#active-skill-lab");
  const pick = lab.locator('[name="reviewSkill"]');
  const values = await pick.locator("option").evaluateAll(options => options.map(option => option.value));
  expect(values).toEqual(["baseline","katana","needle","fire","barrier","thunder","boom",
    "ink_trail","seal_nail","shikigami","hamaya","spider_silk","ice_ball","wind_hole"]);
  const before = await page.evaluate(() => {
    const key = "yokai-delivery-v1";
    const value = JSON.stringify({progress:{completed:{"night-town":true}}});
    localStorage.setItem(key,value);
    return value;
  });
  // Submit through the real form for all ranks, without waiting in each identical scene.
  const builds = await lab.evaluate((panel, ids) => {
    const form = panel.querySelector("form");
    const pick = form.elements.reviewSkill;
    const rows = [];
    for (const id of ids) {
      for (const rank of id === "baseline" ? [1] : [4,5]) {
        pick.value = id;
        pick.dispatchEvent(new Event("change",{bubbles:true}));
        const field = form.querySelector("fieldset:not([hidden])");
        if (field) field.querySelector("select").value = String(rank);
        form.requestSubmit();
        const { build } = window.ACTIVE_SKILL_LAB.snapshot();
        rows.push([build.activeSkills,build.WL[id === "baseline" ? "katana" : id]]);
      }
    }
    return rows;
  }, values);
  expect(builds).toEqual(values.flatMap(id => id === "baseline" ? [[["katana"],1]] : [[[id],4],[[id],5]]));
  await lab.locator("summary").click();
  await pick.selectOption("katana");
  const field = lab.locator("fieldset:not([hidden])");
  await field.getByRole("combobox").first().selectOption("5");
  await field.getByLabel("方案").selectOption("1");
  await lab.locator('[name="scene"]').selectOption("kyoto");
  await lab.getByRole("button",{name:"開始／重置"}).click();
  const kyoto = await snapshots(page);
  expect(kyoto).toMatchObject({state:"play",stage:"hyakki-kyoto",scene:"kyoto",candidateSkill:"katana",orderCount:0});
  expect(kyoto.enemies).toHaveLength(36);
  await expect.poll(async () => (await snapshots(page)).elapsed).toBeGreaterThan(.4);
  expect(await page.evaluate(()=>localStorage.getItem("yokai-delivery-v1"))).toBe(before);

  await page.setViewportSize({width:844,height:390});
  await lab.locator("summary").click();
  expect(await lab.evaluate(panel=>panel.scrollWidth<=panel.clientWidth)).toBe(true);
  for (const id of ["needle","seal_nail"]) {
    if (!(await lab.locator("form").isVisible())) await lab.locator("summary").click();
    await pick.selectOption(id);
    await field.getByRole("combobox").first().selectOption("5");
    await field.getByLabel("方案").selectOption("1");
    await lab.getByRole("button",{name:"開始／重置"}).click();
    expect((await snapshots(page)).candidateSkill).toBe(id);
  }
  await page.goto("/?dev=1&deliveryTrial=1&skillLab=expansion&review=c1");
  await expect(lab.locator('[name="reviewSkill"]')).toHaveCount(0);
  await page.goto("/?skillLab=expansion&review=c1");
  await expect(lab).toHaveCount(0);
  expect(await page.evaluate(()=>typeof window.ACTIVE_SKILL_LAB)).toBe("undefined");
});

test("C2-B | compare Katana modes, loadouts and existing raster art", async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    window.katanaDraws = new Set();
    CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
      const match = image.src?.match(/katana__slash__lv0[45]\.webp/);
      if (match) window.katanaDraws.add(match[0]);
      return draw.call(this, image, ...args);
    };
  });
  await page.goto("/?dev=1&stageLab=1&skillLab=expansion&review=c2b");
  const lab = page.locator("#active-skill-lab");
  const form = lab.locator("form");
  const mode = form.getByLabel("妖刀方案");
  const start = form.getByRole("button", { name: "開始／重置" });
  const open = lab.locator("summary");
  const official = await page.evaluate(() => {
    const key = "yokai-delivery-v1";
    const value = JSON.stringify({progress:{completed:{"night-town":true}}});
    localStorage.setItem(key, value);
    return value;
  });
  await form.getByLabel("固定敵人位置").check();
  const modes = ["lv4", "lv5", "c1", "ward", "v2-82", "v2-90", "v2-100"];
  const diagnostics = form.getByLabel("顯示斬擊範圍、刀氣軌跡及命中數");
  const counter = lab.locator("#katana-lab-hits");
  for (const id of modes) {
    await mode.selectOption(id);
    if (id === "v2-100") {
      await diagnostics.check();
      await page.evaluate(() => katanaDraws.clear());
    }
    await start.press("Enter");
    const snapshot = await snapshots(page);
    expect(snapshot).toMatchObject({ state:"play", scene:"crowd", katanaMode:id, orderCount:0,
      candidateSkill: ["lv4", "lv5"].includes(id) ? null : "katana" });
    expect(snapshot.build.WL.katana).toBe(id === "lv4" ? 4 : 5);
    expect(snapshot.enemies).toHaveLength(96);
    if (id !== "v2-100") await open.click();
  }
  await expect.poll(() => page.evaluate(() => [...katanaDraws].sort())).toEqual([
    "katana__slash__lv04.webp", "katana__slash__lv05.webp"
  ]);
  await expect(counter).toHaveText(/近刃 [1-9]\d* · 主風刃 [1-9]\d* · 雙段 [1-9]\d*/);
  await expect(open).toHaveAccessibleDescription(/累計.*近刃.*主風刃.*雙段/);
  await page.screenshot({ path:testInfo.outputPath("katana-v2.png") });
  for (const [scene,distance,expected] of [["closeBoss",100,1],["farBoss",360,0]]) {
    await open.click();
    await mode.selectOption("v2-82");
    await form.getByLabel("敵群").selectOption(scene);
    await start.press("Enter");
    const { courier, enemies } = await snapshots(page);
    expect(enemies).toHaveLength(1);
    expect(Math.hypot(enemies[0].x-courier.x,enemies[0].y-courier.y)).toBeCloseTo(distance);
    await expect.poll(async () => {
      const { hits } = (await snapshots(page)).sword;
      return hits.wind > 0 && (hits.near > 0 ? 1 : 0) === expected && (hits.both > 0 ? 1 : 0) === expected;
    }).toBe(true);
  }
  await page.setViewportSize({ width:844, height:390 });
  await open.click();
  await mode.selectOption("ward");
  await form.getByLabel("構築", { exact:true }).selectOption("0");
  await form.getByLabel("敵群").selectOption("kyoto");
  const cards = form.locator("fieldset input[type=checkbox]");
  await expect(cards).toHaveCount(4);
  await cards.nth(0).check();
  await cards.nth(1).check();
  await expect(cards.nth(2)).toBeDisabled();
  expect(await lab.evaluate(panel => panel.scrollWidth <= panel.clientWidth)).toBe(true);
  await start.click();
  const kyoto = await snapshots(page);
  expect(kyoto).toMatchObject({stage:"hyakki-kyoto", katanaMode:"ward", wolfVersion:3.1});
  expect(kyoto.enemies).toHaveLength(36);
  expect(kyoto.build.mutations).toEqual(["mut_crosscut", "mut_iaicharge"]);
  expect(kyoto.build.activeSkills.sort()).toEqual(["barrier", "hamaya", "katana", "shikigami"]);
  await expect.poll(async () => (await snapshots(page)).elapsed).toBeGreaterThan(.4);
  await open.click();
  await diagnostics.uncheck();
  await expect(counter).toBeHidden();
  await expect(open).not.toHaveAttribute("aria-describedby");
  expect(await page.evaluate(() => localStorage.getItem("yokai-delivery-v1"))).toBe(official);
  await page.goto("/?dev=1&deliveryTrial=1&skillLab=expansion&review=c2b");
  await expect(mode).toHaveCount(0);
  await page.goto("/?skillLab=expansion&review=c2b");
  await expect(lab).toHaveCount(0);
});

test("C2 follow-up | howl timing, ratio routes and dense-scene draw counts", async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    const audio = AudioBufferSourceNode.prototype.start;
    window.followC2 = { frames:[], samples:[], audio:[], wavePictures:{}, frame:null, start(t,state) {
      if (state!=="play" || !(t>0) || t>4) { this.frame=null; return; }
      const snapshot=ACTIVE_SKILL_LAB.snapshot();
      const {wolves,howlAge,howlPulse}=snapshot.shikigami;
      const black=wolves.find(w=>w.coat==="black");
      if(black)this.samples.push({t,age:howlAge,pulse:howlPulse,black,white:wolves[0].dashes,
        feared:snapshot.enemies.filter(e=>e.feared).length});
      this.frame={t,howlAge,pulse:howlPulse?.pulse,total:0,fx:{}};
      this.frames.push(this.frame);
    }};
    CanvasRenderingContext2D.prototype.drawImage = function(img, ...args) {
      const result=draw.call(this,img,...args);
      const row=followC2.frame;
      if (row) {
        row.total++;
        const src=img.src ?? "";
        const asset=src.match(/(ink-howl-ring|sprite__black-howl|ward-slash|ward-contact|katana__slash__lv05)/);
        if(asset) {
          (row.fx[asset[1]] ??= []).push({alpha:this.globalAlpha,w:args[2],h:args[3],src});
          const waveAge=row.howlAge-[.30,1.05,1.80][row.pulse-1];
          if(asset[1]==="ink-howl-ring" && waveAge>=.45 && !followC2.wavePictures[row.pulse]){
            followC2.wavePictures[row.pulse]="pending";
            queueMicrotask(()=>{followC2.wavePictures[row.pulse]=this.canvas.toDataURL("image/png");});
          }
        }
      }
      return result;
    };
    AudioBufferSourceNode.prototype.start = function(...args) {
      if(this.buffer)followC2.audio.push(this.buffer.duration);
      return audio.apply(this,args);
    };
  });
  await page.route("**/js/game.js?*", async route => {
    const response=await route.fetch();
    const source=await response.text();
    expect(source).toContain("  function drawWorld() {");
    await route.fulfill({response,body:source
      .replace("  function drawWorld() {","  function drawWorld() {\n    window.followC2.start(elapsed,state);")
      .replace("const wallDt = Math.max(0, Math.min((now - last) / 1000, 0.2));",
        'const wallDt = state === "play" ? 1/60 : Math.max(0, Math.min((now - last) / 1000, 0.2));')});
  });
  const root="/?dev=1&stageLab=1&skillLab=expansion";
  const wolfURL=root+"&review=c2a-v32";
  const lab=page.locator("#active-skill-lab");
  const go=async (route, variant) => {
    await page.goto(route,{waitUntil:"domcontentloaded"});
    const nav=lab.getByRole("navigation",{name:"追加候選比較"});
    await expect(nav.getByRole("link")).toHaveCount(4);
    if(route.startsWith(wolfURL))await expect(lab.getByLabel("V3.2 聲浪").locator("option")).toHaveCount(2);
    if(variant)await expect(lab.getByLabel("刀光比例").locator("option")).toHaveCount(3);
    const assets=await page.evaluate(() => {
      const selector=location.search.includes("katanaArt") ? /ward-(?:slash|contact)/ : /(?:ink-howl-ring|black-howl)/;
      return performance.getEntriesByType("resource").filter(r=>selector.test(r.name)).map(r=>r.name);
    });
    await page.evaluate(async urls=>Promise.all(urls.map(async url=>{
      const frame=new Image();frame.src=url;await frame.decode();
    })),assets);
    await lab.getByLabel("固定敵人位置").check();
    if(variant) await lab.getByLabel("妖刀・十字交斬").check();
    await lab.getByRole("button",{name:"開始／重置"}).click();
    expect((await snapshots(page)).enemies).toHaveLength(96);
    if(route===wolfURL+"&howlVisual=original"){
      await page.waitForFunction(()=>followC2.frames.some(row=>row.pulse===2 && row.fx["ink-howl-ring"]?.[0].w>270));
      await page.screenshot({path:testInfo.outputPath("black-wolf-v32-second-wave.png")});
    }
    await page.waitForFunction(()=>ACTIVE_SKILL_LAB.snapshot().elapsed>=4.05);
    return page.evaluate(()=>({frames:followC2.frames,samples:followC2.samples,audio:followC2.audio,wavePictures:followC2.wavePictures}));
  };
  const oldWolf=await go(root+"&review=c2a-v31");
  const wolf=await go(wolfURL+"&howlVisual=original");
  expect((await snapshots(page)).howlVisual).toBe("original");
  const locked=wolf.samples.filter(row=>row.age!==undefined);
  expect([...new Set(locked.map(r=>r.black.phase))]).toEqual(["howl-windup","howl","howl-recovery"]);
  expect(Math.max(...locked.map(r=>r.age))).toBeGreaterThan(2.62);
  expect(new Set(locked.map(r=>r.black.position.join(","))).size).toBe(1);
  expect(locked.every(r=>r.black.bites===0)).toBe(true);
  expect(locked.at(-1).white).toBeGreaterThan(0);
  expect(wolf.samples.at(-1).black.bites).toBeGreaterThan(0);
  expect(wolf.audio.filter(duration=>Math.abs(duration-2.377583)<.001)).toHaveLength(1);
  const pulses=[1,2,3].map(i=>locked.find(row=>row.pulse?.pulse===i));
  expect(pulses.map(r=>r.pulse.controls)).toEqual([true,false,false]);
  for(const [i,at] of [.30,1.05,1.80].entries()) {
    expect(pulses[i].age).toBeGreaterThanOrEqual(at-1e-6);
    expect(pulses[i].age).toBeLessThan(at+1/60+1e-6);
  }
  const maxAlpha=[1,2,3].map(i=>Math.max(...wolf.frames.filter(row=>row.pulse===i)
    .flatMap(row=>(row.fx["ink-howl-ring"] ?? []).map(f=>f.alpha))));
  expect(maxAlpha).toEqual([.96,.96*.86,.96*.73]);
  for(const {pulse:{pulse,at}} of pulses) {
    const tail=wolf.frames.find(row=>row.pulse===pulse && row.howlAge>=at+.50);
    expect(tail.fx["ink-howl-ring"][0].alpha).toBeGreaterThan(maxAlpha[pulse-1]*.55);
  }
  const saveWaves=async ({wavePictures}, name)=>{
    for(const pulse of [1,2,3]){
      expect(wavePictures[pulse]).toMatch(/^data:image\/png;base64,/);
      const file=name+"-wave-"+pulse+".png";
      const path=testInfo.outputPath(file);
      await writeFile(path,Buffer.from(wavePictures[pulse].split(",")[1],"base64"));
      await testInfo.attach(file,{path,contentType:"image/png"});
    }
  };
  await saveWaves(wolf,"black-wolf");
  const howlImages=wolf.frames.flatMap(row=>row.fx["sprite__black-howl"]??[]);
  expect(new Set(howlImages.map(f=>f.src)).size).toBe(6);
  const expanded=await go(wolfURL);
  expect((await snapshots(page)).howlVisual).toBe("expanded");
  await saveWaves(expanded,"black-wolf-expanded");
  const assertExpansion=({frames})=>[1,2,3].map(pulse=>{
    const rim=[187,194,207,218,230,224];
    const points=frames.filter(row=>row.pulse===pulse && row.fx["ink-howl-ring"])
      .map(row=>{
        const {src,w,alpha}=row.fx["ink-howl-ring"][0];
        const frame=Number(src.match(/__f0(\d)\.webp/)[1]);
        return {radius:w*rim[frame-1]/512,alpha,t:row.t};
      }).filter((row,i,rows)=>!i || row.t>rows[i-1].t);
    expect(points.length).toBeGreaterThan(30);
    expect(points.every((row,i)=>!i || row.radius>points[i-1].radius && row.alpha<points[i-1].alpha)).toBe(true);
    expect(points.some(row=>row.radius>=355 && row.alpha>.20)).toBe(true);
    return {frames:points.length,visibleRadius:Math.max(...points.filter(row=>row.alpha>.10).map(row=>row.radius)),
      peakAlpha:points[0].alpha,endRadius:points.at(-1).radius};
  });
  const expandedWaves=assertExpansion(expanded);
  expect(expandedWaves[0].peakAlpha).toBeGreaterThan(expandedWaves[1].peakAlpha);
  expect(expandedWaves[1].peakAlpha).toBeGreaterThan(expandedWaves[2].peakAlpha);
  const original=root+"&review=c2b&katanaArt=1";
  const oldKatana=await go(original,true);
  const katana=await go(original+"&katanaRatio=new",true);
  expect((await snapshots(page)).katanaRatio).toBe("new");
  const largeKatana=await go(original+"&katanaRatio=large",true);
  expect((await snapshots(page)).katanaRatio).toBe("large");
  const analyze=({frames}, assets) => {
    const counts=frames.map(row=>assets.reduce((n,asset)=>n+(row.fx[asset]?.length??0),0));
    const totals=frames.map(row=>row.total).sort((a,b)=>a-b);
    return {frames:frames.length,assetDraws:counts.reduce((a,b)=>a+b,0),peakAssetDraws:Math.max(...counts),
      medianSceneDraws:totals[Math.floor(totals.length*.5)],p95SceneDraws:totals[Math.floor(totals.length*.95)]};
  };
  const katanaAssets=["ward-slash","ward-contact","katana__slash__lv05"];
  const stats={wolf31:analyze(oldWolf,["ink-howl-ring"]),wolf32:analyze(wolf,["ink-howl-ring"]),
    wolfExpanded:analyze(expanded,["ink-howl-ring"]),expandedWaves,
    katanaOriginal:analyze(oldKatana,katanaAssets),katanaRatio:analyze(katana,katanaAssets),katanaLarge:analyze(largeKatana,katanaAssets),maxAlpha,
    pulseAges:pulses.map(row=>row.age)};
  expect(stats.wolf31.peakAssetDraws).toBe(1);
  expect(stats.wolf32.peakAssetDraws).toBe(1);
  expect(stats.wolfExpanded.peakAssetDraws).toBe(1);
  expect(stats.wolf32.assetDraws).toBeGreaterThan(2*stats.wolf31.assetDraws);
  expect(stats.katanaRatio.peakAssetDraws).toBeLessThanOrEqual(stats.katanaOriginal.peakAssetDraws+1);
  expect(katana.frames.some(r=>r.fx["ward-slash"]?.some(f=>f.alpha===.32))).toBe(true);
  const firstSlash=({frames})=>frames.flatMap(row=>row.fx["ward-slash"]??[])
    .find(f=>f.alpha>=.90 && f.src.endsWith("f01.webp"));
  expect(firstSlash(katana).w / firstSlash(oldKatana).w).toBeCloseTo(1.24,8);
  expect(firstSlash(katana).h / firstSlash(oldKatana).h).toBeCloseTo(1.08,8);
  expect(firstSlash(largeKatana).w / firstSlash(katana).w).toBeCloseTo(1.5,8);
  expect(firstSlash(largeKatana).h / firstSlash(katana).h).toBeCloseTo(1.5,8);
  for(const {frames} of [katana,largeKatana])
    expect(frames.some(r=>r.fx["katana__slash__lv05"]?.some(f=>f.w===160 && f.h===442))).toBe(true);
  stats.compactWaves={};
  for(const [name,width,height] of [["tablet",1024,768],["phone-landscape",844,390]]){
    await page.setViewportSize({width,height});
    const compact=await go(wolfURL);
    stats.compactWaves[name]=assertExpansion(compact);
    await saveWaves(compact,"black-wolf-"+name);
  }
  await testInfo.attach("dense-draw-counts.json",{body:JSON.stringify(stats),contentType:"application/json"});
  console.log(JSON.stringify(stats));
});

test("C2-A growth | five ranks, legacy comparison, black-wolf art and compendium", async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript(()=>{
    window.wolfArtFrames=new Set();
    const draw=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
      if(image.src?.includes("shikigami__sprite__"))wolfArtFrames.add(new URL(image.src).pathname);
      return draw.call(this,image,...args);
    };
  });
  await page.goto("/?dev=1&stageLab=1&skillLab=expansion&review=c2a-v32",{waitUntil:"domcontentloaded"});
  const lab=page.locator("#active-skill-lab");
  const rank=lab.getByLabel("式神・召喚等級");
  const growth=lab.getByLabel("成長方案");
  const start=lab.getByRole("button",{name:"開始／重置"});
  await expect(growth).toHaveValue("new");
  await lab.getByLabel("敵群").selectOption("empty");
  for(const mode of ["new","original"])for(const level of [1,2,3,4,5]){
    if(!(await rank.isVisible()))await lab.locator("summary").click();
    await growth.selectOption(mode);
    await rank.selectOption(String(level));
    await start.click();
    const expected=level===5 || (mode==="new" && level>=3) ? ["white","black"] : ["white"];
    await expect.poll(async()=>(await snapshots(page)).shikigami.wolves.map(w=>w.coat)).toEqual(expected);
    const state=await snapshots(page);
    expect(state.wolfGrowth).toBe(mode);
    expect(state.wolfVersion).toBe(level===5 ? 3.2 : 0);
    expect(state.shikigami.wolves.every(w=>level===5 || !w.phase)).toBe(true);
  }
  await lab.locator("summary").click();
  await growth.selectOption("new");
  await rank.selectOption("3");
  await page.evaluate(()=>wolfArtFrames.clear());
  await start.click();
  await expect.poll(()=>page.evaluate(()=>[...wolfArtFrames].some(path=>path.includes("sprite__black-idle")))).toBe(true);
  await lab.locator("summary").click();
  await lab.getByLabel("敵群").selectOption("normal");
  await start.click();
  await expect.poll(()=>page.evaluate(()=>["idle","run","bite"].every(pose=>
    [...wolfArtFrames].some(path=>path.startsWith("/assets/img/") && path.includes("sprite__black-"+pose))))).toBe(true);
  expect(await page.evaluate(()=>[...wolfArtFrames].some(path=>path.includes("/art/dev-runtime/")))).toBe(false);
  await lab.locator("summary").click();
  await lab.getByRole("button",{name:"本局構築"}).click();
  await expect(page.getByRole("heading",{name:"夜行典籍"})).toBeVisible();
  await page.getByRole("tab",{name:"秘術卡片"}).click();
  await page.getByRole("button",{name:/式神・召喚/}).click();
  await expect(page.locator(".yc-levels li").nth(2)).toContainText("召喚黑狼");
  await expect(page.locator(".yc-levels li").nth(4)).toContainText("三波狼嚎");
});

test("C2-C | needle modes, ranks, fixed boss and official build isolation", async ({page}) => {
  await page.goto("/?dev=1&stageLab=1&skillLab=expansion&review=c2c",{waitUntil:"domcontentloaded"});
  const lab=page.locator("#active-skill-lab"), mode=lab.getByLabel("靈針方案"), rank=lab.getByLabel("天狐靈針等級");
  const start=lab.getByRole("button",{name:"開始／重置"});
  await expect(mode).toHaveValue("b3");
  for(const variant of ["current","c1","a","b","b2-35","b3"]){
    if(!(await mode.isVisible()))await lab.locator("summary").click();
    await mode.selectOption(variant); await rank.selectOption("5");
    await lab.getByLabel("敵群").selectOption("farBoss"); await lab.getByLabel("固定敵人位置").check();
    await start.click();
    await expect.poll(async()=>(await snapshots(page)).needleMode).toBe(variant);
    await expect.poll(async()=>(await snapshots(page)).enemies[0]?.hp).toBeLessThan(620);
  }
  await lab.locator("summary").click(); await rank.selectOption("3");
  await lab.getByLabel("構築").selectOption("0");
  await lab.getByLabel("敵群").selectOption("empty"); await start.click();
  await expect.poll(async()=>(await snapshots(page)).shikigami.wolves.length).toBe(2);
  expect((await snapshots(page)).build.activeSkills).toHaveLength(4);
  expect((await snapshots(page)).build.WL.needle).toBe(3);
  await expect(page.locator("#game")).toBeFocused();
  const x=(await snapshots(page)).courier.x;
  await page.keyboard.down("KeyD");
  try{await expect.poll(async()=>(await snapshots(page)).courier.x-x).toBeGreaterThan(16);}
  finally{await page.keyboard.up("KeyD");}
  expect(await page.evaluate(()=>Object.keys(localStorage).filter(k=>/^yokai-delivery-(?:v1|cards-v1)(?:$|:)/.test(k)))).toEqual([]);
  await page.goto("/?review=c2c");
  expect(await page.evaluate(()=>typeof window.ACTIVE_SKILL_LAB)).toBe("undefined");
});

for (const [device, width, height] of [["tablet",1024,768],["phone landscape",844,390]]) {
  test.describe(`C2-C ${device}`,()=>{
    test.use({viewport:{width,height},hasTouch:true,isMobile:true});
    test("starts a seeded build, draws combat and accepts a touch joystick",async({page},testInfo)=>{
      await page.goto("/?dev=1&stageLab=1&skillLab=expansion&review=c2c",{waitUntil:"domcontentloaded"});
      const lab=page.locator("#active-skill-lab");
      const start=lab.getByRole("button",{name:"開始／重置"});
      const rank=lab.getByLabel("天狐靈針等級");
      await lab.getByLabel("種子").fill("4787");
      await lab.getByLabel("敵群").selectOption("crowd");
      await lab.getByLabel("固定敵人位置").uncheck();
      await lab.getByLabel("構築").selectOption("2");
      for(const level of ["1","2","3","4","5"])await rank.selectOption(level);
      await lab.locator('input[value="mut_seek"]').check();
      await lab.locator('input[value="mut_return"]').check();
      const panel=await lab.boundingBox();
      expect(panel.x+panel.width).toBeLessThanOrEqual(width+1);
      expect(panel.y+panel.height).toBeLessThanOrEqual(height+1);
      await start.tap();
      await expect.poll(async()=>(await snapshots(page)).needle?.active).toBeGreaterThan(0);
      const initial=await snapshots(page);
      expect(initial.seed).toBe(4787);
      expect(initial.needleMode).toBe("b3");
      expect(initial.build.activeSkills).toHaveLength(4);
      expect(initial.build.mutations).toEqual(["mut_seek","mut_return"]);
      const summary=await lab.locator("summary").boundingBox();
      expect(Math.abs(summary.x+summary.width/2-width/2)).toBeLessThan(2);
      const canvas=page.locator("#game");
      await expect(canvas).toBeVisible();
      const box=await canvas.boundingBox();
      const client=await page.context().newCDPSession(page);
      const touch={x:Math.round(box.x+box.width*.18),y:Math.round(box.y+box.height*.64)};
      try {
        await client.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[touch]});
        await client.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{...touch,x:touch.x+64}]});
        await expect.poll(async()=>Math.abs((await snapshots(page)).courier.x-initial.courier.x)).toBeGreaterThan(16);
      } finally {
        await client.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
        await client.detach();
      }
      await lab.locator("summary").tap();
      await lab.getByRole("button",{name:"暫停／繼續"}).tap();
      await expect.poll(async()=>(await snapshots(page)).state).toBe("pause");
      await lab.locator("summary").tap();
      await lab.getByRole("button",{name:"暫停／繼續"}).tap();
      await expect.poll(async()=>(await snapshots(page)).state).toBe("play");
      await page.screenshot({path:testInfo.outputPath("needle-combat.png")});
    });
  });
}

test("C2-C | Chrome raster and effect density under 96 enemies", async ({page},testInfo)=>{
  await page.goto("/?dev=1&stageLab=1&skillLab=expansion&review=c2c",{waitUntil:"domcontentloaded"});
  const lab=page.locator("#active-skill-lab");
  const data={};
  for(const mode of ["current","b2-35","b3"]){
    if(!(await lab.getByLabel("靈針方案").isVisible()))await lab.locator("summary").click();
    await lab.getByLabel("靈針方案").selectOption(mode);
    await lab.getByLabel("敵群").selectOption("crowd");
    await lab.getByLabel("固定敵人位置").check();
    await lab.locator('input[value="mut_return"]').check();
    await lab.locator('input[value="mut_frost"]').check();
    await lab.getByRole("button",{name:"開始／重置"}).click();
    await expect.poll(async()=>(await snapshots(page)).needle?.active).toBeGreaterThan(0);
    data[mode]=await page.evaluate(async()=>{
      const count={projectiles:0,particles:0,rasterFx:0,rasterSprites:0,frameMs:[]};
      const original=CanvasRenderingContext2D.prototype.drawImage;
      let frameDraws=0;
      CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
        if(/needle|senbon/.test(image.src||""))frameDraws++;
        return original.call(this,image,...args);
      };
      try{
        let previous=performance.now();
        for(let i=0;i<160;i++){
          const now=await new Promise(requestAnimationFrame);
          count.frameMs.push(now-previous);previous=now;
          count.projectiles=Math.max(count.projectiles,window.ACTIVE_SKILL_LAB.snapshot().needle.active);
          count.particles=Math.max(count.particles,FX.stats().particles);
          count.rasterFx=Math.max(count.rasterFx,SKILLFX.stats().artFx);
          count.rasterSprites=Math.max(count.rasterSprites,frameDraws);frameDraws=0;
        }
      }finally{CanvasRenderingContext2D.prototype.drawImage=original;}
      count.frameMs.sort((a,b)=>a-b);
      return {...count,frameMs:undefined,p95Ms:count.frameMs[152]};
    });
    expect(data[mode].rasterSprites).toBeGreaterThan(0);
    expect(data[mode].particles).toBeGreaterThan(0);
    expect(data[mode].projectiles).toBeLessThanOrEqual(24);
  }
  await testInfo.attach("needle-chrome-perf.json",{body:JSON.stringify(data,null,2),contentType:"application/json"});
  console.log(JSON.stringify(data));
});

test("Balance center | thirteen skills, seeded four slots, live summary and stage reset",async({page})=>{
  await page.goto("/?dev=1&stageLab=1&skillLab=expansion&review=balance",{waitUntil:"domcontentloaded"});
  const lab=page.locator("#active-skill-lab");
  const skill=lab.getByLabel("技能",{exact:true});
  await expect(skill.locator("option")).toHaveCount(13);
  await expect(skill).toHaveValue("seal_nail");
  await expect(lab.locator("#balance-mode-seal_nail")).toHaveValue("c");
  await skill.selectOption("needle");
  await lab.locator("#balance-mode-needle").selectOption("b3");
  await lab.getByLabel("敵群").selectOption("crowd");
  await lab.getByLabel("種子").fill("4787");
  for(const [index,id] of ["katana","seal_nail","wind_hole"].entries())await lab.getByLabel(`搭配 ${index+1}`).selectOption(id);
  await lab.getByRole("button",{name:"開始／重置"}).click();
  await expect.poll(async()=>(await snapshots(page)).balanceStats.damage).toBeGreaterThan(0);
  const current=await snapshots(page);
  expect(current.balanceModes.needle).toBe("b3");
  expect(current.build.activeSkills).toHaveLength(4);
  await lab.locator("summary").click();
  await expect(lab.locator(".lab-balance-stats")).toContainText(/有效傷害 [1-9]/);
  await lab.getByLabel("關卡",{exact:true}).selectOption("snow-temple");
  await lab.getByLabel("敵群").selectOption("empty");
  await lab.getByRole("button",{name:"開始／重置"}).click();
  await expect.poll(async()=>(await snapshots(page)).stage).toBe("snow-temple");
  expect((await snapshots(page)).balanceStats.damage).toBe(0);
  await page.goto("/?review=balance");
  expect(await page.evaluate(()=>typeof window.ACTIVE_SKILL_LAB)).toBe("undefined");
});

test("Balance center | seal nail candidate deploys only while moving",async({page})=>{
  await page.goto("/?dev=1&stageLab=1&skillLab=expansion&review=balance",{waitUntil:"domcontentloaded"});
  const lab=page.locator("#active-skill-lab");
  await lab.getByLabel("敵群").selectOption("empty");
  await lab.getByLabel("距爆・封印釘等級").selectOption("3");
  await lab.getByRole("button",{name:"開始／重置"}).click();
  const initial=await snapshots(page);
  await expect.poll(async()=>(await snapshots(page)).elapsed).toBeGreaterThan(initial.elapsed+.3);
  expect((await snapshots(page)).sealNail.activeCount).toBe(0);
  await page.keyboard.down("KeyD");
  try{await expect.poll(async()=>(await snapshots(page)).sealNail.activeCount).toBeGreaterThan(0);}
  finally{await page.keyboard.up("KeyD");}
  expect((await snapshots(page)).balanceModes.seal_nail).toBe("c");
});

for (const [id,event,minimum] of [["wind_hole","field",3],["spider_silk","thread",3],["ice_ball","ball",3]]) {
  test(`Combat refinement | seeded ${id} A/B/C/D and native effects`,async({page},testInfo)=>{
    test.setTimeout(60000);
    await page.goto(`/?dev=1&stageLab=1&skillLab=expansion&review=balance&skill=${id}`,{waitUntil:"domcontentloaded"});
    const lab=page.locator("#active-skill-lab");
    const mode=lab.locator(`#balance-mode-${id}`);
    await expect(lab.getByLabel("技能",{exact:true})).toHaveValue(id);
    await expect(mode).toHaveValue("combat-a");
    await lab.getByLabel("種子").fill("1201");
    await lab.getByLabel("敵群").selectOption("crowd");
    const results={};
    const choices=["combat-a","combat-b","combat-c",...(id==="wind_hole"?["combat-c-tail"]:[]),"combat-d",...(id==="ice_ball"?["combat-d-six"]:[]),"combat-d2",...(id==="ice_ball"?["combat-d2-six"]:[]),"combat-d21"];
    for (const choice of choices) {
      const area=id==="spider_silk" && ["combat-d2","combat-d21"].includes(choice);
      const visible=area ? "webArea" : event;
      if (choice!=="combat-a") await lab.locator("summary").click();
      await mode.selectOption(choice);
      if (["combat-d2","combat-d21"].includes(choice)) await page.evaluate(()=>{
        const evidence=window.d2Evidence={slices:0,strands:0,trails:0,cutCues:0,binds:0,longTrail:0};
        const draw=CanvasRenderingContext2D.prototype.drawImage;
        CanvasRenderingContext2D.prototype.drawImage=function(image,...args) {
          const src=image.currentSrc || image.src || "";
          if (src.includes("spider-silk__cut") && args[2]===40) evidence.slices++;
          if (src.includes("spider-silk__bind")) evidence.binds++;
          if (src.includes("ice-ball__shard") && args[3]===24) evidence.longTrail=Math.max(evidence.longTrail,args[2]);
          if (src.includes("spider-silk__thread") && [12,24,30,34].includes(args[3])) evidence.strands++;
          if (src.includes("ice-ball__shard") && args[3]===14 && args[2]>25) evidence.trails++;
          return draw.call(this,image,...args);
        };
        const play=AUDIO.playExpansionCue;
        AUDIO.playExpansionCue=function(spec,fallback) {
          if (spec.key==="wind_hole:slice") evidence.cutCues++;
          return play.call(this,spec,fallback);
        };
      });
      await lab.getByRole("button",{name:"開始／重置"}).click();
      expect((await snapshots(page)).balanceModes[id]).toBe(choice);
      await expect.poll(async()=>{
        const {effects}=await snapshots(page);
        return effects.filter(f=>f.id===id&&f.event===visible).length;
      }).toBeGreaterThanOrEqual(area ? 1 : minimum);
      results[choice]=await page.evaluate(async({id,event})=>{
        const frames=[];
        let last,peak=0;
        for(let i=0;i<90;i++){
          const now=await new Promise(requestAnimationFrame);
          if(last!==undefined)frames.push(now-last);
          last=now;
          if(i%10===0){
            const {effects}=ACTIVE_SKILL_LAB.snapshot();
            peak=Math.max(peak,effects.filter(f=>f.id===id&&f.event===event).length);
          }
        }
        frames.sort((a,b)=>a-b);
        return {p95FrameMs:frames[Math.floor(frames.length*.95)],peak};
      },{id,event:visible});
      if (id==="wind_hole" || id==="ice_ball") expect(results[choice].peak).toBeLessThanOrEqual(3);
      await expect.poll(async()=>(await snapshots(page)).balanceStats.damage,{timeout:5000}).toBeGreaterThan(0);
      results[choice].damage=(await snapshots(page)).balanceStats.damage;
      if (["combat-d2","combat-d21"].includes(choice)) {
        const key={wind_hole:"slices",spider_silk:"strands",ice_ball:"trails"}[id];
        await expect.poll(()=>page.evaluate(k=>window.d2Evidence[k],choice==="combat-d21" && id==="ice_ball" ? "longTrail" : key)).toBeGreaterThan(0);
        if (id==="wind_hole") await expect.poll(()=>page.evaluate(()=>window.d2Evidence.cutCues)).toBeGreaterThan(1);
        if (choice==="combat-d21" && id==="spider_silk") {
          await expect.poll(()=>page.evaluate(()=>window.d2Evidence.binds)).toBeGreaterThan(0);
          await page.screenshot({path:path.resolve(__dirname,"../../scratch/balance-round2/d21-web.png")});
        }
        results[choice].rendered=await page.evaluate(()=>window.d2Evidence);
      }
    }
    if (id==="spider_silk") {
      await lab.locator("summary").click();
      await lab.getByLabel("敵群").selectOption("boss");
      await lab.getByRole("button",{name:"開始／重置"}).click();
      await expect.poll(async()=>(await snapshots(page)).balanceStats.damage).toBeGreaterThan(0);
      await page.screenshot({path:path.resolve(__dirname,"../../scratch/balance-round2/d21-web-field.png")});
    }
    await testInfo.attach("combat-refinement-frames.json",{body:JSON.stringify(results,null,2),contentType:"application/json"});
    console.log(`Combat refinement ${id} ${JSON.stringify(results)}`);
    expect(await page.evaluate(()=>Object.keys(localStorage).filter(key=>
      /^yokai-delivery-(?:v1|cards-v1)(?:$|:)/.test(key)))).toEqual([]);
  });
}

test("Combat refinement | module stays out of official and standard delivery preview",async({page})=>{
  for (const query of ["?review=balance&skill=wind_hole",
    "?dev=1&stageLab=1&skillLab=expansion&review=balance&deliveryTrial=1"]) {
    await page.goto("/"+query,{waitUntil:"domcontentloaded"});
    expect(await page.evaluate(()=>typeof window.DEV_COMBAT_REVIEW)).toBe("undefined");
    await expect(page.locator('#active-skill-lab[data-review="balance"]')).toHaveCount(0);
  }
});

for(const [name,width,height] of [["tablet",1024,768],["landscape phone",844,390]]){
  test.describe(`Balance center ${name}`,()=>{
    test.use({viewport:{width,height},hasTouch:true,isMobile:true});
    test("fits the view and starts a two-card loadout",async({page})=>{
      await page.goto("/?dev=1&stageLab=1&skillLab=expansion&review=balance",{waitUntil:"domcontentloaded"});
      const lab=page.locator("#active-skill-lab");
      await lab.getByLabel("技能",{exact:true}).selectOption("needle");
      await lab.locator("#balance-mode-needle").selectOption("b3");
      await lab.locator('input[value="mut_return"]').check();
      await lab.locator('input[value="mut_seek"]').check();
      const panel=await lab.boundingBox();
      expect(panel.x+panel.width).toBeLessThanOrEqual(width+1);
      expect(panel.y+panel.height).toBeLessThanOrEqual(height+1);
      await lab.getByRole("button",{name:"開始／重置"}).tap();
      await expect.poll(async()=>(await snapshots(page)).balanceStats.hits).toBeGreaterThan(0);
      const folded=await lab.locator("summary").boundingBox();
      expect(Math.abs(folded.x+folded.width/2-width/2)).toBeLessThan(3);
      expect((await snapshots(page)).build.mutations).toEqual(["mut_seek","mut_return"]);
    });
  });
}

async function traceAudioBuffers(page){
  await page.route("**/js/audio.js*",async route=>{
    const response=await route.fetch(), source=await response.text();
    const marker="      options.onstart?.(source);source.start();";
    if(!source.includes(marker))throw new Error("Audio buffer probe marker missing");
    await route.fulfill({response,body:source.replace(marker,marker+"\n      window.balanceAudioEvent?.(path,source,ac);")});
  });
}

for(const [device,options] of [["desktop",{}],["touch phone",{viewport:{width:844,height:390},hasTouch:true,isMobile:true}]]){
  test.describe(`Player feedback ${device}`,()=>{
    test.use(options);
    test("B3 release audio plays one buffer, throttles requests and falls back once per cue",async({page},testInfo)=>{
      await traceAudioBuffers(page);
      let attempted=0;
      page.on("request",req=>{if(req.url().includes("needle__burst__lv05.mp3"))attempted++;});
      const samples={};
      for(const missing of [false,true]){
        if(missing)await page.addInitScript(()=>{
          const fetchFile=window.fetch;
          window.needleMissingRequests=0;
          window.fetch=(url,options)=>{
            if(!String(url).includes("needle__burst__lv05.mp3"))return fetchFile(url,options);
            window.needleMissingRequests++;
            return Promise.resolve(new Response(null,{status:404}));
          };
        });
        await page.goto("/?dev=1&stageLab=1&skillLab=expansion&review=balance",{waitUntil:"domcontentloaded"});
        const lab=page.locator("#active-skill-lab");
        await lab.getByLabel("技能",{exact:true}).selectOption("needle");
        await lab.locator("#balance-mode-needle").selectOption("b3");
        await lab.getByLabel("敵群").selectOption("crowd");
        await lab.getByLabel("固定敵人位置").check();
        await page.evaluate(()=>{
          const burst=AUDIO.needleBurst, single=AUDIO.needle;
          window.needleReviewAudio={burstCalls:0,singleCalls:0,events:[]};
          AUDIO.needleBurst=()=>{needleReviewAudio.burstCalls++;burst();};
          AUDIO.needle=(...args)=>{needleReviewAudio.singleCalls++;return single(...args);};
          window.balanceAudioEvent=(path,node,ac)=>{
            if(!/\/(?:needle|needle__burst__lv05)\.mp3$/.test(path))return;
            const event={path,time:ac.currentTime,end:ac.currentTime+node.buffer.duration,state:ac.state};
            needleReviewAudio.events.push(event);
            const stop=node.stop.bind(node);
            node.stop=(when=0)=>{event.end=Math.min(event.end,when||ac.currentTime);return stop(when);};
          };
        });
        const start=lab.getByRole("button",{name:"開始／重置"});
        if(options.hasTouch)await start.tap();else await start.click();
        await expect.poll(async()=>(await snapshots(page)).balanceStats.hits).toBeGreaterThan(0);
        await expect.poll(()=>page.evaluate(()=>needleReviewAudio.events.length)).toBeGreaterThanOrEqual(2);
        const gameplay=await page.evaluate(()=>structuredClone(needleReviewAudio));
        expect(gameplay.events.length).toBe(gameplay.burstCalls);
        expect(gameplay.singleCalls).toBe(missing?gameplay.burstCalls:0);
        expect(gameplay.events.every(e=>e.state==="running"&&e.path.includes("__burst__")!==missing)).toBe(true);
        await lab.locator("summary").click();
        await lab.getByRole("button",{name:"暫停／繼續"}).click();
        const stress=await page.evaluate(async()=>{
          const data=needleReviewAudio;
          await new Promise(resolve=>setTimeout(resolve,600));
          data.burstCalls=0;data.singleCalls=0;data.events=[];
          for(let i=0;i<32;i++){
            AUDIO.needleBurst();
            await new Promise(resolve=>setTimeout(resolve,36));
          }
          await new Promise(resolve=>setTimeout(resolve,120));
          const overlap=Math.max(...data.events.map(e=>data.events.filter(x=>x.time<=e.time&&x.end>e.time).length));
          const peakPerSecond=Math.max(...data.events.map(e=>data.events.filter(x=>x.time>=e.time&&x.time<e.time+1).length));
          return {...data,overlap,peakPerSecond};
        });
        expect(stress.burstCalls).toBe(32);
        expect(stress.events.length).toBeGreaterThanOrEqual(2);
        expect(stress.overlap).toBe(1);
        expect(stress.peakPerSecond).toBeLessThanOrEqual(2);
        expect(attempted).toBe(1);
        if(missing)expect(await page.evaluate(()=>window.needleMissingRequests)).toBe(1);
        samples[missing?"fallback":"burst"]={gameplay,stress};
      }
      await testInfo.attach("needle-burst.json",{body:JSON.stringify(samples,null,2),contentType:"application/json"});
      console.log(JSON.stringify({device,...Object.fromEntries(Object.entries(samples).map(([key,{gameplay,stress}])=>[key,{
        rounds:gameplay.burstCalls,singleFallbacks:gameplay.singleCalls,requests:stress.burstCalls,started:stress.events.length,
        overlap:stress.overlap,peakPerSecond:stress.peakPerSecond
      }]))}));
    });
  });
}

test("Balance center | actual audio overlap, canvas pressure and reset heap",async({page},testInfo)=>{
  test.setTimeout(35_000);
  await traceAudioBuffers(page);
  await page.goto("/?dev=1&stageLab=1&skillLab=expansion&review=balance",{waitUntil:"domcontentloaded"});
  const lab=page.locator("#active-skill-lab");
  await lab.getByLabel("技能",{exact:true}).selectOption("needle");
  await lab.getByLabel("敵群").selectOption("crowd");
  await lab.getByLabel("固定敵人位置").check();
  for(const [i,id] of ["katana","boom","shikigami"].entries())await lab.getByLabel(`搭配 ${i+1}`).selectOption(id);
  await page.evaluate(()=>{
    let drawing=0,intervals=[],calls=0;
    const cast=AUDIO.needle, burst=AUDIO.needleBurst, draw=CanvasRenderingContext2D.prototype.drawImage;
    AUDIO.needle=function(...args){calls++;return cast.apply(this,args);};
    AUDIO.needleBurst=function(...args){calls++;return burst.apply(this,args);};
    window.balanceAudioEvent=(path,node,context)=>{
      if(!/(?:^|\/)needle(?:-lv[0-9-]+|__burst__lv05)?\.mp3$/.test(path))return;
      const interval=[context.currentTime,context.currentTime+node.buffer.duration];intervals.push(interval);
      const stop=node.stop.bind(node);
      node.stop=(time=0)=>{interval[1]=Math.min(interval[1],time||context.currentTime);return stop(time);};
    };
    CanvasRenderingContext2D.prototype.drawImage=function(...args){
      if(this.canvas.id==="game")drawing++;
      return draw.apply(this,args);
    };
    window.balancePerf={reset(){intervals=[];drawing=0;calls=0;},take(){const count=drawing;drawing=0;return count;},
      audio(){const active=intervals.filter(x=>x.length===2&&x[1]>x[0]);
        return {calls,muted:AUDIO.isMuted(),suspended:AUDIO.isSuspended(),nodes:active.length,overlap:Math.max(0,...active.map(([start])=>active.filter(([a,b])=>a<=start&&start<b).length))};},
      close(){AUDIO.needle=cast;AUDIO.needleBurst=burst;delete window.balanceAudioEvent;CanvasRenderingContext2D.prototype.drawImage=draw;}};
  });
  const cdp=await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  const heap=async()=>{
    await cdp.send("HeapProfiler.collectGarbage");
    return (await cdp.send("Performance.getMetrics")).metrics.find(m=>m.name==="JSHeapUsedSize")?.value;
  };
  const samples={};
  try{
    for(const mode of ["","b3"]){
      if(!await lab.getByRole("button",{name:"開始／重置"}).isVisible())await lab.locator("summary").click();
      await lab.locator("#balance-mode-needle").selectOption(mode);
      await page.evaluate(()=>balancePerf.reset());
      await lab.getByRole("button",{name:"開始／重置"}).click();
      await expect.poll(async()=>(await snapshots(page)).balanceStats.hits).toBeGreaterThan(0);
      samples[mode||"current"]=await page.evaluate(async()=>{
        const frames=[],draws=[];let particles=0,prior=performance.now();
        balancePerf.take();
        for(let i=0;i<150;i++){
          const time=await new Promise(requestAnimationFrame);
          if(i)frames.push(time-prior);prior=time;
          const count=balancePerf.take();if(i)draws.push(count);particles=Math.max(particles,FX.stats().particles);
        }
        frames.sort((a,b)=>a-b);draws.sort((a,b)=>a-b);
        return {maxDraws:draws.at(-1),p95Draws:draws[142],p95Ms:frames[141],particles,...balancePerf.audio()};
      });
    }
    expect(samples.current.nodes,JSON.stringify(samples)).toBeGreaterThan(0);
    expect(samples.b3.nodes,JSON.stringify(samples)).toBeGreaterThan(0);
    expect(samples.b3.maxDraws).toBeGreaterThan(50);
    samples.heapAfterWarmup=await heap();
    for(let i=0;i<6;i++){
      await lab.locator("summary").click();
      await lab.getByLabel("敵群").selectOption(i%2?"crowd":"empty");
      await lab.getByRole("button",{name:"開始／重置"}).click();
      await expect.poll(async()=>(await snapshots(page)).state).toBe("play");
    }
    samples.heapAfterSixResets=await heap();
  }finally{
    await cdp.detach();await page.evaluate(()=>balancePerf.close());
  }
  await testInfo.attach("balance-browser-perf.json",{body:JSON.stringify(samples,null,2),contentType:"application/json"});
  console.log(JSON.stringify(samples));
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
  const expected = manifest.assets.map(asset => "/" + asset.path);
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
    const drawWard = "    katanaWardArt()?.paint(ctx, elapsed, bossWarningVisible);";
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

for (const [id,mode,rank,scene] of [
  ["wind_hole","combat-d22",5,"crowd"],["wind_hole","combat-d23",5,"crowd"],
  ["ice_ball","combat-d23",3,"solo"],
  ["ice_ball","combat-d23",5,"crowd"],["spider_silk","combat-d23-e1",3,"crowd"],
  ["spider_silk","combat-d23-e1",5,"crowd"],["spider_silk","combat-d23-e2",5,"kyoto"]
]) {
  test(`D2.3 Canvas ${id} ${mode} Lv${rank}`,async({page},testInfo)=>{
    await page.goto("/?dev=1&stageLab=1&skillLab=expansion&review=balance&skill="+id);
    const lab=page.locator("#active-skill-lab");
    await lab.locator("#balance-mode-"+id).selectOption(mode);
    await lab.getByLabel("種子").fill("1201");
    await lab.getByLabel("敵群").selectOption(scene);
    if (rank===3) await lab.getByLabel(id==="ice_ball" ? /妖毬等級/ : /妖絲等級/).selectOption("3");
    await page.evaluate(async()=>{
      await GAME_SKILL_EXPANSION.loadArt();
      const measure=window.d23={small:0,matrix:0,band:0,peak:0,paint:[]};
      const silk=window.DEV_SILK_D23;
      if(silk)window.DEV_SILK_D23={...silk,create(options){
        const plan=silk.create(options);
        measure.silk=plan.variant;
        return plan;
      },visuals(plan,age,actors,tilt){
        measure.silkAge=age;
        return silk.visuals(plan,age,actors,tilt);
      }};
      const proto=CanvasRenderingContext2D.prototype,text=proto.fillText,draw=proto.drawImage;
      let count=0,last=0;
      function frame(now){
        if(last) measure.paint.push(now-last);
        if(measure.paint.length>100)measure.paint.shift();
        last=now;measure.peak=Math.max(measure.peak,count);
        if(count>=40 && !window.d23WindFrame)window.d23WindFrame=document.querySelector("#game").toDataURL();
        count=0;
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
      proto.fillText=function(...args){
        if(this.fillStyle==="#e9ffcd" && /^\d+(\.\d+)?$/.test(args[0])){
          count++;
          if(parseFloat(this.font.match(/[\d.]+px/)?.[0])<10)measure.small++;
          else measure.matrix++;
        }
        return text.apply(this,args);
      };
      proto.drawImage=function(img,...args){
        if(img.width===300 && img.height===201)measure.band++;
        return draw.call(this,img,...args);
      };
    });
    await lab.getByRole("button",{name:"開始／重置"}).click();
    await expect.poll(async()=>(await snapshots(page)).balanceStats.damage).toBeGreaterThan(0);
    if(id==="wind_hole") await expect.poll(()=>page.evaluate(key=>d23[key],mode==="combat-d23"?"small":"matrix")).toBeGreaterThan(0);
    if(id==="ice_ball") await expect.poll(()=>page.evaluate(()=>d23.band)).toBeGreaterThan(0);
    if(id==="spider_silk") {
      await expect.poll(()=>page.evaluate(()=>d23.silk)).toBe(mode.endsWith("e2") ? "E2" : "E1");
      await page.waitForFunction(()=>d23.silkAge>=.54);
    }
    if(id==="ice_ball" && rank===5) {
      const ink=await page.evaluate(()=>{
        const c=document.createElement("canvas");c.width=400;c.height=160;
        const ctx=c.getContext("2d",{willReadFrequently:true});
        const k=VIEWPORT.tiltScale(),s={combatReview:{inkRibbon:true,wideTrail:true}};
        const ball={id:"ice_ball",event:"ball",s,x:325,y:90/k,spin:0,visualWidth:58};
        const diameter=58*244/256,length=diameter*5;
        ctx.scale(1,k);
        const width=x=>{
          const pixels=ctx.getImageData(Math.round(x),0,1,160).data;
          const rows=[];
          for(let y=0;y<160;y++)if(pixels[y*4+3]>32)rows.push(y);
          return rows.length ? rows.at(-1)-rows[0]+1 : 0;
        };
        GAME_SKILL_EXPANSION.paint(ctx,ball,false,null,k);
        const ballWidth=width(ball.x);
        ctx.clearRect(0,0,400,160/k);
        const trail={id:"ice_ball",event:"iceTrail",x:ball.x-length,y:ball.y,endX:ball.x,endY:ball.y,opacity:1,ball};
        GAME_SKILL_EXPANSION.paint(ctx,trail,false,null,k);
        const band=[.04,.20,.45,.68,.85,.96].map(p=>width(ball.x-length*p));
        ctx.clearRect(0,0,400,160/k);
        GAME_SKILL_EXPANSION.paint(ctx,{...trail,x:ball.x-21},false,null,k);
        const short=width(ball.x-10);
        ctx.clearRect(0,0,400,160/k);
        ball.trailSolids=[{x0:182,x1:183,y0:0,y1:160/k}];
        GAME_SKILL_EXPANSION.paint(ctx,{...trail,x:50,endX:170,fromBall:50},false,null,k);
        GAME_SKILL_EXPANSION.paint(ctx,{...trail,x:170,endX:170,endY:40/k,join:true},false,null,k);
        const join=ctx.getImageData(170,80,1,1).data[3];
        return {ballWidth,band,short,join,beyondWall:width(192)};
      });
      console.log("D2.3 ice alpha "+JSON.stringify(ink));
      expect(ink.band.slice(0,4).every(width=>width/ink.ballWidth>=.90 && width/ink.ballWidth<=1.02)).toBe(true);
      expect(ink.band[4]).toBeLessThan(ink.band[3]);
      expect(ink.band[5]).toBeLessThan(ink.band[4]);
      expect(ink.short/ink.ballWidth).toBeGreaterThanOrEqual(.90);
      expect(ink.join).toBeGreaterThan(32);
      expect(ink.beyondWall).toBe(0);
    }
    const filename=`d23-${id}-${mode}-lv${rank}.png`;
    const path="scratch/balance-round2/"+filename;
    await page.screenshot({path});
    await testInfo.attach(filename,{path,contentType:"image/png"});
    if(id==="wind_hole") {
      await page.waitForFunction(()=>window.d23WindFrame);
      const data=await page.evaluate(()=>window.d23WindFrame);
      await require("node:fs/promises").writeFile(path.replace(".png","-canvas.png"),Buffer.from(data.split(",")[1],"base64"));
    }
    await page.waitForFunction(()=>d23.paint.length>=75);
    const stats=await page.evaluate(()=>{
      const {paint,...stats}=d23;
      const sorted=paint.slice().sort((a,b)=>a-b);
      return {...stats,p95:sorted[Math.floor(sorted.length*.95)]};
    });
    console.log(JSON.stringify({id,mode,rank,stats}));
  });
}

for (const id of ["wind_hole","ice_ball","spider_silk"]) {
  test("D2.2 | concentrated DEV renders "+id,async({page},testInfo)=>{
    const trialAudio=id==="wind_hole" && process.env.YOKAI_D22_AUDIO==="1";
    await page.goto("/?dev=1&stageLab=1&skillLab=expansion&review=balance&skill="+id+(trialAudio ? "&trialAudio=1" : ""));
    const lab=page.locator("#active-skill-lab"),mode=lab.locator("#balance-mode-"+id);
    await expect(mode.locator('option[value="combat-d21"]')).toHaveCount(1);
    await mode.selectOption("combat-d22");
    const sceneSeed=id==="ice_ball" ? 2524 : 1201;
    reports.get(page).seed=sceneSeed;
    await lab.getByLabel("種子").fill(String(sceneSeed));
    await lab.getByLabel("敵群").selectOption("crowd");
    await page.evaluate(async()=>{
      await GAME_SKILL_EXPANSION.loadArt();
      const stats=window.d22Draw={labels:0,cuts:0,width:0,ribs:0,casts:0,binds:0,visibleLabels:0};
      const positions=new Set();
      function sampleFrame() {
        stats.visibleLabels=Math.max(stats.visibleLabels,positions.size);
        positions.clear();requestAnimationFrame(sampleFrame);
      }
      requestAnimationFrame(sampleFrame);
      const proto=CanvasRenderingContext2D.prototype,draw=proto.drawImage,text=proto.fillText;
      proto.fillText=function(value,...args){
        if (this.fillStyle==="#e9ffcd" && /^\d+(\.\d+)?$/.test(value)) {
          stats.labels++;
          const {e,f}=this.getTransform();
          if (e>=0 && e<this.canvas.width && f>=0 && f<this.canvas.height)
            positions.add(Math.round(e)+","+Math.round(f));
        }
        return text.call(this,value,...args);
      };
      proto.drawImage=function(img,...args){
        const src=img.currentSrc || img.src || "",height=args.at(-1);
        if (src.includes("spider-silk__cut") && args.at(-2)===38) stats.cuts++;
        if (src.includes("ice-ball__shard") && args.length===8) stats.width=Math.max(stats.width,height);
        if (src.includes("spider-silk__thread") && height===62) stats.casts++;
        if (src.includes("spider-silk__thread") && height===48) stats.ribs++;
        if (src.includes("spider-silk__bind") && height>=32) stats.binds++;
        return draw.call(this,img,...args);
      };
    });
    const audioRequest=trialAudio ? page.waitForResponse(response=>response.ok() &&
      response.url().includes("/art/dev-runtime/audio/sfx/skills/wind-hole/wind-hole__slice.mp3")) : null;
    await lab.getByRole("button",{name:"開始／重置"}).click();
    await audioRequest;
    await expect.poll(async()=>(await snapshots(page)).balanceStats.damage).toBeGreaterThan(0);
    const draws=id==="wind_hole" ? ["cuts","labels"] : id==="ice_ball" ? ["width"] : ["casts","binds","ribs"];
    for (const key of draws) await expect.poll(()=>page.evaluate(k=>window.d22Draw[k],key)).toBeGreaterThan(0);
    expect((await snapshots(page)).balanceModes[id]).toBe("combat-d22");
    const summary=await page.evaluate(async()=>{
      const times=[];
      let prev=await new Promise(requestAnimationFrame);
      for(let i=0;i<75;i++){
        const now=await new Promise(requestAnimationFrame);times.push(now-prev);prev=now;
      }
      return {...window.d22Draw,p95:times.sort((a,b)=>a-b)[71],stats:ACTIVE_SKILL_LAB.snapshot().balanceStats};
    });
    if (id==="wind_hole") expect(summary.visibleLabels).toBeGreaterThanOrEqual(30);
    if (id==="ice_ball") {
      expect(summary.width).toBeCloseTo(58*.92,4);
      // Paint the registered raster to real pixels using the ground projection.
      // Parallel run beside a 1-unit wall: check both width and the far bank.
      const ink=await page.evaluate(()=>{
        const canvas=document.createElement("canvas");canvas.width=220;canvas.height=180;
        const ctx=canvas.getContext("2d",{willReadFrequently:true}),k=VIEWPORT.tiltScale();
        const ball={visualWidth:58,s:{combatReview:{wideTrail:true}}};
        const effect={id:"ice_ball",event:"iceTrail",x:80,y:20/k,endX:80,endY:155/k,ball,opacity:1};
        ctx.scale(1,k);
        function extent() {
          const pixels=ctx.getImageData(0,0,220,180).data;
          let left=220,right=-1;
          for(let y=0;y<180;y++) for(let x=0;x<220;x++) if(pixels[(y*220+x)*4+3]>4) {
            left=Math.min(left,x);right=Math.max(right,x);
          }
          return {left,right};
        }
        GAME_SKILL_EXPANSION.paint(ctx,effect,false);
        const free=extent();ctx.clearRect(0,0,220,180/k);
        ball.trailSolids=[{x0:94,x1:95,y0:0,y1:180/k}];
        GAME_SKILL_EXPANSION.paint(ctx,effect,false);
        const wall=extent();
        const diagonal={...effect,x:30,y:40/k,endX:140,endY:150/k};
        const alpha=()=>ctx.getImageData(85,110,1,1).data[3];
        ctx.clearRect(0,0,220,180/k);
        ball.trailSolids=[];
        GAME_SKILL_EXPANSION.paint(ctx,diagonal,false);
        const diagonalFree=alpha();
        ctx.clearRect(0,0,220,180/k);
        ball.trailSolids=[{x0:80,x1:81,y0:92/k,y1:93/k}];
        GAME_SKILL_EXPANSION.paint(ctx,diagonal,false);
        return {free,wall,diagonalFree,diagonalClipped:alpha()};
      });
      expect(ink.free.right-ink.free.left+1).toBeGreaterThanOrEqual(48);
      expect(ink.free.right).toBeGreaterThan(95);
      expect(ink.wall.right).toBe(93);
      expect(ink.diagonalFree).toBeGreaterThan(4);
      expect(ink.diagonalClipped).toBe(0);
      summary.ink=ink;
    }
    console.log("D2.2 "+id+" "+JSON.stringify(summary));
    await testInfo.attach(id+".png",{body:await page.screenshot(),contentType:"image/png"});
  });
}
