// 关键词单一事实源（2026-12-21 统一）：preflight 风险词、领域手册
// 挂载词、敏感分级词、外观词、逐级汇报触发词与各自路径表只在这里
// 定义一份，preflight / pipeline-host / actions 派生使用。改词只改
// 这里；scripts/check-keywords.mjs 盯着别处不许再手抄一份。
// 本文件在 server/src 下，是三方共享内核（服务端、桥、检查共用）。

/** 逐级汇报触发词：成员任务文字含这些词时发 stuck 汇报。 */
export const ESCALATION_KEYWORDS = ["求助", "卡住", "不会", "帮帮我", "需要拍板", "升级", "决定", "你定"];

/** 外观/光照词：外观同族检查与别墅外观手册共用。 */
export const APPEARANCE_WORDS = {
  zh: ["夜景", "夜色", "亮度", "偏亮", "偏暗", "太亮", "太暗", "灯光", "照明", "材质", "反光", "饱和度", "饱和", "色调", "颜色", "色温", "压暗", "调亮", "调暗"],
  en: ["night", "lighting", "material", "brightness", "gloss", "saturation", "color", "colour"],
};

/** 敏感改动词：命中即强制 L2 跨家族复核。 */
export const SENSITIVE_WORDS = ["权限", "拍板", "特权", "密钥", "凭据", "token", "secret", "publish", "发布", "schema", "数据库", "迁移", "数据结构", "表结构", "状态桥", "分发", "流程引擎", "护栏", "回滚", "架构", "重构", "协议变更"];

