import { createElevatorCutFloor } from "./elevator";
import * as THREE from "three";
import { ROOM_FOCUS, VIEW_CAMERA, type FloorView, type RoomName } from "../houseConfig";

/**
 * 9 视角 × Group 升降规则（§D3）。
 * 高度均为相对本层完成面：full 满高、cut25 +0.25H、cut35 +0.35H、cut40 +0.40H、partition30 内隔断保留三成、hide 隐藏。
 * 0.25s easeOut 插值；电梯井道永不压矮（电梯玻璃透明度日常 0.09、客厅大景 0.08）。
 * 未列出的组默认 full。
 *
 * P1-R2：1F 北墙按 x=0.3 拆成 wall_1f_n_w / wall_1f_n_e，
 * living 只藏东段，西段满高保留；其余视角两段同规则。
 * 主屋顶西坡在 daily/show 下始终盖合；东坡例外（2026-12-21 Jade）：
 * daily 东北侧随左墙页整页下沉淡出（保持形状，不压扁），转南面/show 升回；
 * 茶室瓦顶例外：daily 正面藏起看茶室，转到背面随北侧墙一起补上。
 * P1-13：3F 山墙/膝墙与茶室已按 shell.ts 拆分组名写规则——
 * wall_3f_n_gable / wall_3f_s_gable、wall_3f_e_knee / wall_3f_w_knee、
 * wall_1f_tea_nw；不再整组压 wall_3f_gables /
 * wall_3f_knees。daily 从北侧看入茶室时，三面外墙一起收起。
 * P1-R3：focus 不再是 open 的复刻——带房间目标参数（见 ROOM_FOCUS／
 * focusRules）：按房间楼层取对应单层规则（f1/f2/f3），
 * 隐藏该房间上方全部楼板与屋顶＋其余楼层，相机飞向房间目标；
 * 无房间目标时才回退全敞开；室外开会走 show 的完整外壳（App.tsx 的
 * 「室外开会」按钮，暂无后端开会事件，按钮即事件入口）。
 * M-R2：茶室北/西实墙 wall_1f_tea_nw 纳入动态判定（open/f1/1F 聚焦时
 * 面向镜头压 +0.25H）；花房（原 wall_1f_sunroom，压降已并入 courtyard）
 * 未纳入——该组把弧玻璃、弧柱、低植带、北界护墙裙绑在同一组里，
 * 整组压矮会连护墙裙/植带一起压扁，须先在 shell.ts 拆组才能动，
 * 故接受现状（见 dynamicNames 注释）。
 * 改法一：茶室改单坡粉瓦顶 roof_tea，
 * daily 正面 hide、转到背面随北侧墙补上；open/focus（含 f1/f2/f3
 * 分层规则）一律 hide，show 露面；
 * 茶室北门已归 wall_1f_tea_nw，随北墙显隐不再悬空。
 */
export type CutRule = "full" | "cut25" | "cut35" | "cut40" | "partition30" | "retract" | "hide" | "sink";

/** 中景同步下沉淡出（东墙一、二楼＋东膝墙＋东坡＋北山墙）。
 * 2026-12-21 Jade 否掉压扁：压扁的东坡摊成一块粉色平板盖在
 * 二楼上。sink 保持形状同速下沉 SINK_DEPTH 并淡出，到底隐藏；
 * 退远景/转南面升回原位。墙体部分走 wallBatches 的 per-wall
 * shader（下沉偏移＋抖动淡出），未合批的玻璃与东坡走本文件
 * 的材质克隆淡出（prepareSinkFade）。 */
export const SINK_GROUPS = ["wall_1f_e", "wall_2f_e", "wall_3f_e_knee", "roof_main_e", "wall_3f_n_gable"] as const;
const SINK_DEPTH = 1.15;
export type ViewRules = Partial<Record<string, CutRule>>;

