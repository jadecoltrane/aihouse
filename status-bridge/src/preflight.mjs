// Advisory only. Review tier, permissions and completion still belong to the pipeline.
const checks = [
  ["dispatch", /派活|派单|接力|任务交接|dispatch|workbench|工作台/i,
    "协作开发", "登记或刷新误发任务，重试时重复执行",
    "用模拟队列分别登记、取消、双击确认、断线重连。前两项零派发，同一请求最多执行一次。核对任务号与接单回执。"],
  ["handoff", /评审|复核|交接|派活|协作|pipeline|dispatch/i,
    "独立复核", "旧版获批或离线被误报为完成",
    "保留初稿，模拟复核中断和旧回执迟到。恢复后只审当前版，展示两位执行者和版本。"],
  ["hair", /头发|刘海|后发|发束|发型|hair/i,
    "技术美术", "单视角消掉亮条，却破坏其他光向或发束体积",
    "固定镜头和曝光，对比正面、侧面、背面与转灯结果。分别关掉提亮和描线层，检查脸、耳后和原贴图。"],
  ["motion", /换装|坐下|穿模|裙摆|衣服|骨骼|服装|坐姿|动作|villaResidents|skinning|outfit/i,
    "角色与动画", "加载时丢失修形，动作过渡穿模",
    "核对加载前后骨骼和修形，再测站立、半坐、坐稳和起身。换装失败要保留原装，离座释放占用。"],
  ["ui", /界面|按钮|导航|手机|工作台|\.tsx\b|\.css\b/i,
    "交互设计", "窄屏遮挡操作或刷新丢失输入",
    "检查窄屏、键盘弹起、失败重试和返回。保留输入与选中项目，检查按钮实际效果。"],
  ["scene", /场景|家具|别墅|灯光|渲染|scene\.tsx|\/house\//i,
    "场景开发", "局部调整影响邻区或手机性能",
    "在同设备同视角比较日夜画面、帧耗时和资源释放，检查相邻区域和家具接触点。"],
  ["private", /权限|记忆|隐私|私聊|数据库|schema|privileged|drizzle/i,
    "数据与权限", "私人内容越界或迁移后无法恢复",
    "用脱敏样例核对无权访问、日志脱敏与恢复路径。不要把私聊或凭据写进仓库。"],
];

export function preflight({spec, plannedFiles, visual} = {}) {
  const input = [spec, ...(Array.isArray(plannedFiles) ? plannedFiles : [])]
    .filter(x => typeof x === "string").join("\n").replaceAll("\\", "/");
  const items = checks.filter(([,pattern]) => pattern.test(input))
    .map(([id,,owner,risk,verify]) => ({id, owner, risk, verify}));
  if (visual === true && !items.some(x => ["scene","hair","ui"].includes(x.id))) {
    items.push({id:"visual", owner:"视觉复核", risk:"只检查了局部效果",
      verify:"同尺寸、同视角对比修改前后和周边画面。记录差异，审美取舍交给 Jade。"});
  }
  return items;
}

export function checklist(items) {
  return [
    "开工提醒（按本步范围选用，不能据此扩大权限、范围或改变审级）",
    "先说明预期结果、可复用实现、影响范围与恢复办法。缺少依据时标明未知。",
    ...items.map(x => "· " + x.owner + "可能遇到的问题是" + x.risk + "。" + x.verify),
    "交付时区分实测、模拟和未验证。复核人核对证据，重复缺陷补回归用例。只把需要取舍的事项交给 Jade。",
  ].join("\n");
}
