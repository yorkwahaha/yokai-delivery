"use strict";
// M6-16: iPad stage-3 HD-2D acceptance entry. isSakuraLanHd admits private
// LAN (or loopback) with an exact parameter set only; motion for all three
// kings, isolated save key, never personalization/bossLab/official keys.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const mode = require("../js/dev-mode.js");

const url = (query, host = "127.0.0.1:8858", p = "/", protocol = "http:") =>
  new URL(`${protocol}//${ -1 }`.slice(0, 0) || `${protocol}//${host}${p}?${query}`);
const lanUrl = (query, p = "/", protocol = "http:") =>
  new URL(`${protocol}//192.168.50.107:8858${p}?${query}`);

test("M6-16 gate positives: loopback/private, perf on/off, /index.html", () => {
  for (const loc of [
    url("dev=1&hd2d=v08&sakuraLan=1"),
    url("dev=1&hd2d=v08&sakuraLan=1&perf=1"),
    lanUrl("dev=1&hd2d=v08&sakuraLan=1"),
    lanUrl("dev=1&hd2d=v08&sakuraLan=1&perf=1"),
    url("dev=1&hd2d=v08&sakuraLan=1", "127.0.0.1:8858", "/index.html"),
    lanUrl("dev=1&hd2d=v08&sakuraLan=1", "/index.html"),
  ]) assert.equal(mode.isSakuraLanHd(loc), true, String(loc));
});

test("M6-16 gate negatives: extra params, duplicates, wrong values, https, public IP, hash, path", () => {
  for (const bad of [
    // Extra params from other DEV families must never widen this gate.
    "dev=1&hd2d=v08&sakuraLan=1&sakuraBoss=c1",
    "dev=1&hd2d=v08&sakuraLan=1&sakuraMotion=1",
    "dev=1&hd2d=v08&sakuraLan=1&sakuraPersonal=1",
    "dev=1&hd2d=v08&sakuraLan=1&bossLab=configure",
    "dev=1&hd2d=v08&sakuraLan=1&bossMechanics=1",
    // Duplicates / wrong values.
    "dev=1&dev=1&hd2d=v08&sakuraLan=1",
    "dev=1&hd2d=v08&sakuraLan=1&perf=1&perf=1",
    "dev=1&hd2d=v08&sakuraLan=1&perf=2",
    "dev=1&hd2d=v08&sakuraLan=2",
    "dev=2&hd2d=v08&sakuraLan=1",
    "dev=1&hd2d=v07&sakuraLan=1",
    "dev=1&hd2d=v08&sakuraLan=1&extra=1",
    // Missing members.
    "dev=1&hd2d=v08",
    "dev=1&sakuraLan=1",
    "hd2d=v08&sakuraLan=1",
  ]) {
    assert.equal(mode.isSakuraLanHd(lanUrl(bad)), false, bad);
    assert.equal(mode.isSakuraLanHd(url(bad)), false, bad);
  }
  // Transport/host restrictions.
  assert.equal(mode.isSakuraLanHd(lanUrl("dev=1&hd2d=v08&sakuraLan=1", "/", "https:")), false, "https");
  assert.equal(mode.isSakuraLanHd(new URL("http://8.8.8.8:8858/?dev=1&hd2d=v08&sakuraLan=1")), false, "public IP");
  assert.equal(mode.isSakuraLanHd(new URL("http://localhost:8857/?dev=1&hd2d=v08&sakuraLan=1")), false, "wrong port");
  const hashed = lanUrl("dev=1&hd2d=v08&sakuraLan=1"); hashed.hash = "#finisher";
  assert.equal(mode.isSakuraLanHd(hashed), false, "hash");
  const deep = lanUrl("dev=1&hd2d=v08&sakuraLan=1", "/lab/index.html");
  assert.equal(mode.isSakuraLanHd(deep), false, "deep path");
});

