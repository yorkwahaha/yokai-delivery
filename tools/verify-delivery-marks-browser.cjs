"use strict";

// Controlled, short Chrome checks against the running DEV preview.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const { chromium } = require("playwright");

const origin = process.env.YOKAI_DELIVERY_ORIGIN || "http://127.0.0.1:8052";
const lan = process.env.YOKAI_DELIVERY_LAN || origin;
const output = "scratch/delivery-marks-review";
const chrome = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const book = page => page.locator(".yc-book[open]");
const key = (page, id) => page.locator('dialog[open] button[data-key="' + id + '"]');
const start = page => page.getByRole("button", { name: "開始配送測試", exact: true });
const pickup = page => page.getByRole("button", { name: "取測試貨物", exact: true });

async function tapPad(page, button) {
  await page.evaluate(i => { window.qaPad[i] = true; }, button);
  await page.waitForTimeout(130);
  await page.evaluate(i => { window.qaPad[i] = false; }, button);
}

async function watch(page, options) {
  page.on("pageerror", error => options.errors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error" && message.text().includes("遊戲迴圈")) options.errors.push(message.text());
  });
  page.setDefaultTimeout(12000);
  await page.addInitScript(() => {
    window.qaPad = Array(17).fill(false);
    Object.defineProperty(navigator, "getGamepads", { value: () => [{
      connected: true, axes: [0, 0, 0, 0], buttons: window.qaPad.map(pressed => ({ pressed }))
    }] });
  });
}

async function probeDelivery(page) {
  // Observe the working game via the HTTP response. Moving a courier onto a
  // pad still uses the shipping game's dwell, media, and answer handlers.
  await page.route("**/js/game.js?*", async route => {
    const response = await route.fetch();
    const source = await response.text();
    const end = source.lastIndexOf("})();");
    assert.ok(end > 0);
    const hook = [
      "window.qaDelivery = {",
      "  state: () => ({pickup:!!inter, job:!!job, inputMode,",
      "    heard:job?.parcel?.audioHeard, fallback:job?.parcel?.fallback, ready:deliveryPadsReadySafe(),",
      "    reading:!!job?.reading, title:STAGE.id}),",
      "  touchPoint: () => { const v = VIEWPORT.get(); return [(btnE.x+v.offsetX)*v.scale,(btnE.y+v.offsetY)*v.scale]; },",
      "  aim(correct) {",
      "    const words = hiddenParcel() ? job.parcel.options.map(option => option.word) : job.ans;",
      "    Object.assign(P, ansPos(job.to)[words.findIndex(word => (word === job.word) === correct)]);",
      "  }",
      "};",
      "function deliveryPadsReadySafe() { return !!job && (!hiddenParcel() || listening.ready(job.parcel)); }",
      "window.qaAudio = [];",
      "const reportSpeech = AUDIO.speakRecorded;",
      "AUDIO.speakRecorded = (...args) => { window.qaAudio.push(args[0]); return reportSpeech.apply(AUDIO,args); };"
    ].join("\n");
    await route.fulfill({ response, body: source.slice(0, end) + hook + "\n" + source.slice(end) });
  });
}

async function observePickup(page) {
  await page.evaluate(() => {
    const draw = UI.drawPickupOrder;
    UI.drawPickupOrder = (ctx, order, x, y) => {
      const fillText = ctx.fillText, drawImage = ctx.drawImage;
      const labels = [], images = [];
      ctx.fillText = function(text, tx, ty, maxWidth) {
        const m = this.measureText(text);
        labels.push({ text, x: tx - x, center: ty - y - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2,
          width: Math.min(m.width, maxWidth || Infinity), font: this.font });
        return fillText.apply(this, arguments);
      };
      ctx.drawImage = function(image) {
        images.push(image.src);
        return drawImage.apply(this, arguments);
      };
      try { draw(ctx, order, x, y); }
      finally { ctx.fillText = fillText; ctx.drawImage = drawImage; }
      window.qaPickup = { labels, images, jp: order.word.jp, zh: order.word.zh };
    };
  });
}

