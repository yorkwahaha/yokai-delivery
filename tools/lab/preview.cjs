"use strict";

const { spawn } = require("node:child_process");
const { once } = require("node:events");
const path = require("node:path");
const readline = require("node:readline");

module.exports = async function startPreview(config) {
  const origin = new URL(config.projects[0].use.baseURL);
  const root = path.resolve(__dirname, "../..");
  // Keep the preview as a direct child so Windows teardown can stop its Node PID.
  const preview = spawn(process.execPath, ["tools/serve-tilt.cjs"], {
    cwd: root,
    env: { ...process.env, YOKAI_PREVIEW_HOST: origin.hostname, YOKAI_PREVIEW_PORT: origin.port },
    stdio: ["ignore", "pipe", "inherit"],
    windowsHide: true
  });
  const lines = readline.createInterface({ input: preview.stdout });
  let timer;
  const ready = new Promise((resolve, reject) => {
    preview.once("error", reject);
    preview.once("exit", code => reject(new Error("Preview exited before ready: " + code)));
    lines.on("line", line => {
      if (line === "YOKAI_LOCAL_PREVIEW_READY " + origin.href) resolve();
    });
    timer = setTimeout(() => reject(new Error("Preview did not start at " + origin.href)), 10_000);
  });

  async function stop() {
    if (!preview.pid || preview.exitCode !== null || preview.signalCode !== null) return;
    const exited = once(preview, "exit");
    preview.kill();
    await exited;
  }

  try {
    await ready;
    return stop;
  } catch (error) {
    await stop();
    throw error;
  } finally {
    clearTimeout(timer);
  }
};
