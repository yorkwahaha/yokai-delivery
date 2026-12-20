"use strict";

const fs = require("node:fs");
const path = require("node:path");

function bossMotionDirectories(root, boss) {
  const formal = path.join(root, "assets/img/enemies", boss);
  const dev = path.join(root, "art/dev-runtime");
  // A checkout verifies the shipped student trial. A local DEV bundle must
  // also pass the same assertions, including missing or stale frame files.
  return fs.existsSync(dev) ? [formal, path.join(dev, "img/enemies", boss)] : [formal];
}

module.exports = { bossMotionDirectories };
