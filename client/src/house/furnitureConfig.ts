import { SUNROOM_SEATING } from "./sunroomLayout";
import { DINING_ENTRY_CONSOLE,DRESSING_SALON,FIRST_FLOOR_PLAN,ROUND_DINING,SALON_ACCENTS } from "./firstFloorLayout";
import type { RoomName } from "../houseConfig";
import { FLOOR_Y } from "./villaConfig";

/**
 * 阶段三 · 数据驱动家具与交互点配置表（furnitureConfig）。
 * 依据：design-framework-v0.4.0.pdf（智能物体接口、footprint 与 slots 严格分离、
 * 坐面/床面高度对齐 Jade 动画契约 Sit/Sleep 落点）。
 *
 * 坐标：世界坐标（1 单位 = 1H，+x 东，+z 南，y 上）。
 * - footprint：不可行走占地包围盒（wall/tabletop/ceiling/rug 设 blocking: false）；
 * - slots：必须位于可行走地面上（严格在 footprint 之外），facingDeg 为完成动作后面朝方向
 *   （0=北 -z，90=东 +x，180=南 +z，270=西 -x）。
 */

export type FurnitureTag =
  | "Work_Meeting"
  | "Work_Desk"
  | "Life_Food"
  | "Life_Sleep"
  | "Life_Fun"
  | "Decor";

export type SlotAction = "Sit" | "Typing" | "Eat" | "Sleep" | "Rest" | "Cooking" | "Talk";

export interface FurnitureSlot {
  id: string;
  x: number;
  /** 站位所在楼面世界 y */
  y: number;
  z: number;
  /** 完成动作后面朝方向（度：0=北, 90=东, 180=南, 270=西） */
  facingDeg: number;
  action: SlotAction;
  /** Sit 臀部落点相对本层楼面高度（H） */
  seatHeight?: number;
  /** Sleep 躺卧落点相对本层楼面高度（H） */
  bedHeight?: number;
}

export interface FurnitureItemConfig {
  id: string;
  name: string;
  room: RoomName | "露台" | "庭院" | "走廊";
  floor: 0 | 1 | 2 | 3;
  tags: FurnitureTag[];
  blocking: boolean;
  footprint: { x0: number; x1: number; z0: number; z1: number; radius?:number };
  slots: FurnitureSlot[];
}

/** 统一坐面／床面相对高度契约（H=1.0 小娃比例，对齐 Sit/Sleep 落点）。 */
export const SEAT_HEIGHTS = {
  chair: 0.34, // 法式餐椅 / 书椅 / 户外椅坐面高度
  sofa: 0.3, // 客厅沙发 / 翼背单椅坐面高度
  cushion: 0.11, // 茶室低坐垫高度
  bed: 0.36, // 4 张普通单人床床面高度（1:1 锁）
} as const;

const {living}=FIRST_FLOOR_PLAN;
const rectangle=(o:{x:number;z:number;w:number;d:number}) =>
  ({x0:o.x-o.w/2,x1:o.x+o.w/2,z0:o.z-o.d/2,z1:o.z+o.d/2});

/** Keep the entire lounge pointed at the wall-mounted north-east mantel. */
export const LIVING_SALON = {
  sofa: { x:living.x, z:living.sofaZ, facingDeg:0, footprint:rectangle({x:living.x,z:living.sofaZ,w:1.30,d:.60}) },
  coffee: { x:living.x, z:living.coffeeZ, rotation:0, footprint:rectangle({x:living.x,z:living.coffeeZ,w:.90,d:.50}) },
  rug: { x:2.78, z:living.coffeeZ+.43, w:1.43, d:1.62 },
  journal: { x:.031, y:.300, z:-.089, rotation:-.23 },
} as const;

/** One source of truth for the journal model, its marker and its tap hit zone. */
const {coffee, journal}=LIVING_SALON;
export const LIVING_JOURNAL_POINT={
  x:coffee.x + Math.cos(coffee.rotation)*journal.x + Math.sin(coffee.rotation)*journal.z,
  y:FLOOR_Y.f1+journal.y+.026,
  z:coffee.z - Math.sin(coffee.rotation)*journal.x + Math.cos(coffee.rotation)*journal.z,
} as const;

