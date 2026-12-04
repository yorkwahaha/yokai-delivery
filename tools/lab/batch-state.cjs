"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

function runKey(task) {
  return task.stage + "-" + task.seed + (task.paired ? "-" + task.variant : "");
}

async function checkpoints(output, plan, resume) {
  const file = path.join(output, "plan.json");
  if (!resume) {
    await fs.writeFile(file, JSON.stringify(plan, null, 2), { flag: "wx" });
    return [];
  }
  const saved = JSON.parse(await fs.readFile(file, "utf8"));
  if (JSON.stringify(saved) !== JSON.stringify(plan)) throw new Error("Resume plan differs from saved plan");
  const reusable = new Set(["won", "died", "timeout", "stuck", "sample-complete", "smoke-pass"]);
  const completed = [];
  for (const task of plan.tasks) {
    const key = runKey(task);
    const dir = path.join(output, key);
    let row;
    try {
      row = JSON.parse(await fs.readFile(path.join(dir, "result.json"), "utf8"));
    } catch (error) {
      if (error.code !== "ENOENT" && !(error instanceof SyntaxError)) throw error;
    }
    if (row && row.stage === task.stage && row.seed === task.seed && row.variant === task.variant &&
        row.artifacts === key && reusable.has(row.outcome) && row.errors?.length === 0) {
      completed.push(row);
      continue;
    }
    const archive = path.join(output, ".attempts");
    await fs.mkdir(archive, { recursive: true });
    try {
      await fs.rename(dir, path.join(archive, key + "-" + randomUUID()));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  return completed;
}

function createBatchState(output, details) {
  const state = { ...details, id: randomUUID(), startedAt: new Date().toISOString(),
    status: "running", active: {}, finished: {} };
  const live = path.join(output, "live.json");
  const temp = path.join(output, ".live.tmp");
  let pending, failure;
  function requestStop() {
    if (state.status === "running") state.status = "stopping";
  }
  async function publish() {
    try {
      const token = await fs.readFile(path.join(output, "stop-request"), "utf8");
      if (token === state.id) requestStop();
    } catch (error) { if (error.code !== "ENOENT") throw error; }
    await fs.writeFile(temp, JSON.stringify(state));
    await fs.rename(temp, live);
  }
  awaitableStart().catch(error => { failure = error; requestStop(); });
  function awaitableStart() {
    const next = publish();
    pending = next;
    return next.finally(() => { pending = null; });
  }
  const update = setInterval(() => {
    if (!pending && !failure) awaitableStart().catch(error => { failure = error; requestStop(); });
  }, 1200);
  function active(task, snapshot) {
    state.active[runKey(task)] = { stage: task.stage, seed: task.seed, variant: task.variant,
      state: snapshot?.state || "starting", elapsed: snapshot?.elapsed ?? 0, level: snapshot?.level,
      oil: snapshot?.oil, maxOil: snapshot?.maxOil, delivered: snapshot?.delivered,
      weapons: snapshot && Object.fromEntries(Object.entries(snapshot.weaponLevels).filter(([,rank]) => rank > 0)) };
  }
  return {
    active,
    requestStop,
    get stopping() { return state.status === "stopping"; },
    finish(task, row) {
      const key = runKey(task);
      delete state.active[key];
      state.finished[key] = { stage: row.stage, seed: row.seed, variant: row.variant, outcome: row.outcome, cause: row.cause,
        deathSource: row.stats?.death?.lastHit?.source, elapsed: row.gameSeconds, level: row.level, oil: row.oil,
        delivered: row.delivered, artifact: row.artifacts };
    },
    async close(error) {
      clearInterval(update);
      await pending?.catch(() => {});
      state.status = error || failure ? "failed" : state.status === "stopping" ? "stopped" : "complete";
      state.error = (error || failure)?.message;
      state.finishedAt = new Date().toISOString();
      await publish();
      if (failure) throw failure;
    }
  };
}

module.exports = { createBatchState, runKey, checkpoints };