/** preflight 风险词与路径（按风险 id）。 */
export const RISK_KEYWORDS = {
  shading: { zh: ["阴影", "高光", "明暗", "描线", "描边", "赛璐璐", "光照", "法线", "材质", "色阶", "亮条", "发灰", "发黑"], en: ["shader", "shading", "toon", "mtoon", "outline", "normal map", "rim light"], paths: [/^client\/src\/house\/materials\.ts$/, /shader/i, /mtoon/i] },
  hair: { zh: ["头发", "刘海", "后发", "发束", "发型", "发丝", "鬓", "丸子", "卷发", "马尾"], en: ["hair", "bangs"], paths: [/(?:^|\/)hair[^/]*$/i, /[a-z]Hair[A-Z.]/] },
  motion: { zh: ["换装", "衣服", "服装", "睡衣", "裙", "穿模", "骨骼", "绑定", "修形", "动作", "动画", "坐下", "起身", "走路", "姿势", "坐姿"], en: ["outfit", "skinning", "rig", "rigging", "animation", "pose"], paths: [/^client\/src\/villaResidents\.ts$/, /^client\/src\/resident[^/]*\.ts$/, /^client\/src\/teamSeats\.ts$/, /^client\/src\/house\/(?:residentDoors|settledFaces|indoorLife|villaWalk[^/]*)\.ts$/, /^client\/src\/assets\/models\/[^/]+\.(?:glb|vrm)$/i] },
  scene: { zh: ["场景", "别墅", "房间", "客厅", "卧室", "厨房", "浴室", "阁楼", "花园", "庭院", "海岸", "家具", "沙发", "椅子", "床", "桌", "灯光", "夜景", "渲染", "性能", "帧率", "卡顿"], en: ["scene", "villa", "furniture", "render", "fps"], paths: [/^client\/src\/house\//, /^client\/src\/(?:scene\.tsx|houseConfig\.ts|sceneBudget\.ts|villaPreview\.ts|weather\.ts|cameraView\.ts)$/, /^\.aihouse\/(?:zone-map|as-built-manifest)\.json$/] },
  ui: { zh: ["界面", "按钮", "导航", "手机", "窄屏", "弹窗", "输入框", "页面", "主题", "配色", "字号", "抽屉"], en: ["ui", "button", "layout"], paths: [/^client\/src\/(?!scene\.tsx$)[^/]+\.tsx$/, /^client\/src\/[^/]+\.css$/] },
  dispatch: { zh: ["派活", "派单", "发起任务", "接力", "确认按钮", "任务队列", "重复执行"], en: ["dispatch", "queue"], paths: [/^client\/src\/Workbench\.tsx$/, /^server\/src\/workbench[^/]*\.(?:ts|mjs)$/, /^status-bridge\/src\/(?:dispatch-[^/]+|web-dispatch|workbench-decisions)\.mjs$/, /^status-bridge\/scripts\/(?:dispatch-host|drain-queue)\.mjs$/] },
  handoff: { zh: ["评审", "复核", "多 AI", "多个 AI", "协作", "交接单", "任务交接", "离线", "断线", "回执", "接手"], en: ["review", "handoff"], paths: [/^status-bridge\/src\/(?:pipeline-runner|pipeline-host|member-adapter|debate-[^/]+)\.mjs$/] },
  private: { zh: ["权限", "记忆", "记住", "偏好", "隐私", "私聊", "私密", "数据库", "迁移", "备份", "删除数据", "账号", "密钥"], en: ["schema", "migration", "privileged", "token", "drizzle"], paths: [/^drizzle\//, /^server\/src\/(?:schema|privileged)\.ts$/, /decision-store/, /^status-bridge\/src\/private-relay\.mjs$/] },
};

/** 领域手册挂载词与路径（按手册 id）。 */
export const HANDBOOK_KEYWORDS = {
  "villa-appearance": { words: ["别墅外观", "空间", "夜景", "夜色", "灯光", "照明", "材质", "色调", "亮度", "家具", "庭院", "海岸", "花园", "房间", "视觉验收"], paths: [/^client\/src\/house\//, /^client\/src\/scene\.tsx$/, /^client\/src\/houseConfig\.ts$/, /^\.aihouse\/(?:zone-map|RUBRIC)\.json$/] },
  "workflow-engine": { words: ["工作流", "流程引擎", "审级", "步骤地图", "里程碑", "申诉", "护栏", "直通", "大项目模式", "状态桥", "拍板"], paths: [/^status-bridge\//, /^server\/src\/workbench\.ts$/, /^server\/src\/privileged\.ts$/, /^scripts\/check-pipeline-/] },
  "ui-craft": { words: ["UI 规范", "UE 规范", "用户体验", "交互设计", "手机界面", "工作台界面", "GPS", "色条", "头像", "气泡", "暖色", "呼吸感", "勾选", "历史归档", "抽屉", "卡片样式"], paths: [/^client\/src\/(?:Workbench(?:Team)?|TeamBar|VillaHud|VillaDrawer|VillaSheet|VillaPhone|DailyChat|VillaChat|Agenda|App)\.tsx$/, /^client\/src\/(?:workbench|villaUI|roomJournal|theme)\.css$/, /^client\/src\/workbench\/.+\.tsx$/, /^docs\/specs\/07-villa-functional-ui\.md$/] },
  "docs-rules": { words: ["总方案", "立规矩", "步骤文档", "宪法", "文档精简", "人话版"], paths: [/^docs\/STEPS\.md$/, /^WORKFLOW\.md$/, /^AGENTS\.md$/] },
  "repo-assets": { words: ["模型", "贴图", "素材", "大文件", "资产", "\\.glb", "\\.blend"], paths: [/^public\//, /^client\/src\/assets\//, /^docs\/ASSETS\.md$/, /\.(?:glb|gltf|blend|fbx|obj|hdr|exr|psd|png|jpe?g|webp)$/i] },
};

/** 敏感路径表：命中即强制 L2。 */
export const SENSITIVE_PATHS = [/^server\/src\/privileged\.ts$/, /^server\/src\/workbench\.ts$/, /^server\/src\/workbench-decision-store\.mjs$/, /^server\/src\/actions\.ts$/, /^server\/src\/schema\.ts$/, /^server\/src\/project-auth/, /^server\/src\/debate-git/, /^drizzle\//, /^status-bridge\/src\/pipeline-runner\.mjs$/, /^status-bridge\/src\/pipeline-host\.mjs$/, /^status-bridge\/src\/workbench-decisions\.mjs$/, /^status-bridge\/src\/server\.js$/, /^status-bridge\/scripts\/pipeline\.mjs$/, /^package\.json$/, /^space\.json$/, /^WORKFLOW\.md$/, /^AGENTS\.md$/, /^client\/src\/house\/villaConfig\.ts$/, /^client\/src\/house\/architectureMounts\.ts$/, /(?:^|\/)(?:secrets?|\.env|[^/]*\.(?:pem|key))(?:\.|$)/i];

/** 词表拼成子串正则（中文按子串、英文词原样保留在表里）。 */
export const wordsPattern = (list) => new RegExp(list.join("|"), "i");
