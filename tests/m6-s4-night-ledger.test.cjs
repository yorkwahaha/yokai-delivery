"use strict";
// M6-S4-NIGHT-LEDGER-R1: residentKinds is a residency mirror of the
// textures map. The invariant  sum(residentKinds) + mistTextureBytes +
// floorBytes === textureBytes  only holds if every discard goes through
// discardTexture, creation adds, re-kind moves, and invalidate clears.
// These guards lock those single paths in the real source. (The four
// 2026-12-26 stress reports verified the invariant live; no fixed-number
// snapshot test is kept — the numbers live in the HD2D receipt, not here.)
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const world = fs.readFileSync("js/hd2d/world.mjs", "utf8");
const panel = fs.readFileSync("js/port-performance.js", "utf8");

test("ledger: residentKinds helpers exist and discardTexture is the only textures.delete", () => {
  assert.match(world, /const residentKinds=\{\};/);
  assert.match(world, /const residentAdd=\(kind,bytes\)=>/);
  assert.match(world, /const residentRemove=\(kind,bytes\)=>/);
  assert.equal((world.match(/textures\.delete\(/g) || []).length, 1, "only discardTexture may delete from textures");
  const discard = world.slice(world.indexOf("function discardTexture"), world.indexOf("let traffic=null"));
  assert.match(discard, /textureBytes-=entry\.bytes;/);
  assert.match(discard, /residentRemove\(entry\.kind,entry\.bytes\);/);
  assert.match(discard, /textures\.delete\(key\);/);
});

test("ledger: creation adds after set, resize discards first, re-kind moves, invalidate clears", () => {
  const setIdx = world.indexOf("textures.set(key, entry);");
  assert.ok(setIdx > 0 && world.indexOf("residentAdd(entry.kind,entry.bytes);", setIdx) > setIdx);
  const resizeIdx = world.indexOf("reason='resize';");
  assert.ok(resizeIdx > 0 && world.indexOf("discardTexture(key,entry);", resizeIdx) > resizeIdx);
  assert.match(world, /entry\.kind\.startsWith\('warm\/'\).*residentRemove\(entry\.kind,entry\.bytes\);entry\.kind=profileKind\(kind,phase\);residentAdd\(entry\.kind,entry\.bytes\);/s);
  const inv = world.slice(world.indexOf("invalidateTextures(){"), world.indexOf("setPlayerHalfRes"));
  assert.match(inv, /textures\.clear\(\);/);
  assert.match(inv, /for\(const k in residentKinds\)delete residentKinds\[k\];/);
  assert.match(inv, /textureBytes = floorBytes;/);
  assert.match(inv, /textureBytes \+= mistTextureBytes;/);
  // trim paths also discard through the single helper
  for (const fn of ["function trimTextures()", "function trimToReserve"]) {
    const body = world.slice(world.indexOf(fn));
    assert.match(body.slice(0, 2000), /discardTexture\(key, ?entry\);/, fn);
  }
});

test("ledger: lastCounters and report copy carry residentKinds with mist and floor", () => {
  assert.match(world, /residentKinds,mistTextureBytes,floorBytes/);
  assert.match(panel, /residentKinds:counters\.residentKinds && Object\.fromEntries\(Object\.entries\(counters\.residentKinds\)\.map\(\(\[k,v\]\)=>\[k,\{\.\.\.v\}\]\)\)/);
});