/** Isolated geometry prototype, not yet used by runtime slots or room layout. */
export const DINING_LOW_CHAIR_PROTOTYPE = {
  slotId: "dining_seat_w1",
  // Measured seated clearance from the table: back the seat origin off by 0.15H.
  seatedOrigin: { x: 1.805, y: FLOOR_Y.f1, z: -0.45, facingDeg: 90 },
  // North-west side, outside both chair and table. Route not implemented.
  standingApproach: { x: 1.62, y: FLOOR_Y.f1, z: -0.77, facingDeg: 180 },
  seat: { width: 0.30, depth: 0.245, top: 0.28, thickness: 0.03 },
  frame: { width: 0.35, depth: 0.30, thickness: 0.04 },
  // Plate remains fully on the existing 0.56H table, with 0.007H rim clearance.
  plate: { worldX: 2.182, tabletop: 0.56, maxRadius: 0.095, thickness: 0.022 },
  // Point above the actual supported plate. This is not a measured wrist target.
  tableReachAnchor: { x: 2.182, y: FLOOR_Y.f1 + 0.56 + 0.022, z: -0.45 },
} as const;

export const FURNITURE_COLORS = {
  // 温暖木色系
  oakHoney: 0xd8ab74,
  oakWarm: 0xc4915a,
  walnutSoft: 0x996b45,
  creamWood: 0xf7efe2,
  vanillaWood: 0xfdf8ef,
  // 软包织物系（偏浅暖，夜景绝不发炭黑）
  linenCream: 0xf5ecdc,
  linenOat: 0xe6d6be,
  blushPink: 0xebc2cd,
  dustyRose: 0xde9aae,
  sageFabric: 0xaab998,
  butterYellow: 0xf6de9e,
  // 金属与器皿
  brassAntique: 0xd9b36c,
  copperWarm: 0xcf8258,
  ceramicCream: 0xfefaf2,
  ceramicBlue: 0xa7c2d2,
  terracotta: 0xd48e6c,
  // 绿植与书籍
  oliveLeaf: 0x7e9968,
  mintFoliage: 0x99b884,
  bookSpine1: 0xd47b82,
  bookSpine2: 0x8ea98a,
  bookSpine3: 0x8aa7bf,
  bookSpine4: 0xddb26e,
  bookSpine5: 0xc295b2,
  bookSpine6: 0xc98b68,
  // 小配件
  breadCrust: 0xd49652,
  laptopSilver: 0xd8dde4,
  screenGlow: 0xfff0d4,
  corkWarm: 0xd4ad7e,
} as const;

/** v19 厨房北墙仅最西 0.70H 为实墙，灶、烟机、吊柜和操作位共轴。 */
export const STOVE_X = -3.05;

function obstacle(
  id: string, name: string, room: FurnitureItemConfig["room"], floor: FurnitureItemConfig["floor"],
  x0: number, x1: number, z0: number, z1: number,
): FurnitureItemConfig {
  return { id, name, room, floor, tags: ["Decor"], blocking: true, footprint: { x0, x1, z0, z1 }, slots: [] };
}

const f1 = FLOOR_Y.f1;
const f2 = FLOOR_Y.f2;
const f3 = FLOOR_Y.f3;

