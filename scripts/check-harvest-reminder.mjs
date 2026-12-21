// 作品集收割提醒检查：拍板后提醒、里程碑问手记、留了只唤醒小叽收进故事板。
// 用法：node scripts/check-harvest-reminder.mjs
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { createDecisionRouter } from "../status-bridge/src/workbench-decisions.mjs";

const root = new URL("..", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");

// 1) 服务端：拍板后自动判断，里程碑/取舍才提醒，先停不收割。
// 2026-12-21 workbench.ts 拆分后断言读主体+workbench/ 五模块拼接。
const server = ["server/src/workbench.ts","server/src/workbench/projects.ts","server/src/workbench/cards.ts","server/src/workbench/decisions.ts","server/src/workbench/reports.ts","server/src/workbench/sync.ts"].map(read).join("\n");
assert.match(server, /classifyHarvest/, "缺少收割自动判断");
assert.match(server, /里程碑[\s\S]{0,80}return "milestone"/, "里程碑卡应问手记");
assert.match(server, /decision === "pause"\) return null/, "先停不应收割");
assert.match(server, /answerWorkbenchHarvest/, "缺少留/不留入口");
assert.match(server, /harvest-keep/, "留了应发收割事件");
assert.match(server, /Google Drive/, "收割事件应提醒配图走 Drive");

// 2) 前端：人话提醒 + 留这个/不用留 + 手记选填 + 手动留。
const client = ["client/src/Workbench.tsx","client/src/workbench/Card.tsx","client/src/workbench/ProjectCard.tsx"].map(read).join("\n");
for (const s of ["留这个", "不用留", "设计手记", "留进作品集", "不想写直接点"]) {
  assert.ok(client.includes(s), `工作台缺少文案：${s}`);
}

// 3) 桥：harvest-keep 只敲门铃唤醒收割，绝不启动下一步；重复事件不重复敲。
const stateDir = mkdtempSync(join(tmpdir(), "harvest-check-"));
let launched = 0;
const router = createDecisionRouter({
  stateDir,
  launchPipeline: async () => { launched += 1; },
  log: { warn() {}, info() {} },
});
const ev = {
  cardId: "W-" + "a".repeat(32),
  decision: "harvest-keep",
  note: "🎞️ 留进作品集：[粉色别墅] 里程碑汇报｜种类：里程碑｜设计手记原话：最纠结的是动线",
  seq: 1,
  seen: true,
};
const r1 = await router.routeDecision(ev);
assert.equal(r1.action, "harvest-woken", "留了应唤醒小叽收割");
assert.equal(launched, 0, "收割绝不能重跑下一步");
const doorbell = JSON.parse(readFileSync(join(stateDir, "dispatch-doorbell.json"), "utf8"));
assert.equal(doorbell.kind, "portfolio-harvest");
assert.ok(doorbell.note.includes("设计手记原话"), "手记原话应随门铃带给小叽");
const r2 = await router.routeDecision(ev);
assert.notEqual(r2.action, "harvest-woken", "同一事件不应重复唤醒");
assert.equal(launched, 0);

// 4) 没看过的收割事件不认（防伪造）。
const r3 = await router.routeDecision({ ...ev, seq: 2, seen: false });
assert.equal(r3.action, "blocked");

assert.ok(existsSync(join(root, "drizzle/0015_workbench_harvest_reminder.sql")), "缺少迁移");
console.log("check-harvest-reminder: all passed");