async function delivery(page, base, stage, options = {}) {
  const { marks = 2, fault = "", input, image, font = "", correct = true, expected } = options;
  await page.goto(base + "/?dev=1&s3play=1&deliveryTrial=1&listenLab=1&stage=" + stage +
    "&marks=" + marks + "&fault=" + fault + font);
  await observePickup(page);
  await (input === "touch" ? start(page).tap() : start(page).click());
  await page.waitForFunction(() => window.qaPickup?.labels.length === 2 && window.qaDelivery.state().pickup);
  await page.evaluate(() => document.fonts.ready);
  const titles = ["", "", "聽辨貨箱・第 3 印", "聽辨貨箱・第 4 印", "聽辨貨箱・複習"];
  if (marks >= 2) await page.waitForFunction(() =>
    window.qaPickup.images.some(src => src?.endsWith("/spirit-ferry/20.webp")));
  const drawn = await page.evaluate(() => window.qaPickup);
  assert.deepEqual(drawn.labels.map(row => row.text), [titles[marks] || drawn.zh, "目前收藏 " + marks + "/4"]);
  assert.ok(Math.abs(drawn.labels[0].center - 17) < 1 && Math.abs(drawn.labels[1].center - 37) < 1, JSON.stringify(drawn));
  if (marks >= 2) {
    assert.ok(drawn.images.every(src => src.endsWith("/spirit-ferry/20.webp")));
    assert.ok(!drawn.labels.some(row => row.text.includes(drawn.jp) || row.text.includes(drawn.zh)));
  }
  if (image) await page.screenshot({ path: output + "/" + image + ".png" });

  if (input === "keyboard") await page.keyboard.press("KeyE");
  else if (input === "pad") await tapPad(page, 0);
  else if (input === "touch") {
    const [x, y] = await page.evaluate(() => window.qaDelivery.touchPoint());
    await page.touchscreen.tap(x, y);
  } else await pickup(page).click();
  await page.waitForFunction(() => window.qaDelivery.state().job);
  if (input) assert.equal(await page.evaluate(() => window.qaDelivery.state().inputMode), input === "pad" ? "gamepad" : input);
  await page.waitForFunction(fallback => fallback ? !!window.qaDelivery.state().fallback :
    window.qaDelivery.state().ready, fault);
  if (marks >= 2 && !fault) {
    await page.keyboard.press("KeyE");
    assert.equal(await page.evaluate(() => window.qaAudio.length), 1);
  }
  await page.getByRole("button", { name: "到收件處", exact: true }).click();
  await page.waitForFunction(() => window.qaDelivery.state().reading);
  await page.evaluate(right => window.qaDelivery.aim(right), correct);
  await page.waitForFunction(() => !window.qaDelivery.state().job);
  const result = expected ?? (fault || !correct ? marks : Math.min(4, marks + 1));
  assert.match(await page.locator(".delivery-lab-result").innerText(), new RegExp(result + "/4"));
  if (marks >= 2 && !fault) assert.equal(await page.evaluate(() => window.qaAudio.length), 1);
  return drawn.labels.map(row => row.font);
}

async function readyImages(page) {
  await book(page).locator(".yc-word").first().waitFor();
  const images = book(page).locator(".yc-word-art img:not([hidden])");
  await page.waitForFunction(() => [...document.querySelectorAll(".yc-word-art img")]
    .every(img => img.hidden || (img.complete && img.naturalWidth > 0)));
  return images.evaluateAll(nodes => nodes.map(img => img.currentSrc));
}

async function wordLayout(page) {
  const result = await book(page).locator(".yc-word").evaluateAll(cards => cards.map(card => {
    const note = card.querySelector(".yc-word-note");
    const progress = note.querySelector(".yc-word-progress").getBoundingClientRect();
    const labels = [...note.children].filter(el => !el.matches(".yc-word-progress"));
    return { sep: progress.top - labels.at(-1).getBoundingClientRect().bottom,
      x: progress.left + progress.width / 2 - note.getBoundingClientRect().left - note.clientWidth / 2,
      count: card.querySelectorAll(".yc-word-stamps .earned").length,
      filter: getComputedStyle(card.querySelector("img")).filter };
  }));
  assert.ok(result.every(row => row.sep >= -1 && Math.abs(row.x) < 1), JSON.stringify(result));
  return result;
}

