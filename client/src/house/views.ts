import * as THREE from "three";
import { ROOM_FOCUS, VIEW_CAMERA, type FloorView, type RoomName } from "../houseConfig";

/**
 * 9 视角 × Group 升降规则（§D3）。
 * 高度均为相对本层完成面：full 满高、cut25 +0.25H、cut35 +0.35H、cut40 +0.40H、hide 隐藏。
 * 0.25s easeOut 插值；电梯井道永不压矮（电梯玻璃透明度日常 0.09、客厅大景 0.08）。
 * 未列出的组默认 full。
 *
 * P1-R2：1F 北墙按 x=0.3 拆成 wall_1f_n_w / wall_1f_n_e，
 * living 只藏东段，西段满高保留；其余视角两段同规则。
 * 屋顶在 daily/show 下始终保持盖合状态，不随相机方位角自动掀开或伸缩。
 * P1-13：3F 山墙/膝墙与茶室已按 shell.ts 拆分组名写规则——
 * wall_3f_n_gable / wall_3f_s_gable、wall_3f_e_knee / wall_3f_w_knee、
 * wall_1f_tea_nw；不再整组压 wall_3f_gables /
 * wall_3f_knees。daily 只藏北山墙＋茶室北/西墙，留南山墙与东墙。
 * P1-R3：focus 不再是 open 的复刻——带房间目标参数（见 ROOM_FOCUS／
 * setFocusRoom／focusRules）：按房间楼层取对应单层规则（f1/f2/f3），
 * 隐藏该房间上方全部楼板与屋顶＋其余楼层，相机飞向房间目标；
 * 无房间目标时才回退全敞开；室外开会走 show 的完整外壳（App.tsx 的
 * 「室外开会」按钮，暂无后端开会事件，按钮即事件入口）。
 * M-R2：茶室北/西实墙 wall_1f_tea_nw 纳入动态判定（open/f1/1F 聚焦时
 * 面向镜头压 +0.25H）；花房（原 wall_1f_sunroom，压降已并入 courtyard）
 * 未纳入——该组把弧玻璃、弧柱、低植带、北界护墙裙绑在同一组里，
 * 整组压矮会连护墙裙/植带一起压扁，须先在 shell.ts 拆组才能动，
 * 故接受现状（见 dynamicNames 注释）。
 * 改法一：茶室改单坡粉瓦顶 roof_tea，
 * daily/open/focus（含 f1/f2/f3 分层规则）一律 hide，show 才露面；
 * 茶室北门已归 wall_1f_tea_nw，随北墙显隐不再悬空。
 */
export type CutRule = "full" | "cut25" | "cut35" | "cut40" | "hide";
export type ViewRules = Partial<Record<string, CutRule>>;