export const VIEW_RULES: Record<FloorView, ViewRules> = {
  // 1 默认日常（背面剖面态，北偏东 az=12°）
  daily: {
    wall_1f_n_w: "retract",
    wall_1f_n_e: "retract",
    // Jade 2026-12-21：双击进房子（中景，相机东北侧）时画面左边的
    // 东墙页整页下沉淡出看清室内，不压扁；退远景 show 升回原位，
    // 中景里转到南面也随北墙一起升回（见 DAILY_RESTORE_GROUPS）。
    wall_1f_e: "sink",
    wall_2f_e: "sink",
    wall_1f_tea_nw: "hide",
    wall_1f_tea: "hide", // 东侧拱饰墙会挡住从东北看进来的视线
    roof_tea: "hide", // 茶室瓦顶藏起，俯视看茶室全区（改法一）
    part_1f_int: "partition30",
    wall_2f_n: "retract", // 露出完整楼板边，不把窗洞压成细缝
    part_2f_int: "partition30",
    wall_3f_n_gable: "sink", // 北山墙与东坡同步，南山墙满高保留
    roof_main_e: "sink", // 左侧东坡随左墙页保持形状下沉淡出，不留粉色平板
    wall_3f_e_knee: "sink", // 东膝墙同页下沉淡出
    wall_3f_w_knee: "full",
  },
  // 2 全敞开：面向镜头 2 面外墙压 +0.25H（运行时按相机象限判定，见 setAzimuth）
  open: {
    part_1f_int: "cut25",
    part_2f_int: "cut25",
    roof_main: "hide", roof_main_e: "hide", // 压降：屋顶三组已并入 roof_main（roof_west_low/roof_orangerie 不再单列）
    roof_tea: "hide", // 改法一：全敞开同样藏茶室瓦顶
  },
  // 3 观赏（完整外壳）：全部保留
  show: {},
  coast: {}, // preserve the full villa in the shoreline panorama
  // 4 单看一楼（1F 外墙面向镜头 2 面动态压矮）
  f1: {
    slab_2f: "hide",
    slab_3f: "hide",
    roof_tea: "hide",
    roof_main: "hide", roof_main_e: "hide", // 压降：屋顶三组已并入 roof_main
    wall_2f_n: "hide",
    wall_2f_s: "hide",
    wall_2f_e: "hide",
    wall_2f_w: "hide",
    part_2f_int: "hide",
    furn_2f: "hide",
    wall_3f_n_gable: "hide",
    wall_3f_s_gable: "hide",
    wall_3f_e_knee: "hide",
    wall_3f_w_knee: "hide",
    furn_3f: "hide",
    part_1f_int: "cut25",
  },
  // 5 单看二楼（2F 外墙面向镜头 2 面动态压矮；庭院/基座隐藏，2F 不悬浮）
  f2: {
    courtyard: "hide", // 压降：花房＋基座＋庭院软装已并入 courtyard
    slab_1f: "hide",
    slab_3f: "hide",
    roof_main: "hide", roof_main_e: "hide", // 压降：屋顶三组已并入 roof_main
    roof_tea: "hide", // 改法一：focus 2F 房间经 f2 规则同样藏瓦顶
    wall_1f_n_w: "hide",
    wall_1f_n_e: "hide",
    wall_1f_s: "hide",
    wall_1f_e: "hide",
    wall_1f_w: "hide",
    wall_1f_tea: "hide",
    wall_1f_tea_nw: "hide",
    part_1f_int: "hide",
    furn_1f: "hide",
    wall_3f_n_gable: "hide",
    wall_3f_s_gable: "hide",
    wall_3f_e_knee: "hide",
    wall_3f_w_knee: "hide",
    furn_3f: "hide",
    part_2f_int: "cut25",
  },
  // 6 单看三楼（山墙/膝墙面向镜头动态压矮；庭院/基座隐藏）
  f3: {
    courtyard: "hide", // 压降：花房＋基座＋庭院软装已并入 courtyard
    slab_1f: "hide",
    slab_2f: "hide",
    roof_main: "hide", roof_main_e: "hide", // 压降：屋顶三组已并入 roof_main
    roof_tea: "hide",
    wall_1f_n_w: "hide",
    wall_1f_n_e: "hide",
    wall_1f_s: "hide",
    wall_1f_e: "hide",
    wall_1f_w: "hide",
    wall_1f_tea: "hide",
    wall_1f_tea_nw: "hide",
    part_1f_int: "hide",
    furn_1f: "hide",
    wall_2f_n: "hide",
    wall_2f_s: "hide",
    wall_2f_e: "hide",
    wall_2f_w: "hide",
    part_2f_int: "hide",
    furn_2f: "hide",
  },
  // 7 客厅大景（舞台剖面）
  living: {
    wall_1f_e: "hide",
    wall_1f_n_e: "full", // 背景保留东北壁炉的实体墙
    wall_1f_s: "cut35", // 从南入镜保留浅窗墙，不遮住右侧座位
    wall_1f_tea: "hide", // 改法一：藏茶室两组，不挡 az=62° 客餐厅大景
    wall_1f_tea_nw: "hide",
    slab_2f: "hide",
    slab_3f: "hide",
    roof_tea: "hide",
    roof_main: "hide", roof_main_e: "hide", // 压降：屋顶三组已并入 roof_main
    wall_2f_n: "hide",
    wall_2f_s: "hide",
    wall_2f_e: "hide",
    wall_2f_w: "hide",
    part_2f_int: "hide",
    furn_2f: "hide",
    wall_3f_n_gable: "hide",
    wall_3f_s_gable: "hide",
    wall_3f_e_knee: "hide",
    wall_3f_w_knee: "hide",
    furn_3f: "hide",
  },
  // 8 工作室大景（舞台剖面；庭院/基座/主东坡隐藏，电梯只留 2F 段）
  studio: {
    courtyard: "hide", // 压降：花房＋基座＋庭院软装已并入 courtyard
    wall_1f_n_w: "hide",
    wall_1f_n_e: "hide",
    wall_1f_s: "hide",
    wall_1f_e: "hide",
    wall_1f_w: "hide",
    wall_1f_tea: "hide",
    wall_1f_tea_nw: "hide",
    part_1f_int: "hide",
    furn_1f: "hide",
    slab_1f: "hide",
    wall_2f_n: "hide",
    roof_tea: "hide",
    roof_main: "hide", roof_main_e: "hide", // 压降：屋顶三组＋子坡已并入 roof_main，工作室整组藏
    slab_3f: "hide",
    wall_3f_n_gable: "hide",
    wall_3f_s_gable: "hide",
    wall_3f_e_knee: "hide",
    wall_3f_w_knee: "hide",
    furn_3f: "hide",
  },
  // 9 房间聚焦：无房间目标时回退全敞开；有房间目标时 focusRules 按
  // 房间楼层取对应单层规则（见 focusRules），静态表只留回退值。
  focus: {
    part_1f_int: "cut25",
    part_2f_int: "cut25",
    roof_main: "hide", roof_main_e: "hide", // 压降：屋顶三组已并入 roof_main
    roof_tea: "hide", // 改法一：无房间目标回退全敞开时同样藏瓦顶
  },
};

