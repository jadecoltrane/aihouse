import { ATTIC_BATH_LAYOUT } from "./atticBathLayout";
import { F2_WARDROBE } from "./secondFloorWardrobe";
import { KITCHEN_LAYOUT, KITCHEN_TARGETS } from "./kitchenLayout";
import { ATTIC_BEDROOM } from "./atticBedroomLayout";
import { ATTIC_WINDOW_NOOK } from "./atticWindowNookLayout";
import { F2_SUITE, loungePlacement } from "./secondFloorSuite";
import { F2_CLOSET } from "./walkInCloset";
import { PIANO_NOOK } from "./pianoLayout";
import { SUNROOM_SEATING } from "./sunroomLayout";
import { DRESSING_SALON, FIRST_FLOOR_PLAN, ROUND_DINING, LIVING_SECTIONAL, DINING_SEAT_HEIGHT } from "./firstFloorLayout";
import type { RoomName } from "../houseConfig";
import { FLOOR_Y, LAYOUT } from "./villaConfig";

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
  /** Dedicated beds have a resident. The shared chaise has none. */
  resident?: "chii"|"gemini"|"gpt"|"grok";
  /** Physical cushion center; the slot x/z remains the approach on walkable floor. */
  seatTarget?: { x:number; y:number; z:number };
  /** Reach point on the rendered fixture, independent of the walkable standing slot. */
  interactTarget?: { x:number; y:number; z:number };
  /** Physical coverlet center. x/z above still names the walkable approach. */
  lieTarget?: { x:number; y:number; z:number };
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
  chair: 0.34, // 书椅 / 户外椅坐面高度（餐厅独立用 DINING_SEAT_HEIGHT）
  sofa: 0.3, // 客厅沙发 / 翼背单椅坐面高度
  cushion: 0.11, // 茶室低坐垫高度
  bed: 0.36, // 4 张普通单人床床面高度（1:1 锁）
} as const;

const {living}=FIRST_FLOOR_PLAN;
const rectangle=(o:{x:number;z:number;w:number;d:number}) =>
  ({x0:o.x-o.w/2,x1:o.x+o.w/2,z0:o.z-o.d/2,z1:o.z+o.d/2});