test("M6-16 version/session/motion wiring: v08, isolated key, three motions on, personalization off", () => {
  const lan = lanUrl("dev=1&hd2d=v08&sakuraLan=1&perf=1");
  const lanNoPerf = lanUrl("dev=1&hd2d=v08&sakuraLan=1");
  const loop = url("dev=1&hd2d=v08&sakuraLan=1&perf=1");
  assert.equal(mode.hd2dLabVersion(lan), "v08");
  assert.equal(mode.hd2dLabVersion(lanNoPerf), "v08");
  assert.equal(mode.hd2dLabVersion(loop), "v08");
  assert.equal(mode.isDevMode(lan), true, "isDevMode via isHd2dLab");
  assert.equal(mode.usesStandardRules(lan), true, "standard rules for natural run");
  assert.equal(mode.sessionKey(lan), "yokai-hd2d-v08-sakura-pass-lan-v1");
  assert.equal(mode.sessionKey(lanNoPerf), "yokai-hd2d-v08-sakura-pass-lan-v1");
  assert.notEqual(mode.sessionKey(lan), "yokai-hd2d-v08-sakura-pass-v1");
  assert.notEqual(mode.sessionKey(lan), "yokai-delivery-v1");
  assert.notEqual(mode.sessionKey(lan), "yokai-delivery-dev-v1");
  assert.equal(mode.sessionKey(url("dev=1&hd2d=v08")), "yokai-hd2d-v08-sakura-pass-v1",
    "loopback v08 key unchanged");
  for (const motion of [mode.sakuraGuardianMotion, mode.sakuraPrincessMotion, mode.sakuraTenguMotion]) {
    assert.equal(motion(lan), true, "motion on for LAN natural run");
    assert.equal(motion(lanNoPerf), true);
  }
  assert.equal(mode.sakuraPersonal(lan), false, "personalization stays off over LAN");
  // Plain loopback v08 keeps its prior motion gating (no silent widening).
  const plain = url("dev=1&hd2d=v08");
  for (const motion of [mode.sakuraGuardianMotion, mode.sakuraPrincessMotion, mode.sakuraTenguMotion])
    assert.equal(motion(plain), false, "plain loopback v08 unchanged");
});

test("B3: plain v08 on private LAN without sakuraLan fails closed (no HD lab, no v08 key)", () => {
  const lanPlain = lanUrl("dev=1&hd2d=v08");
  const lanPlainPerf = lanUrl("dev=1&hd2d=v08&perf=1");
  assert.equal(mode.hd2dLabVersion(lanPlain), null, "private plain v08 must not resolve to a lab version");
  assert.equal(mode.hd2dLabVersion(lanPlainPerf), null, "private plain v08+perf must not resolve either");
  assert.notEqual(mode.sessionKey(lanPlain), "yokai-hd2d-v08-sakura-pass-v1");
  assert.notEqual(mode.sessionKey(lanPlain), "yokai-hd2d-v08-sakura-pass-lan-v1");
  // Approved entries unchanged: loopback plain v08 and private sakuraLan.
  assert.equal(mode.hd2dLabVersion(url("dev=1&hd2d=v08")), "v08");
  assert.equal(mode.hd2dLabVersion(url("dev=1&hd2d=v08&perf=1")), "v08");
  assert.equal(mode.hd2dLabVersion(lanUrl("dev=1&hd2d=v08&sakuraLan=1&perf=1")), "v08");
  assert.equal(mode.sessionKey(url("dev=1&hd2d=v08")), "yokai-hd2d-v08-sakura-pass-v1");
});

test("M6-16 serve-tilt wiring: three motion gates admit sakuraLanHd; other motion gates stay strict", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "tools", "serve-tilt.cjs"), "utf8");
  assert.match(src, /const sakuraLanHd=ref && devGate\.isSakuraLanHd\?\.\(ref\);/);
  for (const [local, gate] of [
    ["guardianMotion", "sakuraGuardianMotion"],
    ["princessMotion", "sakuraPrincessMotion"],
    ["tenguMotion", "sakuraTenguMotion"],
  ]) {
    assert.match(src, new RegExp(`if\\(${local} && !\\(\\(localRequest && ref && devGate\\.${gate}\\(ref\\)\\) \\|\\| sakuraLanHd\\)\\)`),
      `${gate} admits sakuraLanHd`);
  }
  // Other motion families must remain strict (no sakuraLanHd widening).
  for (const strictGate of ["tideCrabMotion(ref)", "shipwreckPrincessMotion?.(ref)", "bambooBoarMotion?.(ref)",
    "inkBambooWitchMotion?.(ref)", "kyotoCrossroadsMotion?.(ref)"]) {
    const line = src.split("\n").find(line => line.includes(strictGate));
    assert.ok(line, `strict gate present: ${strictGate}`);
    assert.ok(!line.includes("sakuraLanHd"), `strict gate untouched: ${strictGate}`);
  }
  // Native stills and petals now come from the same formal paths on all HD routes.
  assert.doesNotMatch(src, /sakuraB3R2Art|sakura-pass__petal/);
  assert.equal(mode.hd2dLabVersion(lanUrl("dev=1&hd2d=v08&sakuraLan=1")), "v08");
});