/** 电梯井段在各视角的显隐（井道永不压矮，只按层截断显隐）。 */
export const ELEVATOR_SEGMENTS: Record<FloorView, ("elevator_f1" | "elevator_f2" | "elevator_f3")[]> = {
  daily: ["elevator_f1", "elevator_f2", "elevator_f3"],
  open: ["elevator_f1", "elevator_f2", "elevator_f3"],
  show: ["elevator_f1", "elevator_f2", "elevator_f3"],
  coast: ["elevator_f1", "elevator_f2", "elevator_f3"],
  f1: ["elevator_f1"],
  f2: ["elevator_f2"],
  f3: ["elevator_f3"],
  living: ["elevator_f1"], // P1-13：客厅大景井段截断至 1F，不再孤立冲天
  studio: ["elevator_f2"], // P1-13：工作室大景井段截断至 2F
  focus: ["elevator_f1", "elevator_f2", "elevator_f3"],
};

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

/** 每组的目标 scale.y、sink（0 原位、1 下沉淡出到底）与 visible：
 * cutH 按 fullH 换算压矮；sink 不压 scale，保持形状下沉，到底
 * visible=false；hide 直接隐藏（sink 保持当前值，见 setTarget）。 */
export function ruleTarget(
  rule: CutRule, fullH: number,
): { scaleY: number; sink: number; visible: boolean } {
  switch (rule) {
    case "full": return { scaleY: 1, sink: 0, visible: true };
    // Keep the matrix invertible while closing. Hide the last sliver at rest.
    case "retract": return { scaleY: .001, sink: 0, visible: false };
    case "cut25": return { scaleY: Math.min(1, 0.25 / fullH), sink: 0, visible: true };
    case "cut35": return { scaleY: Math.min(1, 0.35 / fullH), sink: 0, visible: true };
    case "partition30": return { scaleY: .30, sink: 0, visible: true };
    case "cut40": return { scaleY: Math.min(1, 0.4 / fullH), sink: 0, visible: true };
    case "sink": return { scaleY: 1, sink: 1, visible: false };
    case "hide": return { scaleY: 1, sink: 0, visible: false };
  }
}

