"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

test("director CLI executes two offline events and gates live mode", () => {
  const call = (...args) => {
    const result = spawnSync("python", ["-B", "tools/watchdog-v3.py", "director", ...args],
      { encoding: "utf-8" });
    return { status: result.status, ...JSON.parse(result.stdout) };
  };
  assert.equal(call().decision, "dry-run");
  const smoke = call("--offline");
  assert.equal(smoke.status, 0);
  assert.equal(smoke.bridge_sent, false);
  assert.deepEqual(smoke.events.map(event => [event.task_id, event.gate, event.decision]), [
    ["smoke-1", "PASS", "NEXT"], ["smoke-2", "PASS", "STOP"],
  ]);
  assert.equal(smoke.simulated_requests, 14);
  assert.equal(call("--live").status, 2);
  assert.equal(call("--live").reason, "live-needs-explicit-confirmations");
  assert.equal(call("--live", "--operator-confirmed", "--quota-confirmed").reason,
    "live-missing-pin");
});

test("live CLI gates missing key and an existing director lock before any Bridge write", (t) => {
  const root = path.join(process.cwd(), "scratch", "watchdog-v3-test");
  fs.mkdirSync(root, { recursive: true });
  const dir = fs.mkdtempSync(path.join(root, "live-cli-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const env = { ...process.env };
  const args = ["--live", "--operator-confirmed", "--quota-confirmed",
    "--bridge-dir", dir, "--run-id", "a".repeat(32),
    "--worker-pane", "wQ:p2", "--worker-session", "ses_test1",
    "--worker-binding", "b".repeat(32),
    "--worker-model", "Muse Glimmer 1.5 30B (300K 寫碼主力) Unsloth Local (RTX 4090)",
    "--worker-reasoning", "high", "--state-dir", dir];
  delete env.GEMINI_API_KEY;
  let r = spawnSync("python", ["-B", "tools/watchdog-v3.py", "director", ...args],
    { encoding: "utf-8", env });
  assert.deepEqual([r.status, JSON.parse(r.stdout).reason], [2, "missing-api-key"]);
  env.GEMINI_API_KEY = "test-key-not-real";
  fs.writeFileSync(path.join(dir, "director.lock"), "9999");
  r = spawnSync("python", ["-B", "tools/watchdog-v3.py", "director", ...args],
    { encoding: "utf-8", env });
  assert.deepEqual([r.status, JSON.parse(r.stdout).reason], [2, "director-lock-exists"]);
  assert.equal(fs.readFileSync(path.join(dir, "director.lock"), "utf-8"), "9999",
    "unknown lock is never deleted");
});

test("director stops on unsafe evidence and does not replay an existing request", () => {
  const result = spawnSync("python", ["-B", "-c", `
import runpy
api = runpy.run_path("tools/watchdog-v3.py")
Bridge, run, Stop = (api[k] for k in ("OfflineDirectorBridge", "director_smoke", "DirectorStop"))
for fault in ("model", "inspect-stale", "binding", "stale", "stopped", "disconnected",
              "429", "unsettled", "nonterminal", "tools", "child", "read", "task", "gate"):
    bridge = Bridge(fault)
    try:
        run(bridge)
        raise AssertionError(fault)
    except Stop:
        assert not any(op == "release" for op, _ in bridge.sent), fault
        assert len(bridge.events) <= 1, fault
bridge = Bridge("retry")
assert run(bridge) == "RETRY"
assert len(bridge.events) == 1 and not any(op == "release" for op, _ in bridge.sent)
bridge = Bridge("pending")
try:
    run(bridge)
    raise AssertionError("expected interruption")
except Stop:
    pass
request_id = next(iter(bridge.pending))
bridge.fault = None
assert run(bridge) == "STOP"
assert bridge.sent.count(("inspect", "agent1")) == 2
assert len(bridge.sent) == 14
assert bridge.receipts[request_id]["state"] == "completed"
assert [op for op, _ in bridge.sent[6:9]] == ["release", "release", "inspect"]
before = list(bridge.sent)
try:
    run(bridge)
    raise AssertionError("expected stale generation")
except Stop:
    assert bridge.sent == before
for payload in ('{"decision":"NEXT","decision":"STOP","task_id":"smoke-1"}',
                '{"decision":"NEXT","task_id":"smoke-1","prompt":"run tools"}'):
    try:
        api["director_decision"](payload, "smoke-1")
        raise AssertionError("accepted extra decision fields")
    except Stop:
        pass
`], { encoding: "utf-8" });
  assert.equal(result.status, 0, result.stderr);
});

function run(state, args, now = 1000) {
  const r = spawnSync("python", ["-B", "tools/watchdog-v3.py", "--state", state,
    "--now", String(now), ...args], { encoding: "utf-8" });
  let out = null;
  try { out = JSON.parse(r.stdout.trim()); } catch { /* keep null */ }
  return { status: r.status, out };
}

function freshState(t) {
  // Test scratch stays inside the project (gitignored scratch/), cleaned up.
  const root = path.join(process.cwd(), "scratch", "watchdog-v3-test");
  fs.mkdirSync(root, { recursive: true });
  const dir = fs.mkdtempSync(path.join(root, "wd-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, "state.json");
}

test("Watchdog V3: agent self-report dispatches next; duplicate and file locks rejected", (t) => {
  const s = freshState(t);
  assert.equal(run(s, ["claim", "--task", "a", "--agent", "qwen", "--session", "s1", "--files", "js/a.js"]).out.decision, "claimed");
  assert.equal(run(s, ["claim", "--task", "a", "--agent", "grok", "--session", "s2", "--files", "js/b.js"]).status, 2);
  assert.equal(run(s, ["claim", "--task", "b", "--agent", "grok", "--session", "s2", "--files", "js/a.js"]).out.reason, "file-locked");
  // Normal completion is reported by the agent itself, no rescue needed.
  assert.equal(run(s, ["report-done", "--task", "a", "--agent", "qwen", "--session", "s1"]).out.decision, "dispatch-next");
  assert.equal(run(s, ["claim", "--task", "b", "--agent", "grok", "--session", "s2", "--files", "js/a.js"]).status, 0);
});

test("Watchdog V3: failure gets directed retries, three rounds then stop", (t) => {
  const s = freshState(t);
  run(s, ["claim", "--task", "x", "--agent", "qwen", "--session", "s1", "--files", "js/x.js"]);
  let r = run(s, ["report-failed", "--task", "x", "--agent", "qwen", "--session", "s1", "--error", "test 1"]);
  assert.deepEqual([r.out.decision, r.out.attempt], ["directed-debug", 2]);
  run(s, ["claim", "--task", "x", "--agent", "qwen", "--session", "s1", "--files", "js/x.js"]);
  r = run(s, ["report-failed", "--task", "x", "--agent", "qwen", "--session", "s1", "--error", "test 2"]);
  assert.deepEqual([r.out.decision, r.out.attempt], ["directed-debug", 3]);
  run(s, ["claim", "--task", "x", "--agent", "qwen", "--session", "s1", "--files", "js/x.js"]);
  r = run(s, ["report-failed", "--task", "x", "--agent", "qwen", "--session", "s1", "--error", "test 3"]);
  assert.equal(r.out.decision, "stop");
  assert.equal(run(s, ["claim", "--task", "x", "--agent", "qwen", "--session", "s1", "--files", "js/x.js"]).status, 2);
});

test("Watchdog V3: quota exhaustion is taken over only by a new agent", (t) => {
  const s = freshState(t);
  run(s, ["claim", "--task", "q", "--agent", "grok", "--session", "s1", "--files", "js/q.js"]);
  assert.equal(run(s, ["report-quota", "--task", "q", "--agent", "grok", "--session", "s1"]).out.decision, "safe-takeover");
  assert.equal(run(s, ["claim", "--task", "q", "--agent", "grok", "--session", "s2", "--files", "js/q.js"]).status, 2);
  const r = run(s, ["claim", "--task", "q", "--agent", "qwen", "--session", "s3", "--files", "js/q.js"]);
  assert.equal(r.out.decision, "takeover");
  assert.equal(r.out.attempt, 1, "takeover does not consume a retry round");
});

test("Watchdog V3: session change / invalid report halts; stale heartbeat only alerts", (t) => {
  const s = freshState(t);
  run(s, ["claim", "--task", "v", "--agent", "qwen", "--session", "s1", "--files", "js/v.js"], 1000);
  assert.equal(run(s, ["heartbeat", "--task", "v", "--agent", "qwen", "--session", "s-other"], 1001).status, 2);
  // A report from the wrong session safely halts instead of dispatching.
  const bad = run(s, ["report-done", "--task", "v", "--agent", "qwen", "--session", "s-other"], 1002);
  assert.equal(bad.out.decision, "stop");
  // Fresh heartbeat: rescue-check is a no-op.
  const s2 = freshState(t);
  run(s2, ["claim", "--task", "w", "--agent", "qwen", "--session", "s1", "--files", "js/w.js"], 1000);
  assert.equal(run(s2, ["rescue-check"], 1100).out.decision, "no-op");
  // Default threshold is 600s: exactly 600 is not stale, 601 only alerts.
  assert.equal(run(s2, ["rescue-check"], 1600).out.decision, "no-op");
  const alert = run(s2, ["rescue-check"], 1601);
  assert.deepEqual([alert.out.decision, alert.out.stale, alert.out.takeover_allowed],
    ["alert", ["w"], false]);
  // Alert never releases the writer: duplicate claim is rejected and the
  // original session can still report normally.
  assert.equal(run(s2, ["claim", "--task", "w", "--agent", "grok", "--session", "s9", "--files", "js/w.js"], 1602).status, 2);
  assert.equal(run(s2, ["report-done", "--task", "w", "--agent", "qwen", "--session", "s1"], 1603).out.decision, "dispatch-next");
});

test("Watchdog V3: failure needs evidence; a late report never rewrites a done task", (t) => {
  const s = freshState(t);
  run(s, ["claim", "--task", "y", "--agent", "qwen", "--session", "s1", "--files", "js/y.js"]);
  const bare = run(s, ["report-failed", "--task", "y", "--agent", "qwen", "--session", "s1"]);
  assert.deepEqual([bare.status, bare.out.reason], [2, "missing-error-evidence"]);
  // The bare failure changed nothing: the same agent can still finish normally.
  assert.equal(run(s, ["report-done", "--task", "y", "--agent", "qwen", "--session", "s1"]).out.decision, "dispatch-next");
  const late = run(s, ["report-done", "--task", "y", "--agent", "qwen", "--session", "s1"]);
  assert.deepEqual([late.status, late.out.reason], [2, "not-active"]);
  assert.equal(run(s, ["report-failed", "--task", "y", "--agent", "qwen", "--session", "s1", "--error", "late"], 1001).out.decision, "reject");
  // Done is preserved: re-claim is still refused as terminal, not halted.
  const again = run(s, ["claim", "--task", "y", "--agent", "grok", "--session", "s2", "--files", "js/y.js"]);
  assert.equal(again.out.reason, "terminal-task");
});

test("Watchdog V3: quota takeover still respects another task's file lock", (t) => {
  const s = freshState(t);
  run(s, ["claim", "--task", "q", "--agent", "grok", "--session", "s1", "--files", "js/q.js"]);
  run(s, ["claim", "--task", "b", "--agent", "qwen", "--session", "s2", "--files", "js/b.js"]);
  run(s, ["report-quota", "--task", "q", "--agent", "grok", "--session", "s1"]);
  const clash = run(s, ["claim", "--task", "q", "--agent", "muse", "--session", "s3", "--files", "js/b.js"]);
  assert.deepEqual([clash.status, clash.out.reason], [2, "file-locked"]);
  assert.equal(run(s, ["claim", "--task", "q", "--agent", "muse", "--session", "s3", "--files", "js/q.js"]).out.decision, "takeover");
});

// bridge-observe: offline fake status/receipts only. It must never write
// Bridge requests, dispatch, release, or take over a writer.

const OBS = {
  run: "a".repeat(32), project: "I:\\Projects\\yokai-delivery", job: "job-1",
  role: "agent3", binding: "b".repeat(32), session: "sess-review-1",
  pane: "wQ:p4", model: "GPT-6.2-Sol low", now: 1700000000,
};

const FOOTER = `  ${OBS.model} · ${OBS.project} · review title
  ← for agents · ? for shortcuts`;

function obsStatus(over = {}) {
  return {
    version: 2, run_id: OBS.run, running: true, project: OBS.project,
    capabilities: { fixed_slots: true, slot_model_inspection: true },
    updated: new Date((OBS.now - 10) * 1000).toISOString(),
    bindings: { [OBS.role]: { slot_pane: OBS.pane, mode: "write",
      binding_id: OBS.binding, available: true,
      agent: { agent: "codex", pane_id: OBS.pane, workspace_id: "wQ",
        terminal_id: "term-1", cwd: OBS.project,
        agent_session: { agent: "codex", kind: "id", value: OBS.session },
        agent_status: "idle", state_change_seq: 10, completion_seq: 10 } } },
    jobs: [{ id: OBS.job, run_id: OBS.run, op: "dispatch", mode: "write",
      state: "working", updated: new Date((OBS.now - 10) * 1000).toISOString() }],
    ...over,
  };
}

function obsFixture(t, status) {
  const root = path.join(process.cwd(), "scratch", "watchdog-v3-test");
  fs.mkdirSync(root, { recursive: true });
  const dir = fs.mkdtempSync(path.join(root, "obs-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const statusFile = path.join(dir, "status.json");
  fs.writeFileSync(statusFile, JSON.stringify(status));
  return { dir, state: path.join(dir, "obs.json"), statusFile };
}

function stableId(kind) {
  return `wd-${kind}-` + require("node:crypto")
    .createHash("sha256").update(`${OBS.run}:${OBS.job}`).digest("hex").slice(0, 24);
}

function obsRun(fx, extra = [], now = OBS.now) {
  return run(fx.state, ["bridge-observe", "--status-file", fx.statusFile,
    "--run-id", OBS.run, "--project", OBS.project, "--job", OBS.job,
    "--review-role", OBS.role, "--review-binding", OBS.binding,
    "--review-session", OBS.session, "--review-pane", OBS.pane,
    "--review-model", OBS.model, ...extra], now);
}

function settledStatus(extraJob = {}) {
  return obsStatus({ jobs: [{ id: OBS.job, run_id: OBS.run, op: "dispatch",
    mode: "write", state: "settled",
    updated: new Date((OBS.now - 5) * 1000).toISOString(), ...extraJob }] });
}

function writeReceipt(fx, receipt) {
  const receipts = path.join(fx.dir, "receipts");
  fs.mkdirSync(receipts, { recursive: true });
  fs.writeFileSync(path.join(receipts, `v2-${receipt.id}.json`), JSON.stringify(receipt));
  return receipts;
}

function writePending(fx, request) {
  const bridge = path.join(fx.dir, "bridge");
  fs.mkdirSync(bridge, { recursive: true });
  fs.writeFileSync(path.join(bridge, `request-v2-${request.id}.json`), JSON.stringify(request));
  return bridge;
}

function writeInspectReceipt(fx, over = {}) {
  const receipt = { version: 2, run_id: OBS.run, id: "inspect-1", op: "inspect",
    state: "completed", role: OBS.role, binding_id: OBS.binding,
    target: { agent: "codex", pane_id: OBS.pane, workspace_id: "wQ",
      terminal_id: "term-1", cwd: OBS.project, agent_status: "idle",
      state_change_seq: 10, completion_seq: 10,
      agent_session: { agent: "codex", kind: "id", value: OBS.session } },
    updated: new Date((OBS.now - 20) * 1000).toISOString(),
    // History mentions the model, but only the last footer line counts.
    output: JSON.stringify({ text: `history says ${OBS.model} earlier\n• GPT-6\n\n› Ask Codex\n\n${FOOTER}\n` }),
    ...over };
  return writeReceipt(fx, receipt);
}

function writeReadReceipt(fx, over = {}) {
  const receipt = { version: 2, run_id: OBS.run, id: stableId("read"),
    op: "read", state: "completed",
    updated: new Date((OBS.now - 15) * 1000).toISOString(),
    output: JSON.stringify({ text: "terminal output (untrusted)" }), ...over };
  return writeReceipt(fx, receipt);
}

function obsReviewReady(fx, receipts) {
  return obsRun(fx, ["--receipts-dir", receipts, "--inspect-id", "inspect-1",
    "--quota-confirmed"]);
}

test("bridge-observe: working waits; idle agent alone is not completion", (t) => {
  const fx = obsFixture(t, obsStatus());
  assert.deepEqual([obsRun(fx).out.decision, obsRun(fx).out.takeover_allowed], ["wait", false]);
});

test("bridge-observe: settled -> inspect -> read -> review-ready once, stable ids", (t) => {
  const fx = obsFixture(t, settledStatus());
  const first = obsRun(fx);
  assert.equal(first.out.decision, "inspect-required");
  assert.deepEqual(first.out.plan[0], { version: 2, run_id: OBS.run,
    project: OBS.project, id: stableId("inspect"), op: "inspect",
    role: OBS.role, binding_id: OBS.binding });
  assert.equal(first.out.bridge_sent, false);
  const receipts = writeInspectReceipt(fx);
  const readReq = obsReviewReady(fx, receipts);
  assert.equal(readReq.out.decision, "read-required");
  assert.deepEqual(readReq.out.plan, [{ version: 2, run_id: OBS.run,
    project: OBS.project, id: stableId("read"), op: "read", job: OBS.job }]);
  writeReadReceipt(fx);
  const ready = obsReviewReady(fx, receipts);
  assert.equal(ready.out.decision, "review-ready");
  assert.equal(ready.out.plan.length, 1, "read and dispatch plans are never mixed");
  assert.equal(ready.out.plan[0].mode, "review");
  assert.equal(ready.out.review_id, stableId("review"));
  assert.deepEqual(ready.out.plan[0].model_check, { label: OBS.model, source: "visible" });
  assert.match(ready.out.plan[0].prompt, /read-only diagnosis/i);
  assert.doesNotMatch(ready.out.plan[0].prompt, /history says|visible UI/);
  assert.equal(ready.out.release_allowed, false);
  assert.equal(obsReviewReady(fx, receipts).out.reason, "duplicate-event");
});

test("bridge-observe: stale/future inspect, footer model, busy, wrong run stop safely", (t) => {
  const staleFx = obsFixture(t, settledStatus());
  const staleReceipts = writeInspectReceipt(staleFx, {
    updated: new Date((OBS.now - 121) * 1000).toISOString() });
  assert.equal(obsReviewReady(staleFx, staleReceipts).out.reason, "inspect-stale");
  const futureFx = obsFixture(t, settledStatus());
  const futureReceipts = writeInspectReceipt(futureFx, {
    updated: new Date((OBS.now + 5) * 1000).toISOString() });
  assert.equal(obsReviewReady(futureFx, futureReceipts).out.reason, "inspect-future");
  // History mentions the right model, but the current footer is a different one.
  const modelFx = obsFixture(t, settledStatus());
  const modelReceipts = writeInspectReceipt(modelFx, {
    output: JSON.stringify({ text: `${OBS.model} was used before\n  GPT-6.2-Sol high · ${OBS.project} · title\n` }) });
  assert.equal(obsReviewReady(modelFx, modelReceipts).out.reason, "model-mismatch");
  // No footer at all fails closed even when the model name appears.
  const noFooterFx = obsFixture(t, settledStatus());
  const noFooterReceipts = writeInspectReceipt(noFooterFx, {
    output: JSON.stringify({ text: `reply: ${OBS.model}` }) });
  assert.equal(obsReviewReady(noFooterFx, noFooterReceipts).out.reason, "model-mismatch");
  const wrongRunFx = obsFixture(t, settledStatus());
  const wrongRunReceipts = writeInspectReceipt(wrongRunFx, { run_id: "c".repeat(32) });
  assert.equal(obsReviewReady(wrongRunFx, wrongRunReceipts).out.reason, "inspect-invalid");
  const busyStatus = settledStatus();
  busyStatus.bindings[OBS.role].agent.agent_status = "working";
  const busyFx = obsFixture(t, busyStatus);
  assert.equal(obsRun(busyFx).out.reason, "review-busy");
  const quotaFx = obsFixture(t, settledStatus());
  const quotaReceipts = writeInspectReceipt(quotaFx);
  assert.equal(obsRun(quotaFx, ["--receipts-dir", quotaReceipts, "--inspect-id", "inspect-1"]).out.reason, "quota-unconfirmed");
});

test("bridge-observe: binding, run, stopped bridge and quota/uncertain anomalies", (t) => {
  const bindFx = obsFixture(t, settledStatus());
  assert.equal(obsRun(bindFx, ["--review-session", "sess-other"]).out.reason, "review-identity-mismatch");
  assert.equal(obsRun(bindFx, ["--run-id", "c".repeat(32)]).out.reason, "run-mismatch");
  const stoppedFx = obsFixture(t, obsStatus({ running: false }));
  assert.equal(obsRun(stoppedFx).out.reason, "bridge-stopped");
  const quotaFx = obsFixture(t, settledStatus({ quota_failure: { reason: "429" } }));
  const alert = obsRun(quotaFx);
  assert.deepEqual([alert.out.decision, alert.out.plan], ["alert", undefined]);
  assert.equal(obsRun(quotaFx).out.reason, "duplicate-event");
  const uncertainFx = obsFixture(t, settledStatus({ state: "uncertain" }));
  assert.equal(obsRun(uncertainFx).out.decision, "alert");
});

test("bridge-observe: restart dedup via Bridge receipt/pending/status, not local state", (t) => {
  const fx = obsFixture(t, settledStatus());
  const receipts = writeInspectReceipt(fx);
  writeReadReceipt(fx);
  // Simulate a prior review that reached the Bridge as a receipt.
  writeReceipt(fx, { version: 2, run_id: OBS.run, id: stableId("review"),
    op: "dispatch", state: "submitted" });
  assert.equal(obsReviewReady(fx, receipts).out.reason, "review-already-exists");
  // Deleting local state must not re-arm it.
  fs.rmSync(fx.state, { force: true });
  assert.equal(obsReviewReady(fx, receipts).out.reason, "review-already-exists");
  // A pending request file alone also blocks, even with no receipt/state.
  const pendingFx = obsFixture(t, settledStatus());
  const pendingReceipts = writeInspectReceipt(pendingFx);
  writeReadReceipt(pendingFx);
  const bridge = writePending(pendingFx, { version: 2, run_id: OBS.run, id: stableId("review"), op: "dispatch" });
  assert.equal(obsRun(pendingFx, ["--receipts-dir", pendingReceipts, "--bridge-dir", bridge,
    "--inspect-id", "inspect-1", "--quota-confirmed"]).out.reason, "review-pending-exists");
  // A review job already in status.jobs (e.g. uncertain) blocks too.
  const inStatus = settledStatus({ jobs: undefined });
  inStatus.jobs = [
    { id: OBS.job, run_id: OBS.run, op: "dispatch", state: "settled",
      updated: new Date((OBS.now - 5) * 1000).toISOString() },
    { id: stableId("review"), run_id: OBS.run, op: "dispatch", state: "uncertain",
      updated: new Date((OBS.now - 5) * 1000).toISOString() }];
  const statusFx = obsFixture(t, inStatus);
  const statusReceipts = writeInspectReceipt(statusFx);
  writeReadReceipt(statusFx);
  assert.equal(obsReviewReady(statusFx, statusReceipts).out.reason, "review-already-exists");
});

test("bridge-observe: new inspect keeps stable review id; read failure stops", (t) => {
  const fx = obsFixture(t, settledStatus());
  const receipts = writeInspectReceipt(fx);
  writeReadReceipt(fx);
  const first = obsReviewReady(fx, receipts);
  assert.equal(first.out.review_id, stableId("review"));
  // Re-checking with a different inspect id must not mint a second review id
  // (local dedup is cleared here to isolate the stable-id property).
  fs.rmSync(fx.state, { force: true });
  writeReceipt(fx, { version: 2, run_id: OBS.run, id: "inspect-2", op: "inspect",
    state: "completed", role: OBS.role, binding_id: OBS.binding,
    target: { agent: "codex", pane_id: OBS.pane, agent_status: "idle",
      state_change_seq: 10, completion_seq: 10,
      agent_session: { value: OBS.session } },
    updated: new Date((OBS.now - 10) * 1000).toISOString(),
    output: JSON.stringify({ text: FOOTER }) });
  const second = obsRun(fx, ["--receipts-dir", receipts, "--inspect-id", "inspect-2",
    "--quota-confirmed"]);
  assert.equal(second.out.review_id, stableId("review"));
  const failFx = obsFixture(t, settledStatus());
  const failReceipts = writeInspectReceipt(failFx);
  writeReadReceipt(failFx, { state: "read_failed" });
  assert.equal(obsReviewReady(failFx, failReceipts).out.reason, "read-not-completed");
});

test("bridge-observe: released supervisor is a no-op; stale status stops", (t) => {
  const released = settledStatus();
  released.jobs[0].state = "released";
  assert.equal(obsRun(obsFixture(t, released)).out.decision, "no-op");
  const staleStatus = obsStatus({ updated: new Date((OBS.now - 601) * 1000).toISOString() });
  assert.equal(obsRun(obsFixture(t, staleStatus)).out.reason, "status-stale");
});

test("Gemini direct decider: strict response parsing, no key in URL/payload, one call", () => {
  const result = spawnSync("python", ["-B", "-c", `
import json, os, runpy
api = runpy.run_path("tools/watchdog-v3.py")
Stop = api["DirectorStop"]
Q = chr(34)
def body(decision, task, extra=None):
    parts = [{"text": json.dumps({"decision": decision, "task_id": task})}]
    if extra: parts = extra
    return json.dumps({"candidates": [{"finishReason": "STOP", "content": {"parts": parts}}]})
assert api["parse_gemini_response"](body("NEXT", "smoke-1"), "smoke-1") == "NEXT"
thought = [{"thought": True, "text": "hidden"}, {"text": json.dumps({"decision": "STOP", "task_id": "smoke-2"})}]
assert api["parse_gemini_response"](body("STOP", "smoke-2", thought), "smoke-2") == "STOP"
for bad in (body("NEXT", "other"), body("NEXT", "smoke-1", [{"functionCall": {}}]),
            json.dumps({"candidates": [{"finishReason": "SAFETY", "content": {"parts": [{"text": "{}"}]}}]})):
    try:
        api["parse_gemini_response"](bad, "smoke-1"); raise AssertionError("accepted bad response")
    except Stop: pass
dup = '{"candidates":[{"finishReason":"STOP","content":{"parts":[{"text":' + json.dumps('{"decision":"NEXT","decision":"STOP","task_id":"smoke-1"}') + '}]}}]}'
try:
    api["parse_gemini_response"](dup, "smoke-1"); raise AssertionError("duplicate JSON accepted")
except Stop: pass
payload = api["build_gemini_payload"]({"task_id": "smoke-1", "status": "settled", "gate": "PASS", "attempt": 1, "has_next": True, "verified_stop": False})
assert "tools" not in payload and "tools" not in payload["generationConfig"]
assert payload["generationConfig"]["responseSchema"]["properties"]["decision"]["enum"] == ["NEXT", "RETRY", "ESCALATE", "WAIT", "STOP"]
os.environ.pop("GEMINI_API_KEY", None)
calls = []
try:
    api["GeminiDecider"](transport=lambda *a: calls.append(a) or (200, b"{}")).decide({"task_id": "smoke-1", "gate": "PASS", "has_next": True})
    raise AssertionError("missing key called transport")
except Stop: pass
assert calls == []
try:
    api["GeminiDecider"](timeout=9); raise AssertionError("timeout bounds")
except Stop: pass
assert api["opencode_footer"]("old Build · Wrong · high" + chr(10) + "  ┃  Build · Model A · high") == ("Model A", "high")
assert api["opencode_footer"]("reply: Model A") is None
`], { encoding: "utf-8" });
  assert.equal(result.status, 0, result.stderr);
});

test("bridge-observe: 600s stale working job alerts once and never redispatches", (t) => {
  const status = obsStatus({ jobs: [{ id: OBS.job, run_id: OBS.run, op: "dispatch",
    state: "working", updated: new Date((OBS.now - 601) * 1000).toISOString() }] });
  const fx = obsFixture(t, status);
  const before = fs.readFileSync(fx.statusFile, "utf-8");
  assert.deepEqual([obsRun(fx).out.decision, obsRun(fx).out.takeover_allowed], ["alert", false]);
  assert.equal(fs.readFileSync(fx.statusFile, "utf-8"), before, "status untouched");
  assert.equal(obsRun(fx).out.reason, "duplicate-event");
});

test("parse_native_export scopes to last matching user turn; Windows exe resolution", () => {
  const result = spawnSync("python", ["-B", "-c", `
import json, os, runpy
api = runpy.run_path("tools/watchdog-v3.py")
BS = chr(92); NL = chr(10)
PROJECT = "I:" + BS + "Projects" + BS + "yokai-delivery"
prompt = "[Herdr Bridge V2 wd-abc] Project " + PROJECT + NL + NL + "Reply only with the integer result of 17 + 24. Do not use tools."
def export_data(turn_content):
    return {"info": {"id": "ses_test1", "location": {"directory": PROJECT}, "outcome": "succeeded", "time": {"busy": 1, "idle": 2}},
            "messages": [
                {"type": "user", "text": "earlier work"},
                {"type": "assistant", "content": [{"type": "tool", "name": "read", "state": {"status": "completed"}}, {"type": "text", "text": "99"}]},
                {"type": "idle", "outcome": "succeeded"},
                {"type": "user", "text": prompt},
                {"type": "assistant", "content": turn_content},
                {"type": "idle", "outcome": "succeeded"}]}
sig = api["prompt_signature"](prompt)
assert api["parse_native_export"](export_data([{"type": "text", "text": "41"}]), "ses_test1", sig, "wd-abc", PROJECT) == "41"
try:
    api["parse_native_export"](export_data([{"type": "tool", "name": "read", "state": {"status": "completed"}}]), "ses_test1", sig, "wd-abc", PROJECT)
    raise AssertionError("current-turn tool accepted")
except Exception as exc:
    assert "native-tool-used" in str(exc)
if os.name == "nt":
    exe = api["resolve_opencode_exe"]()
    assert exe and exe.endswith(BS + "opencode.exe") and os.path.isfile(exe), exe
    bridge = api["FileBridge"]("scratch/watchdog-v3-test", {"role": "agent1", "binding_id": "b" * 32, "session": "ses_test1", "pane": "wQ:p2", "model": "M", "reasoning": "high"})
    try:
        bridge.native_for({"target": {"agent_session": {"value": "ses_x;evil"}}, "prompt_signature": sig, "id": "wd-abc"})
        raise AssertionError("bad session id reached subprocess")
    except Exception as exc:
        assert "native-completion-unproven" in str(exc)
`], { encoding: "utf-8" });
  assert.equal(result.status, 0, result.stderr);
});

test("parse_native_export pilot turn: exact shell command only, plus newer-user rejection", () => {
  const result = spawnSync("python", ["-B", "-c", `
import json, runpy
api = runpy.run_path("tools/watchdog-v3.py")
BS = chr(92); NL = chr(10)
PROJECT = "I:" + BS + "Projects" + BS + "yokai-delivery"
CMD = "python -B tools/asset_registry.py --check"
prompt = "[Herdr Bridge V2 wd-p1] Project " + PROJECT + NL + NL + api["pilot_prompt"](CMD)
def data(turn, extra_user=False):
    msgs = [{"type": "user", "text": prompt}, {"type": "assistant", "content": turn}, {"type": "idle", "outcome": "succeeded"}]
    if extra_user:
        msgs += [{"type": "user", "text": "later"}, {"type": "assistant", "content": [{"type": "text", "text": "x"}]}, {"type": "idle", "outcome": "succeeded"}]
    return {"info": {"id": "ses_test1", "location": {"directory": PROJECT}, "outcome": "succeeded", "time": {"busy": 1, "idle": 2}}, "messages": msgs}
def shell(command, exit_code=0, status="completed", lines=None, truncated=False):
    part = {"type": "tool", "name": "shell", "state": {"status": status, "input": {"command": command}, "metadata": {"status": "completed", "exit": exit_code, "truncated": truncated}}}
    if lines is not None:
        part["state"]["content"] = [{"type": "text", "text": NL.join(lines)}]
    return part
SUFFIX = CMD + "; echo EXIT:$LASTEXITCODE"
sig = api["prompt_signature"](prompt)
assert api["parse_native_export"](data([shell(CMD), {"type": "text", "text": "PASS 0"}]), "ses_test1", sig, "wd-p1", PROJECT, expected_command=CMD) == "PASS 0"
assert api["parse_native_export"](data([shell(SUFFIX, lines=["PASS 2008 files", "EXIT:0"]), {"type": "text", "text": "PASS 0"}]), "ses_test1", sig, "wd-p1", PROJECT, expected_command=CMD) == "PASS 0"
for bad in ([shell(CMD + "; echo x"), {"type": "text", "text": "PASS 0"}],
            [shell(SUFFIX, lines=["PASS", "EXIT:1"]), {"type": "text", "text": "PASS 0"}],
            [shell(SUFFIX, exit_code=1, lines=["FAIL", "EXIT:1"]), {"type": "text", "text": "FAIL 1"}],
            [shell(SUFFIX, lines=["PASS"]), {"type": "text", "text": "PASS 0"}],
            [shell(SUFFIX, lines=["EXIT:0", "EXIT:0"]), {"type": "text", "text": "PASS 0"}],
            [shell(SUFFIX, lines=["PASS", "EXIT:0"], truncated=True), {"type": "text", "text": "PASS 0"}],
            [shell(SUFFIX, lines=["PASS", "EXIT:0"]), shell(SUFFIX, lines=["PASS", "EXIT:0"]), {"type": "text", "text": "PASS 0"}],
            [shell(CMD, exit_code=1), {"type": "text", "text": "FAIL 1"}],
            [{"type": "tool", "name": "read", "state": {"status": "completed"}}, {"type": "text", "text": "PASS 0"}],
            [{"type": "text", "text": "PASS 0"}]):
    try:
        api["parse_native_export"](data(bad), "ses_test1", sig, "wd-p1", PROJECT, expected_command=CMD)
        raise AssertionError("bad pilot turn accepted")
    except Exception as exc:
        assert "pilot-tool-evidence-invalid" in str(exc)
try:
    api["parse_native_export"](data([shell(CMD), {"type": "text", "text": "PASS 0"}], extra_user=True), "ses_test1", sig, "wd-p1", PROJECT, expected_command=CMD)
    raise AssertionError("superseded turn accepted")
except Exception as exc:
    assert "native-completion-unproven" in str(exc)
`], { encoding: "utf-8" });
  assert.equal(result.status, 0, result.stderr);
});

test("live transport: fake Bridge + mock Gemini runs NEXT->STOP with stable ids and no resends", () => {
  const result = spawnSync("python", ["-B", "-c", `
import json, os, runpy, shutil, tempfile, time
from pathlib import Path
api = runpy.run_path("tools/watchdog-v3.py")
BS = chr(92); NL = chr(10)
PROJECT = "I:" + BS + "Projects" + BS + "yokai-delivery"
RUN = "a" * 32; BIND = "b" * 32; SESSION = "ses_test1"; PANE = "wQ:p2"
MODEL = "Muse Glimmer 1.5 30B (300K 寫碼主力) Unsloth Local (RTX 4090)"
def iso(ts): return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(ts))
def make_agent():
    return {"agent": "opencode", "pane_id": PANE, "workspace_id": "wQ", "terminal_id": "term1",
            "cwd": PROJECT, "agent_session": {"value": SESSION}, "agent_status": "idle",
            "state_change_seq": 10, "completion_seq": 10}
def wrapped(req):
    policy = "READ ONLY: no writes or delegation. " if req["mode"] == "review" else "Single writer: no delegation or overlapping writes. "
    return "[Herdr Bridge V2 " + req["id"] + "] Project " + PROJECT + NL + policy + "Follow project AGENTS.md. No commits, push, deployment, destructive Git, paid API, credentials or global environment changes. Preserve existing worktree. Report evidence, tests and blockers." + NL + NL + req["prompt"]
class Sim:
    def __init__(self, root, fault=None):
        self.root = Path(root); self.fault = fault; self.jobs = {}; self.ops = []; self.last_export = None
        self.effective_run = "d" * 32 if fault == "run-mismatch" else RUN
        self.session_messages = []
        (self.root / "state" / "receipts").mkdir(parents=True, exist_ok=True)
        self.write_status()
    def write_status(self):
        status = {"version": 2, "run_id": self.effective_run, "running": self.fault != "stopped", "project": PROJECT,
                  "capabilities": {"fixed_slots": True}, "updated": iso(time.time()),
                  "bindings": {"agent1": {"slot_pane": PANE, "mode": "write",
                      "binding_id": "c" * 32 if self.fault == "binding" else BIND,
                      "available": True, "agent": make_agent()}},
                  "jobs": [{"id": k, "state": v} for k, v in self.jobs.items()]}
        (self.root / "status.json").write_text(json.dumps(status), encoding="utf-8")
    def process(self, req):
        self.ops.append(req["op"])
        receipt = {"version": 2, "run_id": RUN, "id": req["id"], "op": req["op"],
                   "sha256": api["director_digest"](req), "created": iso(time.time()), "updated": iso(time.time())}
        if req["op"] == "inspect":
            receipt.update(role="agent1", binding_id=req["binding_id"], target=make_agent(),
                           state="uncertain" if self.fault == "uncertain" else "completed",
                           output=json.dumps({"text": "old Build · Wrong · high" + NL + "  ┃  Build · " + ("Gemini paid" if self.fault == "model" else MODEL) + " · high"}))
            if self.fault == "inspect-stale": receipt["updated"] = iso(time.time() - 121)
        elif req["op"] == "dispatch":
            receipt.update(role="agent1", binding_id=req["binding_id"], mode=req["mode"], target=make_agent(),
                           inspect_id=req["inspect_id"], model_check=req["model_check"],
                           prompt_signature=api["prompt_signature"](wrapped(req)), state="settled", updated=iso(time.time()))
            if self.fault == "dispatch-blocked":
                receipt.update(state="blocked", quota_failure=True)
            if "Run exactly this command" in req["prompt"]:
                command = api["DIRECTOR_PILOT_TASKS"][0][1] if "asset_registry" in req["prompt"] else api["DIRECTOR_PILOT_TASKS"][1][1]
                if self.fault == "pilot-bad-command": command = command + "; echo extra"
                if self.fault == "pilot-suffix": command = command + "; echo EXIT:$LASTEXITCODE"
                shell_part = {"type": "tool", "name": "shell", "state": {"status": "completed", "input": {"command": command}, "metadata": {"status": "completed", "exit": 0, "truncated": False}}}
                if self.fault == "pilot-suffix":
                    shell_part["state"]["content"] = [{"type": "text", "text": "ok" + NL + "EXIT:0"}]
                content = [{"type": "text", "text": "PASS 0"}] if self.fault == "pilot-no-tool" else [
                    shell_part,
                    {"type": "text", "text": "PASS 0"}]
                if self.fault == "pilot-extra-tool":
                    content.append({"type": "tool", "name": "read", "state": {"status": "completed", "input": {}, "metadata": {}}})
            else:
                answer = "41" if "17 + 24" in req["prompt"] else "47"
                if self.fault == "native-wrong-answer": answer = "99"
                content = [{"type": "tool", "name": "read", "state": {"status": "completed"}}] if self.fault == "native-tool" else [{"type": "text", "text": answer}]
            self.session_messages.append({"type": "user", "text": wrapped(req) + (" different" if self.fault == "native-bad-signature" else "")})
            self.session_messages.append({"type": "assistant", "content": content})
            self.session_messages.append({"type": "idle", "outcome": "succeeded"})
            self.jobs[req["id"]] = "settled"
        elif req["op"] == "read":
            receipt["state"] = "read_failed" if self.fault == "read-failed" else "completed"
        elif req["op"] == "release":
            receipt.update(job=req["job"], state="completed"); self.jobs[req["job"]] = "released"
        (self.root / "state" / "receipts" / ("v2-" + req["id"] + ".json")).write_text(json.dumps(receipt), encoding="utf-8")
        (self.root / ("request-v2-" + req["id"] + ".json")).unlink()
        if self.fault == "run-change" and len(self.ops) == 1:
            self.effective_run = "d" * 32
        self.write_status()
    def exporter(self, session):
        return {"info": {"id": SESSION, "location": {"directory": PROJECT}, "outcome": "succeeded", "time": {"busy": 1, "idle": 2}},
                "messages": list(self.session_messages)}
def run_live(fault=None, mode="normal", pilot=False):
    Path("scratch/watchdog-v3-test").mkdir(parents=True, exist_ok=True)
    root = Path(tempfile.mkdtemp(dir="scratch/watchdog-v3-test"))
    try:
        sim = Sim(root, fault)
        pin = {"role": "agent1", "binding_id": BIND, "session": SESSION, "pane": PANE, "model": MODEL, "reasoning": "high"}
        bridge = api["FileBridge"](str(root), pin, poll_interval=0.01, deadline_seconds=30, expected_run_id=RUN,
                                   queue=api["DIRECTOR_PILOT_QUEUE"] if pilot else api["DIRECTOR_LIVE_QUEUE"])
        bridge.exporter = sim.exporter
        if fault == "pending":
            rid = "wd-" + api["director_digest"]([RUN, PROJECT, api["DIRECTOR_LIVE_QUEUE"], "smoke-1", "worker-inspect"])[:32]
            (root / ("request-v2-" + rid + ".json")).write_text(json.dumps({"wrong": True}), encoding="utf-8")
        orig_submit = bridge.submit
        def submit(req):
            orig_submit(req); sim.process(req)
        bridge.submit = submit
        calls = []
        def transport(url, headers, payload, timeout):
            calls.append((url, headers, payload, timeout))
            if mode == "http429": return (429, b"{}")
            task = json.loads(payload["contents"][0]["parts"][0]["text"].split("Event: ", 1)[1])["task_id"]
            decision = "NEXT" if task in ("smoke-1", "pilot-registry") else "STOP"
            if mode == "wait": decision = "WAIT"
            if mode == "stop-first": decision = "STOP"
            if mode == "next-always": decision = "NEXT"
            return (200, json.dumps({"candidates": [{"finishReason": "STOP", "content": {"parts": [{"text": json.dumps({"decision": decision, "task_id": task})}]}}]}).encode())
        os.environ["GEMINI_API_KEY"] = "test-key-not-real"
        decider = api["LiveApiDecider"](str(root / "state.json"), api["GeminiDecider"](transport=transport, timeout=15), RUN, pin=pin,
                                       queue=api["DIRECTOR_PILOT_QUEUE"] if pilot else api["DIRECTOR_LIVE_QUEUE"])
        try:
            return ("ok", api["director_live"](bridge, decider.decide,
                                               tasks=api["DIRECTOR_PILOT_TASKS"] if pilot else api["DIRECTOR_TASKS"],
                                               pilot=pilot), bridge, calls, sim, root, decider)
        except Exception as exc:
            shutil.rmtree(root, ignore_errors=True)
            return ("stop", type(exc).__name__, str(exc), bridge, calls, sim, root, decider)
    except Exception:
        shutil.rmtree(root, ignore_errors=True); raise
out = run_live()
assert out[0] == "ok" and out[1] == "STOP", out[:3]
assert [e["decision"] for e in out[2].events] == ["NEXT", "STOP"]
assert out[4].ops == ["inspect", "dispatch", "read", "release"] * 2, out[4].ops
assert len(out[3]) == 2 and out[3][0][0] == api["GEMINI_URL"] and out[3][0][1]["x-goog-api-key"] == "test-key-not-real"
assert "test-key-not-real" not in out[3][0][0] and "test-key-not-real" not in json.dumps(out[3][0][2])
state = json.loads((out[5] / "state.json").read_text(encoding="utf-8"))
assert state["api"]["smoke-1"]["status"] == "decided" and state["api"]["smoke-2"]["status"] == "decided"
again = []
out[6].decider = api["GeminiDecider"](transport=lambda *a: again.append(a) or (200, b"{}"), timeout=15)
assert out[6].decide({"task_id": "smoke-1", "status": "settled", "gate": "PASS", "attempt": 1, "has_next": True, "verified_stop": False}) == "NEXT"
assert again == [], "decided event must not replay the API"
# Restart after a newer user turn: old dispatch is no longer current
# evidence, so fail closed and submit nothing new.
pin = {"role": "agent1", "binding_id": BIND, "session": SESSION, "pane": PANE, "model": MODEL, "reasoning": "high"}
ops_before = list(out[4].ops)
reuse_calls = []
decider2 = api["LiveApiDecider"](str(out[5] / "state.json"),
    api["GeminiDecider"](transport=lambda *a: reuse_calls.append(a) or (200, b"{}"), timeout=15), RUN, pin=pin)
try:
    api["director_live"](out[2], decider2.decide); raise AssertionError("stale restart accepted")
except Exception as exc:
    assert "native-completion-unproven" in str(exc)
assert out[4].ops == ops_before and reuse_calls == [], "stale restart must not redispatch or recall API"
shutil.rmtree(out[5], ignore_errors=True)
for fault, reason in (("model", "model-mismatch"), ("inspect-stale", "inspect-generation-or-age"),
                      ("native-tool", "native-tool-used"), ("native-bad-signature", "native-completion-unproven"),
                      ("read-failed", "request-not-successful"), ("stopped", "bridge-identity-or-stopped"),
                      ("binding", "worker-binding-mismatch"), ("dispatch-blocked", "request-not-successful"),
                      ("pending", "pending-digest-mismatch"), ("uncertain", "request-not-successful"),
                      ("run-mismatch", "run-mismatch"), ("run-change", "run-mismatch")):
    out = run_live(fault)
    assert out[0] == "stop" and out[2] == reason, (fault, out[:3])
    assert "release" not in out[5].ops, (fault, out[5].ops)
    shutil.rmtree(out[6], ignore_errors=True)
out = run_live("run-mismatch")
assert out[3].submitted == 0, "startup run mismatch must submit nothing"
shutil.rmtree(out[6], ignore_errors=True)
out = run_live("run-change")
assert out[5].ops == ["inspect"], "midrun run change must not dispatch further"
shutil.rmtree(out[6], ignore_errors=True)
out = run_live("native-wrong-answer", "next-always")
assert out[0] == "stop" and out[2] == "next-not-authorized" and "release" not in out[5].ops, out[:3]
shutil.rmtree(out[6], ignore_errors=True)
out = run_live(None, "http429")
assert out[0] == "stop" and out[2] == "gemini-http-429" and len(out[4]) == 1 and "release" not in out[5].ops, out[:3]
shutil.rmtree(out[6], ignore_errors=True)
out = run_live(None, "wait")
assert out[1] == "WAIT" and "release" not in out[4].ops, out[:3]
shutil.rmtree(out[5], ignore_errors=True)
out = run_live(None, "stop-first")
assert out[0] == "stop" and out[2] == "stop-before-last-task", out[:3]
assert out[5].ops == ["inspect", "dispatch", "read"], out[:3]
shutil.rmtree(out[6], ignore_errors=True)
Path("scratch/watchdog-v3-test").mkdir(parents=True, exist_ok=True)
root = Path(tempfile.mkdtemp(dir="scratch/watchdog-v3-test"))
try:
    (root / "state.json").write_text(json.dumps({"version": 1, "run_id": RUN, "project": PROJECT, "queue": api["DIRECTOR_LIVE_QUEUE"], "api": {"smoke-1": {"status": "intent", "event_digest": "x"}}}), encoding="utf-8")
    calls = []
    decider = api["LiveApiDecider"](str(root / "state.json"), api["GeminiDecider"](transport=lambda *a: calls.append(a) or (200, b"{}"), timeout=15), RUN)
    try:
        decider.decide({"task_id": "smoke-1", "gate": "PASS", "has_next": True}); raise AssertionError("uncertain intent replayed")
    except Exception as exc:
        assert "uncertain-api-intent" in str(exc)
    assert calls == []
finally:
    shutil.rmtree(root, ignore_errors=True)
out = run_live(None, "normal", pilot=True)
assert out[0] == "ok" and out[1] == "STOP", out[:3]
assert [(e["task_id"], e["decision"]) for e in out[2].events] == [("pilot-registry", "NEXT"), ("pilot-size-guard", "STOP")]
assert out[4].ops == ["inspect", "dispatch", "read", "release"] * 2, out[4].ops
assert len(out[3]) == 2 and "asset_registry" not in json.dumps(out[3][0][2]) and "tools/" not in json.dumps(out[3][0][2])
pilot_state = json.loads((out[5] / "state.json").read_text(encoding="utf-8"))
assert pilot_state["queue"] == api["DIRECTOR_PILOT_QUEUE"]
shutil.rmtree(out[5], ignore_errors=True)
out = run_live("pilot-suffix", "normal", pilot=True)
assert out[0] == "ok" and out[1] == "STOP", out[:3]
assert [e["task_id"] for e in out[2].events] == ["pilot-registry", "pilot-size-guard"]
shutil.rmtree(out[5], ignore_errors=True)
for fault in ("pilot-bad-command", "pilot-no-tool", "pilot-extra-tool"):
    out = run_live(fault, "normal", pilot=True)
    assert out[0] == "stop" and out[2] == "pilot-tool-evidence-invalid", (fault, out[:3])
    assert "release" not in out[5].ops, (fault, out[5].ops)
    shutil.rmtree(out[6], ignore_errors=True)
assert api["verify_pilot_locally"]("python -B tools/asset_registry.py --check") == 0
assert api["verify_pilot_locally"]("python -B tools/project-size-guard.py") == 0
try:
    api["verify_pilot_locally"]("python -B ../outside.py"); raise AssertionError("traversal accepted")
except Exception as exc:
    assert "pilot-local-verification-failed" in str(exc)
`], { encoding: "utf-8" });
  assert.equal(result.status, 0, result.stderr);
});

test("pilot CLI requires --live and pilot queue is versioned v2", () => {
  const r = spawnSync("python", ["-B", "tools/watchdog-v3.py", "director", "--pilot"],
    { encoding: "utf-8" });
  assert.deepEqual([r.status, JSON.parse(r.stdout).reason], [2, "pilot-requires-live"]);
  const q = spawnSync("python", ["-B", "-c",
    "import runpy; print(runpy.run_path('tools/watchdog-v3.py')['DIRECTOR_PILOT_QUEUE'])"],
    { encoding: "utf-8" });
  assert.equal(q.stdout.trim(), "two-read-only-pilot-v2");
});

test("writer-pilot CLI: explicit opt-in, valid roles and the shared director lock", (t) => {
  const call = (...args) => {
    const r = spawnSync("python", ["-B", "tools/watchdog-v3.py", "director", ...args],
      { encoding: "utf-8" });
    return { status: r.status, ...JSON.parse(r.stdout) };
  };
  const noLive = call("--writer-pilot");
  assert.deepEqual([noLive.status, noLive.reason], [2, "writer-pilot-requires-live"]);
  const conflict = call("--live", "--pilot", "--writer-pilot",
    "--operator-confirmed", "--quota-confirmed");
  assert.deepEqual([conflict.status, conflict.reason], [2, "writer-pilot-conflicts-pilot"]);
  const badRole = call("--live", "--operator-confirmed", "--quota-confirmed",
    "--worker-role", "agent3");
  assert.deepEqual([badRole.status, badRole.reason], [2, "worker-role-invalid"]);
  const root = path.join(process.cwd(), "scratch", "watchdog-v3-test");
  fs.mkdirSync(root, { recursive: true });
  const dir = fs.mkdtempSync(path.join(root, "writer-cli-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const env = { ...process.env };
  delete env.GEMINI_API_KEY;
  const pins = ["--live", "--operator-confirmed", "--quota-confirmed",
    "--bridge-dir", dir, "--run-id", "a".repeat(32),
    "--worker-pane", "wQ:p3", "--worker-session", "ses_test2",
    "--worker-binding", "b".repeat(32),
    "--worker-model", "Writer Model X", "--worker-reasoning", "high",
    "--state-dir", dir];
  // agent2 is an explicit valid slot: it reaches the key gate, never guessed.
  let r = spawnSync("python", ["-B", "tools/watchdog-v3.py", "director",
    ...pins, "--writer-pilot", "--worker-role", "agent2"], { encoding: "utf-8", env });
  assert.deepEqual([r.status, JSON.parse(r.stdout).reason], [2, "missing-api-key"]);
  // Default role stays agent1-compatible and also reaches the key gate.
  r = spawnSync("python", ["-B", "tools/watchdog-v3.py", "director", ...pins],
    { encoding: "utf-8", env });
  assert.deepEqual([r.status, JSON.parse(r.stdout).reason], [2, "missing-api-key"]);
  // Writer pilot shares the same director.lock as the other live modes.
  env.GEMINI_API_KEY = "test-key-not-real";
  fs.writeFileSync(path.join(dir, "director.lock"), "9999");
  r = spawnSync("python", ["-B", "tools/watchdog-v3.py", "director",
    ...pins, "--writer-pilot", "--worker-role", "agent2"], { encoding: "utf-8", env });
  assert.deepEqual([r.status, JSON.parse(r.stdout).reason], [2, "director-lock-exists"]);
  assert.equal(fs.readFileSync(path.join(dir, "director.lock"), "utf-8"), "9999");
});

test("writer snapshot: HEAD/status/dirty hashes gate the single allowed insertion", () => {
  const result = spawnSync("python", ["-B", "-c", `
import hashlib, runpy, shutil, tempfile
from pathlib import Path
api = runpy.run_path("tools/watchdog-v3.py")
Stop = api["DirectorStop"]
NL = chr(10); CR = chr(13)
ANCHOR = api["WRITER_PILOT_ANCHOR"]; CLAUSE = api["WRITER_PILOT_CLAUSE"]
assert api["DIRECTOR_WRITER_QUEUE"] == "writer-pilot-agentsmd-v3"
assert [t[0] for t in api["DIRECTOR_WRITER_TASKS"]] == ["writer-agentsmd", "writer-confirm"]
for phrase in ("事件驅動續派", "失聯／逾時／額度異常", "三輪止損", "免費 API", "禁止 commit/push/deploy"):
    assert phrase in CLAUSE, phrase
class FakeGit:
    def __init__(self, head="a" * 40, status="", code=0):
        self.head = head; self.status = status; self.code = code
    def __call__(self, argv, cwd):
        if self.code: return (1, "")
        if argv == ["rev-parse", "HEAD"]: return (0, self.head + NL)
        if argv[0] == "status": return (0, self.status)
        if argv[0] == "diff": return (0, " 2 files changed" + NL)
        raise AssertionError(argv)
def expect(fn, reason):
    try:
        fn()
    except Stop as exc:
        assert reason in str(exc), (reason, str(exc)); return
    raise AssertionError("accepted: " + reason)
Path("scratch/watchdog-v3-test").mkdir(parents=True, exist_ok=True)
root = Path(tempfile.mkdtemp(dir="scratch/watchdog-v3-test"))
STATUS = NL.join([" M AGENTS.md", " M other.txt", " D del.txt", "?? new.txt", ""])
def make(text=None):
    body = text if text is not None else NL.join(["top", "", ANCHOR, "body", ""])
    (root / "AGENTS.md").write_bytes(body.encode("utf-8"))
    (root / "other.txt").write_bytes(b"dirty" + NL.encode())
    (root / "new.txt").write_bytes(b"untracked" + NL.encode())
try:
    make()
    fake = FakeGit(status=STATUS)
    snap = api["capture_writer_snapshot"](str(root), runner=fake)
    assert snap["head"] == "a" * 40 and snap["dirty"]["del.txt"] is None
    assert snap["dirty"]["other.txt"] == hashlib.sha256(b"dirty" + NL.encode()).hexdigest()
    before = (root / "AGENTS.md").read_bytes().decode("utf-8")
    expected = api["_expected_writer_text"](before)
    assert expected is not None and expected.count(CLAUSE) == 1 and expected.count(ANCHOR) == 1
    assert expected.replace(CLAUSE + NL, "", 1) == before
    assert snap["allowed_sha256_expected"] == hashlib.sha256(expected.encode("utf-8")).hexdigest()
    (root / "AGENTS.md").write_bytes(expected.encode("utf-8"))
    assert api["verify_writer_after"](snap, str(root), runner=fake) is True
    make(); (root / "other.txt").write_bytes(b"changed" + NL.encode())
    expect(lambda: api["verify_writer_after"](snap, str(root), runner=fake), "writer-scope-violation")
    make(); (root / "AGENTS.md").write_bytes((expected + "extra" + NL).encode("utf-8"))
    expect(lambda: api["verify_writer_after"](snap, str(root), runner=fake), "writer-content-gate-failed")
    make(); (root / "extra.txt").write_bytes(b"new" + NL.encode())
    fake_new = FakeGit(status=STATUS + "?? extra.txt" + NL)
    expect(lambda: api["verify_writer_after"](snap, str(root), runner=fake_new), "writer-scope-violation")
    make(); (root / "AGENTS.md").write_bytes(expected.encode("utf-8"))
    expect(lambda: api["verify_writer_after"](snap, str(root), runner=FakeGit(head="b" * 40, status=STATUS)), "writer-scope-violation")
    make(NL.join(["top", ANCHOR, "mid", ANCHOR, ""]))
    expect(lambda: api["capture_writer_snapshot"](str(root), runner=fake), "writer-scope-indeterminate")
    make(expected)
    expect(lambda: api["capture_writer_snapshot"](str(root), runner=fake), "writer-scope-indeterminate")
    make()
    expect(lambda: api["capture_writer_snapshot"](str(root), runner=FakeGit(code=1)), "writer-git-unavailable")
    expect(lambda: api["capture_writer_snapshot"](str(root), runner=FakeGit(status="?? ../evil.txt" + NL)), "writer-scope-indeterminate")
    expect(lambda: api["capture_writer_snapshot"](str(root), runner=FakeGit(status="R  a.txt -> b.txt" + NL)), "writer-scope-indeterminate")
    crlf = "a" + CR + NL + ANCHOR + CR + NL + "body" + CR + NL
    exp_crlf = api["_expected_writer_text"](crlf)
    assert exp_crlf is not None and (CLAUSE + CR + NL + ANCHOR) in exp_crlf
finally:
    shutil.rmtree(root, ignore_errors=True)
BS = chr(92); PROJECT = "I:" + BS + "Projects" + BS + "yokai-delivery"
prompt = "[Herdr Bridge V2 wd-w1] Project " + PROJECT + NL + NL + api["writer_pilot_prompt"]()
def data(turn):
    msgs = [{"type": "user", "text": prompt}, {"type": "assistant", "content": turn}, {"type": "idle", "outcome": "succeeded"}]
    return {"info": {"id": "ses_test1", "location": {"directory": PROJECT}, "outcome": "succeeded", "time": {"busy": 1, "idle": 2}}, "messages": msgs}
def tool(name, inp=None, status="completed"):
    return {"type": "tool", "name": name, "state": {"status": status, "input": inp or {}, "metadata": {}}}
sig = api["prompt_signature"](prompt)
good = [tool("read", {"path": "AGENTS.md"}), tool("edit", {"path": "AGENTS.md", "oldString": "x", "newString": "y"}), {"type": "text", "text": "DONE"}]
assert api["parse_native_export"](data(good), "ses_test1", sig, "wd-w1", PROJECT, writer_pilot=True) == "DONE"
# Real Windows edit-tool spelling: absolute path into the approved project.
for abs_path in (PROJECT + BS + "AGENTS.md", PROJECT.replace(BS, "/") + "/AGENTS.md"):
    assert api["parse_native_export"](data([tool("edit", {"path": abs_path}), {"type": "text", "text": "DONE"}]), "ses_test1", sig, "wd-w1", PROJECT, writer_pilot=True) == "DONE"
for bad in ([tool("read", {"path": "AGENTS.md"}), {"type": "text", "text": "DONE"}],
            [tool("edit", {"path": "other.txt"}), {"type": "text", "text": "DONE"}],
            [tool("edit", {"path": "C:" + BS + "Windows" + BS + "AGENTS.md"}), {"type": "text", "text": "DONE"}],
            [tool("edit", {"path": PROJECT + BS + ".." + BS + "AGENTS.md"}), {"type": "text", "text": "DONE"}],
            [tool("edit", {"path": PROJECT + BS + "sub" + BS + ".." + BS + "AGENTS.md"}), {"type": "text", "text": "DONE"}],
            [tool("edit", {"path": ".." + BS + "AGENTS.md"}), {"type": "text", "text": "DONE"}],
            [tool("edit", {"path": "I:AGENTS.md"}), {"type": "text", "text": "DONE"}],
            [tool("edit", {"path": "AGENTS.md"}, status="running"), {"type": "text", "text": "DONE"}],
            [tool("question", {}), tool("edit", {"path": "AGENTS.md"}), {"type": "text", "text": "DONE"}]):
    expect(lambda bad=bad: api["parse_native_export"](data(bad), "ses_test1", sig, "wd-w1", PROJECT, writer_pilot=True), "writer-tool-evidence-invalid")
expect(lambda: api["parse_native_export"](data([tool("task", {}), tool("edit", {"path": "AGENTS.md"}), {"type": "text", "text": "DONE"}]), "ses_test1", sig, "wd-w1", PROJECT, writer_pilot=True), "native-completion-unproven")
`], { encoding: "utf-8" });
  assert.equal(result.status, 0, result.stderr);
});

test("writer pilot live flow (fake Bridge): role pin, scope gate, NEXT->STOP, restart no-replay", () => {
  const result = spawnSync("python", ["-B", "-c", `
import json, os, runpy, shutil, tempfile, time
from pathlib import Path
api = runpy.run_path("tools/watchdog-v3.py")
Stop = api["DirectorStop"]
BS = chr(92); NL = chr(10)
PROJECT = "I:" + BS + "Projects" + BS + "yokai-delivery"
RUN = "a" * 32; BIND = "b" * 32; SESSION = "ses_test1"; PANE = "wQ:p2"; MODEL = "Writer Model X"
ANCHOR = api["WRITER_PILOT_ANCHOR"]; CLAUSE = api["WRITER_PILOT_CLAUSE"]
def iso(ts): return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(ts))
def make_agent():
    return {"agent": "opencode", "pane_id": PANE, "workspace_id": "wQ", "terminal_id": "term1",
            "cwd": PROJECT, "agent_session": {"value": SESSION}, "agent_status": "idle",
            "state_change_seq": 10, "completion_seq": 10}
class FakeGit:
    def __init__(self, head="a" * 40, status=""):
        self.head = head; self.status = status
    def __call__(self, argv, cwd):
        if argv == ["rev-parse", "HEAD"]: return (0, self.head + NL)
        if argv[0] == "status": return (0, self.status)
        if argv[0] == "diff": return (0, " 2 files changed" + NL)
        raise AssertionError(argv)
def toolpart(name, inp=None, exit_code=0):
    return {"type": "tool", "name": name, "state": {"status": "completed", "input": inp or {}, "metadata": {"status": "completed", "exit": exit_code, "truncated": False}}}
class Sim:
    def __init__(self, broot, proj, fault=None, role="agent2"):
        self.broot = Path(broot); self.proj = Path(proj); self.fault = fault; self.role = role
        self.jobs = {}; self.ops = []; self.modes = []; self.messages = []
        (self.broot / "state" / "receipts").mkdir(parents=True, exist_ok=True)
        self.write_status()
    def write_status(self):
        entry = {"slot_pane": PANE, "mode": "write", "binding_id": BIND, "available": True, "agent": make_agent()}
        bindings = {"agent1": entry} if self.fault == "wrong-role" else {self.role: entry}
        status = {"version": 2, "run_id": RUN, "running": True, "project": PROJECT,
                  "capabilities": {"fixed_slots": True}, "updated": iso(time.time()),
                  "bindings": bindings, "jobs": [{"id": k, "state": v} for k, v in self.jobs.items()]}
        (self.broot / "status.json").write_text(json.dumps(status), encoding="utf-8")
    def wrapped(self, req):
        policy = "READ ONLY: no writes or delegation. " if req["mode"] == "review" else "Single writer: no delegation or overlapping writes. "
        return "[Herdr Bridge V2 " + req["id"] + "] Project " + PROJECT + NL + policy + "Follow project AGENTS.md. No commits, push, deployment, destructive Git, paid API, credentials or global environment changes. Preserve existing worktree. Report evidence, tests and blockers." + NL + NL + req["prompt"]
    def act(self, req):
        if "Edit exactly one file" in req["prompt"]:
            agents = self.proj / "AGENTS.md"
            text = agents.read_bytes().decode("utf-8")
            expected = api["_expected_writer_text"](text)
            if self.fault == "dirty-changed":
                (self.proj / "other.txt").write_bytes(b"changed by worker" + NL.encode())
            elif self.fault == "wrong-content":
                agents.write_bytes((expected + "extra line" + NL).encode("utf-8"))
            elif self.fault == "no-edit":
                pass
            else:
                agents.write_bytes(expected.encode("utf-8"))
            edit_path = "other.txt" if self.fault == "edit-other-path" else "AGENTS.md"
            return [toolpart("read", {"path": "AGENTS.md"}), toolpart("edit", {"path": edit_path, "oldString": "x", "newString": "y"}), {"type": "text", "text": "DONE"}]
        command = api["DIRECTOR_PILOT_TASKS"][0][1]
        return [toolpart("shell", {"command": command}), {"type": "text", "text": "PASS 0"}]
    def process(self, req):
        self.ops.append(req["op"])
        if req["op"] == "dispatch": self.modes.append(req["mode"])
        receipt = {"version": 2, "run_id": RUN, "id": req["id"], "op": req["op"],
                   "sha256": api["director_digest"](req), "created": iso(time.time()), "updated": iso(time.time())}
        if req["op"] == "inspect":
            footer = "Gemini paid" if self.fault == "model" else MODEL
            receipt.update(role=req["role"], binding_id=req["binding_id"], target=make_agent(),
                           state="uncertain" if self.fault == "uncertain-inspect" else "completed",
                           output=json.dumps({"text": "old" + NL + "  ┃  Build · " + footer + " · high" + NL}))
        elif req["op"] == "dispatch":
            receipt.update(role=req["role"], binding_id=req["binding_id"], mode=req["mode"], target=make_agent(),
                           inspect_id=req["inspect_id"], model_check=req["model_check"],
                           prompt_signature=api["prompt_signature"](self.wrapped(req)), state="settled", updated=iso(time.time()))
            self.messages.append({"type": "user", "text": self.wrapped(req)})
            self.messages.append({"type": "assistant", "content": self.act(req)})
            self.messages.append({"type": "idle", "outcome": "succeeded"})
            self.jobs[req["id"]] = "settled"
        elif req["op"] == "read":
            receipt["state"] = "completed"
        elif req["op"] == "release":
            receipt.update(job=req["job"], state="completed"); self.jobs[req["job"]] = "released"
        (self.broot / "state" / "receipts" / ("v2-" + req["id"] + ".json")).write_text(json.dumps(receipt), encoding="utf-8")
        (self.broot / ("request-v2-" + req["id"] + ".json")).unlink()
        self.write_status()
    def exporter(self, session):
        return {"info": {"id": SESSION, "location": {"directory": PROJECT}, "outcome": "succeeded", "time": {"busy": 1, "idle": 2}}, "messages": list(self.messages)}
def run_writer(fault=None, role="agent2", early_stop=False):
    Path("scratch/watchdog-v3-test").mkdir(parents=True, exist_ok=True)
    broot = Path(tempfile.mkdtemp(dir="scratch/watchdog-v3-test"))
    proj = Path(tempfile.mkdtemp(dir="scratch/watchdog-v3-test"))
    try:
        (proj / "AGENTS.md").write_bytes(NL.join(["top", "", ANCHOR, "body", ""]).encode("utf-8"))
        (proj / "other.txt").write_bytes(b"user dirty" + NL.encode())
        sim = Sim(str(broot), str(proj), fault, role)
        pin = {"role": role, "binding_id": BIND, "session": SESSION, "pane": PANE, "model": MODEL, "reasoning": "high"}
        bridge = api["FileBridge"](str(broot), pin, poll_interval=0.01, deadline_seconds=30, expected_run_id=RUN, queue=api["DIRECTOR_WRITER_QUEUE"])
        bridge.exporter = sim.exporter
        orig_submit = bridge.submit
        def submit(req):
            orig_submit(req); sim.process(req)
        bridge.submit = submit
        calls = []
        def transport(url, headers, payload, timeout):
            calls.append((url, headers, payload, timeout))
            task = json.loads(payload["contents"][0]["parts"][0]["text"].split("Event: ", 1)[1])["task_id"]
            decision = "STOP" if early_stop else ("NEXT" if task == "writer-agentsmd" else "STOP")
            return (200, json.dumps({"candidates": [{"finishReason": "STOP", "content": {"parts": [{"text": json.dumps({"decision": decision, "task_id": task})}]}}]}).encode())
        os.environ["GEMINI_API_KEY"] = "test-key-not-real"
        decider = api["LiveApiDecider"](str(broot / "state.json"), api["GeminiDecider"](transport=transport, timeout=15), RUN, pin=pin, queue=api["DIRECTOR_WRITER_QUEUE"])
        fake = FakeGit(status=NL.join([" M AGENTS.md", " M other.txt", ""]))
        try:
            result = api["director_writer_live"](bridge, decider.decide, state_store=decider, project=str(proj),
                                                 capture=lambda p: api["capture_writer_snapshot"](p, runner=fake),
                                                 verify=lambda snap, p: api["verify_writer_after"](snap, p, runner=fake))
            return ("ok", result, bridge, sim, broot, proj, decider, calls, pin, fake)
        except Exception as exc:
            return ("stop", str(exc), bridge, sim, broot, proj, decider, calls, pin, fake)
    except Exception:
        shutil.rmtree(broot, ignore_errors=True); shutil.rmtree(proj, ignore_errors=True); raise
def cleanup(out):
    shutil.rmtree(out[4], ignore_errors=True); shutil.rmtree(out[5], ignore_errors=True)
out = run_writer()
assert out[0] == "ok" and out[1] == "STOP", out[:2]
bridge, sim, broot, proj, pin, fake = out[2], out[3], out[4], out[5], out[8], out[9]
assert [(e["task_id"], e["decision"]) for e in bridge.events] == [("writer-agentsmd", "NEXT"), ("writer-confirm", "STOP")]
assert sim.ops == ["inspect", "dispatch", "read", "release"] * 2, sim.ops
assert sim.modes == ["write", "review"], sim.modes
written = (proj / "AGENTS.md").read_bytes().decode("utf-8")
assert written.count(CLAUSE) == 1 and written.count(ANCHOR) == 1
assert (proj / "other.txt").read_bytes() == b"user dirty" + NL.encode()
state = json.loads((broot / "state.json").read_text(encoding="utf-8"))
assert state["queue"] == api["DIRECTOR_WRITER_QUEUE"] and state["pin"]["role"] == "agent2"
assert state["writer"]["snapshot"]["head"] == "a" * 40
for call in out[7]:
    sent = json.dumps(call[2])
    assert CLAUSE not in sent and "AGENTS.md" not in sent and PROJECT not in sent and "other.txt" not in sent
ops_before = list(sim.ops)
bridge2 = api["FileBridge"](str(broot), pin, poll_interval=0.01, deadline_seconds=30, expected_run_id=RUN, queue=api["DIRECTOR_WRITER_QUEUE"])
bridge2.exporter = sim.exporter
orig2 = bridge2.submit
def submit2(req):
    orig2(req); sim.process(req)
bridge2.submit = submit2
replay_calls = []
decider2 = api["LiveApiDecider"](str(broot / "state.json"), api["GeminiDecider"](transport=lambda *a: replay_calls.append(a) or (200, b"{}"), timeout=15), RUN, pin=pin, queue=api["DIRECTOR_WRITER_QUEUE"])
try:
    api["director_writer_live"](bridge2, decider2.decide, state_store=decider2, project=str(proj),
                                capture=lambda p: api["capture_writer_snapshot"](p, runner=fake),
                                verify=lambda snap, p: api["verify_writer_after"](snap, p, runner=fake))
    raise AssertionError("stale restart accepted")
except Stop:
    pass
assert sim.ops == ops_before and bridge2.submitted == 0 and replay_calls == [], "restart must not redispatch or recall the API"
try:
    api["LiveApiDecider"](str(broot / "state.json"), api["GeminiDecider"](transport=lambda *a: (200, b"{}"), timeout=15), RUN, pin=dict(pin, role="agent1"), queue=api["DIRECTOR_WRITER_QUEUE"])
    raise AssertionError("role-changed restart accepted")
except Stop as exc:
    assert "live-state-pin-mismatch" in str(exc)
cleanup(out)
for fault, reason, ops in (("dirty-changed", "writer-scope-violation", ["inspect", "dispatch", "read"]),
                           ("wrong-content", "writer-content-gate-failed", ["inspect", "dispatch", "read"]),
                           ("edit-other-path", "writer-tool-evidence-invalid", ["inspect", "dispatch", "read"]),
                           ("model", "model-mismatch", ["inspect"]),
                           ("uncertain-inspect", "request-not-successful", ["inspect"])):
    out = run_writer(fault)
    assert out[0] == "stop" and out[1] == reason, (fault, out[:2])
    assert out[3].ops == ops and out[7] == [], (fault, out[3].ops, out[7])
    cleanup(out)
out = run_writer("wrong-role")
assert out[0] == "stop" and out[1] == "worker-binding-mismatch" and out[2].submitted == 0 and out[3].ops == [], out[:2]
cleanup(out)
out = run_writer(early_stop=True)
assert out[0] == "stop" and out[1] == "stop-before-last-task", out[:2]
assert out[3].ops == ["inspect", "dispatch", "read"] and len(out[7]) == 1, out[3].ops
assert CLAUSE in (out[5] / "AGENTS.md").read_bytes().decode("utf-8")
cleanup(out)
`], { encoding: "utf-8" });
  assert.equal(result.status, 0, result.stderr);
});