async function gallery(context, base, settings) {
  const page = await context.newPage();
  await watch(page, settings);
  const requested = new Set();
  page.on("request", req => {
    if (/\/img\/delivery\/[^/]+\/\d+\.webp$/.test(req.url())) requested.add(req.url());
  });
  if (settings.fallback) await page.route("**/*.woff2*", route => route.abort());
  const url = base + "/?dev=1&s3play=1&stageLab=1&uiFont=hanwang";
  await page.goto(url);
  const seeded = await page.evaluate(() => {
    const words = CONTENT.getStageWords("night-town").slice(0, 4);
    const key = CARD_DELIVERY.cardKey(location);
    localStorage.setItem(key, JSON.stringify({v: 1, marks: Object.fromEntries(words.map((word, i) => [word.jp, i + 1]))}));
    return words;
  });
  assert.equal(requested.size, 0, "no word art requested on the home screen");

  const openGallery = async () => {
    if (settings.touch) {
      const pos = await page.evaluate(() => {
        const b = UI.MENU_BTNS.find(row => row.id === "codex"), v = VIEWPORT.get();
        return [(b.x+b.w/2+v.offsetX)*v.scale, (b.y+b.h/2+v.offsetY)*v.scale];
      });
      await page.touchscreen.tap(...pos);
      await key(page, "tab:words").tap();
    } else {
      await page.locator("#game").focus();
      await page.keyboard.press("KeyC");
      await book(page).waitFor();
      await tapPad(page, 5);
    }
  };
  await openGallery();
  await page.evaluate(() => document.fonts.ready);
  const first = await readyImages(page);
  assert.equal(first.length, 8);
  assert.deepEqual(new Set(first), requested);
  const values = await wordLayout(page);
  assert.deepEqual(values.map(row => row.count), [4, 3, 2, 1, 0, 0, 0, 0]);
  assert.equal(values[0].filter, "none");
  assert.ok(values.slice(1).every(row => row.filter === "brightness(0)"));
  const locked = book(page).locator(".yc-word.sealed");
  assert.equal(await locked.locator(".yc-listen,.yc-zh,.yc-reading,[lang=ja],.yc-seal").count(), 0);
  assert.equal(await locked.first().locator("img").getAttribute("alt"), "");
  for (const text of ["尚差 1 枚印記", "尚差 2 枚印記", "尚差 3 枚印記", "尚未收藏"]) {
    assert.ok((await locked.allTextContents()).some(row => row.includes(text)));
  }
  assert.equal(await book(page).locator(".near-complete").count(), 1);
  if (settings.image) await page.screenshot({ path: output + "/" + settings.image + ".png" });

  const action = button => settings.touch ? button.tap() : button.click();
  if (settings.touch) await action(key(page, "next"));
  else await page.keyboard.press("PageDown");
  const second = await readyImages(page);
  assert.equal(second.length, 8);
  assert.ok(second.every(src => !first.includes(src)));
  assert.deepEqual(new Set([...first, ...second]), requested);
  if (settings.touch) await action(key(page, "prev"));
  else await page.keyboard.press("PageUp");
  assert.deepEqual(await readyImages(page), first);
  assert.equal(requested.size, 16);
  const setFilters = async () => {
    await action(key(page, "filter:stage"));
    await action(key(page, "option:night-town"));
    await action(key(page, "filter:pack"));
    await action(key(page, "option:" + seeded[2].packId));
  };
  await setFilters();
  assert.ok(await book(page).locator(".yc-word").count() > 0);
  assert.equal(await book(page).locator(".yc-word.sealed img").count() > 0, true);

  // A real write in a second browser tab updates an already-open gallery.
  const other = await context.newPage();
  await other.goto(base + "/?dev=1&s3play=1");
  const result = await other.evaluate(word => CARD_DELIVERY.openCards(localStorage, location).record({
    id: "browser-fourth-mark", jp: word.jp, kind: "delivery", ok: true,
    qualification: {mode: "listening", audioHeard: true, revealed: false, fallback: false}
  }).persisted, seeded[2]);
  assert.equal(result, true);
  await other.close();
  const revealed = book(page).getByRole("button", { name: new RegExp("再聽 .*" + seeded[2].zh) });
  await revealed.waitFor();
  assert.deepEqual(await revealed.locator("img").evaluate(img => [img.src, getComputedStyle(img).filter]),
    [first[1], "none"]);
  const voice = page.waitForResponse(response => /\/audio\/delivery\/night-town\/03\.mp3/.test(response.url()));
  await action(revealed);
  assert.ok((await voice).ok());

  // Simulate one missing sealed WebP. Other cells still render their silhouettes.
  const missing = await locked.first().locator("img").getAttribute("src");
  await page.route(url => url.pathname.endsWith("/" + missing), route => route.fulfill({status:404}));
  await page.reload();
  await openGallery();
  await setFilters();
  const sealed = locked.filter({has: page.locator('img[src="' + missing + '"]')});
  await sealed.locator(".yc-seal").waitFor();
  assert.equal(await sealed.locator("img").isHidden(), true);
  await page.close();
}