/** 未合批进 wall_batch 的 sink 件（东墙玻璃、东坡四件）材质克隆淡出：
 * 不透明件用抖动 discard（不改透明排序/深度，夜间白漆上限与
 * roomBounce 后续包裹 onBeforeCompile 时 uniform 仍在链上）；
 * 透明玻璃按原 opacity 比例淡。克隆每帧从原共享材质同步
 * color/emissive，昼夜变化照常跟随。返回共享 alpha uniform。 */
function prepareSinkFade(group: THREE.Group): { value: number } {
  const uniform = { value: 1 };
  const clones = new Map<THREE.Material, THREE.Material>();
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return;
    const original = o.material as THREE.Material;
    let clone = clones.get(original);
    if (!clone) {
      clone = original.clone();
      const c = clone as THREE.MeshStandardMaterial;
      const s = original as THREE.MeshStandardMaterial;
      const prior = original.onBeforeCompile;
      const key = original.customProgramCacheKey;
      if (original.transparent) {
        clone.onBeforeCompile = prior;
        clone.customProgramCacheKey = key;
      } else {
        clone.onBeforeCompile = (shader, renderer) => {
          prior.call(original, shader, renderer);
          shader.uniforms.villaSinkAlpha = uniform;
          shader.fragmentShader = "uniform float villaSinkAlpha;\n" + shader.fragmentShader.replace(
            "#include <clipping_planes_fragment>",
            `#include <clipping_planes_fragment>
            if (villaSinkAlpha < 0.999 && fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) > villaSinkAlpha) discard;`,
          );
        };
        clone.customProgramCacheKey = () => key.call(original) + "-villa-sink-fade-v1";
      }
      clone.onBeforeRender = () => {
        if (c.color && s.color) c.color.copy(s.color);
        if (c.emissive && s.emissive) {
          c.emissive.copy(s.emissive);
          c.emissiveIntensity = s.emissiveIntensity;
        }
        if (original.transparent) c.opacity = s.opacity * uniform.value;
        c.visible = s.visible;
      };
      clones.set(original, clone);
    }
    o.material = clone;
  });
  return uniform;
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
  coast: [],
  f1: WALLS_1F,
  f2: WALLS_2F,
  f3: WALLS_3F,
  living: [],
  studio: [],
  focus: [...WALLS_1F, ...WALLS_2F, ...WALLS_3F],
};
/** 日常中景保留南面完整外观，北侧剖面随左右旋转切换侧墙。
 * 东坡与东墙同进退，西坡仍与主屋顶合批，不压扁屋顶。 */
const DAILY_RESTORE_GROUPS = [
  "wall_1f_n_w", "wall_1f_n_e", "wall_2f_n", "wall_3f_n_gable", "wall_1f_tea_nw", "wall_1f_tea",
  "wall_1f_e", "wall_2f_e", "roof_main_e", "wall_3f_e_knee", // 左边东墙页＋东坡＋东膝墙：进中景下沉淡出，转到南面升回
  "roof_tea", // 茶室瓦顶：背面补上，正面藏起看茶室
  "wall_1f_w", "wall_2f_w", "wall_3f_w_knee",
];

