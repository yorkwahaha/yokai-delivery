"use strict";
// M6-AWAY-3H A2: exact loopback-only S1/S2 HD AutoPlay DEV gate, its isolated
// session keys, the screen-health controls, and the autoplay tool wiring.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const gate = require("../js/dev-mode.js");
const ROOT = path.resolve(__dirname, "..");
const autoplay = fs.readFileSync(path.join(ROOT, "tools/lab/autoplay.cjs"), "utf8");
const { analyzePixels, evaluateControls, syntheticBlack, syntheticVisible,
  syntheticHudOnlyBlackWorld, worldRoi, cropPixels } = require("../tools/lab/screen-health.cjs");
const gameJs = fs.readFileSync(path.join(ROOT, "js/game.js"), "utf8");

function L(hostname, port, search, extra = {}) {
  return { hostname, port: String(port), search, pathname: "/", hash: "", protocol: "http:", ...extra };
}
const S1 = "?dev=1&deliveryTrial=1&autoplay=1&hd2d=v06&stage=night-town";
const S2 = "?dev=1&deliveryTrial=1&autoplay=1&hd2d=v07&stage=rain-port";

test("A2 HD AutoPlay gate resolves only the exact S1/S2 loopback combos", async () => {
  const { shouldUseHD2D } = await import("../js/hd2d-entry.mjs");
  for (const [search, stage, version] of [[S1, "night-town", "v06"], [S2, "rain-port", "v07"]]) {
    const loc = L("127.0.0.1", 8892, search);
    assert.equal(gate.isHdAutoplay(loc), stage, search);
    assert.equal(gate.hd2dLabVersion(loc), version, search);
    assert.equal(gate.isHd2dLab(loc), true, search);
    assert.equal(gate.isDevMode(loc), true, search);
    assert.equal(gate.isDeliveryTrial(loc), true, search);
    assert.equal(gate.usesStandardRules(loc), true, search);
    assert.equal(gate.isPublicHD2D(loc), false, search);
    assert.equal(shouldUseHD2D(loc, gate), true, search);
    assert.equal(gate.requestedStage(loc, [{ stageId: stage }], null), stage, search);
  }
  // localhost loopback also resolves (host normalization is shared).
  assert.equal(gate.isHdAutoplay(L("localhost", 8892, S1)), "night-town");
});

test("A2 HD AutoPlay session keys are dedicated DEV keys, never official/dev", () => {
  assert.equal(gate.sessionKey(L("127.0.0.1", 8892, S1)), "yokai-delivery-dev-hdautoplay-night-town-v1");
  assert.equal(gate.sessionKey(L("127.0.0.1", 8892, S2)), "yokai-delivery-dev-hdautoplay-rain-port-v1");
  for (const key of [gate.sessionKey(L("127.0.0.1", 8892, S1)), gate.sessionKey(L("127.0.0.1", 8892, S2))]) {
    assert.notEqual(key, gate.OFFICIAL_KEY);
    assert.notEqual(key, gate.DEV_KEY);
  }
});