async function battleGallery(context, base, settings) {
  const page = await context.newPage();
  try {
    await watch(page, settings);
    // Start a real run without the review fixture; all pause and gallery input
    // goes through the shipping game handlers.
    await page.route("**/js/game.js?*", async route => {
      const response = await route.fetch();
      const source = await response.text();
      const end = source.lastIndexOf("})();");
      assert.ok(end > 0);
      await route.fulfill({response, body:source.slice(0,end) + "\nwindow.qaBattle={start:()=>start('rain-port'),state:()=>state,ready:()=>!artPending(),tutorial:()=>!!tutorial};\n" + source.slice(end)});
    });
    await page.goto(base + "/?dev=1&s3play=1&stageLab=1");
    await page.waitForFunction(() => !!window.qaBattle);
    await page.evaluate(() => {
      localStorage.clear(); // Isolated QA context; discard earlier gallery events.
      const words=CONTENT.getStageWords('night-town').slice(0,4);
      localStorage.setItem(CARD_DELIVERY.cardKey(location),JSON.stringify({v:1,marks:Object.fromEntries(words.map((w,i)=>[w.jp,i+1]))}));
      window.qaBattle.start();
    });
    await page.waitForFunction(() => window.qaBattle.state()==='play' && window.qaBattle.ready());
    await page.locator('#game').focus();
    if (await page.evaluate(()=>window.qaBattle.tutorial())) {
      await page.keyboard.press('Escape');
      await page.waitForFunction(()=>!window.qaBattle.tutorial());
    }
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.qaBattle.state()==='pause');
    const pos=await page.evaluate(()=>{
      const b=UI.pauseButtons().find(row=>row.id==='codex'),v=VIEWPORT.get();
      return [(b.x+b.w/2+v.offsetX)*v.scale,(b.y+b.h/2+v.offsetY)*v.scale];
    });
    if(settings.touch) await page.touchscreen.tap(...pos); else await page.mouse.click(...pos);
    await book(page).waitFor();
    assert.equal(await page.evaluate(()=>window.qaBattle.state()),'codex');
    const art=await readyImages(page);
    assert.equal(art.length,8);
    const values=await wordLayout(page);
    assert.deepEqual(values.map(row=>row.count),[4,3,2,1,0,0,0,0]);
    assert.equal(values[0].filter,'none');
    assert.ok(values.slice(1).every(row=>row.filter==='brightness(0)'));
    assert.equal(await book(page).locator('.yc-word.sealed .yc-seal').count(),0);
    await page.screenshot({path:output+'/compendium-pause-'+(settings.touch?'ipad':'pc')+'.png'});
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>window.qaBattle.state()==='pause');
    console.log('PASS real battle → pause → word gallery → pause',settings.touch?'touch':'PC');
  } finally { await page.close(); }
}

