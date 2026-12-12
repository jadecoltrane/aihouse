// summarizer.js — 120 字任务文案，纯本地四级降级，绝不调 LLM。
// L1 显式标题 → L2 提示词首句 → L3 工具语义模板 → L4 进程兜底。
// 后处理：脱敏、绝对路径只留文件名、多任务标记、≤120 字硬截断。

const POLITE_PREFIX = /^(你是一位|你是一名|你是|请帮我|请你|帮我|作为|你现在是|我需要你)[^，。；\n]{0,40}[，。；\n]/;

function cleanSentence(text) {
  let t = String(text || "").replace(/\r/g, "").trim();
  // 去掉客套前缀（可能多层）
  for (let i = 0; i < 3 && POLITE_PREFIX.test(t); i++) t = t.replace(POLITE_PREFIX, "").trim();
  return t;
}

function firstMainSentence(text) {
  const t = cleanSentence(text);
  if (!t) return "";
  // 优先取 # 标题行或 目标：/任务： 后首行
  for (const line of t.split("\n")) {
    const s = line.trim();
    if (!s) continue;
    const h = /^#{1,3}\s+(.+)$/.exec(s);
    if (h) return h[1].trim();
    const goal = /^(目标|任务|需求|主题)[：:]\s*(.+)$/.exec(s);
    if (goal) return goal[2].trim();
    // 首个主干句：按句号/问号/感叹号/换行切
    const m = /^[^。！？\n]{2,60}[。！？]?/.exec(s);
    if (m) return m[0].replace(/[。！？]$/, "").trim();
    return s.slice(0, 60);
  }
  return "";
}

function extractEntities(text) {
  const found = [];
  const t = String(text || "");
  const version = /\bv\d+\.\d+\.\d+\b/.exec(t);
  if (version) found.push(version[0]);
  const file = /[\w\-.]+\.(glb|md|ts|tsx|js|json|pdf)\b/.exec(t);
  if (file) found.push(file[0]);
  return found;
}

// L3：工具语义模板（按 argv 顺序匹配）
const COMMAND_TEMPLATES = [
  { test: (a) => a[0] === "codex", text: () => "正在执行 Codex 代码任务" },
  { test: (a) => a[0] === "agy" && /claude|opus|sonnet/i.test(a.join(" ")), text: () => "正在用 Claude 做复杂评审" },
  { test: (a) => a[0] === "agy", text: () => "正在用 Gemini 做分析评审" },
  { test: (a) => a[0] === "grok", text: () => "正在用 Grok 抓取与整理" },
  { test: (a) => /blender/i.test(a.join(" ")), text: () => "正在处理 3D 模型与动作" },
  { test: (a) => a.includes("build") || a.join(" ").includes("vite build"), text: () => "正在构建空间前端" },
  { test: (a) => a.join(" ").includes("geo-check"), text: () => "正在校验娃屋几何数据" },
  { test: (a) => a[0] === "sleep", text: (a) => `正在执行后台等待任务（${a[1] || ""}s）` },
];

function commandTemplate(argv) {
  for (const t of COMMAND_TEMPLATES) {
    try { if (t.test(argv)) return t.text(argv); } catch { /* ignore */ }
  }
  return "";
}

function basenameOf(p) {
  return String(p || "").split("/").pop().split("\\").pop();
}

// 脱敏：抹掉疑似密钥与绝对路径
function sanitize(text) {
  let t = String(text || "");
  t = t.replace(/\b(sk-[A-Za-z0-9_-]{8,}|ghp_[A-Za-z0-9]{8,}|gho_[A-Za-z0-9]{8,}|AKIA[A-Z0-9]{12,}|xox[baprs]-[A-Za-z0-9-]{8,})\b/g, "******");
  t = t.replace(/\b[A-Za-z0-9_-]{32,}\b/g, (m) => (m.includes("/") ? m : m)); // 长 token 保留原样（误杀风险），只处理带 key= 的
  t = t.replace(/(api[_-]?key|token|password|secret)\s*[:=]\s*\S+/gi, "$1=******");
  // 绝对路径只留文件名
  t = t.replace(/(~\/|\/)[\w\-./]+/g, (m) => basenameOf(m));
  return t.replace(/\s+/g, " ").trim();
}

export function summarize(lease, opts = {}) {
  const { prefix = "", parallel = 0 } = opts;
  let text = "";
  let level = "L4";

  // L1：显式标题
  if (lease.title && lease.title.trim()) {
    text = lease.title.trim();
    level = "L1";
  }
  // L2：提示词首句
  if (!text && lease.promptSnippet) {
    const s = firstMainSentence(lease.promptSnippet);
    if (s) {
      text = s;
      const ents = extractEntities(lease.promptSnippet).filter((e) => !text.includes(e));
      if (ents.length) text += `（${ents.slice(0, 2).join("、")}）`;
      level = "L2";
    }
  }
  // L3：工具语义模板
  if (!text && lease.argv && lease.argv.length) {
    const t = commandTemplate(lease.argv);
    if (t) { text = t; level = "L3"; }
  }
  // L4：进程兜底
  if (!text) {
    const cmd = basenameOf((lease.argv && lease.argv[0]) || lease.command || "任务");
    const dir = basenameOf(lease.cwd || "");
    text = dir ? `正在执行 ${cmd}（${dir}）` : `正在执行 ${cmd}`;
    level = "L4";
  }

  text = sanitize(text);
  // 多任务：主任务留 108 字，末尾加（+N 项并行）
  const suffix = parallel > 0 ? `（+${parallel} 项并行）` : "";
  const budget = 120 - [...suffix].length;
  let main = [...text];
  if (main.length > budget) main = [...main.slice(0, Math.max(0, budget - 1)), "…"];
  let out = prefix + main.join("") + suffix;
  if ([...out].length > 120) out = [...out].slice(0, 119).join("") + "…";
  return { text: out, level };
}