export const VIEW_RULES: Record<FloorView, ViewRules> = {
  // 1 默认日常（背面剖面态，北偏东 az=10.5°）
  daily: {
    wall_1f_n_w: "cut35",
    wall_1f_n_e: "cut35",
    wall_1f_tea_nw: "hide", // 藏北/西实墙，北面看进茶室
    roof_tea: "hide", // 茶室瓦顶藏起，俯视看茶室全区（改法一）
    part_1f_int: "cut40",
    wall_2f_n: "cut35",
    part_2f_int: "cut40",
    wall_3f_n_gable: "hide", // 只藏北山墙，南山墙满高保留
    wall_3f_e_knee: "full", // 膝墙满高封屋顶漏缝，不再压矮
    wall_3f_w_knee: "full",
  },
  // 2 全敞开：面向镜头 2 面外墙压 +0.25H（运行时按相机象限判定，见 applyAzimuth）
  open: {
    part_1f_int: "cut25",
    part_2f_int: "cut25",
    roof_main: "hide", // 压降：屋顶三组已并入 roof_main（roof_west_low/roof_orangerie 不再单列）
    roof_tea: "hide", // 改法一：全敞开同样藏茶室瓦顶
  },
  // 3 观赏（完整外壳）：全部保留
  show: {},
  // 4 单看一楼（1F 外墙面向镜头 2 面动态压矮）
  f1: {
    slab_2f: "hide",
    slab_3f: "hide",
    roof_tea: "hide",
    roof_main: "hide", // 压降：屋顶三组已并入 roof_main
    wall_2f_n: "hide",
    wall_2f_s: "hide",
    wall_2f_e: "hide",
    wall_2f_w: "hide",
    part_2f_int: "hide",
    wall_3f_n_gable: "hide",
    wall_3f_s_gable: "hide",
    wall_3f_e_knee: "hide",
    wall_3f_w_knee: "hide",
    furniture_2f: "hide",
    furniture_3f: "hide",
    part_1f_int: "cut25",
  },
  // 5 单看二楼（2F 外墙面向镜头 2 面动态压矮；庭院/基座隐藏，2F 不悬浮）
  f2: {
    courtyard: "hide", // 压降：花房＋基座已并入 courtyard（wall_1f_sunroom/plinth_base 不再单列）
    courtyard_decor: "hide",
    slab_1f: "hide",
    slab_3f: "hide",
    roof_main: "hide", // 压降：屋顶三组已并入 roof_main
    roof_tea: "hide", // 改法一：focus 2F 房间经 f2 规则同样藏瓦顶
    wall_1f_n_w: "hide",
    wall_1f_n_e: "hide",
    wall_1f_s: "hide",
    wall_1f_e: "hide",
    wall_1f_w: "hide",
    wall_1f_tea: "hide",
    wall_1f_tea_nw: "hide",
    part_1f_int: "hide",
    wall_3f_n_gable: "hide",
    wall_3f_s_gable: "hide",
    wall_3f_e_knee: "hide",
    wall_3f_w_knee: "hide",
    furniture_1f: "hide",
    furniture_3f: "hide",
    part_2f_int: "cut25",
  },
  // 6 单看三楼（山墙/膝墙面向镜头动态压矮；庭院/基座隐藏）
  f3: {
    courtyard: "hide", // 压降：花房＋基座已并入 courtyard
    courtyard_decor: "hide",
    slab_1f: "hide",
    slab_2f: "hide",
    roof_main: "hide", // 压降：屋顶三组已并入 roof_main
    roof_tea: "hide",
    wall_1f_n_w: "hide",
    wall_1f_n_e: "hide",
    wall_1f_s: "hide",
    wall_1f_e: "hide",
    wall_1f_w: "hide",
    wall_1f_tea: "hide",
    wall_1f_tea_nw: "hide",
    part_1f_int: "hide",
    wall_2f_n: "hide",
    wall_2f_s: "hide",
    wall_2f_e: "hide",
    wall_2f_w: "hide",
    part_2f_int: "hide",
    furniture_1f: "hide",
    furniture_2f: "hide",
  },
  // 7 客厅大景（舞台剖面）
  living: {
    wall_1f_e: "hide",
    wall_1f_n_e: "hide", // P1-R2：只藏北墙东段（x > 0.3），西段满高保留
    wall_1f_tea: "hide", // 改法一：藏茶室两组，不挡 az=62° 客餐厅大景
    wall_1f_tea_nw: "hide",
    slab_2f: "hide",
    slab_3f: "hide",
    roof_tea: "hide",
    roof_main: "hide", // 压降：屋顶三组已并入 roof_main
    wall_2f_n: "hide",
    wall_2f_s: "hide",
    wall_2f_e: "hide",
    wall_2f_w: "hide",
    part_2f_int: "hide",
    wall_3f_n_gable: "hide",
    wall_3f_s_gable: "hide",
    wall_3f_e_knee: "hide",
    wall_3f_w_knee: "hide",
    furniture_2f: "hide",
    furniture_3f: "hide",
  },
  // 8 工作室大景（舞台剖面；庭院/基座/主东坡隐藏，电梯只留 2F 段）
  studio: {
    courtyard: "hide", // 压降：花房＋基座已并入 courtyard
    courtyard_decor: "hide",
    wall_1f_n_w: "hide",
    wall_1f_n_e: "hide",
    wall_1f_s: "hide",
    wall_1f_e: "hide",
    wall_1f_w: "hide",
    wall_1f_tea: "hide",
    wall_1f_tea_nw: "hide",
    part_1f_int: "hide",
    slab_1f: "hide",
    wall_2f_n: "hide",
    roof_tea: "hide",
    roof_main: "hide", // 压降：屋顶三组＋子坡已并入 roof_main，工作室整组藏
    slab_3f: "hide",
    wall_3f_n_gable: "hide",
    wall_3f_s_gable: "hide",
    wall_3f_e_knee: "hide",
    wall_3f_w_knee: "hide",
    furniture_1f: "hide",
    furniture_3f: "hide",
  },
  // 9 房间聚焦：无房间目标时回退全敞开；有房间目标时 focusRules 按
  // 房间楼层取对应单层规则（见 focusRules），静态表只留回退值。
  focus: {
    part_1f_int: "cut25",
    part_2f_int: "cut25",
    roof_main: "hide", // 压降：屋顶三组已并入 roof_main
    roof_tea: "hide", // 改法一：无房间目标回退全敞开时同样藏瓦顶
  },
};

