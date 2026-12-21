// 开工前风险提示：只提醒，不派单、不改审级、不判定验收。
// 审级、权限与完成判定仍归流程引擎（pipeline-host / pipeline-runner）。
//
// 每踩一次坑，就在 RISKS 里补一条：写清触发词或路径、可能的失败、怎样验证，
// 并在 examples 里放一句会触发它的需求。scripts/check-ai-preflight.mjs 会逐条回归。

/** 中文按子串匹配；英文按整词匹配（允许常见词尾），避免 chair 误中 hair、right 误中 rig。 */
const zh = (...words) => words.map((w) => ({ kind: "zh", w }));
const en = (...words) => words.map((w) => ({ kind: "en", w, rx: new RegExp(`(?:^|[^a-z])${w}(?:s|es|ing|ed|er|ers)?(?![a-z])`, "i") }));

export const RISKS = [
  {
    id: "shading",
    owner: "技术美术",
    title: "光照、阴影与材质",
    keywords: [...zh("阴影", "高光", "明暗", "描线", "描边", "赛璐璐", "光照", "法线", "材质", "色阶", "亮条", "发灰", "发黑"),
      ...en("shader", "shading", "toon", "mtoon", "outline", "normal map", "rim light")],
    paths: [/^client\/src\/house\/materials\.ts$/, /shader/i, /mtoon/i],
    risk: "只在一个镜头和灯向下调好，换灯、换角度或放回全身后变样；靠叠加提亮或描线层盖住结构问题。",
    verify: "固定镜头和曝光，对比修改前后的正面、侧面、背面和转灯结果。每轮只改一个变量，保留关掉新增层的对照图，并在全身同框下复看。",
    docs: ["docs/specs/统一赛璐璐光照-材质阴影规范.md"],
    examples: ["脸上的阴影有点脏", "调整描边粗细"],
    lessons: ["2026-12 头发阴影：新增的整束提亮造成背面宽亮条，新增描线遮罩造成刘海浮线。"],
  },
  {
    id: "hair",
    owner: "技术美术",
    title: "头发",
    keywords: [...zh("头发", "刘海", "后发", "发束", "发型", "发丝", "鬓", "丸子", "卷发", "马尾"), ...en("hair", "bangs")],
    paths: [/(?:^|\/)hair[^/]*$/i, /[a-z]Hair[A-Z.]/],
    risk: "刘海、头顶和后发共用一套参数时，修好一处会让另一处变平或出现碎片阴影；新加的亮条和描线会悬浮在发束上。",
    verify: "刘海、头顶、后发和两侧分开看。和原模型、原贴图对照，确认发束体积来自结构而不是画上去的线。未经 Jade 要求不加高光条、描线或装饰发丝。",
    docs: ["docs/specs/统一赛璐璐光照-材质阴影规范.md"],
    examples: ["帮我改一下刘海阴影", "后发太亮了"],
    lessons: ["2026-12 头发阴影：只调全局法线比例无法让刘海出现横向明暗，需要分区控制。"],
  },
  {
    id: "motion",
    owner: "角色与动画",
    title: "角色、服装与动作",
    keywords: [...zh("换装", "衣服", "服装", "睡衣", "裙", "穿模", "骨骼", "绑定", "修形", "动作", "动画", "坐下", "起身", "走路", "姿势", "坐姿"),
      ...en("outfit", "skinning", "rig", "rigging", "animation", "pose")],
    paths: [/^client\/src\/villaResidents\.ts$/, /^client\/src\/resident[^/]*\.ts$/, /^client\/src\/teamSeats\.ts$/,
      /^client\/src\/house\/(?:residentDoors|settledFaces|indoorLife|villaWalk[^/]*)\.ts$/, /^client\/src\/assets\/models\/[^/]+\.(?:glb|vrm)$/i],
    risk: "加载或优化时丢掉骨骼修形；动作过渡或坐下时衣服穿过家具；换装失败后角色没有衣服可穿。",
    verify: "核对加载前后的骨骼和修形，连续检查站立、走路、半坐、坐稳和起身。换装失败要保留原装，离座要释放座位占用。",
    docs: ["docs/archive/rebuild/characters.md"],
    examples: ["晚上换上睡衣", "坐下时裙子别穿过椅子"],
    lessons: [],
  },
  {
    id: "scene",
    owner: "场景开发",
    title: "别墅场景与性能",
    keywords: [...zh("场景", "别墅", "房间", "客厅", "卧室", "厨房", "浴室", "阁楼", "花园", "庭院", "海岸", "家具", "沙发", "椅子", "床", "桌", "灯光", "夜景", "渲染", "性能", "帧率", "卡顿"),
      ...en("scene", "villa", "furniture", "render", "fps")],
    paths: [/^client\/src\/house\//, /^client\/src\/(?:scene\.tsx|houseConfig\.ts|sceneBudget\.ts|villaPreview\.ts|weather\.ts|cameraView\.ts)$/, /^\.aihouse\/(?:zone-map|as-built-manifest)\.json$/],
    risk: "局部调整影响相邻房间或同类家具，或者让手机变卡、资源没有释放。",
    verify: "同设备、同视角比较日夜画面和帧耗时，检查相邻区域、同类物件和家具接触点。按 AGENTS.md 跑空间检查和该区域已有检查。",
    docs: ["docs/specs/villa-standards.md", "docs/specs/anti-whack-a-mole.md"],
    examples: ["客厅沙发换个颜色", "卧室晚上太暗"],
    lessons: [],
  },
  {
    id: "ui",
    owner: "交互设计",
    title: "界面",
    keywords: [...zh("界面", "按钮", "导航", "手机", "窄屏", "弹窗", "输入框", "页面", "主题", "配色", "字号", "抽屉"), ...en("ui", "button", "layout")],
    paths: [/^client\/src\/(?!scene\.tsx$)[^/]+\.tsx$/, /^client\/src\/[^/]+\.css$/],
    risk: "窄屏或键盘弹起时挡住操作，刷新后丢失输入，按钮效果和文字不一致。",
    verify: "检查窄屏、键盘弹起、失败重试和返回。刷新后保留输入和选中项目，逐个核对按钮的实际效果。",
    docs: ["docs/archive/rebuild/design.md"],
    examples: ["加个按钮", "手机上的导航太挤"],
    lessons: [],
  },
  {
    id: "dispatch",
    owner: "协作开发",
    title: "工作台派活",
    keywords: [...zh("派活", "派单", "发起任务", "接力", "确认按钮", "任务队列", "重复执行"), ...en("dispatch", "queue")],
    paths: [/^client\/src\/Workbench\.tsx$/, /^server\/src\/workbench[^/]*\.(?:ts|mjs)$/,
      /^status-bridge\/src\/(?:dispatch-[^/]+|web-dispatch|web-slot[^/]*|project-dispatch|host-queue|workbench-decisions)\.mjs$/,
      /^status-bridge\/scripts\/(?:dispatch-host|drain-queue)\.mjs$/],
    risk: "登记或刷新时误发任务，双击或重试时同一请求执行两次。",
    verify: "用模拟队列分别测登记、取消、双击确认和断线重连。前两项零派发，同一请求最多执行一次，核对任务号与接单回执。",
    docs: ["docs/rebuild/collaboration.md"],
    examples: ["工作台派活", "确认按钮点两次会怎样"],
    lessons: [],
  },
  {
    id: "handoff",
    owner: "独立复核",
    title: "多 AI 交接与复核",
    keywords: [...zh("评审", "复核", "多 AI", "多个 AI", "协作", "交接单", "任务交接", "离线", "断线", "回执", "接手"), ...en("review", "handoff")],
    paths: [/^status-bridge\/src\/(?:pipeline-runner|pipeline-host|member-adapter|debate-[^/]+)\.mjs$/],
    risk: "旧版本被批准，评审中断或成员离线后被误报为完成。",
    verify: "保留初稿，模拟复核中断和旧回执迟到。恢复后只审当前版本，交付时写明执行者、复核者和版本号。",
    docs: ["WORKFLOW.md"],
    examples: ["多 AI 一起做", "评审掉线后怎么办"],
    lessons: [],
  },
  {
    id: "private",
    owner: "数据与权限",
    title: "记忆、隐私与数据",
    keywords: [...zh("权限", "记忆", "记住", "偏好", "隐私", "私聊", "私密", "数据库", "迁移", "备份", "删除数据", "账号", "密钥"),
      ...en("schema", "migration", "privileged", "token", "drizzle")],
    paths: [/^drizzle\//, /^server\/src\/(?:schema|privileged)\.ts$/, /decision-store/, /^status-bridge\/src\/private-relay\.mjs$/],
    risk: "私人内容越界进入团队资料或公开分支，迁移后数据无法恢复。",
    verify: "用脱敏样例核对无权访问、日志脱敏和恢复路径。私聊和凭据不写进仓库，迁移前确认能回到旧数据。",
    docs: ["DATA-PLAN.md"],
    examples: ["AI 记住我的喜好", "数据备份"],
    lessons: [],
  },
];

const VISUAL_IDS = new Set(["shading", "hair", "motion", "scene", "ui"]);

function cleanFiles(plannedFiles) {
  return (Array.isArray(plannedFiles) ? plannedFiles : [])
    .filter((f) => typeof f === "string" && f.trim())
    .map((f) => f.trim().replaceAll("\\", "/").replace(/^\.\//, ""));
}

/**
 * 根据需求文字和计划改动的路径列出风险。返回的 matched 只含目录里的触发词和计划路径，
 * 不复制需求原文。
 */
export function preflight({ spec, plannedFiles, visual } = {}) {
  const text = typeof spec === "string" ? spec : "";
  const words = text.replace(/([a-z])([A-Z])/g, "$1 $2"); // hairShader -> hair Shader
  const files = cleanFiles(plannedFiles);
  const items = [];
  for (const r of RISKS) {
    const matched = [];
    for (const k of r.keywords) {
      if (k.kind === "zh" ? text.includes(k.w) : k.rx.test(words)) matched.push("关键词：" + k.w);
    }
    for (const f of files) if (r.paths.some((rx) => rx.test(f))) matched.push("路径：" + f);
    if (matched.length) {
      items.push({ id: r.id, owner: r.owner, title: r.title, risk: r.risk, verify: r.verify, docs: [...r.docs], matched: [...new Set(matched)].slice(0, 6) });
    }
  }
  if (visual === true && !items.some((x) => VISUAL_IDS.has(x.id))) {
    items.push({ id: "visual", owner: "视觉复核", title: "画面整体", risk: "只检查了局部效果。",
      verify: "同尺寸、同视角对比修改前后和周边画面，记录差异。审美取舍交给 Jade。", docs: [], matched: ["视觉验收"] });
  }
  return items;
}

/** 给施工和评审成员的开工提醒（纯文本，两边内容相同）。 */
export function checklist(items, impact = null) {
  const lines = [
    "## 开工提醒（按本步范围选用，不能据此扩大权限、范围或改变审级）",
    "先说明预期结果、可复用的现有实现、影响范围和恢复办法。缺少依据时标明未知。",
  ];
  if (!items.length) lines.push("· 没有命中已知风险。仍要看改动文件被谁引用。");
  for (const x of items) {
    lines.push(`· ${x.owner}｜${x.title}。风险：${x.risk}验证：${x.verify}${x.docs.length ? `参考：${x.docs.join("、")}。` : ""}`);
  }
  if (impact && impact.files?.length) {
    for (const f of impact.files) {
      if (!f.exists) lines.push(`· 影响范围：${f.file} 在仓库里还不存在，按新文件处理。`);
      else if (f.dependentCount) lines.push(`· 影响范围：${f.file} 被 ${f.dependentCount} 个文件直接或间接引用，例如 ${f.dependents.slice(0, 4).join("、")}。`);
      else lines.push(`· 影响范围：没有找到引用 ${f.file} 的文件。动态加载和配置引用需要人工确认。`);
    }
    if (impact.checks.length) lines.push(`· 建议运行引用了这些文件的检查：${impact.checks.join("、")}。`);
  }
  lines.push("交付时区分实测、模拟和未验证。复核人核对证据，重复出现的缺陷补回归用例并更新 status-bridge/src/preflight.mjs。只把需要取舍的事项交给 Jade。");
  return lines.join("\n");
}
