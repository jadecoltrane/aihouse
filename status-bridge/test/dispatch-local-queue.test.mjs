import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile, readdir, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalDispatchQueue } from "../src/dispatch-local-queue.mjs";

const idleBridge = {
  snapshot: () => ({}),
  handleEvent: (ev) => (ev.type === "lease.start" ? { ok: true, lease_id: "L1" } : { ok: true }),
};
const echoEnv = (extra = {}) => ({
  ...extra,
  ROUND_TABLE_CLI_GROK: JSON.stringify([process.execPath, "-e", "process.stdin.on('data',c=>process.stdout.write('done:'+c.toString().slice(-4)))"]),
});

test("local queue runs a queued task and writes a done result", async () => {
  const dir = await mkdtemp(join(tmpdir(), "dq-"));
  await mkdir(join(dir, "dispatch-queue"), { recursive: true });
  await writeFile(join(dir, "dispatch-queue", "T-1.json"), JSON.stringify({ id: "T-1", memberId: "grok", task: "say hi" }));
  const q = createLocalDispatchQueue({ bridge: idleBridge, env: echoEnv(), log: console, stateDir: dir });
  await q.tick();
  await new Promise((r) => setTimeout(r, 800));
  const result = JSON.parse(await readFile(join(dir, "dispatch-results", "T-1.json"), "utf8"));
  assert.equal(result.state, "done");
  assert.match(result.result, /^done:/);
  assert.deepEqual(await readdir(join(dir, "dispatch-queue")), []);
  await q.stop();
});

test("local queue leaves the task queued while the member is busy", async () => {
  const dir = await mkdtemp(join(tmpdir(), "dq-"));
  await mkdir(join(dir, "dispatch-queue"), { recursive: true });
  await writeFile(join(dir, "dispatch-queue", "T-2.json"), JSON.stringify({ id: "T-2", memberId: "grok", task: "later" }));
  const busyBridge = { snapshot: () => ({ grok: { status: "working" } }), handleEvent: idleBridge.handleEvent };
  const q = createLocalDispatchQueue({ bridge: busyBridge, env: echoEnv(), log: console, stateDir: dir });
  await q.tick();
  assert.deepEqual(await readdir(join(dir, "dispatch-queue")), ["T-2.json"]);
  await q.stop();
});

test("local queue writes failed for an unconfigured member", async () => {
  const dir = await mkdtemp(join(tmpdir(), "dq-"));
  await mkdir(join(dir, "dispatch-queue"), { recursive: true });
  await writeFile(join(dir, "dispatch-queue", "T-3.json"), JSON.stringify({ id: "T-3", memberId: "gemini", task: "x" }));
  const q = createLocalDispatchQueue({ bridge: idleBridge, env: echoEnv(), log: console, stateDir: dir });
  await q.tick();
  await new Promise((r) => setTimeout(r, 300));
  const result = JSON.parse(await readFile(join(dir, "dispatch-results", "T-3.json"), "utf8"));
  assert.equal(result.state, "failed");
  await q.stop();
});

