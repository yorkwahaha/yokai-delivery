const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const mode = require("../js/dev-mode.js");

const ROOT = path.join(__dirname, "..");
const url = (origin, search) => new URL(origin + "/" + search);

// M6-S5H-RESUME R3: the plain HD lab entries (loopback dev+hd2d=v09..v12,
// incl. exact perf=1) cannot carry a motion parameter, so the five late
// bosses never loaded motion and repainted the full boss raster every
// frame (372,736 B/frame, ~64% of sustained upload in the p1 180s
// reports). Each gate now admits its own stage's plain lab entry only,
// following the M6-S4-PERF-01 bamboo precedent.
const GATES = [
  ["kyotoCrossroadsMotion", "hyakki-kyoto", "v09", "8861", "yokai-hd2d-v09-hyakki-kyoto-v1"],
  ["snowBearMotion", "snow-temple", "v10", "8862", "yokai-hd2d-v10-snow-temple-v1"],
  ["ferryLionMotion", "spirit-ferry", "v11", "8863", "yokai-hd2d-v11-spirit-ferry-v1"],
  ["yomiLanternMotion", "yomi", "v12", "8864", "yokai-hd2d-v12-yomi-v1"],
  ["yomiFinalLordMotion", "yomi", "v12", "8864", "yokai-hd2d-v12-yomi-v1"],
];

test("plain HD lab entries admit their own stage's boss motion; version, port and key unchanged", () => {
  for (const [gate, stage, version, port, key] of GATES) {
    for (const search of [`?dev=1&hd2d=${version}`, `?dev=1&hd2d=${version}&perf=1`]) {
      const loc = url(`http://127.0.0.1:${port}`, search);
      assert.equal(mode[gate](loc), true, `${gate} ${loc.href}`);
      assert.equal(mode.hd2dLabVersion(loc), version, loc.href);
      assert.equal(mode.sessionKey(loc), key, loc.href);
    }
  }
});

test("late-stage motion admission stays own-stage, loopback-only and exact", () => {
  const cases = [
    // Wrong stage/port pairing.
    ["kyotoCrossroadsMotion", "http://127.0.0.1:8862", "?dev=1&hd2d=v10&perf=1"],
    ["snowBearMotion", "http://127.0.0.1:8861", "?dev=1&hd2d=v09&perf=1"],
    ["ferryLionMotion", "http://127.0.0.1:8864", "?dev=1&hd2d=v12&perf=1"],
    ["yomiLanternMotion", "http://127.0.0.1:8863", "?dev=1&hd2d=v11&perf=1"],
    ["yomiFinalLordMotion", "http://127.0.0.1:8863", "?dev=1&hd2d=v11&perf=1"],
    // Wrong port for the right version.
    ["kyotoCrossroadsMotion", "http://127.0.0.1:8862", "?dev=1&hd2d=v09"],
    // Private LAN and public routes never admit.
    ["kyotoCrossroadsMotion", "http://192.168.50.107:8861", "?dev=1&hd2d=v09&perf=1"],
    ["ferryLionMotion", "http://192.168.50.107:8863", "?dev=1&hd2d=v11&perf=1"],
    ["yomiFinalLordMotion", "http://127.0.0.1:8864", ""],
    // Extra, duplicate or malformed parameters fail closed.
    ["kyotoCrossroadsMotion", "http://127.0.0.1:8861", "?dev=1&hd2d=v09&perf=1&x=1"],
    ["kyotoCrossroadsMotion", "http://127.0.0.1:8861", "?dev=1&hd2d=v09&perf=1&perf=1"],
    ["kyotoCrossroadsMotion", "http://127.0.0.1:8861", "?dev=1&hd2d=v09&perf=0"],
    ["snowBearMotion", "http://127.0.0.1:8862", "?dev=1&hd2d=v10&bossLab=configure&bossMechanics=1"],
    // The explicit DEV opt-in still works and stays loopback-only.
    ["ferryLionMotion", "http://127.0.0.1:8977", "?dev=1&ferryLion=1"],
  ];
  for (const [gate, origin, search] of cases) {
    const loc = url(origin, search);
    const expected = gate === "ferryLionMotion" && search === "?dev=1&ferryLion=1";
    assert.equal(mode[gate](loc), expected, `${gate} ${loc.href}`);
  }
});

test("serve-tilt motion files stay gated by the same DEV gate functions", () => {
  const serve = fs.readFileSync(path.join(ROOT, "tools/serve-tilt.cjs"), "utf8");
  for (const gate of ["kyotoCrossroadsMotion", "snowBearMotion", "ferryLionMotion", "yomiLanternMotion", "yomiFinalLordMotion"]) {
    assert.match(serve, new RegExp(`devGate\\.${gate}\\?\\.\\(ref\\)`), gate);
  }
});