/** 电梯井段在各视角的显隐（井道永不压矮，只按层截断显隐）。 */
export const ELEVATOR_SEGMENTS: Record<FloorView, ("elevator_f1" | "elevator_f2" | "elevator_f3")[]> = {
  daily: ["elevator_f1", "elevator_f2", "elevator_f3"],
  open: ["elevator_f1", "elevator_f2", "elevator_f3"],
  show: ["elevator_f1", "elevator_f2", "elevator_f3"],
  f1: ["elevator_f1"],
  f2: ["elevator_f2"],
  f3: ["elevator_f3"],
  living: ["elevator_f1"], // P1-13：客厅大景井段截断至 1F，不再孤立冲天
  studio: ["elevator_f2"], // P1-13：工作室大景井段截断至 2F
  focus: ["elevator_f1", "elevator_f2", "elevator_f3"],
};

/** 房间聚焦目标（P1-R3）：scene.tsx 在飞 focus 前调 setFocusRoom；
 * applyView 按房间楼层取分层规则＋井段；无房间目标（null）时回退全敞开。
 * index.ts 的 setView 只传 view 不传房间，故用模块级暂存衔接，
 * applyView 也接受第 4 个可选参数供直接调用／自检。 */
let pendingFocusRoom: RoomName | null = null;
let activeFocusRoom: RoomName | null = null;
export function setFocusRoom(room: RoomName | null): void {
  pendingFocusRoom = room;
}

/** focus 下某房间的静态规则：取对应单层视角（f1/f2/f3）——隐藏该房间
 * 上方全部楼板与屋顶（slab_2f/slab_3f/roof_tea/三坡屋顶）＋其余
 * 楼层；无房间目标时回退全敞开（VIEW_RULES.focus＝open）。 */
function focusRules(room: RoomName | null): ViewRules {
  if (!room) return VIEW_RULES.focus;
  const floor = ROOM_FOCUS[room].floor;
  return floor === 1 ? VIEW_RULES.f1 : floor === 2 ? VIEW_RULES.f2 : VIEW_RULES.f3;
}

/** focus 下电梯井段：只留目标楼层一段；无房间目标时三段全显。 */
function focusElevatorSegments(
  room: RoomName | null,
): ("elevator_f1" | "elevator_f2" | "elevator_f3")[] {
  if (!room) return ELEVATOR_SEGMENTS.focus;
  const floor = ROOM_FOCUS[room].floor;
  return floor === 1 ? ["elevator_f1"] : floor === 2 ? ["elevator_f2"] : ["elevator_f3"];
}

/** 每组的目标 scale.y 与 visible：cutH 按 fullH 换算，hide 则 visible=false。 */
export function ruleTarget(
  rule: CutRule, fullH: number,
): { scaleY: number; visible: boolean } {
  switch (rule) {
    case "full": return { scaleY: 1, visible: true };
    case "cut25": return { scaleY: Math.min(1, 0.25 / fullH), visible: true };
    case "cut35": return { scaleY: Math.min(1, 0.35 / fullH), visible: true };
    case "cut40": return { scaleY: Math.min(1, 0.4 / fullH), visible: true };
    case "hide": return { scaleY: 1, visible: false };
  }
}

/* ---------- 相机方位角联动（P1-13） ---------- */

