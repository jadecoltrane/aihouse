import { readFileSync, writeFileSync, mkdirSync, readdirSync, renameSync, existsSync, rmSync } from "node:fs";
import { execFile } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { definePrivilegedContracts, definePrivilegedHandlers, z } from "@hatch/space-sdk";
import { createRoomService } from "./room.mjs";
import { readPrivateWorkbenchDecisions, appendPrivateWorkbenchDecision, resolveWorkbenchStateDir } from "./workbench-decision-store.mjs";
import { createProjectService, type Actor } from "./projects.mjs";
import { createPublicProjectStore } from "./project-git.mjs";
import { createDebateService } from "./debates.mjs";
import { createPublicDebateStore } from "./debate-git.mjs";
import { authenticateProjectActor } from "./project-auth.mjs";
import { listPrivateDebateRecords, syncPrivateDebateRecord } from "./private-debate-store.mjs";

/**
 * 主机侧特权层：手账与圆桌公开档案要读环境变量密钥、走 node:crypto
 * 密封、用 GitHub token 读写 room-journal 分支，这些都不能进可移植的
 * action 代码，统一收在这里，action 只通过 ctx.executePrivileged 调用。
 *
 * 密钥来源与本机桥保持同一份：优先用进程环境变量；缺失时回落读取桥的
 * 配置目录（~/workspace/goals/ai/status-bridge/config/secrets.env 与
 * web-private.pem），保证空间与桥两边凭据永远一致。
 */
function loadBridgeSecrets() {
  const home = process.env.HOME ?? "";
  if (!home) return;
  const dir = `${home}/workspace/goals/ai/status-bridge/config`;
  try {
    const text = readFileSync(`${dir}/secrets.env`, "utf8");
    for (const line of text.split("\n")) {
      const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      const key = m?.[1];
      if (key && process.env[key] === undefined) {
        process.env[key] = (m?.[2] ?? "").trim();
      }
    }
  } catch {
    // 没有桥配置时只用进程环境变量，缺密钥的操作会按各自的 503 报错。
  }
  if (process.env.ROUND_TABLE_WEB_PRIVATE_KEY === undefined) {
    try {
      process.env.ROUND_TABLE_WEB_PRIVATE_KEY = readFileSync(
        `${dir}/web-private.pem`,
        "utf8",
      );
    } catch {
      // 未 provision 网页私钥时，web-chat 请求槽保持不处理。
    }
  }
}
loadBridgeSecrets();

const journal = createRoomService();
const publicProjects = createProjectService(createPublicProjectStore());
const publicDebates = createDebateService(createPublicDebateStore());

