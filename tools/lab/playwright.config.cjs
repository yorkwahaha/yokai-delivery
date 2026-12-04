"use strict";

const path = require("node:path");
const { defineConfig } = require("@playwright/test");

const root = path.resolve(__dirname, "../..");
const port = Number(process.env.YOKAI_LAB_PORT ?? 8792);
if (!Number.isInteger(port) || port < 1024 || port > 65535) {
  throw new Error("YOKAI_LAB_PORT must be an integer from 1024 to 65535");
}
const baseURL = "http://127.0.0.1:" + port;

module.exports = defineConfig({
  testDir: __dirname,
  testMatch: "browser.test.cjs",
  globalSetup: require.resolve("./preview.cjs"),
  timeout: 25_000,
  workers: 1,
  reporter: "list",
  updateSnapshots: "none",
  snapshotPathTemplate: root + "/scratch/tool-lab-baselines/{arg}{ext}",
  outputDir: path.join(root, "scratch/tool-lab-browser"),
  use: {
    baseURL,
    browserName: "chromium",
    ...(process.env.YOKAI_LAB_CHROME
      ? { launchOptions: { executablePath: process.env.YOKAI_LAB_CHROME } }
      : { channel: "chrome" }),
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    locale: "zh-TW",
    reducedMotion: "reduce",
    serviceWorkers: "block"
  }
});