/** 外墙水平法线：北 (0,-1)、南 (0,+1)、东 (+1,0)、西 (-1,0)。 */
const WALL_NORMALS: Record<string, [number, number]> = {
  wall_1f_n_w: [0, -1], wall_1f_n_e: [0, -1], wall_1f_s: [0, 1], wall_1f_e: [1, 0], wall_1f_w: [-1, 0],
  wall_2f_n: [0, -1], wall_2f_s: [0, 1], wall_2f_e: [1, 0], wall_2f_w: [-1, 0],
  wall_3f_n_gable: [0, -1], wall_3f_s_gable: [0, 1],
  wall_3f_e_knee: [1, 0], wall_3f_w_knee: [-1, 0],
  // 改法一：茶室北/西实墙按北面判定（北墙门窗＋北门；西墙大拱窗朝西，不单独判定）。
  // M-R6：茶室东实墙按东面判定（v13 实墙迁至东侧 x=+3.60；focus 茶室时相机在东北，面向镜头压 +0.25H）。
  wall_1f_tea_nw: [0, -1],
  wall_1f_tea: [1, 0],
};
const WALLS_1F = ["wall_1f_n_w", "wall_1f_n_e", "wall_1f_s", "wall_1f_e", "wall_1f_w", "wall_1f_tea"];
const WALLS_2F = ["wall_2f_n", "wall_2f_s", "wall_2f_e", "wall_2f_w"];
const WALLS_3F = ["wall_3f_n_gable", "wall_3f_s_gable", "wall_3f_e_knee", "wall_3f_w_knee"];
/** 按视角动态判定面向镜头 2 面外墙的组（其余外墙满高，不再 4 面全压）。 */
const DYNAMIC_WALLS: Record<FloorView, string[]> = {
  daily: [],
  open: [...WALLS_1F, ...WALLS_2F, ...WALLS_3F],
  show: [],
  f1: WALLS_1F,
  f2: WALLS_2F,
  f3: WALLS_3F,
  living: [],
  studio: [],
  focus: [...WALLS_1F, ...WALLS_2F, ...WALLS_3F],
};
/** 日常南北翻转联动的北侧墙组：转到南面（az∈[125°,235°]）自动升起；
 * 屋顶不纳入联动，日常视图下始终保持盖合。 */
const NORTH_GROUPS = [
  "wall_1f_n_w", "wall_1f_n_e", "wall_2f_n", "wall_3f_n_gable", "wall_1f_tea_nw",
  "wall_3f_w_knee", // 西膝墙进恢复表：转到南面同步满高
];

/** 相机方位角（北=0°、-z 为北）→ 相机水平方向（房子→相机）。 */
export function cameraAzimuthDeg(camX: number, camZ: number, targetX: number, targetZ: number): number {
  const az = THREE.MathUtils.radToDeg(Math.atan2(camX - targetX, -(camZ - targetZ)));
  return (az + 360) % 360;
}

function facingRule(name: string, azimuthDeg: number): CutRule {
  const n = WALL_NORMALS[name];
  if (!n) return "full";
  const az = THREE.MathUtils.degToRad(azimuthDeg);
  const camDir: [number, number] = [Math.sin(az), -Math.cos(az)];
  return n[0] * camDir[0] + n[1] * camDir[1] > 0 ? "cut25" : "full";
}

/** 某视角下参与方位角动态判定的组名。focus 按房间楼层只判本层外墙
 * （无房间目标时判三层，与全敞开一致）；open/f1 另含茶室北/西实墙（M-R2）。
 * 花房（原 wall_1f_sunroom，压降已并入 courtyard）不进动态判定：该组把弧玻璃、
 * 弧柱、低植带、北界护墙裙绑在同一组里，整组压矮会连护墙裙/植带一起压扁，
 * 与“留护墙裙/墙脚”相悖；须先在 shell.ts 把玻璃拆成独立组才能动，
 * 故接受现状。 */
function dynamicNames(view: FloorView, room: RoomName | null): string[] {
  if (view === "daily") return NORTH_GROUPS;
  if (view === "focus") {
    const floor = room ? ROOM_FOCUS[room].floor : null;
    const walls = floor === 1 ? WALLS_1F : floor === 2 ? WALLS_2F
      : floor === 3 ? WALLS_3F : DYNAMIC_WALLS.focus; // 无房间目标：三层全判
    const glass = floor === null || floor === 1 ? ["wall_1f_tea_nw"] : [];
    return [...walls, ...glass];
  }
  if (view === "open") return [...DYNAMIC_WALLS.open, "wall_1f_tea_nw"];
  if (view === "f1") return [...DYNAMIC_WALLS.f1, "wall_1f_tea_nw"];
  return DYNAMIC_WALLS[view];
}