export const privileged = definePrivilegedContracts({
  roomView: {
    request: z.object({}),
    response: z.object({
      context: z.object({
        rules: z.array(z.string()),
        residents: z.array(
          z.object({
            id: z.string(),
            name: z.string(),
            card: z.string(),
            reserved: z.boolean().optional(),
          }),
        ),
        mood: z.string(),
        memories: z.array(z.string()),
      }),
      tokenUpperBound: z.number(),
      countKind: z.string(),
      messages: z.array(
        z.object({
          id: z.string(),
          seq: z.number(),
          author: z.string(),
          time: z.string(),
          summary: z.string(),
          body: z.string(),
          reply_to: z.string().nullable(),
          spot: z.string(),
          mood: z.string(),
        }),
      ),
      readers: z.record(
        z.string(),
        z.object({
          contextTokens: z.number().nullable(),
          readTokens: z.number().nullable(),
        }),
      ),
      revision: z.string(),
    }),
    timeoutMs: 30000,
  },
  roomEditRules: {
    request: z.object({ rules: z.array(z.string()), revision: z.string() }),
    response: z.object({
      context: z.object({
        rules: z.array(z.string()),
        residents: z.array(
          z.object({
            id: z.string(),
            name: z.string(),
            card: z.string(),
            reserved: z.boolean().optional(),
          }),
        ),
        mood: z.string(),
        memories: z.array(z.string()),
      }),
      tokenUpperBound: z.number(),
      countKind: z.string(),
    }),
    timeoutMs: 30000,
  },
  publicProjectList: {
    request: z.object({ actor: z.string() }),
    response: z.object({ data: z.unknown() }),
    timeoutMs: 30000,
  },
  publicProjectRead: {
    request: z.object({ id: z.string(), actor: z.string() }),
    response: z.object({ data: z.unknown() }),
    timeoutMs: 30000,
  },
  publicProjectCreate: {
    request: z.object({
      question: z.string(),
      type: z.enum(["listen", "execute"]),
      privacy: z.enum(["public", "private"]),
      participants: z.array(z.string()).optional(),
    }),
    response: z.object({ data: z.unknown() }),
    timeoutMs: 30000,
  },
  publicProjectChange: {
    request: z.object({
      id: z.string(),
      actor: z.string(),
      args: z.record(z.string(), z.unknown()),
    }),
    response: z.object({ data: z.unknown() }),
    timeoutMs: 30000,
  },
  verifyMemberToken: {
    request: z.object({ actor: z.string(), token: z.string() }),
    response: z.object({ ok: z.boolean() }),
  },
  workbenchDecision: {
    // Append Jade's workbench decision (including private note) to the
    // host-local private state outbox (workbench-decision-outbox.json, 0600);
    // the local status bridge polls that private file and rings the doorbell.
    // Never written to GitHub or the public room-journal branch.
    // Failure returns ok:false (never throws) so the caller keeps the DB row
    // flagged pending and retries later.
    request: z.object({
      cardId: z.string(),
      decision: z.enum(["continue", "redirect", "pause", "harvest-keep"]),
      note: z.string().nullable(),
      decidedAt: z.string(),
      seen: z.boolean(),
    }),
    response: z.object({ ok: z.boolean(), seq: z.number().nullable() }),
    timeoutMs: 10000,
  },
  readWorkbenchReports: {request:z.object({}),response:z.object({reports:z.array(z.unknown())})},
  ackWorkbenchReport: {request:z.object({id:z.string()}),response:z.object({ok:z.boolean()})},
  ringDispatchDoorbell: {
    // 带 task 时把任务 JSON 落进桥的本地队列目录（dispatch-queue/），
    // 桥的本地执行器扫到就直接跑，不再经小叽预检中转；无 task 只写门铃时间戳。
    request: z.object({
      task: z
        .object({ id: z.string(), memberId: z.string(), task: z.string() })
        .optional(),
    }),
    response: z.object({ ok: z.boolean() }),
  },
  readDispatchResults: {
    request: z.object({}),
    response: z.object({
      results: z.array(
        z.object({ id: z.string(), state: z.string(), result: z.string() }),
      ),
    }),
  },
  publicDebateList: {
    request: z.object({}),
    response: z.object({ data: z.unknown() }),
    timeoutMs: 30000,
  },
  publicDebateRead: {
    request: z.object({ id: z.string() }),
    response: z.object({ data: z.unknown() }),
    timeoutMs: 30000,
  },
  publicDebateCreate: {
    request: z.object({
      question: z.string(),
      privacy: z.enum(["public", "private"]),
      type: z.enum(["listen", "decision"]),
      participants: z.array(z.string()),
      geminiChannel: z.enum(["web", "cli"]).optional(),
      safeTopic: z.string().optional(),
      budget: z.number().optional(),
    }),
    response: z.object({ data: z.unknown() }),
    timeoutMs: 30000,
  },
  publicDebateChange: {
    request: z.object({
      id: z.string(),
      actor: z.string(),
      args: z.record(z.string(), z.unknown()),
    }),
    response: z.object({ data: z.unknown() }),
    timeoutMs: 30000,
  },
  // 私密辩论主机本地同步：空间 DB 与本机桥共用 state/private-debates/，
  // 桥在本地主持，空间读时拉回新版本。永不进 GitHub。
  privateDebateSync: {
    request: z.object({ record: z.record(z.string(), z.unknown()) }),
    response: z.object({ ok: z.boolean() }),
    timeoutMs: 10000,
  },
  privateDebatePull: {
    request: z.object({}),
    response: z.object({ records: z.array(z.record(z.string(), z.unknown())) }),
    timeoutMs: 10000,
  },
  // 聊天语音条 AI 合成（Jade 2026-12-21：自然语音、四人各一
  // 音色、不用浏览器机械音）：主机侧调本机 tts 合成中文
  // mp3 回传字节，action 层存 blob 并按文本哈希缓存复用，
  // 同一句不重复合成。失败回 data:null，action 降级文字。
  chatVoice: {
    request: z.object({
      memberId: z.enum(["chii", "gemini", "grok", "gpt"]),
      text: z.string().min(1).max(120),
    }),
    response: z.object({
      data: z.string().nullable(),
      duration: z.number().nullable(),
    }),
    timeoutMs: 60000,
  },
});