async function galleryCache(browser) {
  const context = await browser.newContext({ viewport: {width: 1180, height: 820}, deviceScaleFactor: 2,
    isMobile: true, hasTouch: true });
  try {
    const page = await context.newPage();
    await page.goto(origin + "/?dev=1&s3play=1&stageLab=1&compendiumReview=1&compendiumTab=words");
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.reload();
    const readCache = () => page.evaluate(async () => {
      const cache = await caches.open("yokai-media-v1");
      return (await cache.keys()).filter(req => /\/img\/delivery\//.test(req.url)).length;
    });
    const first = await readyImages(page);
    assert.equal(first.length, 8);
    await key(page, "next").tap();
    const second = await readyImages(page);
    await key(page, "prev").tap();
    assert.deepEqual(await readyImages(page), first);
    await page.waitForFunction(async () => {
      const entries = await (await caches.open("yokai-media-v1")).keys();
      return entries.filter(req => /\/img\/delivery\//.test(req.url)).length >= 16;
    });
    assert.ok(second.every(src => !first.includes(src)));
    assert.equal(await readCache(), 16);
    assert.equal(await book(page).locator(".yc-word-art img").count(), 8);
    console.log("PASS Chrome iPad viewport: two pages retain 16 unique existing media-cache entries, 8 live images");
  } finally { await context.close(); }
}

(async () => {
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: chrome });
  const desktop = await browser.newContext({ viewport: {width: 1440, height: 900}, serviceWorkers: "block" });
  const tablet = await browser.newContext({ viewport: {width: 1180, height: 820}, deviceScaleFactor: 2,
    isMobile: true, hasTouch: true, serviceWorkers: "block" });
  const errors = [];
  try {
    if (process.env.YOKAI_BATTLE_GALLERY_ONLY === '1') {
      await battleGallery(desktop, origin, {errors});
      await battleGallery(tablet, lan, {errors,touch:true});
      assert.deepEqual(errors, []);
      return;
    }
    const page = await desktop.newPage();
    await watch(page, { errors });
    await probeDelivery(page);
    const stages = ["night-town", "rain-port", "sakura-pass", "bamboo-maze", "hyakki-kyoto", "snow-temple", "spirit-ferry", "yomi"];
    for (const stage of stages) {
      const options = stage === "rain-port" ? { input: "keyboard", image: "pickup-listening-pc", font: "&uiFont=hanwang" } :
        stage === "yomi" ? { marks: 4, correct: false, image: "pickup-review-pc" } : {};
      const fonts = await delivery(page, origin, stage, options);
      if (stage === "rain-port") {
        assert.ok(fonts.every(font => font.includes("HanWang")));
        assert.ok(await page.evaluate(() => [...document.fonts].some(face =>
          face.family.includes("UI HanWang") && face.status === "loaded")));
      }
      console.log("PASS Chrome listening", stage);
    }
    await delivery(page, origin, "night-town", { marks: 0, input: "pad", image: "pickup-text-pc" });
    await delivery(page, origin, "night-town", { marks: 1 });
    await delivery(page, origin, "night-town", { fault: "audio" });
    await delivery(page, origin, "night-town", { fault: "image" });
    await page.route("**/*.woff2*", route => route.abort());
    await delivery(page, origin, "rain-port", { marks: 3, font: "&uiFont=hanwang" });
    assert.equal(await page.evaluate(() => [...document.fonts].some(face =>
      face.family.includes("UI HanWang") && face.status === "loaded")), false);
    await page.close();
    console.log("PASS Chrome pickup snapshots, inputs, missing media and fallback fonts");

    const ipad = await tablet.newPage();
    await watch(ipad, { errors });
    await probeDelivery(ipad);
    await delivery(ipad, lan, "rain-port", { input: "touch", marks: 3, image: "pickup-listening-ipad" });
    await ipad.close();
    await gallery(desktop, origin, { errors, image: "compendium-pc" });
    await gallery(tablet, lan, { errors, touch: true, fallback: true, image: "compendium-ipad" });
    await battleGallery(desktop, origin, {errors});
    await battleGallery(tablet, lan, {errors,touch:true});
    await galleryCache(browser);
    assert.deepEqual(errors, []);
    console.log("PASS Chrome gallery silhouettes, 8-image page, filters, cross-tab reveal, missing art, PC and iPad viewport");
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