/** 某视角＋方位角下某组的动态规则（无动态时返回静态规则）。 */
function dynamicRule(view: FloorView, name: string, azimuthDeg: number, room: RoomName | null): CutRule | null {
  if (view === "daily" && NORTH_GROUPS.includes(name)) {
    const az = ((azimuthDeg % 360) + 360) % 360;
    if (az >= 125 && az <= 235) return "full"; // 转到南面：北墙升起，看完整外壳
    return null; // 北面：用 VIEW_RULES.daily 的静态规则
  }
  if (dynamicNames(view, room).includes(name)) return facingRule(name, azimuthDeg);
  return null;
}

/* ---------- 插值动画（applyView / applyAzimuth 共用一张目标表） ---------- */

type Target = { from: number; to: number; visible: boolean };
let rafId = 0;
let activeGroups: Record<string, THREE.Group> | null = null;
let activeView: FloorView = "daily";
const activeTargets = new Map<THREE.Group, Target>();
/** P0-4：上一次 applyView 的隐藏集（楼层/屋顶组）；仅当它变化时，动画完成才补烘一次阴影图。 */
let lastHiddenSet: Set<string> | null = null;
let pendingShadowRefresh: (() => void) | null = null;

/** P2-2 防闪：压矮墙体时（scale.y < 0.85）自动隐藏窗饰/花箱/壁灯/招牌等高位立面装饰，
 *  防止垂直压缩成纸片导致闪烁；并同步隐藏挂靠在已隐藏/压矮墙体或屋顶上的高柜/壁饰/桁架吊灯，
 *  避免半空悬空或遮挡室内小人。 */
function syncDecorAndLinkedFurniture(groups: Record<string, THREE.Group> | null) {
  if (!groups) return;
  for (const g of Object.values(groups)) {
    const wallIntact = g.visible && g.scale.y >= 0.85;
    for (const child of g.children) {
      if (child.userData.hideWhenCut) {
        child.visible = wallIntact;
      }
      const linked = child.userData.hideWithWall;
      if (typeof linked === "string") {
        const target = groups[linked];
        child.visible = !target || (target.visible && target.scale.y >= 0.85);
      }
    }
  }
}

function animateTargets() {
  cancelAnimationFrame(rafId);
  // 重启动画时从当前 scale.y 续跑，避免未改动的组跳回旧起点。
  for (const [g, t] of activeTargets) t.from = g.scale.y;
  const t0 = performance.now();
  const dur = 250;
  const step = () => {
    const now = performance.now();
    const k = Math.min(1, (now - t0) / dur);
    const ease = 1 - Math.pow(1 - k, 3);
    for (const [g, t] of activeTargets) {
      g.scale.y = t.from + (t.to - t.from) * ease;
      if (k >= 1 && !t.visible) g.visible = false;
    }
    syncDecorAndLinkedFurniture(activeGroups);
    if (k < 1) {
      rafId = requestAnimationFrame(step);
    } else if (pendingShadowRefresh) {
      // P0-4：动画终帧、隐藏集已落定后，单次补烘阴影图（替代首帧同步 needsUpdate
      // 把未隐藏屋顶的死影冻进 daily/open/f1/f2）；applyAzimuth 旋转不触发。
      const cb = pendingShadowRefresh;
      pendingShadowRefresh = null;
      cb();
    }
  };
  rafId = requestAnimationFrame(step);
}

function setTarget(g: THREE.Group, rule: CutRule) {
  const fullH = (g.userData.fullH as number) || 1;
  const t = ruleTarget(rule, fullH);
  if (t.visible) g.visible = true;
  const prev = activeTargets.get(g);
  if (prev && Math.abs(prev.to - t.scaleY) < 1e-4 && prev.visible === t.visible) return false;
  activeTargets.set(g, { from: g.scale.y, to: t.scaleY, visible: t.visible });
  return true;
}

/**
 * 应用视角：0.25s easeOut 插值 scale.y；hide 的组在插值结束时隐藏，
 * 显示的组先恢复 visible 再插值。返回取消函数。
 * focus 可带房间目标（第 4 参数，或先调 setFocusRoom）：有房间时按
 * 房间楼层取分层规则＋井段，无房间时回退全敞开。
 */