/** Lounge foot traffic and placed props read the same render coordinates. */
export const LIVING_SALON = {
  sofa: { x:living.x, z:living.sofaZ, facingDeg:0, footprint:LIVING_SECTIONAL.front },
  coffee: { ...LIVING_SECTIONAL.coffee, rotation:0, footprint:rectangle(LIVING_SECTIONAL.coffee) },
  rug: LIVING_SECTIONAL.rug,
  journal: { x:.010, y:.283, z:-.107, rotation:-.23 },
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
  seat: { width: 0.30, depth: 0.245, top: DINING_SEAT_HEIGHT, thickness: 0.03 },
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
  brassAntique: 0xe2d5e1,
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
export const STOVE_X = KITCHEN_LAYOUT.range.x;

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
    name: "奶油法式橱柜与珐琅燃气灶",
    room: "厨房",
    floor: 1,
    tags: ["Life_Food"],
    blocking: true,
    footprint: { ...KITCHEN_LAYOUT.counter, z1:-2.19 },
    slots: [
      { id: "kitchen_stove_slot", x: STOVE_X, y: f1, z: -1.96, facingDeg: 0, action: "Cooking", interactTarget:KITCHEN_TARGETS.stove },
      { id: "kitchen_sink_slot", x: KITCHEN_LAYOUT.sink.x, y: f1, z: -1.96, facingDeg: 0, action: "Cooking", interactTarget:KITCHEN_TARGETS.sink },
    ],
  },
  {
    id: "kitchen_fridge",
    name: "樱花粉法式复古冰箱",
    room: "厨房",
    floor: 1,
    tags: ["Life_Food"],
    blocking: true,
    footprint: KITCHEN_LAYOUT.fridge.footprint,
    slots: [
      { id: "kitchen_fridge_slot", x: -2.61, y: f1, z: -1.325, facingDeg: 270, action: "Eat", interactTarget:KITCHEN_TARGETS.fridge },
    ],
  },
  {
    id: "kitchen_island",
    name: "奶油石面小岛台",
    room: "厨房",
    floor: 1,
    tags: ["Life_Food"],
    blocking: true,
    footprint: KITCHEN_LAYOUT.island.footprint,
    slots: [
      { id: "kitchen_island_slot", x: KITCHEN_LAYOUT.island.x, y: f1, z: -0.48, facingDeg: 0, action: "Eat", interactTarget:KITCHEN_TARGETS.island },
    ],
  },
  {
    id: "kitchen_pantry_shelf",
    name: "法式瓶罐开放储物架",
    room: "厨房",
    floor: 1,
    tags: ["Decor"],
    blocking: true,
    footprint: KITCHEN_LAYOUT.pantry.footprint,
    slots: [],
  },
  obstacle("f1_guest_powder_nook", "一楼客用精致洗手间", "走廊", 1, -0.34, 0.42, -2.82, -1.82),
  {
    id: "living_sofa",
    name: "客厅法式奶油 L 型沙发",
    room: "客厅",
    floor: 1,
    tags: ["Life_Fun"],
    blocking: true,
    footprint: LIVING_SECTIONAL.front,
    slots: LIVING_SECTIONAL.seats.map(seat=>({
      id:seat.id,...seat.approach,y:f1,facingDeg:seat.facingDeg,action:"Sit",seatHeight:seat.id==="living_sofa_chaise"?LIVING_SECTIONAL.chaise.top:LIVING_SECTIONAL.seatHeight,
      seatTarget:{x:seat.x,y:f1+(seat.id==="living_sofa_chaise"?LIVING_SECTIONAL.chaise.top:LIVING_SECTIONAL.seatHeight),z:seat.z},
    })),
  },
  {id:"living_sectional_return",name:"奶油沙发开放贵妃位",room:"客厅",floor:1,tags:["Life_Fun","Life_Sleep"],
    blocking:true,footprint:LIVING_SECTIONAL.return,slots:[{
      id:"living_chaise_lie",...LIVING_SECTIONAL.chaiseLie.approach,y:f1,facingDeg:LIVING_SECTIONAL.chaiseLie.facingDeg,
      action:"Sleep",bedHeight:LIVING_SECTIONAL.chaise.top,
      lieTarget:{x:LIVING_SECTIONAL.chaiseLie.x,y:f1+LIVING_SECTIONAL.chaise.top,z:LIVING_SECTIONAL.chaiseLie.z},
    }]},
  {
    id: "living_coffee_table",
    name: "白金大理石椭圆茶几",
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
    name: "四人法式圆餐桌",
    room: "餐厅",
    floor: 1,
    tags: ["Life_Food"],
    blocking: true,
    footprint: {...rectangle({...FIRST_FLOOR_PLAN.dining,w:ROUND_DINING.diameter,d:ROUND_DINING.diameter}),radius:ROUND_DINING.diameter/2},
    slots: ROUND_DINING.seats.map(s=>({id:s.id,x:FIRST_FLOOR_PLAN.dining.x+s.dx,y:f1,
      z:FIRST_FLOOR_PLAN.dining.z+s.dz,facingDeg:s.face,action:"Eat",seatHeight:DINING_SEAT_HEIGHT})),
  },
  {id:"salon_warm_shaded_floor_lamp",name:"靠墙白金百褶落地灯",room:"客厅",floor:1,tags:["Decor"],
    blocking:true,footprint:LIVING_SECTIONAL.lamp.footprint,slots:[]},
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
  ...([
    {id:"studio_reading_chair",name:"露台旁粉色阅读椅",slotId:"studio_lounge_slot",chair:F2_SUITE.chairs.rose},
    {id:"study_armchair",name:"露台旁亚麻阅读椅",slotId:"study_chair_slot",chair:F2_SUITE.chairs.linen},
  ] as const).map(({id,name,slotId,chair}):FurnitureItemConfig=>{
    const {footprint,seat,approach}=loungePlacement(chair);
    const seatHeight=F2_SUITE.chairBase+F2_SUITE.cushionHeight;
    return {id,name,room:"走廊",floor:2,tags:["Life_Fun"],blocking:true,footprint,
      slots:[{id:slotId,...approach,y:f2,facingDeg:chair.facingDeg,action:"Rest",seatHeight,
        seatTarget:{...seat,y:f2+seatHeight}}]};
  }),
  /* ---------- 2F 东南法式衣帽间 ---------- */
  {
    id: "closet_jewelry_island", name: "衣帽间玻璃首饰中岛", room: "衣帽间", floor: 2,
    tags: ["Decor"], blocking: true, footprint: F2_CLOSET.island.footprint, slots: [],
  },
  {
    id: "closet_dress_rack", name: "衣帽间开放式法式挂衣柜", room: "衣帽间", floor: 2,
    tags: ["Decor"], blocking: true, footprint: F2_CLOSET.dressRack.footprint, slots: [],
  },
  {
    id: "closet_vanity_table", name: "窗下法式梳妆台", room: "衣帽间", floor: 2,
    tags: ["Decor"], blocking: true, footprint: F2_CLOSET.vanity.footprint, slots: [],
  },
  {
    id: "closet_vanity_stool", name: "丝绒拉扣梳妆圆凳", room: "衣帽间", floor: 2,
    tags: ["Life_Fun"], blocking: true, footprint: F2_CLOSET.vanityStool.footprint,
    slots: [{
      id: "closet_vanity_slot",
      x: F2_CLOSET.vanityStool.approach.x,
      y: f2,
      z: F2_CLOSET.vanityStool.approach.z,
      facingDeg: F2_CLOSET.vanityStool.facingDeg,
      action: "Rest",
      seatHeight: F2_CLOSET.vanityStool.seatHeight,
      seatTarget: { x: F2_CLOSET.vanityStool.x, y: f2 + F2_CLOSET.vanityStool.seatHeight, z: F2_CLOSET.vanityStool.z },
    }],
  },
  {
    id: "closet_bag_tower", name: "手袋与帽盒精品展示塔", room: "衣帽间", floor: 2,
    tags: ["Decor"], blocking: true, footprint: F2_CLOSET.bagTower.footprint, slots: [],
  },
  {
    id: "closet_full_mirror", name: "香槟金拱形落地穿衣镜", room: "衣帽间", floor: 2,
    tags: ["Decor"], blocking: true, footprint: F2_CLOSET.fullMirror.footprint, slots: [],
  },
  {
    id: "closet_dress_form", name: "法式亚麻人台模特", room: "衣帽间", floor: 2,
    tags: ["Decor"], blocking: true, footprint: F2_CLOSET.dressForm.footprint, slots: [],
  },
  {
    id: "terrace_bistro_table",
    name: "2F弧形露台咖啡圆桌",
    room: "露台",
    floor: 2,
    tags: ["Life_Fun"],
    blocking: true,
    footprint: { x0: -2.72, x1: -2.12, z0: 1.42, z1: 2.02 },
    slots: [
      { id: "terrace_seat_w", x: -2.89, y: f2, z: 1.72, facingDeg: 90, action: "Sit", seatHeight: SEAT_HEIGHTS.chair },
      { id: "terrace_seat_e", x: -1.95, y: f2, z: 1.72, facingDeg: 270, action: "Sit", seatHeight: SEAT_HEIGHTS.chair },
    ],
  },

  obstacle("studio_basket","工作室收纳篮","工作室",2,-3.34,-3.06,-.31,-.03),
  {id:"study_side_table",name:"阅读圆几",room:"走廊",floor:2,tags:["Decor"],blocking:true,
    footprint:{...rectangle({...F2_SUITE.sideTable,w:F2_SUITE.sideTable.diameter,d:F2_SUITE.sideTable.diameter}),
      radius:F2_SUITE.sideTable.diameter/2},slots:[]},
  {
    id:"study_baby_grand",name:"珍珠白三角钢琴",room:"书房",floor:2,tags:["Life_Fun"],blocking:true,
    footprint:PIANO_NOOK.bodyBounds,
    slots:[{
      id:"study_piano_slot",...PIANO_NOOK.approach,facingDeg:PIANO_NOOK.facingDeg,action:"Sit",
      seatHeight:PIANO_NOOK.seatHeight,seatTarget:PIANO_NOOK.seat,interactTarget:PIANO_NOOK.keyboard,
    }],
  },
  {id:"study_bench",name:"粉色丝绒琴凳",room:"书房",floor:2,tags:["Decor"],blocking:true,footprint:PIANO_NOOK.benchBounds,slots:[]},
  obstacle("study_piano_lamp","钢琴旁复古落地灯","书房",2,
    PIANO_NOOK.lamp.x-PIANO_NOOK.lamp.r,PIANO_NOOK.lamp.x+PIANO_NOOK.lamp.r,
    PIANO_NOOK.lamp.z-PIANO_NOOK.lamp.r,PIANO_NOOK.lamp.z+PIANO_NOOK.lamp.r),
  {id:"second_floor_french_wardrobe",name:"二楼法式雕花双门衣柜",
    room:"衣帽间",floor:2,tags:["Decor"],blocking:true,footprint:F2_WARDROBE.footprint,slots:[]},
  obstacle("hall_chest","西北窗下花灯斗柜","工作室",2,-1.041,-.219,-2.773,-2.439),

  /* ===================== 3F 阁楼睡房（四人专属床位） ===================== */
  ...ATTIC_BEDROOM.beds.map((bed):FurnitureItemConfig=>{
    const h=ATTIC_BEDROOM.sleepSurface;
    const bedMeta: Record<typeof bed.identity, { id: string; name: string }> = {
      gpt: { id: "bed_b1", name: "GPT 的晨光床" },
      grok: { id: "bed_b2", name: "Grok 的星光床" },
      chii: { id: "bed_a1", name: "小叽的玫瑰床" },
      gemini: { id: "bed_a2", name: "Gemini 的晴空床" },
    };
    const { id, name } = bedMeta[bed.identity];
    return {id,name,room:"阁楼睡房",floor:3,tags:["Life_Sleep"],blocking:true,
      footprint:{x0:bed.x-.55,x1:bed.x+.55,z0:bed.z-.35,z1:bed.z+.35},
      slots:[{id:id+"_slot",x:bed.approachX,y:f3,z:bed.z,facingDeg:bed.facing,action:"Sleep",resident:bed.identity,bedHeight:h,
        lieTarget:{x:bed.x+Math.sin(bed.turn)*ATTIC_BEDROOM.coverLocalZ,y:f3+h,z:bed.z}}]};
  }),
  {id:"attic_bubble_tub",name:"阁楼奶白浴缸",room:"阁楼睡房",floor:3,tags:["Decor"],blocking:true,
    footprint:ATTIC_BATH_LAYOUT.tub.footprint,slots:[]},
  {id:"attic_bath_washbasin",name:"阁楼法式盥洗台",room:"阁楼睡房",floor:3,tags:["Decor"],blocking:true,
    footprint:ATTIC_BATH_LAYOUT.wash.footprint,slots:[]},
  {id:"attic_bath_towel_rack",name:"阁楼毛巾架",room:"阁楼睡房",floor:3,tags:["Decor"],blocking:true,
    footprint:ATTIC_BATH_LAYOUT.towels.footprint,slots:[]},
  {id:"attic_bath_privacy_screen",name:"阁楼半透屏风",room:"阁楼睡房",floor:3,tags:["Decor"],blocking:true,
    footprint:ATTIC_BATH_LAYOUT.screen.footprint,slots:[]},
  {id:"attic_bath_south_partition",name:"阁楼卫浴法式长虹玻璃隔断墙",room:"阁楼睡房",floor:3,tags:["Decor"],blocking:true,
    footprint:ATTIC_BATH_LAYOUT.southPartition.footprint,slots:[]},
  {id:"attic_bath_toilet",name:"阁楼法式陶瓷座便器",room:"阁楼睡房",floor:3,tags:["Decor"],blocking:true,
    footprint:ATTIC_BATH_LAYOUT.toilet.footprint,slots:[]},
  ...ATTIC_BEDROOM.cushions.map((o,i):FurnitureItemConfig=>({id:"attic_cushion_"+i,
    name:"阁楼马卡龙坐垫 "+(i+1),room:"阁楼睡房",floor:3,tags:["Decor"],blocking:true,
    footprint:{x0:o.x-o.r,x1:o.x+o.r,z0:o.z-o.r,z1:o.z+o.r,radius:o.r},slots:[]})),
  obstacle("attic_cloud_tea_table","阁楼云朵茶几","阁楼睡房",3,
    ATTIC_BEDROOM.tea.x-ATTIC_BEDROOM.tea.halfWidth,ATTIC_BEDROOM.tea.x+ATTIC_BEDROOM.tea.halfWidth,
    ATTIC_BEDROOM.tea.z-ATTIC_BEDROOM.tea.halfDepth,ATTIC_BEDROOM.tea.z+ATTIC_BEDROOM.tea.halfDepth),
  {
    id:"attic_bench",name:"圆窗下奶油长凳",room:"阁楼睡房",floor:3,tags:["Decor"],blocking:true,
    footprint:rectangle(ATTIC_WINDOW_NOOK.bench),slots:[],
  },
  {
    id:"attic_telescope",name:"圆窗旁复古望远镜",room:"阁楼睡房",floor:3,tags:["Decor"],blocking:true,
    footprint:ATTIC_WINDOW_NOOK.telescope.footprint,slots:[],
  },
  obstacle("nightstand_b1", "阁楼西床头柜", "阁楼睡房", 3, 0.33, 0.67, 0.60, 0.94),
  obstacle("nightstand_b2", "阁楼东床头柜", "阁楼睡房", 3, 3.11, 3.45, 0.60, 0.94),

  /* ===================== 室外庭院 ===================== */
  {
    id: "courtyard_meeting_table",
    name: "东南露台遮阳伞会议餐桌",
    room: "庭院",
    floor: 0,
    tags: ["Work_Meeting", "Life_Food"],
    blocking: true,
    footprint: { x0: LAYOUT.gardenTea.x-.58, x1: LAYOUT.gardenTea.x+.58, z0: LAYOUT.gardenTea.z-.58, z1: LAYOUT.gardenTea.z+.58 },
    slots: [
      { id: "meeting_ne", x: LAYOUT.gardenTea.x+.60, y: LAYOUT.gardenTea.y, z: LAYOUT.gardenTea.z-.60, facingDeg: 225, action: "Sit", seatHeight: SEAT_HEIGHTS.chair },
      { id: "meeting_se", x: LAYOUT.gardenTea.x+.60, y: LAYOUT.gardenTea.y, z: LAYOUT.gardenTea.z+.60, facingDeg: 315, action: "Sit", seatHeight: SEAT_HEIGHTS.chair },
      { id: "meeting_sw", x: LAYOUT.gardenTea.x-.60, y: LAYOUT.gardenTea.y, z: LAYOUT.gardenTea.z+.60, facingDeg: 45, action: "Sit", seatHeight: SEAT_HEIGHTS.chair },
      { id: "meeting_nw", x: LAYOUT.gardenTea.x-.60, y: LAYOUT.gardenTea.y, z: LAYOUT.gardenTea.z-.60, facingDeg: 135, action: "Sit", seatHeight: SEAT_HEIGHTS.chair },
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
