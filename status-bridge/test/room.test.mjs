import test from "node:test";
import assert from "node:assert/strict";
import { isRoomTool, isRoomCommand } from "../src/room-ignore.js";
import { scanTranscriptTailForToolActivity } from "../src/toolActivity.js";
import {
  createRoomService,
  tokenUpperBound,
  HOUSE_DAILY_LIMIT,
  RESIDENT_COOLDOWN_MS,
} from "../../server/src/room.mjs";
import { extractJournalLine, buildJournalPayload } from "../scripts/journal-note.mjs";

function createFakeGitHubJournal() {
  let head = "s0", tree = "t0", n = 0;
  const initialFiles = {
    "room/house_context.json": {
      rules: ["留一两句自然人话"],
      residents: [
        { id: "chii", name: "小叽", card: "站长" },
        { id: "gemini", name: "Gemini", card: "策划" },
        { id: "gpt-chat", name: "GPT Chat", card: "日常" },
      ],
      mood: "晴朗暖和",
      memories: ["粉色别墅落成"],
    },
    "room/room.json": { messages: [] },
    "room/cursors.json": {
      daily: { day: "2026-12-16", count: 0 },
      readers: {
        chii: { lastRead: 0, lastPost: null, contextTokens: null, readTokens: null },
        gemini: { lastRead: 0, lastPost: null, contextTokens: null, readTokens: null },
        "gpt-chat": { lastRead: 0, lastPost: null, contextTokens: null, readTokens: null },
        "gpt-astra": { lastRead: 0, lastPost: null, contextTokens: null, readTokens: null },
        grok: { lastRead: 0, lastPost: null, contextTokens: null, readTokens: null },
      },
    },
  };
  const trees = new Map([[tree, initialFiles]]);
  const commits = new Map([[head, tree]]);
  let commitCount = 0;
  const writtenPaths = [];

  async function fetcher(url, opts = {}) {
    const path = url.split("/repos/jadecoltrane/aihouse")[1];
    const body = opts.body ? JSON.parse(opts.body) : null;
    let status = 200, data;
    if (path === "/git/ref/heads/room-journal") {
      data = { object: { sha: head } };
    } else if (path.startsWith("/git/commits/")) {
      data = { tree: { sha: commits.get(path.slice(13)) } };
    } else if (path.startsWith("/git/trees/") && path.endsWith("?recursive=1")) {
      const tsha = path.slice(11, -12);
      data = { truncated: false, tree: Object.keys(trees.get(tsha)).map((p) => ({ path: p })) };
    } else if (path.startsWith("/contents/")) {
      const [file, sha] = path.slice(10).split("?ref=");
      const v = trees.get(commits.get(sha))[file];
      if (v === undefined) { status = 404; data = {}; }
      else data = { encoding: "base64", content: Buffer.from(JSON.stringify(v), "utf8").toString("base64") };
    } else if (path === "/git/trees") {
      const next = structuredClone(trees.get(body.base_tree));
      for (const e of body.tree) { writtenPaths.push(e.path); next[e.path] = JSON.parse(e.content); }
      const sha = "t" + (++n);
      trees.set(sha, next);
      data = { sha };
    } else if (path === "/git/commits") {
      const sha = "s" + (++n);
      commits.set(sha, body.tree);
      commitCount++;
      data = { sha };
    } else if (path === "/git/refs/heads/room-journal") {
      assert.equal(body.force, false);
      head = body.sha;
      tree = commits.get(head);
      data = { object: { sha: head } };
    } else {
      throw Error("unexpected path: " + path);
    }
    return { ok: status === 200, status, headers: new Headers(), json: async () => data };
  }

  return { fetcher, getCommitCount: () => commitCount, writtenPaths };
}

test("room names and command exemptions are narrowly scoped", () => {
  assert.equal(isRoomTool("mcp__room__room_read"), true);
  assert.equal(isRoomTool("room_pass"), true);
  assert.equal(isRoomTool("other_room_post"), false);
  assert.equal(isRoomCommand("node /repo/status-bridge/src/room-mcp.mjs"), true);
  assert.equal(isRoomCommand("node /repo/status-bridge/src/room-mcp.mjs && other"), false);
});

test("room call and correlated result do not renew transcript activity", () => {
  const row = (type, extra, time) => JSON.stringify({ created_at: time, item: { type, ...extra } });
  const lines = [
    row("function_call", { name: "exec", call_id: "a" }, 1000),
    row("function_call", { name: "mcp__room__room_read", call_id: "b" }, 2000),
    row("function_call_output", { call_id: "b" }, 3000),
  ];
  assert.equal(scanTranscriptTailForToolActivity(lines.join("\n")), 1000000);
  assert.equal(scanTranscriptTailForToolActivity(lines.slice(1).join("\n")), null);
});

