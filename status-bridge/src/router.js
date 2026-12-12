// router.js — 成员路由：决定一条工作归谁。按“实际算力与职能执行者”归属，不按发起者。
// 优先级 P0 显式标记 → P1 CLI／模型参数 → P2 角色／cron 名 → P3 浏览器域名 → P4 默认归 chii。
// Jade 2026-12-09 已定：Claude 跑 agy 归 gemini（文案标注用 Claude 跑）。

const MEMBERS = new Set(["chii", "gemini", "grok", "codex"]);

// 基础 shell 风格分词（处理 "a b" 与 --model=x）
export function splitArgv(command) {
  if (!command) return [];
  const out = [];
  let cur = "";
  let quote = null;
  for (const ch of String(command)) {
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (cur) { out.push(cur); cur = ""; }
    } else {
      cur += ch;
    }
  }
  if (cur) out.push(cur);
  return out;
}

function basename(p) {
  return String(p || "").split("/").pop().split("\\").pop();
}

function findModel(argv) {
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--model" && argv[i + 1]) return argv[i + 1];
    if (a.startsWith("--model=")) return a.slice("--model=".length);
  }
  return null;
}

function modelToMember(model, cliRouting) {
  if (!model) return cliRouting?.default || "gemini";
  const m = String(model).toLowerCase();
  for (const key of Object.keys(cliRouting || {})) {
    if (key === "default") continue;
    if (m.includes(key)) return cliRouting[key];
  }
  return cliRouting?.default || "gemini";
}

export function route(event, config) {
  const ev = event || {};
  // P0：显式标记。AI_TEAM_MEMBER / --as / event.member / role 前缀 [gemini]
  const explicit = ev.member || ev.as;
  if (explicit && MEMBERS.has(explicit)) return { member: explicit, via: "P0-explicit" };
  const rolePrefix = /^\s*\[(chii|gemini|grok|codex)\]/i.exec(ev.role || ev.title || "");
  if (rolePrefix) return { member: rolePrefix[1].toLowerCase(), via: "P0-role-prefix" };

  // P1：CLI 可执行文件 + 模型参数
  const argv = splitArgv(ev.command || "");
  const cmd = basename(argv[0] || "").toLowerCase();
  const cliRouting = config.cli_model_routing || {};
  if (cmd === "codex" || (cliRouting.codex && cmd === "codex")) return { member: "codex", via: "P1-cli-codex" };
  if (cmd === "grok") return { member: "grok", via: "P1-cli-grok" };
  if (cmd === "agy") {
    const member = modelToMember(findModel(argv), cliRouting.agy || {});
    const model = findModel(argv) || "";
    const via = /claude|opus|sonnet/i.test(model) ? "P1-cli-agy-claude->gemini" : "P1-cli-agy-model";
    return { member, via, model };
  }

  // P2：子线程角色 / 定时任务名
  const roleText = `${ev.role || ""} ${ev.title || ""}`;
  for (const rule of config.role_keywords || []) {
    if ((rule.match || []).some((k) => roleText.includes(k))) {
      return { member: rule.member, via: "P2-role" };
    }
  }
  if (ev.cron && (config.cron_routing || {})[ev.cron]) {
    return { member: config.cron_routing[ev.cron], via: "P2-cron" };
  }

  // P3：浏览器自动化 URL 域名
  const url = String(ev.url || "");
  for (const [domain, member] of Object.entries(config.domain_routing || {})) {
    if (url.includes(domain)) return { member, via: "P3-domain" };
  }

  // P4：默认兜底归总执行官
  return { member: config.defaults?.member || "chii", via: "P4-default" };
}