export const privilegedHandlers = definePrivilegedHandlers(privileged, {
  async roomView() {
    return journal.view();
  },
  async roomEditRules(args) {
    return journal.editRules(args);
  },
  async publicProjectList({ actor }) {
    return { data: await publicProjects.list(actor as Actor) };
  },
  async publicProjectRead({ id, actor }) {
    return { data: await publicProjects.read(id, actor as Actor) };
  },
  async publicProjectCreate(args) {
    return { data: await publicProjects.create(args) };
  },
  async publicProjectChange({ id, actor, args }) {
    return { data: await publicProjects.change(id, actor as Actor, args) };
  },
  async workbenchDecision(args) {
    try {
      const r = appendPrivateWorkbenchDecision(resolveWorkbenchStateDir(), args);
      return { ok: true, seq: typeof r?.seq === "number" ? r.seq : null };
    } catch {
      return { ok: false, seq: null };
    }
  },
  async verifyMemberToken({ actor, token }) {
    try {
      authenticateProjectActor(actor, token);
      return { ok: true };
    } catch {
      return { ok: false };
    }
  },
  async readWorkbenchReports() {
    const state = resolveWorkbenchStateDir();
    const dir=state+"/workbench-report-queue";
    const reports: unknown[]=[];
    // Only return id + delivery state, never private decision text or host errors.
    try {
      const file = state + "/workbench-decisions.json";
      const local = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { processedSeq: 0, events: [], pending: [] };
      for (const e of local.events) {
        if (e.decision !== "harvest-keep" && ["failed","blocked","unconfirmed"].includes(e.delivery)) {
          reports.push({__kind:"decisionReceipt", cardId:e.cardId, delivery:e.delivery});
        }
      }
      const fresh = readPrivateWorkbenchDecisions(state).events.filter(e => e.seq > local.processedSeq);
      for (const e of [...(local.pending ?? []), ...fresh]) {
        if (e.decision !== "harvest-keep") reports.push({__kind:"decisionReceipt", cardId:e.cardId, delivery:"queued"});
      }
    } catch { reports.push({__kind:"syncDelayed"}); }
    try {
      for(const name of readdirSync(dir).filter(n=>/^W-[0-9a-f]{32}\.json$/.test(n)).sort().slice(0,20)){
        try {const report=JSON.parse(readFileSync(dir+"/"+name,"utf8"));if(report.id+".json"===name)reports.push(report);}catch{}
      }
    }catch{}
    const pulses = state + "/workbench-pulses";
    const paths = [state + "/workbench-heartbeat.json"];
    try {
      if (existsSync(pulses)) for (const file of readdirSync(pulses)) {
        if (/^[0-9a-f]{64}\.json$/.test(file)) paths.push(pulses + "/" + file);
      }
    } catch { reports.push({__kind:"syncDelayed"}); }
    for (const path of paths) try {
      const raw = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
      if (path === paths[0] && raw.run) continue; // compatibility mirror
      const updatedAt = typeof raw.updatedAt === "number" ? raw.updatedAt : 0;
      const startedAt = typeof raw.startedAt === "number" ? raw.startedAt : updatedAt;
      if (raw.active === true && updatedAt && Date.now() - updatedAt <= 6 * 3600 * 1000) {
        reports.push({
          __kind: "heartbeat",
          active: true,
          stepId: typeof raw.stepId === "string" ? raw.stepId : undefined,
          version: typeof raw.version === "string" ? raw.version : undefined,
          trail: Array.isArray(raw.trail) ? raw.trail.slice(-6).map(e=>({
            at: Number(e.at), member: String(e.member).slice(0,40), stage: String(e.stage).slice(0,40),
          })) : [],
          ...(typeof raw.project === "string" && raw.project.trim() ? { project: raw.project.trim().slice(0, 60) } : {}),
          member: typeof raw.member === "string" ? raw.member.slice(0, 40) : "成员",
          stage: typeof raw.stage === "string" ? raw.stage.slice(0, 40) : "处理中",
          iter: typeof raw.iter === "number" ? raw.iter : 1,
          maxIters: typeof raw.maxIters === "number" ? raw.maxIters : 3,
          ...(typeof raw.stepIndex === "number" ? { stepIndex: raw.stepIndex } : {}),
          ...(typeof raw.totalSteps === "number" ? { totalSteps: raw.totalSteps } : {}),
          ...(raw.reviewTier === "L0" || raw.reviewTier === "L1" || raw.reviewTier === "L2" ? { reviewTier: raw.reviewTier } : {}),
          ...(raw.runMode === "major-project" || raw.runMode === "daily-direct" ? { runMode: raw.runMode } : {}),
          ...(typeof raw.milestoneHint === "string" && raw.milestoneHint.trim() ? { milestoneHint: raw.milestoneHint.trim().slice(0, 80) } : {}),
          ...(typeof raw.alertText === "string" && raw.alertText.trim() ? { alertText: raw.alertText.trim().slice(0, 120) } : {}),
          title: typeof raw.title === "string" ? raw.title.slice(0, 120) : "仓库任务",
          startedAt,
          updatedAt,
          timeoutMs: typeof raw.timeoutMs === "number" && raw.timeoutMs > 0 ? raw.timeoutMs : 15 * 60 * 1000,
        });
      }
    } catch {}
    // 顺带同步主机侧项目台账（workbench-projects.json）与 step-maps/*.json，让工作台和 GPS 实时看到项目和当前步。
    try {
      const byName = new Map<string, Record<string, unknown>>();
      const regPath = state + "/workbench-projects.json";
      if (existsSync(regPath)) {
        const list = JSON.parse(readFileSync(regPath, "utf8"));
        if (Array.isArray(list)) {
          for (const item of list) {
            if (item && typeof item === "object" && typeof (item as Record<string, unknown>).name === "string") {
              byName.set(((item as Record<string, unknown>).name as string).trim(), item as Record<string, unknown>);
            }
          }
        }
      }
      const mapDir = state + "/step-maps";
      if (existsSync(mapDir)) {
        for (const f of readdirSync(mapDir).filter((n) => n.endsWith(".json"))) {
          try {
            const m = JSON.parse(readFileSync(mapDir + "/" + f, "utf8")) as Record<string, unknown>;
            const name = typeof m.project === "string" ? m.project.trim() : "";
            if (!name || !Array.isArray(m.steps) || !m.steps.length) continue;
            const completed = Array.isArray(m.completedSteps) ? m.completedSteps.map(item=>({
              index:item.stepIndex, at: typeof item.completedAt === "string" && !item.imported ? item.completedAt : null,
              imported: !!item.imported,
            })) : undefined;
            const prev = byName.get(name);
            const mapUpdated = typeof m.updatedAt === "string" ? m.updatedAt : (typeof m.lockedAt === "string" ? m.lockedAt : new Date().toISOString());
            if (prev) {
              const prevTs = Date.parse(String(prev.updatedAt ?? "")) || 0;
              const mapTs = Date.parse(mapUpdated) || 0;
              if (mapTs >= prevTs) {
                byName.set(name, {
                  ...prev,
                  ...(m.finished === true ? { status: "done" } : {}),
                  currentStep: typeof m.currentStep === "number" ? m.currentStep : prev.currentStep,
                  totalSteps: typeof m.totalSteps === "number" ? m.totalSteps : prev.totalSteps,
                  steps: m.steps, completed,
                  milestoneInterval: typeof m.milestoneInterval === "number" ? m.milestoneInterval : prev.milestoneInterval,
                  completedSinceMilestone: typeof m.completedSinceMilestone === "number" ? m.completedSinceMilestone : prev.completedSinceMilestone,
                  milestonePendingApproval: m.milestonePendingApproval === true,
                  mapVersion: typeof m.mapVersion === "string" ? m.mapVersion : prev.mapVersion,
                  updatedAt: mapUpdated,
                });
              }
            } else {
              byName.set(name, {
                id: "P-" + createHash("sha256").update(name).digest("hex").slice(0, 10),
                name,
                repo: "",
                summary: "",
                origin: "imported",
                runMode: "major-project",
                status: m.finished === true ? "done" : "active",
                currentStep: typeof m.currentStep === "number" ? m.currentStep : 1,
                totalSteps: typeof m.totalSteps === "number" ? m.totalSteps : m.steps.length,
                steps: m.steps, completed,
                currentOwner: "chii",
                milestoneInterval: typeof m.milestoneInterval === "number" ? m.milestoneInterval : 3,
                completedSinceMilestone: typeof m.completedSinceMilestone === "number" ? m.completedSinceMilestone : 0,
                milestonePendingApproval: m.milestonePendingApproval === true,
                mapVersion: typeof m.mapVersion === "string" ? m.mapVersion : "v1",
                createdAt: mapUpdated,
                updatedAt: mapUpdated,
              });
            }
          } catch { reports.push({ __kind: "syncDelayed" }); }
        }
      }
      for (const proj of byName.values()) {
        reports.push({ __kind: "project", ...proj });
      }
    } catch { reports.push({ __kind: "syncDelayed" }); }
    return {reports};
  },
  async ackWorkbenchReport({id}) {
    if(!/^W-[0-9a-f]{32}$/.test(id))return {ok:false};
    const state = resolveWorkbenchStateDir();
    try {
      mkdirSync(state+"/workbench-report-receipts",{recursive:true});
      renameSync(state+"/workbench-report-queue/"+id+".json",state+"/workbench-report-receipts/"+id+".json");
      return {ok:true};
    }catch{return {ok:false};}
  },
  async ringDispatchDoorbell(args) {
    // Doorbell timestamp always; with a task, also drop the task JSON into
    // the bridge's local dispatch queue for the on-host executor to run.
    try {
      const dir = `${process.env.HOME ?? ""}/workspace/goals/ai/status-bridge/state`;
      mkdirSync(dir, { recursive: true });
      writeFileSync(`${dir}/dispatch-doorbell.json`, JSON.stringify({ at: Date.now() }));
      if (args.task) {
        const queueDir = `${dir}/dispatch-queue`;
        mkdirSync(queueDir, { recursive: true });
        writeFileSync(
          `${queueDir}/${args.task.id}.json`,
          JSON.stringify({ ...args.task, at: Date.now() }),
        );
      }
      return { ok: true };
    } catch {
      return { ok: false };
    }
  },
  async readDispatchResults() {
    // Read-only merge source for listDispatchTasks; the bridge owns
    // cleanup/overwrite of these files, the space never deletes them.
    const dir = `${process.env.HOME ?? ""}/workspace/goals/ai/status-bridge/state/dispatch-results`;
    const results: { id: string; state: string; result: string }[] = [];
    let names: string[] = [];
    try {
      names = readdirSync(dir).filter((n) => n.endsWith(".json"));
    } catch {
      return { results };
    }
    for (const name of names) {
      try {
        const parsed = JSON.parse(readFileSync(`${dir}/${name}`, "utf8")) as {
          id?: unknown; state?: unknown; result?: unknown;
        };
        if (typeof parsed.id === "string" && typeof parsed.state === "string") {
          results.push({
            id: parsed.id,
            state: parsed.state,
            result: typeof parsed.result === "string" ? parsed.result : "",
          });
        }
      } catch {
        // 半写/损坏的结果文件跳过，下一轮再读。
      }
    }
    return { results };
  },
  async publicDebateList() {
    return { data: await publicDebates.list() };
  },
  async publicDebateRead({ id }) {
    return { data: await publicDebates.read(id) };
  },
  async publicDebateCreate(args) {
    return { data: await publicDebates.create(args) };
  },
  async publicDebateChange({ id, actor, args }) {
    return { data: await publicDebates.change(id, actor, args) };
  },
  async privateDebateSync({ record }) {
    try { syncPrivateDebateRecord(record as never); return { ok: true }; } catch { return { ok: false }; }
  },
  async privateDebatePull() {
    try { return { records: listPrivateDebateRecords() }; } catch { return { records: [] }; }
  },
  async chatVoice({ memberId, text }) {
    // 四人音色 Jade 2026-12-21 定版：小叽=Mellow Saxophone
    // （avocado_v2:Lily，美式、顺滑、友好）；Gemini=Enduring
    // Mitten（同名 ID，美式/中音域/Sympathetic），人设活泼
    // 不变、语速略快；GPT=Outgoing Postcard（vd3_qvd_04055，女声、美式、
    // 轻快、友好，先后改过 Elegant Pendant、Practical Map），人设温和；
    // Grok=她听到的年轻女性、偏高、温柔平静、顺滑、公主
    // 感、美式、中等语速的声音（她先说给 Gemini 后纠正给
    // Grok），音色库美式+Calm+Princess 唯一对应 Tranquil
    // Saucer（qvd_01408），傲娇毒舌靠台词语气。
    // 换音色必须同步升 daily-chat.ts 的 VOICE_EPOCH，
    // 旧缓存才不会被复用。
    const voices: Record<string, { voice: string; speed: number }> = {
      chii: { voice: "avocado_v2:Lily", speed: 100 },
      gemini: { voice: "avocado_v2:vd2_r8_rep500_0140_v068_28k_g5k", speed: 108 },
      grok: { voice: "avocado_v2:qvd_01408", speed: 100 },
      gpt: { voice: "avocado_v2:vd3_qvd_04055", speed: 100 },
    };
    const pick = voices[memberId];
    if (!pick) return { data: null, duration: null };
    const out = join(tmpdir(), `aihouse-voice-${createHash("sha256").update(memberId + text).digest("hex").slice(0, 16)}-${Date.now()}.mp3`);
    const run = (file: string, args: string[], input?: string) =>
      new Promise<string>((resolve, reject) => {
        const child = execFile(file, args, { timeout: 55000 }, (err, stdout) =>
          err ? reject(err) : resolve(stdout));
        if (input !== undefined) child.stdin?.end(input);
      });
    try {
      await run("/opt/hatch/bin/tts", [
        "speak", "--voice", pick.voice, "--language", "zh",
        "--format", "mp3", "--speed", String(pick.speed),
        "--output", out, "--text-stdin",
      ], text);
      const bytes = readFileSync(out);
      if (!bytes.length) return { data: null, duration: null };
      let duration: number | null = null;
      try {
        const probe = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out]);
        const parsed = Number.parseFloat(probe.trim());
        if (Number.isFinite(parsed) && parsed > 0) duration = Math.max(1, Math.round(parsed));
      } catch { /* 时长测不到就由 action 层按字数估 */ }
      return { data: bytes.toString("base64"), duration };
    } catch {
      return { data: null, duration: null };
    } finally {
      try { rmSync(out, { force: true }); } catch { /* 临时文件清不掉不影响结果 */ }
    }
  },
});
