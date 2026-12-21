import { publishDispatchFile, submitDispatchFile, stopDispatchFile } from "./dispatch-files.mjs";
import { voiceProfile } from "./chatVoice";
import { readFileSync, writeFileSync, mkdirSync, readdirSync, renameSync, existsSync, rmSync } from "node:fs";
import { execFile } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { definePrivilegedContracts, definePrivilegedHandlers, z } from "@hatch/space-sdk";
import { createRoomService } from "./room.mjs";
import { readPrivateWorkbenchDecisions, appendPrivateWorkbenchDecision, resolveWorkbenchStateDir } from "./workbench-decision-store.mjs";
import { writeProjectRoles } from "./project-roles-store.mjs";
import { authenticateProjectActor } from "./project-auth.mjs";

/**
 * 主机侧特权层：手账要读环境变量密钥、用 GitHub token 读写
 * room-journal 分支，这些都不能进可移植的
 * action 代码，统一收在这里，action 只通过 ctx.executePrivileged 调用。
 *
 * 密钥来源与本机桥保持同一份：优先用进程环境变量；缺失时回落读取桥的
 * 配置目录（~/workspace/goals/ai/status-bridge/config/secrets.env），
 * 保证空间与桥两边凭据永远一致。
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
}
loadBridgeSecrets();

const journal = createRoomService();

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
  workbenchProjectRoles: {
    // 把项目角色表写进主机私有状态目录（workbench-project-roles.json，0600），
    // 状态桥登记施工单时按项目名读取。失败返回 ok:false，不抛错。
    request: z.object({ project: z.string(), roles: z.record(z.string(), z.string()) }),
    response: z.object({ ok: z.boolean() }),
    timeoutMs: 10000,
  },
  readWorkbenchReports: {request:z.object({}),response:z.object({reports:z.array(z.unknown())})},
  ackWorkbenchReport: {request:z.object({id:z.string()}),response:z.object({ok:z.boolean()})},
  ringDispatchDoorbell: {
    // 新任务和停止请求各有持久记录；无参数只唤醒旧的小叽队列。
    request: z.object({
      task: z
        .object({ id: z.string(), memberId: z.string(), task: z.string() })
        .optional(),
      stopId: z.string().optional(),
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
  // Jade 发的语音转文字（2026-12-21 拍板）：主机本地 Vosk
  // 中文小模型转写，不出主机、不走云端。模型与 venv 装在
  // ~/.local/share/aihouse-stt（AIHOUSE_STT_HOME 可改），
  // 缺失/失败回 text:null，action 层明说转不了，绝不装懂。
  // 重装步骤见 docs/specs/voice-transcribe.md。
  chatTranscribe: {
    request: z.object({
      data: z.string().min(4).max(2800000),
      mime: z.string().min(3).max(80),
    }),
    response: z.object({ text: z.string().nullable() }),
    timeoutMs: 90000,
  },
  // 最近提交动态（Jade 2026-12-21）：读仓库提交记录，
  // 先 fetch 拿外部推送，失败就读本地；读不到回空+明说。
  workbenchCommits: {
    request: z.object({ limit: z.number().int().min(1).max(100).default(60) }),
    response: z.object({
      fetched: z.boolean(),
      commits: z.array(z.object({
        sha: z.string(), author: z.string(), subject: z.string(),
        area: z.string(), committedAt: z.number(),
      })),
    }),
    timeoutMs: 45000,
  },
});

export const privilegedHandlers = definePrivilegedHandlers(privileged, {
  async roomView() {
    return journal.view();
  },
  async roomEditRules(args) {
    return journal.editRules(args);
  },
  async workbenchDecision(args) {
    try {
      const r = appendPrivateWorkbenchDecision(resolveWorkbenchStateDir(), args);
      return { ok: true, seq: typeof r?.seq === "number" ? r.seq : null };
    } catch {
      return { ok: false, seq: null };
    }
  },
  async workbenchProjectRoles({ project, roles }) {
    try {
      writeProjectRoles(resolveWorkbenchStateDir(), project, roles);
      return { ok: true };
    } catch {
      return { ok: false };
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
    if(!existsSync(state))return {reports:[{__kind:"syncDelayed"}]};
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
        try {
          const report=JSON.parse(readFileSync(dir+"/"+name,"utf8"));
          if(report.id+".json"===name)reports.push(report);
          else reports.push({__kind:"syncDelayed"});
        }catch{reports.push({__kind:"syncDelayed"});}
      }
    }catch(err){if((err as NodeJS.ErrnoException).code!=="ENOENT")reports.push({__kind:"syncDelayed"});}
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
    try {
      const dir = resolveWorkbenchStateDir();
      if (args.task && args.stopId) return { ok: false };
      if (args.task) submitDispatchFile(dir, args.task);
      else if (args.stopId) stopDispatchFile(dir, args.stopId);
      else publishDispatchFile(join(dir, "dispatch-doorbell.json"), { at: Date.now() });
      return { ok: true };
    } catch {
      return { ok: false };
    }
  },
  async readDispatchResults() {
    // Read-only merge source for listDispatchTasks; the bridge owns
    // cleanup/overwrite of these files, the space never deletes them.
    const dir = resolveWorkbenchStateDir() + "/dispatch-results";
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
  async chatVoice({ memberId, text }) {
    const pick = voiceProfile(memberId);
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
  async chatTranscribe({ data }) {
    const home = process.env.HOME ?? "";
    const sttHome = process.env.AIHOUSE_STT_HOME
      ?? (home ? join(home, ".local/share/aihouse-stt") : "");
    const python = sttHome ? join(sttHome, "venv/bin/python") : "";
    const model = sttHome ? join(sttHome, "vosk-model-small-cn-0.22") : "";
    if (!python || !existsSync(python) || !existsSync(model))
      return { text: null };
    const stamp = createHash("sha256").update(data.slice(0, 4096) + data.length).digest("hex").slice(0, 16);
    const raw = join(tmpdir(), `aihouse-stt-${stamp}-${Date.now()}.audio`);
    const wav = raw + ".wav";
    const script = raw + ".py";
    const run = (file: string, args: string[]) =>
      new Promise<string>((resolve, reject) => {
        execFile(file, args, { timeout: 80000, maxBuffer: 4 * 1024 * 1024 },
          (err, stdout) => err ? reject(err) : resolve(stdout));
      });
    try {
      writeFileSync(raw, Buffer.from(data, "base64"));
      // 浏览器录音是 mp4/webm，统一转 16k 单声道 wav 给 Vosk。
      await run("ffmpeg", ["-y", "-v", "error", "-i", raw,
        "-ar", "16000", "-ac", "1", "-t", "65", wav]);
      writeFileSync(script, [
        "import json, sys, wave",
        "from vosk import Model, KaldiRecognizer, SetLogLevel",
        "SetLogLevel(-1)",
        "wf = wave.open(sys.argv[2])",
        "rec = KaldiRecognizer(Model(sys.argv[1]), wf.getframerate())",
        "parts = []",
        "while True:",
        "    chunk = wf.readframes(4000)",
        "    if not chunk: break",
        "    if rec.AcceptWaveform(chunk): parts.append(json.loads(rec.Result())['text'])",
        "parts.append(json.loads(rec.FinalResult())['text'])",
        "print(''.join(parts).replace(' ', ''))",
      ].join("\n"));
      const text = (await run(python, [script, model, wav])).trim();
      return { text: text ? text.slice(0, 2000) : null };
    } catch {
      return { text: null };
    } finally {
      for (const file of [raw, wav, script])
        try { rmSync(file, { force: true }); } catch { /* 临时文件清不掉不影响结果 */ }
    }
  },

  async workbenchCommits({ limit }) {
    const home = process.env.HOME ?? "";
    const repo = process.env.AIHOUSE_REPO_DIR
      ?? (home ? join(home, "workspace/ts-spaces/ai-xiao-tuan-dui") : "");
    if (!repo || !existsSync(join(repo, ".git")))
      return { fetched: false, commits: [] };
    const run = (args: string[], timeout: number) =>
      new Promise<string>((resolve, reject) => {
        execFile("git", ["-C", repo, ...args],
          { timeout, maxBuffer: 8 * 1024 * 1024 },
          (err, stdout) => err ? reject(err) : resolve(stdout));
      });
    let fetched = false;
    try { await run(["fetch", "--quiet", "origin", "main"], 20000); fetched = true; }
    catch { /* 离线/无远程就读本地提交，不冒充已同步外部推送 */ }
    const areaOf = (files: string[]) => {
      const rules: Array<[RegExp, string]> = [
        [/client\/src\/(house\/|scene)/, "别墅场景"],
        [/DailyChat|VillaChat|daily-chat|chatWindow/, "聊天"],
        [/Workbench|workbench/, "工作台"],
        [/status-bridge/, "状态桥"],
        [/^docs\/|WORKFLOW|AGENTS|DATA-PLAN|README/, "文档规范"],
        [/^scripts\//, "检查脚本"],
        [/^server\//, "服务端"],
        [/^client\//, "手机界面"],
      ];
      const counts = new Map<string, number>();
      for (const f of files)
        for (const [re, label] of rules)
          if (re.test(f)) { counts.set(label, (counts.get(label) ?? 0) + 1); break; }
      return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "仓库";
    };
    try {
      // 本地未推的提交与外部已推的都要进动态：读 HEAD 与
      // origin/main 的并集（fetch 失败时只读本地）。
      const refs = fetched ? ["HEAD", "origin/main"] : ["HEAD"];
      const out = await run(["log", ...refs, `-n${limit}`,
        "--date=unix", "--format=%x1e%H%x1f%an%x1f%ad%x1f%s", "--name-only"], 20000);
      const commits = out.split("\x1e").map(b => b.trim()).filter(Boolean).map(block => {
        const [head = "", ...files] = block.split("\n");
        const [sha = "", author = "", at = "0", subject = ""] = head.split("\x1f");
        return {
          sha, author, subject: subject.slice(0, 200),
          area: areaOf(files.filter(Boolean)),
          committedAt: Number(at) * 1000,
        };
      }).filter(c => c.sha && c.committedAt > 0);
      return { fetched, commits };
    } catch {
      return { fetched, commits: [] };
    }
  },
});