/** 全屋可交互核心家具清单（供 Step 2 寻路避让与智能物体调度直接读取）。 */
export const FURNITURE_CATALOG: FurnitureItemConfig[] = [
  /* ===================== 1F ===================== */
  {
    id: "kitchen_counter_n",
    name: "法式L型厨房橱柜与灶台",
    room: "厨房",
    floor: 1,
    tags: ["Life_Food"],
    blocking: true,
    footprint: { x0: -3.45, x1: -0.55, z0: -2.79, z1: -2.23 },
    slots: [
      { id: "kitchen_stove_slot", x: STOVE_X, y: f1, z: -1.96, facingDeg: 0, action: "Cooking" },
      { id: "kitchen_sink_slot", x: -2.2, y: f1, z: -1.96, facingDeg: 0, action: "Cooking" },
    ],
  },
  {
    id: "kitchen_fridge",
    name: "法式复古奶油冰箱",
    room: "厨房",
    floor: 1,
    tags: ["Life_Food"],
    blocking: true,
    footprint: { x0: -3.49, x1: -2.89, z0: -1.625, z1: -1.025 },
    slots: [
      { id: "kitchen_fridge_slot", x: -2.61, y: f1, z: -1.325, facingDeg: 270, action: "Eat" },
    ],
  },
  {
    id: "kitchen_island",
    name: "原木法式厨房岛台",
    room: "厨房",
    floor: 1,
    tags: ["Life_Food"],
    blocking: true,
    footprint: { x0: -2.25, x1: -1.35, z0: -1.35, z1: -0.75 },
    slots: [
      { id: "kitchen_island_slot", x: -1.8, y: f1, z: -0.48, facingDeg: 0, action: "Eat" },
    ],
  },
  {
    id: "kitchen_pantry_shelf",
    name: "法式瓶罐开放储物架",
    room: "厨房",
    floor: 1,
    tags: ["Decor"],
    blocking: true,
    footprint: { x0: -2.45, x1: -1.45, z0: 0.14, z1: 0.41 },
    slots: [],
  },
  {
    id: "living_sofa",
    name: "客厅奶油亚麻双人沙发",
    room: "客厅",
    floor: 1,
    tags: ["Life_Fun"],
    blocking: true,
    footprint: LIVING_SALON.sofa.footprint,
    slots: [
      { id: "living_sofa_l", x: LIVING_SALON.sofa.x-.27, y: f1, z: LIVING_SALON.sofa.z-.51, facingDeg: LIVING_SALON.sofa.facingDeg, action: "Sit", seatHeight: SEAT_HEIGHTS.sofa },
      { id: "living_sofa_r", x: LIVING_SALON.sofa.x+.27, y: f1, z: LIVING_SALON.sofa.z-.51, facingDeg: LIVING_SALON.sofa.facingDeg, action: "Sit", seatHeight: SEAT_HEIGHTS.sofa },
    ],
  },
  {
    id: "living_coffee_table",
    name: "客厅原木茶几",
    room: "客厅",
    floor: 1,
    tags: ["Decor"],
    blocking: true,
    footprint: LIVING_SALON.coffee.footprint,
    slots: [],
  },
  {id:"dressing_tufted_chaise",name:"法式换装贵妃榻",room:"客厅",floor:1,tags:["Decor"],blocking:true,footprint:DRESSING_SALON.chaise.footprint,slots:[]},
  {id:"dressing_arched_mirror",name:"白金拱形穿衣镜",room:"客厅",floor:1,tags:["Decor"],blocking:true,footprint:DRESSING_SALON.mirror.footprint,slots:[]},
  {id:"dressing_hat_rack",name:"奶白衣帽架",room:"客厅",floor:1,tags:["Decor"],blocking:true,footprint:DRESSING_SALON.rack.footprint,slots:[]},
  {id:"dressing_warm_floor_lamp",name:"换装角暖光落地灯",room:"客厅",floor:1,tags:["Decor"],blocking:true,footprint:DRESSING_SALON.lamp.footprint,slots:[]},
  {
    id: "dining_table",
    name: "餐厅法式原木长餐桌",
    room: "餐厅",
    floor: 1,
    tags: ["Life_Food"],
    blocking: true,
    footprint: {...rectangle({...FIRST_FLOOR_PLAN.dining,w:ROUND_DINING.diameter,d:ROUND_DINING.diameter}),radius:ROUND_DINING.diameter/2},
    slots: ROUND_DINING.seats.map(s=>({id:s.id,x:FIRST_FLOOR_PLAN.dining.x+s.dx,y:f1,
      z:FIRST_FLOOR_PLAN.dining.z+s.dz,facingDeg:s.face,action:"Eat",seatHeight:.28})),
  },
  {id:"french_dining_entry_console",name:"餐厅奶油白玫瑰条桌",room:"餐厅",floor:1,tags:["Decor"],
    blocking:true,footprint:rectangle(DINING_ENTRY_CONSOLE),slots:[]},
  {id:"salon_tall_lush_plant",name:"壁炉旁高盆栽",room:"客厅",floor:1,tags:["Decor"],
    blocking:true,footprint:SALON_ACCENTS.plant.footprint,slots:[]},
  {id:"salon_rose_armchair",name:"豆沙色扶手单椅",room:"客厅",floor:1,tags:["Decor"],
    blocking:true,footprint:SALON_ACCENTS.chair.footprint,slots:[]},
  {id:"salon_warm_shaded_floor_lamp",name:"奶油布罩落地灯",room:"客厅",floor:1,tags:["Decor"],
    blocking:true,footprint:SALON_ACCENTS.lamp.footprint,slots:[]},
  {
    id:"sunroom_armchair", name:"花房奶油藤编吊篮", room:"花房", floor:1,
    tags:["Life_Fun"], blocking:true, footprint:SUNROOM_SEATING.chair.footprint,
    slots:[{id:"sunroom_chair_slot", x:SUNROOM_SEATING.chair.approach.x, y:f1,
      z:SUNROOM_SEATING.chair.approach.z, facingDeg:SUNROOM_SEATING.chair.facing,
      action:"Rest", seatHeight:SUNROOM_SEATING.chair.seatHeight}],
  },
  {
    id: "tea_low_table",
    name: "茶室浅奶油木低矮茶桌",
    room: "茶室",
    floor: 1,
    tags: ["Life_Fun", "Life_Food"],
    blocking: true,
    footprint: { x0: 0.65, x1: 1.55, z0: -4.3, z1: -3.7 },
    slots: [
      // 保留旧 ID，实体位置按 v13 改为东西向。
      { id: "tea_cushion_n", x: 0.375, y: f1, z: -4, facingDeg: 90, action: "Rest", seatHeight: SEAT_HEIGHTS.cushion },
      { id: "tea_cushion_s", x: 1.825, y: f1, z: -4, facingDeg: 270, action: "Rest", seatHeight: SEAT_HEIGHTS.cushion },
    ],
  },
  {
    id: "tea_cabinet",
    name: "茶室浅木矮茶柜",
    room: "茶室",
    floor: 1,
    tags: ["Decor"],
    blocking: true,
    footprint: { x0: 3.025, x1: 3.495, z0: -4.45, z1: -3.55 },
    slots: [],
  },

  obstacle("sunroom_table", "花房甜品台", "花房", 1, -1.80, -1.32, .635, 1.085),
  obstacle("sunroom_swing_side_table", "花房吊篮小边几", "花房", 1, -1.779, -1.481, 1.681, 1.979),

  /* ===================== 2F ===================== */
  {
    id: "studio_work_table",name:"工作室4人法式办公长桌",room:"工作室",floor:2,tags:["Work_Desk"],blocking:true,
    footprint:{x0:-2.67,x1:-.87,z0:-1.582,z1:-.682},
    slots: [
      { id:"desk_n1",x:-2.22,y:f2,z:-1.822,facingDeg:180,action:"Typing",seatHeight:.283 },
      { id:"desk_n2",x:-1.32,y:f2,z:-1.822,facingDeg:180,action:"Typing",seatHeight:.283 },
      { id:"desk_s1",x:-2.22,y:f2,z:-.442,facingDeg:0,action:"Typing",seatHeight:.283 },
      { id:"desk_s2",x:-1.32,y:f2,z:-.442,facingDeg:0,action:"Typing",seatHeight:.283 },
    ],
  },
  obstacle("studio_bookcase_nw","西北拱形陈列柜","工作室",2,-3.481,-2.799,-2.744,-2.461),
  obstacle("studio_bookcase_ne","窗下书柜","工作室",2,-2.166,-1.174,-2.748,-2.46),
  {
    id:"studio_reading_chair",name:"露台旁粉色阅读椅",room:"走廊",floor:2,tags:["Life_Fun"],blocking:true,
    footprint:{x0:.603,x1:1.227,z0:1.097,z1:1.753},
    slots:[{id:"studio_lounge_slot",x:.41,y:f2,z:1.62,facingDeg:281,action:"Rest",seatHeight:.303}],
  },
  {
    id:"study_armchair",name:"露台旁亚麻阅读椅",room:"走廊",floor:2,tags:["Life_Fun"],blocking:true,
    footprint:{x0:.544,x1:1.156,z0:.217,z1:.863},
    slots:[{id:"study_chair_slot",x:.34,y:f2,z:.615,facingDeg:261,action:"Rest",seatHeight:.303}],
  },
  obstacle("study_bookcase","北窗下矮书柜","书房",2,1.874,2.866,-2.748,-2.46),
  {
    id: "bed_a1",
    name: "卧室A法式单人床1",
    room: "卧室A",
    floor: 2,
    tags: ["Life_Sleep"],
    blocking: true,
    footprint: { x0: 2.38, x1: 3.48, z0: 0.05, z1: 0.75 },
    slots: [
      { id: "bed_a1_slot", x: 2.15, y: f2, z: 0.4, facingDeg: 270, action: "Sleep", bedHeight: SEAT_HEIGHTS.bed },
    ],
  },
  {
    id: "bed_a2",
    name: "卧室A法式单人床2",
    room: "卧室A",
    floor: 2,
    tags: ["Life_Sleep"],
    blocking: true,
    footprint: { x0: 2.38, x1: 3.48, z0: 1.18, z1: 1.88 },
    slots: [
      { id: "bed_a2_slot", x: 2.15, y: f2, z: 1.53, facingDeg: 270, action: "Sleep", bedHeight: SEAT_HEIGHTS.bed },
    ],
  },
  {
    id: "terrace_bistro_table",
    name: "2F弧形露台咖啡圆桌",
    room: "露台",
    floor: 2,
    tags: ["Life_Fun"],
    blocking: true,
    footprint: { x0: -2.55, x1: -1.95, z0: 1.35, z1: 1.95 },
    slots: [
      { id: "terrace_seat_w", x: -2.72, y: f2, z: 1.65, facingDeg: 90, action: "Sit", seatHeight: SEAT_HEIGHTS.chair },
      { id: "terrace_seat_e", x: -1.78, y: f2, z: 1.65, facingDeg: 270, action: "Sit", seatHeight: SEAT_HEIGHTS.chair },
    ],
  },

  obstacle("studio_pouf","阅读脚凳","走廊",2,.209,.561,1.135,1.497),
  obstacle("studio_basket","工作室收纳篮","工作室",2,-3.34,-3.06,-.31,-.03),
  // Tight post + foot footprint: the 0.36H circular top fits between the angled chair backs.
  obstacle("study_side_table","阅读圆几","走廊",2,.923,1.127,.866,1.094),
  obstacle("study_upright","立式钢琴","书房",2,2.965,3.39,-2.08,-1.08),
  obstacle("study_bench","琴凳","书房",2,2.52,2.82,-1.81,-1.35),
  obstacle("nightstand_a", "卧室 A 床头柜", "卧室A", 2, 3.12, 3.48, 0.79, 1.13),
  obstacle("hall_chest","西北窗下花灯斗柜","工作室",2,-1.041,-.219,-2.773,-2.439),

  /* ===================== 3F 阁楼 ===================== */
  {
    id: "bed_b1",
    name: "阁楼法式单人床1",
    room: "卧室B",
    floor: 3,
    tags: ["Life_Sleep"],
    blocking: true,
    footprint: { x0: 0.32, x1: 1.42, z0: 0.25, z1: 0.95 },
    slots: [
      { id: "bed_b1_slot", x: 1.62, y: f3, z: 0.6, facingDeg: 90, action: "Sleep", bedHeight: SEAT_HEIGHTS.bed },
    ],
  },
  {
    id: "bed_b2",
    name: "阁楼法式单人床2",
    room: "卧室B",
    floor: 3,
    tags: ["Life_Sleep"],
    blocking: true,
    footprint: { x0: 2.38, x1: 3.48, z0: 0.25, z1: 0.95 },
    slots: [
      { id: "bed_b2_slot", x: 2.18, y: f3, z: 0.6, facingDeg: 270, action: "Sleep", bedHeight: SEAT_HEIGHTS.bed },
    ],
  },
  {
    id: "attic_reading_chair",
    name: "阁楼亚麻休闲椅",
    room: "卧室B",
    floor: 3,
    tags: ["Life_Fun"],
    blocking: true,
    footprint: { x0: 2.06, x1: 2.9, z0: -2.27, z1: -1.43 },
    slots: [
      { id: "attic_chair_slot", x: 1.85, y: f3, z: -1.75, facingDeg: 320, action: "Rest", seatHeight: SEAT_HEIGHTS.sofa },
    ],
  },

  obstacle("attic_low_shelf", "阁楼矮书柜", "卧室B", 3, 3.13, 3.44, -2.545, -1.355),
  obstacle("attic_plant_lift", "阁楼电梯旁绿植", "卧室B", 3, .385,.555,-1.035,-.865),
  obstacle("attic_plant_shelf", "阁楼书柜旁绿植", "卧室B", 3, 3.205,3.375,-1.135,-.965),
  obstacle("attic_side_table", "阁楼阅读小边几", "卧室B", 3, 2.43,2.69,-1.32,-1.06),
  obstacle("attic_floor_lamp", "阁楼落地灯", "卧室B", 3, 2.74,2.92,-2.54,-2.36),
  obstacle("attic_cushion_w", "阁楼粉色坐垫", "卧室B", 3, 1.195,1.485,1.525,1.815),
  obstacle("attic_cushion_e", "阁楼鹅黄坐垫", "卧室B", 3, 2.255,2.545,1.555,1.845),
  obstacle("attic_bench", "阁楼长凳", "卧室B", 3, 1.455, 2.295, 2.41, 2.75),
  obstacle("nightstand_b1", "阁楼西床头柜", "卧室B", 3, 0.34, 0.70, 1.07, 1.41),
  obstacle("nightstand_b2", "阁楼东床头柜", "卧室B", 3, 3.10, 3.46, 1.07, 1.41),

  /* ===================== 室外庭院 ===================== */
  {
    id: "courtyard_meeting_table",
    name: "东南露台遮阳伞会议餐桌",
    room: "庭院",
    floor: 0,
    tags: ["Work_Meeting", "Life_Food"],
    blocking: true,
    footprint: { x0: 2.77, x1: 3.93, z0: 4.97, z1: 6.13 },
    slots: [
      { id: "meeting_ne", x: 3.95, y: 0.05, z: 4.95, facingDeg: 225, action: "Sit", seatHeight: SEAT_HEIGHTS.chair },
      { id: "meeting_se", x: 3.95, y: 0.05, z: 6.15, facingDeg: 315, action: "Sit", seatHeight: SEAT_HEIGHTS.chair },
      { id: "meeting_sw", x: 2.75, y: 0.05, z: 6.15, facingDeg: 45, action: "Sit", seatHeight: SEAT_HEIGHTS.chair },
      { id: "meeting_nw", x: 2.75, y: 0.05, z: 4.95, facingDeg: 135, action: "Sit", seatHeight: SEAT_HEIGHTS.chair },
    ],
  },
];

/** 软垫、座椅的位置和朝向直接复用交互表，避免建模和调度各维护一份坐标。 */
export function seatsOf(id: string): FurnitureSlot[] {
  const item = FURNITURE_CATALOG.find((entry) => entry.id === id);
  if (!item?.slots.length) throw new Error(`Missing seats for ${id}`);
  return item.slots;
}

/** 椅子局部正面为 +Z，配置表 0° 为 -Z，90° 为 +X。 */
export function seatRotation(slot: Pick<FurnitureSlot, "facingDeg">): number {
  return (180 - slot.facingDeg) * Math.PI / 180;
}