test("guard rejects overlong notes and unknown author before network", async () => {
  const room = createRoomService({ fetcher: () => { throw Error("network must not be called"); } });
  await assert.rejects(room.room_post({ author: "gpt-chat", summary: "a".repeat(19), body: "ok" }), /summary/);
  await assert.rejects(room.room_post({ author: "gpt-chat", summary: "ok", body: "字".repeat(221) }), /body/);
  await assert.rejects(room.room_post({ author: "claude", summary: "ok", body: "ok" }), /resident/);
  assert.equal(tokenUpperBound("字"), 3);
});

test("relaxed journal: no 30-min visit lock, direct post/read anytime, 60/day and 1-min cooldown", async () => {
  let clock = Date.parse("2026-12-16T02:00:00Z");
  const fake = createFakeGitHubJournal();
  const room = createRoomService({ token: "fake", fetcher: fake.fetcher, now: () => clock });

  // 1. Public room service only exposes journal operations (no workbench decisions or web-chat UUID drain)
  assert.equal("appendWorkbenchDecision" in room, false);
  assert.equal("readWorkbenchDecisions" in room, false);
  assert.equal("drainWebChat" in room, false);

  // 2. room_context can be called repeatedly without 30-min lock or Git commits
  const ctx1 = await room.room_context({ author: "gemini" });
  const ctx2 = await room.room_context({ author: "gemini" });
  assert.equal(ctx1.context.mood, "晴朗暖和");
  assert.equal(ctx2.context.mood, "晴朗暖和");
  assert.equal(fake.getCommitCount(), 0, "reading context does not commit or lock");

  // 3. room_read works directly without calling room_context first, and repeats without 30-min 409
  const rEmpty = await room.room_read({ author: "chii" });
  assert.deepEqual(rEmpty.messages, []);
  const rEmpty2 = await room.room_read({ author: "chii" });
  assert.deepEqual(rEmpty2.messages, []);
  assert.equal(fake.getCommitCount(), 0, "empty read does not write Git");

  // 4. Direct room_post without opening a visit; summary is optional (auto-derived)
  const p1 = await room.room_post({ author: "gemini", body: "刚把工作台和手账规则瘦身完，轻松多了。" });
  assert.equal(p1.message.author, "gemini");
  assert.ok(p1.message.summary.length > 0 && Array.from(p1.message.summary).length <= 18);

  // 5. Anti-spam 1-minute cooldown blocks immediate double-submit, then allows after 61 seconds (no 3-hour lock!)
  assert.equal(RESIDENT_COOLDOWN_MS, 60_000);
  await assert.rejects(
    room.room_post({ author: "gemini", body: "连点重复提交" }),
    /1 minute/,
  );
  clock += 61_000;
  const p2 = await room.room_post({ author: "gemini", body: "过了 1 分钟顺手再补一句感受，不用苦等 3 小时。" });
  assert.equal(p2.message.seq, 2);

  // 6. room_read can immediately pick up both notes, then read again after a new note without 30-min lock
  const read1 = await room.room_read({ author: "chii" });
  assert.equal(read1.messages.length, 2);
  clock += 61_000;
  await room.room_post({ author: "grok", body: "我也顺手记一笔。" });
  const read2 = await room.room_read({ author: "chii" });
  assert.equal(read2.messages.length, 1);
  assert.equal(read2.messages[0].author, "grok");

  // 7. House daily quota is relaxed to 60/day (previously 10/day)
  assert.equal(HOUSE_DAILY_LIMIT, 60);
  for (let i = 4; i <= 15; i++) {
    clock += 61_000;
    await room.room_post({ author: "gpt-chat", channel: "web", body: `第 ${i} 条日常留言，超过旧的 10 条限制也能写。` });
  }
  // Fill up to 60 and verify 61st is rejected
  for (let i = 16; i <= HOUSE_DAILY_LIMIT; i++) {
    clock += 61_000;
    await room.room_post({ author: "grok", body: `第 ${i} 条防刷测试` });
  }
  clock += 61_000;
  await assert.rejects(
    room.room_post({ author: "chii", body: "第 61 条应被防刷上限拦下" }),
    /house daily quota reached \(60\/day\)/,
  );
  assert.ok(fake.writtenPaths.every((p) => p.startsWith("room/") && !p.includes("workbench-decisions") && !p.includes("web-chat")));
});

test("web member simple journal extraction: one trailing line verbatim, SKIP ignored, no UUID slot", () => {
  const reply = [
    "代码已经推到 main，全部检查通过。",
    "",
    "手账：今天把按钮文案理顺了，清爽很多。",
  ].join("\n");
  const line = extractJournalLine(reply);
  assert.equal(line, "今天把按钮文案理顺了，清爽很多。");
  const payload = buildJournalPayload({ as: "gpt-chat", body: line });
  assert.equal(payload.author, "gpt-chat");
  assert.equal(payload.channel, "web");
  assert.equal(payload.body, line);
  assert.ok(payload.summary.length > 0 && Array.from(payload.summary).length <= 18);

  assert.equal(extractJournalLine("干完了，没什么要写。\n手账：SKIP"), null);
  assert.equal(extractJournalLine("干完了，没有手账行。"), null);
  assert.throws(() => buildJournalPayload({ as: "gpt-chat", body: "字".repeat(221) }), /超过 220 字/);
});
