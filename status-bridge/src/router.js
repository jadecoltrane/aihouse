// router.js — 成员路由：决定一条工作归谁。按“实际算力与职能执行者”归属，不按发起者。
// 优先级 P0 显式标记 → P1 CLI／模型参数 → P2 角色／cron 名 → P3 浏览器域名 → P4 默认归 chii。
// Jade 2026-12-09 已定：Claude 跑 agy 归 gemini（文案标注用 Claude 跑）。

export const MEMBERS = new Set(["chii", "gemini", "grok", "gpt-chat", "gpt-astra"]);
export function normalizeRoutingConfig(config) {
  const c=structuredClone(config);
  const legacy=(id,fallback="gpt-astra")=>id==="codex"?fallback:id;
  c.members=[...MEMBERS];
  c.defaults={...c.defaults,member:legacy(c.defaults?.member??"chii")};
  c.cli_model_routing={...c.cli_model_routing,codex:"gpt-astra",agy:{...c.cli_model_routing?.agy}};
  for(const k of Object.keys(c.cli_model_routing.agy))c.cli_model_routing.agy[k]=legacy(c.cli_model_routing.agy[k]);
  c.domain_routing={...c.domain_routing,"chatgpt.com":"gpt-chat","gemini.google.com":"gemini"};
  for(const k of Object.keys(c.domain_routing))c.domain_routing[k]=legacy(c.domain_routing[k], "gpt-chat");
  c.cron_routing=Object.fromEntries(Object.entries(c.cron_routing??{}).map(([k,v])=>[k,legacy(v)]));
  c.role_keywords=(c.role_keywords??[]).map(r=>({...r,member:legacy(r.member,"gpt-chat")}));
  if(!c.role_keywords.some(r=>r.member==="gpt-astra"))c.role_keywords.unshift({match:["攻坚","特别难","Astra","astra"],member:"gpt-astra"});
  return c;
}
function webDomain(url){
  try {const h=new URL(url).hostname.toLowerCase();if(h==="chatgpt.com"||h.endsWith(".chatgpt.com"))return "gpt-chat";if(h==="gemini.google.com"||h==="aistudio.google.com")return "gemini";}catch{}
  return null;
}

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
  if(explicit==="codex")return {member:webDomain(ev.url)||"gpt-astra",via:"P0-legacy"};
  if (explicit && MEMBERS.has(explicit)) return { member: explicit, via: "P0-explicit" };
  const rolePrefix = /^\s*\[(chii|gemini|grok|gpt-chat|gpt-astra|codex)\]/i.exec(ev.role || ev.title || "");
  if (rolePrefix) return { member: rolePrefix[1].toLowerCase()==="codex"?"gpt-astra":rolePrefix[1].toLowerCase(), via: "P0-role-prefix" };

  // P1：CLI 可执行文件 + 模型参数
  const argv = Array.isArray(ev.argv)&&ev.argv.length?ev.argv:splitArgv(ev.command || "");
  const cmd = basename(argv[0] || "").toLowerCase();
  const cliRouting = config.cli_model_routing || {};
  if (cmd === "codex" || (cliRouting.codex && cmd === "codex")) return { member: "gpt-astra", via: "P1-cli-codex" };
  if (cmd === "grok") return { member: "grok", via: "P1-cli-grok" };
  if (cmd === "agy") {
    const raw = modelToMember(findModel(argv), cliRouting.agy || {});
    const member=raw==="codex"?"gpt-astra":raw;
    const model = findModel(argv) || "";
    const via = /claude|opus|sonnet/i.test(model) ? "P1-cli-agy-claude->gemini" : "P1-cli-agy-model";
    return { member, via, model };
  }

  const browser=webDomain(ev.url);
  if(browser)return {member:browser,via:"P3-domain"};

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