/** 相机方位角（北=0°、-z 为北）→ 相机水平方向（房子→相机）。 */
export function cameraAzimuthDeg(camX: number, camZ: number, targetX: number, targetZ: number): number {
  const az = THREE.MathUtils.radToDeg(Math.atan2(camX - targetX, -(camZ - targetZ)));
  return (az + 360) % 360;
}

/** 某视角下参与方位角动态判定的组名。focus 按房间楼层只判本层外墙
 * （无房间目标时判三层，与全敞开一致）；open/f1 另含茶室北/西实墙（M-R2）。
 * 花房（原 wall_1f_sunroom，压降已并入 courtyard）不进动态判定：该组把弧玻璃、
 * 弧柱、低植带、北界护墙裙绑在同一组里，整组压矮会连护墙裙/植带一起压扁，
 * 与“留护墙裙/墙脚”相悖；须先在 shell.ts 把玻璃拆成独立组才能动，
 * 故接受现状。 */
function dynamicNames(view: FloorView, room: RoomName | null): string[] {
  if (view === "daily") return DAILY_RESTORE_GROUPS;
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

/* ---------- 插值动画（setView / setAzimuth 共用一张目标表） ---------- */

type Target = {
  from: number; to: number; fromSink: number; toSink: number;
  visible: boolean; started: number; duration: number;
};
// A small dead band keeps the walls still when a finger or orbit damping
// rocks the camera around a cut boundary. Presets start without history.
function directions(view:FloorView,degrees:number,previous=-1){
  const az=((degrees%360)+360)%360;
  const rad=THREE.MathUtils.degToRad(az);
  const axis=(component:number,prior:number)=>{
    if(previous>=0 && Math.abs(component)<.05234)return prior;
    return Math.sign(component);
  };
  if(view==="daily"){
    // Keep the original south-facing exterior sector. A 3° dead band
    // at both boundaries prevents repeated reversals as damping settles.
    const full=Math.abs(az-180)<=55+(previous<0?0:previous===1?3:-3);
    const side=Math.sin(rad);
    const west=previous<0||previous===1 ? side<0 :
      previous===2 ? side<.05234 : side<-.05234;
    return {x:west?-1:1,z:Math.sign(-Math.cos(rad)),full,key:full?1:west?2:0};
  }
  const x=axis(Math.sin(rad),Math.floor(previous/4)-1);
  const z=axis(-Math.cos(rad),previous%4-1);
  return {x,z,full:false,key:4*(1+x)+(1+z)};
}

/** 每个场景单独持有动画与房间状态，销毁时不影响其他实例。 */
export function createViewController(
  groups: Record<string, THREE.Group>,
  syncWalls: () => void,
  glassOpacity: (opacity: number) => void,
  onSettled?: () => void,
  manual = false,
) {
  let rafId = 0;
  let activeView: FloorView = "daily";
  let activeRules = VIEW_RULES.daily;
  let dynamic = new Set<string>();
  let sector = -1;
  let dirty = false;
  const allTargets = new Map<THREE.Group, Target>();
  const transitions = new Map<THREE.Group, Target>();
  let lastHiddenSet: Set<string> | null = null;
  let pendingShadowRefresh: (() => void) | null = null;
  const linkedFurniture: [THREE.Object3D, THREE.Group][] = [];
  const cutDecor = new Map<THREE.Group, THREE.Object3D[]>();
  const openViewDecor:THREE.Object3D[]=[];
  const entries = Object.entries(groups);
  // sink 组淡出克隆（东坡＋东墙玻璃）；墙体合批部分由 wallBatches
  // 读 userData.sinkAmount/sinkOffset 在 shader 里下沉＋抖动淡出。
  const sinkFade = new Map<THREE.Group, { value: number }>();
  for (const name of SINK_GROUPS) {
    const g = groups[name];
    if (!g) continue;
    g.userData.sinkAmount = 0;
    g.userData.sinkOffset = 0;
    sinkFade.set(g, prepareSinkFade(g));
  }
  function applySink(g: THREE.Group, amount: number) {
    g.userData.sinkAmount = amount;
    g.userData.sinkOffset = -SINK_DEPTH * amount;
    const baseY = (g.userData.baseY as number | undefined) ?? g.position.y;
    g.position.y = baseY + g.userData.sinkOffset;
    const uniform = sinkFade.get(g);
    if (uniform) uniform.value = 1 - amount;
  }
  const shaft=groups.elevator_shaft, car=groups.elevator_car;
  let cutFloor:ReturnType<typeof createElevatorCutFloor>|undefined;
  for (const [,group] of entries) {
    for (const child of group.children) {
      const wall = groups[child.userData.hideWithWall];
      if (wall) linkedFurniture.push([child, wall]);
    }
    openViewDecor.push(...group.children.filter(child=>child.userData.hideInOpenView));
    const decor=group.children.filter(child=>child.userData.hideWhenCut);
    if(decor.length)cutDecor.set(group,decor);
  }

  function ruleFor(name:string, d:ReturnType<typeof directions>): CutRule {
    if(dynamic.has(name)){
      if(activeView==="daily"){
        if(d.full)return "full";
        if(name==="roof_main_e")return d.x>0?"sink":"full";
        const side=WALL_NORMALS[name]?.[0];
        if(side===-1)return d.x<0?"retract":"full";
        if(side===1 && d.x<0)return "full";
      }else{
        const n=WALL_NORMALS[name];
        if(n&&n[0]*d.x+n[1]*d.z>0)return "cut25";
        return "full";
      }
    }
    return activeRules[name] ?? "full";
  }

  function advance(now:number) {
    if(!dirty&&!transitions.size)return false;
    dirty=false;
    for(const [g,t] of transitions){
      const k=Math.min(1,Math.max(0,(now-t.started)/t.duration));
      // 下沉淡出用 smoothstep 起落都缓；压矮保持原 easeOut。
      const ease=t.fromSink!==t.toSink ? k*k*(3-2*k) : 1-(1-k)**3;
      g.scale.y=t.from+(t.to-t.from)*ease;
      if(sinkFade.has(g))applySink(g,t.fromSink+(t.toSink-t.fromSink)*ease);
      if(k>=1){
        if(!t.visible)g.visible=false;
        transitions.delete(g);
      }
      const decor=cutDecor.get(g);
      // sink 时装饰随整页下沉淡出，不提前 pop；压矮时仍按原规则藏。
      if(decor)for(const child of decor)child.visible=g.scale.y>=(child.userData.minCutScale??.5)||(g.userData.sinkAmount??0)>.001;
    }
    // The curved glass and its bars should follow the west cut, not
    // conceal the ground floor after the solid side wall has lowered.
    if(activeView==="daily"){
      const west=groups.wall_1f_w;
      for(const child of openViewDecor)if(child.name==="sunroom_daily_glazing")
        child.visible=!west || west.scale.y>=.85;
    }
    for(const [child,wall] of linkedFurniture)child.visible=wall.visible&&wall.scale.y>=.85&&(wall.userData.sinkAmount??0)<.15;
    syncWalls();
    if(!transitions.size&&pendingShadowRefresh){
      const cb=pendingShadowRefresh;pendingShadowRefresh=null;cb();
    }
    return transitions.size>0;
  }

  function schedule(){
    if(manual||rafId)return;
    rafId=requestAnimationFrame(now=>{
      rafId=0;
      if(advance(now))schedule();
    });
  }

  function setTarget(g:THREE.Group, rule:CutRule, now:number){
    const t=ruleTarget(rule,(g.userData.fullH as number)||1);
    const currentSink=(g.userData.sinkAmount as number|undefined)??0;
    // hide 不动 sink：已下沉淡出的组直接藏，不先升回再消失。
    const toSink=rule==="hide"?currentSink:t.sink;
    const prev=allTargets.get(g);
    if(prev&&prev.to===t.scaleY&&prev.toSink===toSink&&prev.visible===t.visible)return false;
    const next={from:g.scale.y,to:t.scaleY,fromSink:currentSink,toSink,
      visible:t.visible,started:now,duration:currentSink!==toSink?450:250};
    allTargets.set(g,next);
    if(t.visible)g.visible=true;
    if(next.from!==next.to||next.fromSink!==next.toSink||!t.visible&&g.visible)transitions.set(g,next);
    else{transitions.delete(g);if(sinkFade.has(g))applySink(g,toSink);}
    return true;
  }

  function setView(view: FloorView, room: RoomName | null = null) {
    activeView=view;
    // Only the fully open view removes these foreground fittings.
    for(const child of openViewDecor)child.visible=view!=="open";
    const focus=view==="focus"?room:null;
    dynamic=new Set(dynamicNames(view,focus));
    activeRules=view==="focus"?focusRules(focus):VIEW_RULES[view];
    const d=directions(view,view==="focus"&&focus?ROOM_FOCUS[focus].azimuthDeg:VIEW_CAMERA[view].azimuthDeg);
    sector=d.key;
    const now=performance.now();
    const segs=new Set(view==="focus"?focusElevatorSegments(focus):ELEVATOR_SEGMENTS[view]);
    const isolated=segs.size===1;
    const segment=isolated?groups[[...segs][0]!]:undefined;
    // The ground storey already has a solid structural floor under the lift.
    if(shaft&&segment&&segment!==groups.elevator_f1){
      cutFloor??=createElevatorCutFloor();
      cutFloor.position.y=segment.position.y-.016;
      if(cutFloor.parent!==shaft)shaft.add(cutFloor);
    }else cutFloor?.removeFromParent();
    // Do not move the real car for the sake of a cutaway. If it is parked
    // on a hidden storey, it must disappear with that storey.
    if(car)car.visible=!segment||Math.abs(car.position.y-segment.position.y)<.08;
    const hidden=new Set<string>();
    for(const [name,g] of entries){
      if(g.userData.neverCut||name.startsWith("exterior_"))continue;
      if(name.startsWith("elevator_f")){
        g.visible=segs.has(name as never);if(!g.visible)hidden.add(name);
      }else{
        const rule=ruleFor(name,d);
        if(rule==="hide"||rule==="sink"||rule==="retract")hidden.add(name);
        setTarget(g,rule,now);
      }
    }
    glassOpacity(view==="living"?0.08:0.09);
    const changed=!lastHiddenSet||hidden.size!==lastHiddenSet.size||[...hidden].some(n=>!lastHiddenSet!.has(n));
    lastHiddenSet=hidden;
    if(changed&&onSettled)pendingShadowRefresh=onSettled;
    dirty=true;
    schedule();
  }

  function setAzimuth(azimuthDeg:number){
    const d=directions(activeView,azimuthDeg,sector);
    // A wall's cut rule only changes when the camera crosses a side.
    // Orbiting within a quadrant must not scan targets or restart easing.
    if(sector===d.key)return;
    sector=d.key;
    const now=performance.now();
    for(const name of dynamic){
      const g=groups[name];
      if(g&&!g.userData.neverCut&&setTarget(g,ruleFor(name,d),now))dirty=true;
    }
    if(dirty){
      // Recompute the shadow once after the last reversal, even if
      // the floor view stayed the same throughout the orbit.
      if(onSettled)pendingShadowRefresh=onSettled;
      schedule();
    }
  }

  function cancel(){
    if(rafId)cancelAnimationFrame(rafId);
    rafId=0;pendingShadowRefresh=null;dirty=false;
    allTargets.clear();transitions.clear();
    if(cutFloor){
      cutFloor.removeFromParent();
      cutFloor.geometry.dispose();
      cutFloor.material.dispose();
      cutFloor=undefined;
    }
  }
  return { setView, setAzimuth, advance, cancel };
}