export function applyView(
  groups: Record<string, THREE.Group>,
  view: FloorView,
  glassOpacity?: (opacity: number) => void,
  room?: RoomName | null,
  /** P0-4：动画完成且隐藏集变化时调用一次（scene.tsx 补烘阴影图）。 */
  onSettled?: () => void,
): () => void {
  cancelAnimationFrame(rafId);
  activeGroups = groups;
  activeView = view;
  activeFocusRoom = view === "focus" ? (room ?? pendingFocusRoom) : null;
  pendingFocusRoom = activeFocusRoom;
  activeTargets.clear();
  const rules = view === "focus" ? focusRules(activeFocusRoom) : VIEW_RULES[view];
  // P1-R3a：focus 带房间时用房间方位角（ROOM_FOCUS），不用默认 35°——
  // 否则同向切入／重复点选时 setAzimuth 不触发，面向镜头的
  // 外墙满高堵死房间。
  const azimuth = view === "focus" && activeFocusRoom ? ROOM_FOCUS[activeFocusRoom].azimuthDeg : VIEW_CAMERA[view].azimuthDeg;
  for (const [name, g] of Object.entries(groups)) {
    if (g.userData.neverCut) continue;
    if (name.startsWith("elevator_f")) continue; // 井段由 ELEVATOR_SEGMENTS 单独控制
    if (name.startsWith("exterior_")) continue; // 托盘/远景不参与视角升降，视角切换不得复位显隐
    const dyn = dynamicRule(view, name, azimuth, activeFocusRoom);
    setTarget(g, dyn ?? rules[name] ?? "full");
  }
  // 电梯井段显隐（focus 按房间楼层截断）
  const segs = new Set(
    view === "focus" ? focusElevatorSegments(activeFocusRoom) : ELEVATOR_SEGMENTS[view],
  );
  for (const [name, g] of Object.entries(groups)) {
    if (name.startsWith("elevator_f")) g.visible = segs.has(name as never);
  }
  // 电梯玻璃降雾：日常 0.09，客厅大景再降至 0.08（index.ts 回调只调 glassElevator）
  glassOpacity?.(view === "living" ? 0.08 : 0.09);
  // P0-4：算本次隐藏集（hide 规则组＋井段外组）；仅当它相对上次变化时，
  // 才在动画终帧补烘一次阴影图——旋转（applyAzimuth）不重烘。
  const hidden = new Set<string>();
  for (const [name, g] of Object.entries(groups)) {
    if (g.userData.neverCut) continue;
    if (name.startsWith("elevator_f")) {
      if (!segs.has(name as never)) hidden.add(name);
      continue;
    }
    if (name.startsWith("exterior_")) continue;
    const dyn = dynamicRule(view, name, azimuth, activeFocusRoom);
    if ((dyn ?? rules[name] ?? "full") === "hide") hidden.add(name);
  }
  const changed = !lastHiddenSet
    || hidden.size !== lastHiddenSet.size
    || [...hidden].some((n) => !lastHiddenSet!.has(n));
  lastHiddenSet = hidden;
  if (changed && onSettled) pendingShadowRefresh = onSettled;
  syncDecorAndLinkedFurniture(groups);
  animateTargets();
  return () => cancelAnimationFrame(rafId);
}

/**
 * 帧循环接入的方位角联动（scene.tsx 每帧调，az 变化超过阈值才生效）：
 * daily 南北翻转＋open/f1/f2/f3/focus 面向镜头 2 面外墙动态压矮。
 * 只改动态组的插值目标，其余组不动。
 */
export function applyAzimuth(
  groups: Record<string, THREE.Group>,
  view: FloorView,
  azimuthDeg: number,
): void {
  if (!activeGroups || activeGroups !== groups || activeView !== view) return;
  let changed = false;
  const names = dynamicNames(view, activeFocusRoom);
  for (const name of names) {
    const g = groups[name];
    if (!g || g.userData.neverCut) continue;
    const dyn = dynamicRule(view, name, azimuthDeg, activeFocusRoom);
    const rule = dyn ?? (view === "focus" ? focusRules(activeFocusRoom)[name] : VIEW_RULES[view][name]) ?? "full";
    if (setTarget(g, rule)) changed = true;
  }
  if (changed) animateTargets();
}