test("A2 HD AutoPlay gate fails closed on fuzzy, LAN, mismatched or duplicate routes", () => {
  const bad = [
    L("192.168.1.2", 8892, S1), L("192.168.1.2", 8892, S2), L("example.org", 8892, S1),
    L("127.0.0.1", 8892, S1 + "&foo=1"), L("127.0.0.1", 8892, S1 + "&autoplay=1"),
    L("127.0.0.1", 8892, "?dev=1&deliveryTrial=1&autoplay=1&hd2d=v07&stage=night-town"),
    L("127.0.0.1", 8892, "?dev=1&deliveryTrial=1&autoplay=1&hd2d=v06&stage=rain-port"),
    L("127.0.0.1", 8892, "?dev=1&deliveryTrial=1&autoplay=1&hd2d=v06&stage=sakura-pass"),
    L("127.0.0.1", 8892, "?dev=1&deliveryTrial=1&autoplay=1&hd2d=v08&stage=night-town"),
    L("127.0.0.1", 8892, "?dev=1&deliveryTrial=1&autoplay=1&hd2d=v06"),
    L("127.0.0.1", 8892, "?dev=1&deliveryTrial=1&hd2d=v06&stage=night-town"),
    L("127.0.0.1", 8892, "?dev=1&autoplay=1&hd2d=v06&stage=night-town"),
    L("127.0.0.1", 8892, "?dev=1&deliveryTrial=2&autoplay=1&hd2d=v06&stage=night-town"),
    L("127.0.0.1", 8892, "?dev=1&deliveryTrial=1&autoplay=0&hd2d=v06&stage=night-town"),
    L("127.0.0.1", 8892, "?deliveryTrial=1&autoplay=1&hd2d=v06&stage=night-town"),
    L("127.0.0.1", 8892, S1, { pathname: "/fixed-lab.html" }),
    L("127.0.0.1", 8892, S1, { hash: "#x" }),
    L("127.0.0.1", 8892, S1 + "&bossMechanics=1"),
    L("127.0.0.1", 8892, S1 + "&msaa=1"),
    // A2R: exact allow is HTTP loopback port 8892 only.
    L("127.0.0.1", 8893, S1), L("127.0.0.1", 8792, S2), L("localhost", 8857, S1),
    L("127.0.0.1", "", S1), L("127.0.0.1", 8892, S1, { protocol: "https:" }),
    L("127.0.0.1", 8892, S2, { protocol: "https:" }),
    L("192.168.50.107", 8892, S1, { protocol: "https:" }),
    // Duplicates (including a duplicated unknown key) never resolve.
    L("127.0.0.1", 8892, "?dev=1&deliveryTrial=1&autoplay=1&hd2d=v06&hd2d=v06&stage=night-town"),
    L("127.0.0.1", 8892, "?dev=1&dev=1&deliveryTrial=1&autoplay=1&hd2d=v06&stage=night-town"),
    L("127.0.0.1", 8892, S1 + "&foo=1&foo=2"),
    L("127.0.0.1", 8892, S1 + "&stage=rain-port"),
  ];
  for (const loc of bad) {
    assert.equal(gate.isHdAutoplay(loc), null, JSON.stringify(loc));
    assert.notEqual(gate.hd2dLabVersion(loc), gate.isHdAutoplay(loc) === "night-town" ? "v06" : "v07", JSON.stringify(loc));
    assert.equal(gate.hd2dLabVersion(loc), null, JSON.stringify(loc));
  }
});

test("A2R auxiliaries: tutorial + card keys isolate only on the exact valid route", () => {
  const previousDevMode = globalThis.DEV_MODE;
  globalThis.DEV_MODE = gate;
  try {
    const bridge = require("../js/card-delivery-bridge.js");
    assert.equal(bridge.cardKey(L("127.0.0.1", 8892, S1)), "yokai-delivery-dev-hdautoplay-night-town-cards-v1");
    assert.equal(bridge.cardKey(L("127.0.0.1", 8892, S2)), "yokai-delivery-dev-hdautoplay-rain-port-cards-v1");
    // Any other route falls back to the pre-existing namespaces, unchanged.
    for (const loc of [L("127.0.0.1", 8893, S1), L("127.0.0.1", 8892, S1, { protocol: "https:" }),
        L("127.0.0.1", 8892, "?dev=1"),
        L("127.0.0.1", 8892, "?dev=1&deliveryTrial=1&autoplay=1&stage=night-town")])
      assert.equal(bridge.cardKey(loc), bridge.DEV_KEY, JSON.stringify(loc));
    assert.equal(bridge.cardKey(L("192.168.1.2", 8892, S1)), bridge.OFFICIAL_KEY);
    assert.equal(bridge.cardKey(L("example.org", 443, "", { protocol: "https:" })), bridge.OFFICIAL_KEY);
    // The valid route never falls back to the generic DEV session/tutorial namespace.
    assert.notEqual(gate.sessionKey(L("127.0.0.1", 8893, S1)), "yokai-delivery-dev-hdautoplay-night-town-v1");
  } finally {
    if (previousDevMode === undefined) delete globalThis.DEV_MODE; else globalThis.DEV_MODE = previousDevMode;
  }
  // game.js tutorial/overworld keys take the sessionKey branch on the exact
  // A2 route (runtime storageKeys are asserted by the short HD runs).
  assert.match(gameJs, /isHdAutoplay\?\.\(window\.location\)[\s\S]{0,120}sessionKey\(window\.location\) \+ ":tutorial-v1"/);
  assert.match(gameJs, /isHdAutoplay\?\.\(window\.location\)[\s\S]{0,120}sessionKey\(window\.location\) : null/);
});

test("A2 screen-health: synthetic visible passes, synthetic black fails through the same classifier", () => {
  const controls = evaluateControls();
  assert.equal(controls.ok, true);
  assert.equal(controls.visiblePositiveControl.pass, true);
  assert.equal(controls.blackNegativeControl.pass, false);
  assert.equal(controls.blackNegativeControl.blackFraction, 1);
  const black = syntheticBlack(48, 32, 3);
  assert.equal(analyzePixels(black.data, black.width, black.height, black.channels).pass, false);
  const visible = syntheticVisible(48, 32, 4);
  assert.equal(analyzePixels(visible.data, visible.width, visible.height, 4).pass, true);
  // Flat mid-grey is also unhealthy (no variety), so the gate cannot pass on luminance alone.
  const flat = Buffer.alloc(48 * 32 * 3, 128);
  const flatResult = analyzePixels(flat, 48, 32, 3);
  assert.equal(flatResult.pass, false);
  assert.ok(flatResult.reasons.includes("low-color-variety"));
  // A2R: a colourful HUD over a black world passes a full-frame sample but
  // must fail the world-ROI sample; the ROI excludes the screen edges.
  const hudOnly = controls.hudOnlyBlackWorldNegativeControl;
  assert.equal(hudOnly.ok, true);
  assert.equal(hudOnly.fullFrame.pass, true);
  assert.equal(hudOnly.worldRoi.pass, false);
  assert.equal(hudOnly.worldRoi.blackFraction, 1);
  const synthetic = syntheticHudOnlyBlackWorld(48, 32, 3);
  const crop = cropPixels(synthetic.data, 48, 32, 3, synthetic.roi);
  assert.deepEqual([crop.width, crop.height], [synthetic.roi.width, synthetic.roi.height]);
  assert.equal(analyzePixels(crop.data, crop.width, crop.height, 3).pass, false);
  assert.deepEqual(worldRoi({ x: 0, y: 0, width: 960, height: 640 }),
    { x: 288, y: 224, width: 384, height: 256 });
});

test("A2 autoplay tool wiring: --hd gate, telemetry, in-memory health, no HD screenshot files", () => {
  assert.match(autoplay, /HD_AUTO_VERSIONS/);
  assert.match(autoplay, /--hd does not|HD AutoPlay lane supports only/);
  assert.match(autoplay, /HD AutoPlay lane accepts one bot/);
  assert.match(autoplay, /HD AutoPlay lane writes no screenshot files/);
  assert.match(autoplay, /HD2D_V04R\?\.summary\?\.\(\)\?\.backend === "HD-2D"|HD2D_V04R\?\.summary/);
  assert.match(autoplay, /textureBudget === HD_TEXTURE_BUDGET/);
  assert.match(autoplay, /96 \* 1024 \* 1024/);
  assert.match(autoplay, /samples === 0 && probe\.msaaOff === true/);
  assert.match(autoplay, /page\.screenshot\(\{ clip: roiClip, timeout: 5000 \}\)/);
  assert.match(autoplay, /getElementById\("hd2d-world"\)/);
  assert.match(autoplay, /hd2d-world-not-mounted/);
  assert.match(autoplay, /worldRoi\(/);
  assert.match(autoplay, /CARD_DELIVERY.*cardKey/);
  assert.match(autoplay, /hd generic DEV storage keys detected/);
  assert.match(autoplay, /YOKAI_LAB_PORT.*8892|HD_AUTO_PORT/);
  assert.match(autoplay, /probe\.protocol === "http:" && probe\.port === String\(HD_AUTO_PORT\)/);
  assert.match(autoplay, /evaluateControls\(\)/);
  assert.match(autoplay, /tool-lab-autoplay-hd-temp/);
  // The HD health sample must never pass a file path to screenshot().
  const healthBlock = autoplay.slice(autoplay.indexOf("async function sampleScreen"));
  assert.doesNotMatch(healthBlock.slice(0, healthBlock.indexOf("\n  }\n") + 4), /path:/);
});
