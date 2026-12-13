import * as T from "three";
import { bindResidentDoors, TEA_DOOR } from "./house/residentDoors";
import { FLOOR_Y, LAYOUT } from "./house/villaConfig";
import { seatsOf, seatRotation } from "./house/furnitureConfig";
import { FIRST_FLOOR_PLAN, LIVING_SECTIONAL, ROUND_DINING } from "./house/firstFloorLayout";
import { PIANO_NOOK } from "./house/pianoLayout";
import { F2_CLOSET } from "./house/walkInCloset";
import { ATTIC_BEDROOM } from "./house/atticBedroomLayout";
import { ATTIC_BATH_LAYOUT } from "./house/atticBathLayout";
import { OPENING_ACTOR_STROLLS } from "./openingActorPlacement";
import type { ExpressionId, ResidentExpressionRig } from "./residentExpressions";
import { BUBBLE_LINES, type BubbleMessage, type ResidentBubbleLayer } from "./residentBubbles";

export type ResidentId = "chii" | "gemini" | "gpt" | "grok";
export type ResidentFloor = "f1" | "f2" | "f3";
export type SchedulePeriod = "morning" | "daytime" | "mealtime" | "evening" | "sleep";

export type LifeAction = Readonly<{
  clip: string;
  loops: number;
  idleAfter: readonly [number, number];
  expression?: ExpressionId;
  bubbleKey?: keyof typeof BUBBLE_LINES.action;
}>;

export type SeatPose = Readonly<{
  x: number;
  z: number;
  yOffset: number;
  yaw: number;
  isBed?: boolean;
}>;

export type LifeSpot = Readonly<{
  id: string;
  floor: ResidentFloor;
  node: string;
  x: number;
  z: number;
  yaw: number;
  glance: number;
  seat?: SeatPose;
  residents: readonly ResidentId[];
  /** Optional resident who owns this exclusive spot (dining chair / bed). */
  owner?: ResidentId;
  /** Semantic tags for 24h schedule, gatherings, watching, and after-work rewards. */
  tags?: readonly string[];
  actions: readonly LifeAction[];
}>;

export type WorkDesk = Readonly<{
  id: ResidentId;
  slotId: string;
  homeFloor: ResidentFloor;
  homeSpot: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  approachNode: string;
  approachX: number;
  approachZ: number;
}>;

type GraphDef = Readonly<{
  nodes: Readonly<Record<string, readonly [number, number]>>;
  edges: readonly (readonly [string, string])[];
}>;

export const FLOOR_GRAPHS: Readonly<Record<ResidentFloor, GraphDef>> = {
  f1: {
    nodes: {
      chii_start: [-1.06, 1.57],
      sunroom_water: [-1.25, 1.50],
      foyer_greet: [-0.30, 1.92],
      salon_window: [0.55, 2.05],
      dressing_mirror: [1.25, 1.35],
      salon_center: [0.75, 0.85],
      salon_south: [-0.10, 0.80],
      dining_sw_app: [-1.00, 0.80],
      salon_hub: [0.55, 0.48],
      dining_east: [0.65, -0.80],
      lift_lobby: [0.90, -1.00],
      living_sofa_app: [1.80, -0.45],
      living_chaise_app: [1.75, -1.00],
      living_hearth: [1.75, -1.65],
      [TEA_DOOR.inside]: TEA_DOOR.a,
      [TEA_DOOR.teaSide]: TEA_DOOR.b,
      dining_north: [0.12, -1.20],
      dining_nw_app: [-1.00, -1.30],
      kitchen_pass: [-1.30, -1.56],
      kitchen_sink: [-2.05, -1.65],
      kitchen_stove: [-2.60, -1.65],
      kitchen_fridge: [-2.61, -1.32],
      kitchen_west: [-2.53, -0.48],
      kitchen_island: [-1.92, -0.10],
    },
    edges: [
      ["chii_start", "sunroom_water"],
      ["chii_start", "foyer_greet"],
      ["foyer_greet", "salon_window"],
      ["foyer_greet", "salon_center"],
      ["salon_window", "dressing_mirror"],
      ["salon_window", "salon_center"],
      ["dressing_mirror", "salon_center"],
      ["salon_center", "salon_south"],
      ["salon_south", "dining_sw_app"],
      ["salon_center", "salon_hub"],
      ["salon_hub", "dining_east"],
      ["salon_hub", "living_sofa_app"],
      ["dining_east", "lift_lobby"],
      ["dining_east", "living_sofa_app"],
      ["lift_lobby", "living_chaise_app"],
      ["living_sofa_app", "living_chaise_app"],
      ["living_chaise_app", "living_hearth"],
      ["living_hearth", TEA_DOOR.inside],
      [TEA_DOOR.inside, TEA_DOOR.teaSide],
      ["dining_east", "dining_north"],
      ["dining_north", "dining_nw_app"],
      ["dining_nw_app", "kitchen_pass"],
      ["kitchen_pass", "kitchen_sink"],
      ["kitchen_sink", "kitchen_stove"],
      ["kitchen_sink", "kitchen_fridge"],
      ["kitchen_stove", "kitchen_fridge"],
      ["kitchen_fridge", "kitchen_west"],
      ["kitchen_west", "kitchen_island"],
    ],
  },
  f2: {
    nodes: {
      desk_s2_app: [-0.60, -0.44],
      desk_n2_app: [-0.60, -1.82],
      studio_bookcase: [-0.55, -2.00],
      lift_west: [0.00, -0.80],
      lift_lobby: [0.90, -1.00],
      hall_mid: [-0.15, 0.10],
      reading_linen_app: [0.20, 0.64],
      reading_rose_app: [0.20, 1.42],
      terrace_door: [-0.90, 1.65],
      hall_sea_view: [-0.15, 2.05],
      hall_se: [0.48, 2.04],
      closet_south: [1.85, 2.02],
      closet_aisle_w: [1.56, 1.05],
      closet_north: [2.25, 0.22],
      closet_vanity_app: [F2_CLOSET.vanityStool.approach.x, F2_CLOSET.vanityStool.approach.z],
      piano_nook: [1.75, -0.85],
      piano_bench_app: [1.85, -1.10],
      east_window: [2.75, -0.75],
    },
    edges: [
      ["desk_s2_app", "desk_n2_app"],
      ["desk_n2_app", "studio_bookcase"],
      ["desk_s2_app", "lift_west"],
      ["desk_n2_app", "lift_west"],
      ["lift_west", "lift_lobby"],
      ["lift_west", "hall_mid"],
      ["lift_lobby", "piano_nook"],
      ["desk_s2_app", "hall_mid"],
      ["hall_mid", "reading_linen_app"],
      ["reading_linen_app", "reading_rose_app"],
      ["reading_rose_app", "hall_sea_view"],
      ["hall_mid", "hall_sea_view"],
      ["hall_mid", "terrace_door"],
      ["terrace_door", "hall_sea_view"],
      ["hall_sea_view", "hall_se"],
      ["hall_se", "closet_south"],
      ["closet_south", "closet_aisle_w"],
      ["closet_south", "closet_vanity_app"],
      ["closet_aisle_w", "closet_north"],
      ["closet_north", "piano_nook"],
      ["closet_north", "east_window"],
      ["piano_nook", "piano_bench_app"],
      ["piano_nook", "east_window"],
    ],
  },
  f3: {
    nodes: {
      attic_bench_app: [1.88, 2.26],
      attic_window: [2.12, 1.88],
      attic_telescope: [2.36, 1.98],
      attic_tea: [1.88, 1.82],
      attic_aisle_s: [1.88, 1.46],
      attic_bed_chii_app: [1.62, 1.46],
      attic_bed_gemini_app: [2.12, 1.46],
      attic_aisle_mid: [1.88, 0.77],
      attic_aisle_n: [1.88, 0.08],
      attic_bed_gpt_app: [1.62, 0.08],
      attic_bed_grok_app: [2.12, 0.08],
      attic_center: [1.82, -0.56],
      attic_north: [1.82, -1.06],
      lift_lobby: [0.90, -0.96],
      attic_bath_view: [2.10, -1.35],
      attic_bath_spot: [2.38, -1.45],
    },
    edges: [
      ["attic_bench_app", "attic_window"],
      ["attic_window", "attic_telescope"],
      ["attic_window", "attic_tea"],
      ["attic_tea", "attic_aisle_s"],
      ["attic_aisle_s", "attic_bed_chii_app"],
      ["attic_aisle_s", "attic_bed_gemini_app"],
      ["attic_aisle_s", "attic_aisle_mid"],
      ["attic_aisle_mid", "attic_aisle_n"],
      ["attic_aisle_n", "attic_bed_gpt_app"],
      ["attic_aisle_n", "attic_bed_grok_app"],
      ["attic_aisle_n", "attic_center"],
      ["attic_center", "attic_north"],
      ["attic_north", "lift_lobby"],
      ["attic_north", "attic_bath_view"],
      ["attic_bath_view", "attic_bath_spot"],
    ],
  },
};

const diningCenter = FIRST_FLOOR_PLAN.dining;
const diningSeatByMember = (member: ResidentId) => {
  const s = ROUND_DINING.seats.find((d) => d.member === member)!;
  return {
    x: diningCenter.x + s.dx,
    z: diningCenter.z + s.dz,
    yOffset: 0,
    yaw: seatRotation({ facingDeg: s.face }),
  };
};

const ALL_RESIDENTS: readonly ResidentId[] = ["chii", "gemini", "gpt", "grok"];

const TEA_VISIT = "f1_tea_room_look";
export const LIFE_SPOTS: readonly LifeSpot[] = [
  {
    id: TEA_VISIT, floor: "f1", node: TEA_DOOR.teaSide,
    x: TEA_DOOR.b[0], z: TEA_DOOR.b[1], yaw: Math.PI, glance: 0.18,
    residents: ["chii"], actions: [{ clip: "Idle", loops: 1, idleAfter: [2.6, 3.1], expression: "smile" }],
  },
  /* -------- 1F: Foyer, Sunroom, Salon, Dining, L-Sofa, Kitchen -------- */
  {
    id: "f1_foyer_greet",
    floor: "f1",
    node: "foyer_greet",
    x: -0.30,
    z: 1.92,
    yaw: 0.35,
    glance: 0.32,
    residents: ["chii", "gemini", "gpt"],
    tags: ["home_chii", "day"],
    actions: [
      { clip: "Wave", loops: 1, idleAfter: [2.4, 3.8], expression: "happy" },
      { clip: "Talk", loops: 1, idleAfter: [2.2, 3.6], expression: "smile" },
    ],
  },
  {
    id: "f1_sunroom_water",
    floor: "f1",
    node: "sunroom_water",
    x: -1.25,
    z: 1.50,
    yaw: -1.85,
    glance: 0.22,
    residents: ["chii", "gpt", "gemini", "grok"],
    tags: ["home_chii", "visit_gpt", "day", "reward", "morning"],
    actions: [
      { clip: "Watering", loops: 2, idleAfter: [2.0, 3.2], expression: "happy", bubbleKey: "watering" },
      { clip: "Talk", loops: 1, idleAfter: [2.4, 3.6], expression: "smile", bubbleKey: "tea" },
    ],
  },
  {
    id: "f1_salon_window",
    floor: "f1",
    node: "salon_window",
    x: 0.55,
    z: 2.05,
    yaw: 0.12,
    glance: 0.36,
    residents: ["chii", "gemini", "gpt", "grok"],
    tags: ["day"],
    actions: [
      { clip: "Wave", loops: 1, idleAfter: [2.4, 3.8], expression: "smile" },
      { clip: "Idle", loops: 2, idleAfter: [1.6, 2.8], expression: "neutral" },
    ],
  },
  {
    id: "f1_dressing_mirror",
    floor: "f1",
    node: "dressing_mirror",
    x: 1.25,
    z: 1.35,
    yaw: 0.95,
    glance: 0.28,
    residents: ["chii", "gemini", "gpt", "grok"],
    tags: ["home_chii", "morning"],
    actions: [
      { clip: "Wave", loops: 1, idleAfter: [2.2, 3.6], expression: "happy", bubbleKey: "dressing" },
      { clip: "Talk", loops: 1, idleAfter: [2.2, 3.4], expression: "smile", bubbleKey: "dressing" },
    ],
  },
  {
    id: "f1_salon_center",
    floor: "f1",
    node: "salon_center",
    x: 0.75,
    z: 0.85,
    yaw: 1.15,
    glance: 0.38,
    residents: ALL_RESIDENTS,
    tags: ["day"],
    actions: [
      { clip: "Talk", loops: 1, idleAfter: [2.2, 3.4], expression: "smile" },
      { clip: "Wave", loops: 1, idleAfter: [2.0, 3.2], expression: "happy" },
    ],
  },
  // L-Shaped Sofa (2 sofa seats + 1 chaise lounge)
  {
    id: "f1_living_sofa",
    floor: "f1",
    node: "living_sofa_app",
    x: 1.80,
    z: -0.45,
    yaw: Math.PI,
    glance: 0.16,
    seat: { x: 2.37, z: -0.17, yOffset: 0, yaw: Math.PI },
    residents: ["chii", "gemini", "grok", "gpt"],
    tags: ["home_chii", "home_gemini", "sofa_party", "evening", "reward", "day"],
    actions: [
      { clip: "Talk", loops: 2, idleAfter: [2.8, 4.4], expression: "smile", bubbleKey: "sofa" },
      { clip: "Rest", loops: 2, idleAfter: [1.6, 2.8], expression: "happy", bubbleKey: "sofa" },
    ],
  },
  {
    id: "f1_living_sofa_mid",
    floor: "f1",
    node: "living_sofa_app",
    x: 1.80,
    z: -0.45,
    yaw: Math.PI,
    glance: 0.16,
    seat: { x: 2.815, z: -0.17, yOffset: 0, yaw: Math.PI },
    residents: ["gemini", "chii", "gpt", "grok"],
    tags: ["home_gemini", "sofa_party", "evening", "reward"],
    actions: [
      { clip: "Rest", loops: 2, idleAfter: [2.2, 3.6], expression: "smile", bubbleKey: "sofa" },
      { clip: "Eat", loops: 2, idleAfter: [3.2, 4.8], expression: "happy", bubbleKey: "tea" },
    ],
  },
  {
    id: "f1_living_chaise",
    floor: "f1",
    node: "living_chaise_app",
    x: 1.75,
    z: -1.00,
    yaw: -Math.PI / 2,
    glance: 0.16,
    seat: { x: LIVING_SECTIONAL.chaiseLie.x, z: LIVING_SECTIONAL.chaiseLie.z, yOffset: 0, yaw: -Math.PI / 2 },
    residents: ["grok", "chii", "gemini", "gpt"],
    tags: ["visit_grok", "sofa_party", "evening", "reward", "day"],
    actions: [
      { clip: "Rest", loops: 2, idleAfter: [2.4, 4.0], expression: "happy", bubbleKey: "sofa" },
      { clip: "Eat", loops: 2, idleAfter: [3.0, 4.4], expression: "smile", bubbleKey: "sofa" },
    ],
  },
  {
    id: "f1_living_hearth",
    floor: "f1",
    node: "living_hearth",
    x: 1.75,
    z: -1.65,
    yaw: 2.28,
    glance: 0.26,
    residents: ["gemini", "chii", "gpt", "grok"],
    tags: ["home_gemini", "sofa_party", "evening"],
    actions: [
      { clip: "Talk", loops: 1, idleAfter: [2.2, 3.6], expression: "smile", bubbleKey: "sofa" },
      { clip: "Wave", loops: 1, idleAfter: [2.0, 3.2], expression: "happy" },
    ],
  },
  // 4 Exclusive Round Dining Table Seats (used for Mealtime Gatherings + free-roam dining)
  {
    id: "f1_dining_chii",
    floor: "f1",
    node: "dining_nw_app",
    x: -1.00,
    z: -1.30,
    yaw: diningSeatByMember("chii").yaw,
    glance: 0.14,
    seat: diningSeatByMember("chii"),
    owner: "chii",
    residents: ["chii"],
    tags: ["dining", "mealtime"],
    actions: [
      { clip: "Eat", loops: 2, idleAfter: [3.2, 4.8], expression: "happy", bubbleKey: "dining" },
      { clip: "Talk", loops: 2, idleAfter: [2.4, 3.6], expression: "smile", bubbleKey: "dining" },
    ],
  },
  {
    id: "f1_dining_gemini",
    floor: "f1",
    node: "dining_north",
    x: 0.12,
    z: -1.20,
    yaw: diningSeatByMember("gemini").yaw,
    glance: 0.14,
    seat: diningSeatByMember("gemini"),
    owner: "gemini",
    residents: ["gemini"],
    tags: ["dining", "mealtime", "home_gemini"],
    actions: [
      { clip: "Eat", loops: 2, idleAfter: [3.2, 4.8], expression: "happy", bubbleKey: "dining" },
      { clip: "Talk", loops: 2, idleAfter: [2.4, 3.6], expression: "smile", bubbleKey: "dining" },
    ],
  },
  {
    id: "f1_dining_gpt",
    floor: "f1",
    node: "dining_sw_app",
    x: -1.00,
    z: 0.80,
    yaw: diningSeatByMember("gpt").yaw,
    glance: 0.14,
    seat: diningSeatByMember("gpt"),
    owner: "gpt",
    residents: ["gpt"],
    tags: ["dining", "mealtime"],
    actions: [
      { clip: "Eat", loops: 2, idleAfter: [3.2, 4.8], expression: "happy", bubbleKey: "dining" },
      { clip: "Talk", loops: 2, idleAfter: [2.4, 3.6], expression: "smile", bubbleKey: "dining" },
    ],
  },
  {
    id: "f1_dining_grok",
    floor: "f1",
    node: "salon_hub",
    x: 0.55,
    z: 0.48,
    yaw: diningSeatByMember("grok").yaw,
    glance: 0.14,
    seat: diningSeatByMember("grok"),
    owner: "grok",
    residents: ["grok"],
    tags: ["dining", "mealtime", "visit_grok"],
    actions: [
      { clip: "Eat", loops: 2, idleAfter: [3.2, 4.8], expression: "happy", bubbleKey: "dining" },
      { clip: "Talk", loops: 2, idleAfter: [2.4, 3.6], expression: "smile", bubbleKey: "dining" },
    ],
  },
  // Kitchen (cooking + spectator island)
  {
    id: "f1_kitchen_island",
    floor: "f1",
    node: "kitchen_island",
    x: -1.92,
    z: -0.10,
    yaw: Math.PI,
    glance: 0.32,
    residents: ["gemini", "chii", "grok", "gpt"],
    tags: ["home_gemini", "watch_cook", "morning", "reward"],
    actions: [
      { clip: "Talk", loops: 1, idleAfter: [2.2, 3.6], expression: "smile", bubbleKey: "tea" },
      { clip: "Wave", loops: 1, idleAfter: [2.2, 3.4], expression: "happy" },
    ],
  },
  {
    id: "f1_kitchen_stove",
    floor: "f1",
    node: "kitchen_stove",
    x: -2.60,
    z: -1.65,
    yaw: Math.PI,
    glance: 0.16,
    residents: ["gemini", "chii"],
    tags: ["home_gemini", "cook", "morning", "mealtime"],
    actions: [
      { clip: "Cooking", loops: 2, idleAfter: [1.8, 3.0], expression: "focus", bubbleKey: "cooking" },
    ],
  },
  {
    id: "f1_kitchen_sink",
    floor: "f1",
    node: "kitchen_sink",
    x: -2.05,
    z: -1.65,
    yaw: Math.PI,
    glance: 0.20,
    residents: ["gemini", "chii"],
    tags: ["home_gemini", "morning"],
    actions: [
      { clip: "Cooking", loops: 2, idleAfter: [1.8, 3.0], expression: "focus", bubbleKey: "cooking" },
    ],
  },
  {
    id: "f1_kitchen_fridge",
    floor: "f1",
    node: "kitchen_fridge",
    x: -2.61,
    z: -1.32,
    yaw: -Math.PI / 2,
    glance: 0.24,
    residents: ["gemini", "chii", "grok"],
    tags: ["home_gemini", "morning", "mealtime"],
    actions: [
      { clip: "Talk", loops: 1, idleAfter: [2.0, 3.2], expression: "smile" },
      { clip: "Wave", loops: 1, idleAfter: [1.8, 3.0], expression: "happy" },
    ],
  },

  /* -------- 2F: Studio, Reading Nook, Terrace View, Baby Grand Piano, Beds -------- */
  {
    id: "f2_studio_bookcase",
    floor: "f2",
    node: "studio_bookcase",
    x: -0.55,
    z: -2.00,
    yaw: Math.PI,
    glance: 0.24,
    residents: ["gpt", "gemini", "chii", "grok"],
    tags: ["home_gpt", "day"],
    actions: [
      { clip: "Talk", loops: 1, idleAfter: [2.4, 3.8], expression: "focus", bubbleKey: "bookcase" },
      { clip: "Wave", loops: 1, idleAfter: [2.0, 3.2], expression: "smile", bubbleKey: "bookcase" },
    ],
  },
  {
    id: "f2_reading_linen",
    floor: "f2",
    node: "reading_linen_app",
    x: 0.20,
    z: 0.64,
    yaw: -1.45,
    glance: 0.12,
    seat: { x: 0.66, z: 0.59, yOffset: 0.003, yaw: -1.45 },
    residents: ["gpt", "gemini", "chii", "grok"],
    tags: ["home_gpt", "day", "reward", "evening"],
    actions: [
      { clip: "Rest", loops: 2, idleAfter: [1.8, 3.0], expression: "smile", bubbleKey: "bookcase" },
      { clip: "Eat", loops: 2, idleAfter: [3.2, 4.6], expression: "happy", bubbleKey: "tea" },
    ],
  },
  {
    id: "f2_reading_rose",
    floor: "f2",
    node: "reading_rose_app",
    x: 0.20,
    z: 1.42,
    yaw: -1.69,
    glance: 0.12,
    seat: { x: 0.73, z: 1.47, yOffset: 0.003, yaw: -1.69 },
    residents: ["gpt", "chii", "gemini", "grok"],
    tags: ["home_gpt", "visit_chii", "day", "reward"],
    actions: [
      { clip: "Rest", loops: 2, idleAfter: [1.8, 3.2], expression: "smile" },
    ],
  },
  {
    id: "f2_terrace_view",
    floor: "f2",
    node: "terrace_door",
    x: -0.90,
    z: 1.65,
    yaw: -Math.PI / 2,
    glance: 0.32,
    residents: ["gpt", "chii", "gemini", "grok"],
    tags: ["home_gpt", "visit_chii", "day", "evening", "reward"],
    actions: [
      { clip: "Wave", loops: 1, idleAfter: [2.4, 3.8], expression: "happy", bubbleKey: "terrace" },
      { clip: "Talk", loops: 1, idleAfter: [2.2, 3.4], expression: "smile", bubbleKey: "terrace" },
    ],
  },
  {
    id: "f2_hall_sea_view",
    floor: "f2",
    node: "hall_sea_view",
    x: -0.15,
    z: 2.05,
    yaw: -0.45,
    glance: 0.34,
    residents: ["gpt", "chii", "gemini", "grok"],
    tags: ["home_gpt", "visit_chii", "day"],
    actions: [
      { clip: "Wave", loops: 1, idleAfter: [2.4, 3.8], expression: "smile", bubbleKey: "terrace" },
      { clip: "Talk", loops: 1, idleAfter: [2.0, 3.2], expression: "happy" },
    ],
  },
  {
    id: "f2_piano_play",
    floor: "f2",
    node: "piano_bench_app",
    x: 1.85,
    z: -1.10,
    yaw: seatRotation({ facingDeg: PIANO_NOOK.facingDeg }),
    glance: 0.14,
    seat: {
      x: PIANO_NOOK.seat.x,
      z: PIANO_NOOK.seat.z,
      yOffset: 0,
      yaw: seatRotation({ facingDeg: PIANO_NOOK.facingDeg }),
    },
    residents: ["gpt", "gemini", "chii"],
    tags: ["home_gpt", "piano", "day", "evening", "reward"],
    actions: [
      // Reuse Typing clip hands on the baby grand keyboard!
      { clip: "Typing", loops: 3, idleAfter: [2.0, 3.4], expression: "focus", bubbleKey: "piano" },
    ],
  },
  {
    id: "f2_piano_nook",
    floor: "f2",
    node: "piano_nook",
    x: 1.75,
    z: -0.85,
    yaw: 2.35,
    glance: 0.24,
    residents: ["gemini", "chii", "gpt", "grok"],
    tags: ["visit_gemini", "watch_piano", "day", "evening"],
    actions: [
      { clip: "Wave", loops: 1, idleAfter: [2.4, 3.6], expression: "happy", bubbleKey: "piano" },
      { clip: "Talk", loops: 1, idleAfter: [2.2, 3.6], expression: "smile" },
    ],
  },
  {
    id: "f2_east_window",
    floor: "f2",
    node: "east_window",
    x: 2.75,
    z: -0.75,
    yaw: 1.35,
    glance: 0.30,
    residents: ["gpt", "gemini", "chii"],
    tags: ["home_gpt", "day"],
    actions: [
      { clip: "Talk", loops: 1, idleAfter: [2.2, 3.4], expression: "smile" },
    ],
  },
  // 2F French Walk-in Closet (Mirror try-on, jewelry island, vanity stool)
  {
    id: "f2_closet_mirror",
    floor: "f2",
    node: "closet_south",
    x: 1.85,
    z: 2.02,
    yaw: -0.68,
    glance: 0.24,
    residents: ALL_RESIDENTS,
    tags: ["morning", "day", "home_chii", "reward"],
    actions: [
      { clip: "Wave", loops: 1, idleAfter: [2.2, 3.6], expression: "happy", bubbleKey: "dressing" },
      { clip: "Talk", loops: 1, idleAfter: [2.2, 3.4], expression: "smile", bubbleKey: "dressing" },
    ],
  },
  {
    id: "f2_closet_island",
    floor: "f2",
    node: "closet_aisle_w",
    x: 1.56,
    z: 1.05,
    yaw: Math.PI / 2,
    glance: 0.24,
    residents: ALL_RESIDENTS,
    tags: ["morning", "day", "evening"],
    actions: [
      { clip: "Talk", loops: 1, idleAfter: [2.4, 3.6], expression: "smile", bubbleKey: "dressing" },
      { clip: "Wave", loops: 1, idleAfter: [2.0, 3.2], expression: "happy", bubbleKey: "dressing" },
    ],
  },
  {
    id: "f2_closet_vanity",
    floor: "f2",
    node: "closet_vanity_app",
    x: F2_CLOSET.vanityStool.approach.x,
    z: F2_CLOSET.vanityStool.approach.z,
    yaw: seatRotation({ facingDeg: F2_CLOSET.vanityStool.facingDeg }),
    glance: 0.16,
    seat: {
      x: F2_CLOSET.vanityStool.x,
      z: F2_CLOSET.vanityStool.z,
      yOffset: 0,
      yaw: seatRotation({ facingDeg: F2_CLOSET.vanityStool.facingDeg }),
    },
    residents: ALL_RESIDENTS,
    tags: ["morning", "day", "evening", "reward"],
    actions: [
      { clip: "Rest", loops: 2, idleAfter: [2.4, 4.0], expression: "smile", bubbleKey: "dressing" },
    ],
  },

  /* -------- 3F: Attic Round Window, Telescope, Rug Tea Party, Bath, Wash, All 4 Beds -------- */
  {
    id: "f3_attic_window",
    floor: "f3",
    node: "attic_window",
    x: 2.12,
    z: 1.88,
    yaw: 0.30,
    glance: 0.32,
    residents: ["grok", "gpt", "chii", "gemini"],
    tags: ["home_grok", "visit_gpt", "evening", "day", "reward"],
    actions: [
      { clip: "Talk", loops: 1, idleAfter: [2.4, 3.6], expression: "smile", bubbleKey: "stargaze" },
      { clip: "Wave", loops: 1, idleAfter: [2.2, 3.4], expression: "happy", bubbleKey: "stargaze" },
    ],
  },
  {
    id: "f3_attic_telescope",
    floor: "f3",
    node: "attic_telescope",
    x: 2.36,
    z: 1.98,
    yaw: 0.18,
    glance: 0.22,
    residents: ["grok", "gpt", "chii", "gemini"],
    tags: ["home_grok", "visit_gpt", "evening", "reward"],
    actions: [
      { clip: "Talk", loops: 1, idleAfter: [2.4, 3.8], expression: "focus", bubbleKey: "stargaze" },
      { clip: "Wave", loops: 1, idleAfter: [2.2, 3.4], expression: "happy", bubbleKey: "stargaze" },
    ],
  },
  {
    id: "f3_attic_bench",
    floor: "f3",
    node: "attic_bench_app",
    x: 1.88,
    z: 2.26,
    yaw: Math.PI,
    glance: 0.14,
    seat: { x: 1.88, z: 2.47, yOffset: 0, yaw: Math.PI },
    residents: ["grok", "gpt", "chii", "gemini"],
    tags: ["home_grok", "rug_party", "evening", "day", "reward"],
    actions: [
      { clip: "Rest", loops: 2, idleAfter: [2.0, 3.4], expression: "smile", bubbleKey: "stargaze" },
      { clip: "Eat", loops: 2, idleAfter: [3.2, 4.6], expression: "happy", bubbleKey: "rug" },
    ],
  },
  {
    id: "f3_attic_tea",
    floor: "f3",
    node: "attic_tea",
    x: 1.88,
    z: 1.82,
    yaw: 0.08,
    glance: 0.28,
    residents: ["grok", "chii", "gemini", "gpt"],
    tags: ["home_grok", "visit_chii", "rug_party", "evening", "day"],
    actions: [
      { clip: "Talk", loops: 1, idleAfter: [2.2, 3.6], expression: "happy", bubbleKey: "rug" },
      { clip: "Wave", loops: 1, idleAfter: [2.2, 3.4], expression: "smile", bubbleKey: "rug" },
    ],
  },
  {
    id: "f3_attic_center",
    floor: "f3",
    node: "attic_center",
    x: 1.95,
    z: -0.52,
    yaw: -0.90,
    glance: 0.38,
    residents: ["grok", "chii", "gemini", "gpt"],
    tags: ["home_grok", "visit_chii", "rug_party", "evening", "day"],
    actions: [
      { clip: "Wave", loops: 1, idleAfter: [2.2, 3.6], expression: "happy", bubbleKey: "rug" },
      { clip: "Talk", loops: 1, idleAfter: [2.2, 3.4], expression: "smile", bubbleKey: "rug" },
    ],
  },
  {
    id: "f3_attic_bath",
    floor: "f3",
    node: "attic_bath_spot",
    x: 2.45,
    z: -1.45,
    yaw: Math.PI,
    glance: 0.16,
    // RestCushion inside bubble tub rim (never Sleep, per 08-resident-actions.md).
    seat: { x: ATTIC_BATH_LAYOUT.tub.x, z: ATTIC_BATH_LAYOUT.tub.z, yOffset: 0.06, yaw: 0 },
    residents: ["gemini", "chii", "gpt", "grok"],
    tags: ["visit_gemini", "evening", "reward"],
    actions: [
      { clip: "RestCushion", loops: 2, idleAfter: [2.4, 4.0], expression: "happy", bubbleKey: "bath" },
    ],
  },
  {
    id: "f3_attic_wash",
    floor: "f3",
    node: "attic_bath_spot",
    x: 2.45,
    z: -1.45,
    yaw: Math.PI / 2,
    glance: 0.22,
    residents: ALL_RESIDENTS,
    tags: ["morning", "day"],
    actions: [
      { clip: "Watering", loops: 1, idleAfter: [2.0, 3.2], expression: "happy", bubbleKey: "wash" },
      { clip: "Talk", loops: 1, idleAfter: [2.0, 3.2], expression: "smile", bubbleKey: "wash" },
    ],
  },
  // 3F Exclusive Beds for all 4 residents (Sleep 23:30 - 07:00; Grok sleeps after 01:00)
  {
    id: "f3_bed_gpt",
    floor: "f3",
    node: "attic_bed_gpt_app",
    x: ATTIC_BEDROOM.beds[0].approachX,
    z: ATTIC_BEDROOM.beds[0].z,
    yaw: seatRotation({ facingDeg: ATTIC_BEDROOM.beds[0].facing }),
    glance: 0.08,
    seat: {
      x: ATTIC_BEDROOM.beds[0].x + ATTIC_BEDROOM.coverLocalZ,
      z: ATTIC_BEDROOM.beds[0].z,
      yOffset: 0,
      yaw: seatRotation({ facingDeg: ATTIC_BEDROOM.beds[0].facing }),
      isBed: true,
    },
    owner: "gpt",
    residents: ["gpt"],
    tags: ["sleep"],
    actions: [
      { clip: "Sleep", loops: 4, idleAfter: [4.0, 6.0], expression: "sleepy", bubbleKey: "sleep" },
    ],
  },
  {
    id: "f3_bed_grok",
    floor: "f3",
    node: "attic_bed_grok_app",
    x: ATTIC_BEDROOM.beds[1].approachX,
    z: ATTIC_BEDROOM.beds[1].z,
    yaw: seatRotation({ facingDeg: ATTIC_BEDROOM.beds[1].facing }),
    glance: 0.08,
    seat: {
      x: ATTIC_BEDROOM.beds[1].x - ATTIC_BEDROOM.coverLocalZ,
      z: ATTIC_BEDROOM.beds[1].z,
      yOffset: 0,
      yaw: seatRotation({ facingDeg: ATTIC_BEDROOM.beds[1].facing }),
      isBed: true,
    },
    owner: "grok",
    residents: ["grok"],
    tags: ["sleep"],
    actions: [
      { clip: "Sleep", loops: 4, idleAfter: [4.0, 6.0], expression: "sleepy", bubbleKey: "sleep" },
    ],
  },
  {
    id: "f3_bed_chii",
    floor: "f3",
    node: "attic_bed_chii_app",
    x: ATTIC_BEDROOM.beds[2].approachX,
    z: ATTIC_BEDROOM.beds[2].z,
    yaw: seatRotation({ facingDeg: ATTIC_BEDROOM.beds[2].facing }),
    glance: 0.08,
    seat: {
      x: ATTIC_BEDROOM.beds[2].x + ATTIC_BEDROOM.coverLocalZ,
      z: ATTIC_BEDROOM.beds[2].z,
      yOffset: 0,
      yaw: seatRotation({ facingDeg: ATTIC_BEDROOM.beds[2].facing }),
      isBed: true,
    },
    owner: "chii",
    residents: ["chii"],
    tags: ["sleep"],
    actions: [
      { clip: "Sleep", loops: 4, idleAfter: [4.0, 6.0], expression: "sleepy", bubbleKey: "sleep" },
    ],
  },
  {
    id: "f3_bed_gemini",
    floor: "f3",
    node: "attic_bed_gemini_app",
    x: ATTIC_BEDROOM.beds[3].approachX,
    z: ATTIC_BEDROOM.beds[3].z,
    yaw: seatRotation({ facingDeg: ATTIC_BEDROOM.beds[3].facing }),
    glance: 0.08,
    seat: {
      x: ATTIC_BEDROOM.beds[3].x - ATTIC_BEDROOM.coverLocalZ,
      z: ATTIC_BEDROOM.beds[3].z,
      yOffset: 0,
      yaw: seatRotation({ facingDeg: ATTIC_BEDROOM.beds[3].facing }),
      isBed: true,
    },
    owner: "gemini",
    residents: ["gemini"],
    tags: ["sleep"],
    actions: [
      { clip: "Sleep", loops: 4, idleAfter: [4.0, 6.0], expression: "sleepy", bubbleKey: "sleep" },
    ],
  },
];

const deskSlots = seatsOf("studio_work_table");
function buildDesk(
  id: ResidentId,
  slotId: string,
  homeFloor: ResidentFloor,
  homeSpot: string,
  approachNode: string,
  approachX: number,
  approachZ: number,
): WorkDesk {
  const slot = deskSlots.find((s) => s.id === slotId);
  if (!slot) throw Error(`Missing studio desk slot ${slotId}`);
  return {
    id,
    slotId,
    homeFloor,
    homeSpot,
    x: slot.x,
    y: slot.y + 0.003,
    z: slot.z,
    yaw: seatRotation(slot),
    approachNode,
    approachX,
    approachZ,
  };
}

export const WORK_DESKS: Readonly<Record<ResidentId, WorkDesk>> = {
  chii: buildDesk("chii", "desk_s1", "f1", "f1_foyer_greet", "desk_s2_app", -0.60, -0.44),
  gemini: buildDesk("gemini", "desk_n1", "f1", "f1_kitchen_island", "desk_n2_app", -0.60, -1.82),
  grok: buildDesk("grok", "desk_n2", "f3", "f3_attic_window", "desk_n2_app", -0.60, -1.82),
  gpt: buildDesk("gpt", "desk_s2", "f2", "f2_studio_bookcase", "desk_s2_app", -0.60, -0.44),
};

const HOME_FLOOR: Readonly<Record<ResidentId, ResidentFloor>> = {
  chii: "f1",
  gemini: "f1",
  gpt: "f2",
  grok: "f3",
};

const SLEEP_SPOT_ID: Readonly<Record<ResidentId, string>> = {
  chii: "f3_bed_chii",
  gemini: "f3_bed_gemini",
  gpt: "f3_bed_gpt",
  grok: "f3_bed_grok",
};

const DINING_SPOT_ID: Readonly<Record<ResidentId, string>> = {
  chii: "f1_dining_chii",
  gemini: "f1_dining_gemini",
  gpt: "f1_dining_gpt",
  grok: "f1_dining_grok",
};

const REWARD_SPOT_IDS: Readonly<Record<ResidentId, readonly string[]>> = {
  chii: ["f1_living_sofa", "f1_sunroom_water", "f3_attic_tea"],
  gemini: ["f3_attic_bath", "f1_living_sofa_mid", "f1_kitchen_island"],
  gpt: ["f1_sunroom_water", "f3_attic_window", "f2_terrace_view"],
  grok: ["f1_living_chaise", "f3_attic_window", "f3_attic_bench"],
};

const WALK_SPEED = 0.66;
const TURN_SPEED = 3.8;
const FADE_SEC = 0.22;
const PERSONAL_SPACE = 0.56;

// Elevator geometry constants
const LIFT_CX = (LAYOUT.elevator.x0 + LAYOUT.elevator.x1) / 2; // 0.90
const LIFT_CZ = (LAYOUT.elevator.z0 + LAYOUT.elevator.z1) / 2; // -1.975
const LIFT_PAD_Y = 0.055;
const LIFT_CAR_SPEED = 1.95; // H/s smooth vertical travel (~1.3s per floor)
const LIFT_BOARD_SPEED = 0.85;
const LIFT_CABIN_SLOTS: readonly (readonly [number, number])[] = [
  [0.0, 0.06],
  [-0.17, -0.14],
  [0.17, -0.14],
  [0.0, -0.26],
];
const LIFT_QUEUE_OFFSETS: Readonly<Record<ResidentFloor, readonly (readonly [number, number])[]>> = {
  f1: [[0, 0], [-0.28, 0.05], [0.28, 0.05], [0, 0.24]],
  f2: [[0, 0], [-0.28, 0.05], [0.28, 0.05], [0, 0.24]],
  f3: [[0, 0], [0.25, 0.14], [0.10, -0.12], [0.34, -0.06]],
};

export function getSchedulePeriod(date: Date, residentId?: ResidentId): SchedulePeriod {
  const mins = date.getHours() * 60 + date.getMinutes();
  // 23:30 - 07:00 sleep (Grok night-owl stays awake until 01:00)
  if (mins >= 23 * 60 + 30 || mins < 7 * 60) {
    if (residentId === "grok" && (mins >= 23 * 60 + 30 || mins < 60)) {
      return "evening";
    }
    return "sleep";
  }
  if (mins >= 7 * 60 && mins < 9 * 60 + 30) return "morning";
  if ((mins >= 12 * 60 && mins < 13 * 60 + 30) || (mins >= 18 * 60 + 30 && mins < 20 * 60)) {
    return "mealtime";
  }
  if (mins >= 20 * 60 + 30 && mins < 23 * 60) return "evening";
  return "daytime";
}

const ADJACENCY: Record<ResidentFloor, Map<string, { to: string; dist: number }[]>> = {
  f1: buildAdjacency(FLOOR_GRAPHS.f1),
  f2: buildAdjacency(FLOOR_GRAPHS.f2),
  f3: buildAdjacency(FLOOR_GRAPHS.f3),
};

function buildAdjacency(graph: GraphDef) {
  const map = new Map<string, { to: string; dist: number }[]>();
  for (const k of Object.keys(graph.nodes)) map.set(k, []);
  for (const [a, b] of graph.edges) {
    const pa = graph.nodes[a]!;
    const pb = graph.nodes[b]!;
    const dist = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
    map.get(a)!.push({ to: b, dist });
    map.get(b)!.push({ to: a, dist });
  }
  return map;
}

export function findGraphPath(floor: ResidentFloor, fromNode: string, toNode: string): string[] {
  if (fromNode === toNode) return [fromNode];
  const adj = ADJACENCY[floor];
  if (!adj.has(fromNode) || !adj.has(toNode)) return [toNode];
  const dist = new Map<string, number>([[fromNode, 0]]);
  const prev = new Map<string, string>();
  const open = new Set<string>([fromNode]);
  while (open.size) {
    let best: string | null = null;
    let bestD = Infinity;
    for (const k of open) {
      const d = dist.get(k) ?? Infinity;
      if (d < bestD) {
        best = k;
        bestD = d;
      }
    }
    if (!best || best === toNode) break;
    open.delete(best);
    for (const edge of adj.get(best)!) {
      const nd = bestD + edge.dist;
      if (nd < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, nd);
        prev.set(edge.to, best);
        open.add(edge.to);
      }
    }
  }
  if (!prev.has(toNode)) return [toNode];
  const path: string[] = [toNode];
  let cur: string | undefined = toNode;
  while (cur && cur !== fromNode) {
    cur = prev.get(cur);
    if (cur) path.push(cur);
  }
  path.reverse();
  return path;
}

function shortestAngle(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

const RESIDENT_SEEDS: Record<
  ResidentId,
  { seed: number; startDelay: number; idleScale: number; firstSpot: string; startNode: string }
> = {
  chii: { seed: 1031, startDelay: OPENING_ACTOR_STROLLS[0].delaySeconds, idleScale: 1.04, firstSpot: "f1_foyer_greet", startNode: "chii_start" },
  grok: { seed: 4099, startDelay: 1.9, idleScale: 0.91, firstSpot: "f3_attic_tea", startNode: "attic_bench_app" },
  gemini: { seed: 2741, startDelay: OPENING_ACTOR_STROLLS[1].delaySeconds, idleScale: 0.97, firstSpot: "f1_kitchen_island", startNode: "kitchen_west" },
  gpt: { seed: 6197, startDelay: 2.6, idleScale: 0.94, firstSpot: "f2_studio_bookcase", startNode: "desk_s2_app" },
};

type Phase =
  | "opening"
  | "turn-to-walk"
  | "door-wait"
  | "walk"
  | "yield"
  | "turn-to-pose"
  | "sit-down"
  | "stand-up"
  | "action"
  | "idle"
  | "chat"
  | "lift-wait"
  | "lift-board"
  | "lift-ride"
  | "lift-exit"
  | "work-accept"
  | "typing-start"
  | "typing"
  | "typing-end"
  | "work-done";

type WorkStage = "none" | "accept" | "going" | "working" | "done" | "reward";

export interface ResidentBody {
  readonly id: ResidentId;
  readonly anchor: T.Group;
  readonly point: T.Sphere;
  readonly reveal: { value: number };
  readonly mixer: T.AnimationMixer;
  readonly clips: ReadonlyMap<string, T.AnimationClip>;
  readonly expression?: ResidentExpressionRig;
}

interface LiftDestination {
  floor: ResidentFloor;
  toDesk: boolean;
  spot?: LifeSpot;
}

interface ResidentState {
  body: ResidentBody;
  floor: ResidentFloor;
  node: string;
  spotId: string | null;
  targetSpot: LifeSpot | null;
  phase: Phase;
  rng: number;
  timer: number;
  glanceTimer: number;
  baseYaw: number;
  targetYaw: number;
  seated: boolean;
  atDesk: boolean;
  wantsWork: boolean;
  prevWantsWork: boolean;
  workStage: WorkStage;
  workBubbleTimer: number;
  rewardPending: boolean;
  headingToDesk: boolean;
  /** Non-null when an event wants this seated resident to go to a new spot after standing up. */
  pendingSpot: LifeSpot | null;
  /** Non-null when the resident needs to ride the elevator to another floor. */
  liftDest: LiftDestination | null;
  liftSlotIndex: number;
  liftPath: [number, number][];
  liftPathIdx: number;
  waypoints: readonly [number, number][];
  waypointNodes: readonly string[];
  waypointIndex: number;
  segStartX: number;
  segStartZ: number;
  segDist: number;
  segProgress: number;
  seatFromX: number;
  seatFromZ: number;
  seatToX: number;
  seatToZ: number;
  seatToY: number;
  seatDuration: number;
  seatElapsed: number;
  actionClip: string;
  idleAfter: number;
  fidgetAt: number;
  fidgetLeft: number;
  fidgetDone: boolean;
  /** Social chat state */
  chatPartner: ResidentId | null;
  chatReplyLine: string | null;
  chatReplyAt: number;
  chatCooldown: number;
  yieldBubbleCooldown: number;
  yieldIgnoreTimer: number;
  activeAction: T.AnimationAction | null;
  activeClipName: string;
  needsPoseSync: boolean;
  teaVisitPending: boolean;
  expression: ExpressionId;
}

interface ElevatorState {
  floor: ResidentFloor;
  y: number;
  mode: "idle" | "moving-to-pickup" | "boarding" | "moving-to-dest" | "exiting";
  pickupFloor: ResidentFloor | null;
  destFloor: ResidentFloor | null;
  riders: ResidentId[];
  modeTimer: number;
  boardWait: number;
}

export interface DirectorStats {
  elevatorTrips: number;
  encounterChats: number;
  spectatorWatches: number;
  workAccepted: number;
  workCompleted: number;
  rewardsStarted: number;
}

export class ResidentLifeDirector {
  private readonly floors: Readonly<Record<ResidentFloor, T.Group | undefined>>;
  private readonly elevatorCar: T.Group | undefined;
  private readonly elevatorSegments: Readonly<Record<ResidentFloor, T.Group | undefined>>;
  private readonly doors: ReturnType<typeof bindResidentDoors>;
  private readonly bubbles: ResidentBubbleLayer | null;
  private readonly residents = new Map<ResidentId, ResidentState>();
  private readonly occupied = new Map<string, ResidentId>();
  private readonly elevator: ElevatorState = {
    floor: "f1",
    y: FLOOR_Y.f1,
    mode: "idle",
    pickupFloor: null,
    destFloor: null,
    riders: [],
    modeTimer: 0,
    boardWait: 0,
  };
  private cameraYaw = Math.PI; // Default daily view looks from north (-Z) toward south (+Z)
  private clockOverride: Date | null = null;
  private gatheringCooldown = 22;
  private lastGatheringKind: "meal" | "sofa" | "rug" = "rug";
  private sharedTickExternal = false;

  readonly stats: DirectorStats = {
    elevatorTrips: 0,
    encounterChats: 0,
    spectatorWatches: 0,
    workAccepted: 0,
    workCompleted: 0,
    rewardsStarted: 0,
  };

  constructor(groups: Record<string, T.Group | undefined>, bubbles?: ResidentBubbleLayer | null) {
    this.floors = {
      f1: groups.furn_1f,
      f2: groups.furn_2f,
      f3: groups.furn_3f,
    };
    this.elevatorCar = groups.elevator_car;
    this.elevatorSegments = {
      f1: groups.elevator_f1,
      f2: groups.elevator_f2,
      f3: groups.elevator_f3,
    };
    this.bubbles = bubbles ?? null;
    this.doors = bindResidentDoors(groups);
  }

  /** Override local wall clock (for deterministic schedule testing). */
  setClockForTest(date: Date | null) {
    this.clockOverride = date;
  }

  private nowDate(): Date {
    return this.clockOverride ?? new Date();
  }

  setCameraPosition(camX: number, camZ: number) {
    this.cameraYaw = Math.atan2(camX - LIFT_CX, camZ - LIFT_CZ);
  }

  /** Optional immediate frontend notification when user clicks "派活". */
  notifyDispatch(id: ResidentId) {
    const s = this.residents.get(id);
    if (!s) return;
    s.wantsWork = true;
    this.triggerWorkAccept(s);
  }

  getResidentSnapshot(id: ResidentId) {
    const s = this.residents.get(id);
    if (!s) return null;
    return {
      floor: s.floor,
      phase: s.phase,
      workStage: s.workStage,
      expression: s.expression,
      spotId: s.spotId,
      atDesk: s.atDesk,
      inElevator: s.phase === "lift-board" || s.phase === "lift-ride" || s.phase === "lift-exit",
      bubble: this.bubbles?.activeText(id) ?? null,
    };
  }

  getElevatorState() {
    return {
      floor: this.elevator.floor,
      y: this.elevator.y,
      mode: this.elevator.mode,
      riders: [...this.elevator.riders],
    };
  }

  register(body: ResidentBody, initialFloor: ResidentFloor, initialSeated: boolean, initialClip: string) {
    const cfg = RESIDENT_SEEDS[body.id];
    const clip = body.clips.get(initialClip) ?? body.clips.get("Idle");
    let activeAction: T.AnimationAction | null = null;
    if (clip) {
      activeAction = body.mixer.clipAction(clip);
      activeAction.timeScale = initialClip === "Idle" ? cfg.idleScale : 1;
      activeAction.reset().play();
      body.mixer.update(0);
    }
    const initiallyAtDesk = body.id === "gpt" && initialSeated;
    const state: ResidentState = {
      body,
      floor: initialFloor,
      node: cfg.startNode,
      spotId: null,
      targetSpot: null,
      phase: "opening",
      rng: cfg.seed,
      timer: cfg.startDelay,
      glanceTimer: 3.0,
      baseYaw: body.anchor.rotation.y,
      targetYaw: body.anchor.rotation.y,
      seated: initialSeated,
      atDesk: initiallyAtDesk,
      wantsWork: initiallyAtDesk,
      prevWantsWork: initiallyAtDesk,
      workStage: initiallyAtDesk ? "working" : "none",
      workBubbleTimer: 14,
      rewardPending: false,
      headingToDesk: false,
      pendingSpot: null,
      liftDest: null,
      liftSlotIndex: 0,
      liftPath: [],
      liftPathIdx: 0,
      waypoints: [],
      waypointNodes: [],
      waypointIndex: 0,
      segStartX: body.anchor.position.x,
      segStartZ: body.anchor.position.z,
      segDist: 0,
      segProgress: 0,
      seatFromX: body.anchor.position.x,
      seatFromZ: body.anchor.position.z,
      seatToX: body.anchor.position.x,
      seatToZ: body.anchor.position.z,
      seatToY: body.anchor.position.y,
      seatDuration: 1.36,
      seatElapsed: 0,
      actionClip: initialClip,
      idleAfter: 2.8,
      fidgetAt: 0,
      fidgetLeft: 0,
      fidgetDone: true,
      chatPartner: null,
      chatReplyLine: null,
      chatReplyAt: 0,
      chatCooldown: 6,
      yieldBubbleCooldown: 0,
      yieldIgnoreTimer: 0,
      activeAction,
      activeClipName: clip?.name ?? initialClip,
      needsPoseSync: false,
      teaVisitPending: body.id === "chii" && this.doors.enabled,
      expression: initiallyAtDesk ? "focus" : "neutral",
    };
    body.expression?.setExpression(state.expression);
    this.residents.set(body.id, state);
  }

  unregister(id: ResidentId) {
    const s = this.residents.get(id);
    if (s?.spotId && this.occupied.get(s.spotId) === id) this.occupied.delete(s.spotId);
    const idx = this.elevator.riders.indexOf(id);
    if (idx >= 0) this.elevator.riders.splice(idx, 1);
    this.bubbles?.clear(id);
    this.doors.release(id);
    this.residents.delete(id);
  }

  freezeSafe(id: ResidentId) {
    const s = this.residents.get(id);
    if (!s) return;
    if (this.atDoor(s)) return; // pause at the current pose; keep the leaf open mid-crossing
    if (s.phase === "walk" || s.phase === "turn-to-walk" || s.phase === "yield") {
      this.playClip(s, "Idle", T.LoopRepeat, RESIDENT_SEEDS[id].idleScale);
      s.phase = "idle";
      s.timer = 2.0;
    }
  }

  private atDoor(s: ResidentState) {
    return s.phase === "door-wait" || this.doors.owns(s.body.id);
  }

  private salonOccupants(except?: ResidentState) {
    return [...this.residents.values()]
      .filter(r => r !== except && r.floor === "f1" && !this.isInElevator(r))
      .map(r => r.body.anchor.position);
  }

  /** Tick shared systems (elevator + gatherings) once per animation frame. */
  tickShared(dt: number) {
    this.sharedTickExternal = true;
    if (this.doors.enabled) this.doors.tick(dt, this.salonOccupants());
    this.tickElevator(dt);
    this.tickGatherings(dt);
  }

  tickResident(id: ResidentId, dt: number, visible: boolean, working: boolean | undefined) {
    const s = this.residents.get(id);
    if (!s) return;

    // If caller only calls tickResident (e.g. headless test harness), tick shared systems once per round.
    if (!this.sharedTickExternal && this.residents.keys().next().value === id) {
      if (this.doors.enabled) this.doors.tick(dt, this.salonOccupants());
      this.tickElevator(dt);
      this.tickGatherings(dt);
    }

    if (working !== undefined) {
      s.wantsWork = working;
    } else if (id === "gpt" && s.phase === "opening") {
      s.wantsWork = true;
    } else if (working === undefined && s.phase === "opening") {
      s.wantsWork = false;
    }

    if (s.chatCooldown > 0) s.chatCooldown = Math.max(0, s.chatCooldown - dt);
    if (s.yieldBubbleCooldown > 0) s.yieldBubbleCooldown = Math.max(0, s.yieldBubbleCooldown - dt);
    if (s.yieldIgnoreTimer > 0) s.yieldIgnoreTimer = Math.max(0, s.yieldIgnoreTimer - dt);

    this.checkWorkStatus(s);
    this.advanceState(s, dt);
    s.body.expression?.tick(dt);

    // Sync world bounding sphere for accurate frustum culling as residents move or ride elevator.
    const worldPos = this.residentWorldPos(s);
    s.body.point.center.set(worldPos.x, worldPos.y + 0.46, worldPos.z);

    if (visible) {
      if (s.needsPoseSync) {
        s.body.mixer.update(0);
        s.needsPoseSync = false;
      } else {
        s.body.mixer.update(dt);
      }
    } else {
      s.needsPoseSync = true;
    }
  }

  private residentWorldPos(s: ResidentState): { x: number; y: number; z: number } {
    const a = s.body.anchor;
    if (this.elevatorCar && a.parent === this.elevatorCar) {
      return {
        x: this.elevatorCar.position.x + a.position.x,
        y: this.elevatorCar.position.y + a.position.y,
        z: this.elevatorCar.position.z + a.position.z,
      };
    }
    return {
      x: a.position.x,
      y: FLOOR_Y[s.floor] + a.position.y,
      z: a.position.z,
    };
  }

  private rand(s: ResidentState): number {
    s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
    return s.rng / 4294967296;
  }

  private range(s: ResidentState, min: number, max: number): number {
    return min + (max - min) * this.rand(s);
  }

  private pickLine(s: ResidentState, lines: readonly string[]): string {
    return lines[Math.floor(this.rand(s) * lines.length)]!;
  }

  private setExpr(s: ResidentState, expr: ExpressionId) {
    s.expression = expr;
    s.body.expression?.setExpression(expr);
  }

  private say(s: ResidentState, msg: BubbleMessage) {
    this.bubbles?.show(s.body.id, msg);
  }

  private playClip(
    s: ResidentState,
    clipName: string,
    loop: T.AnimationActionLoopStyles = T.LoopRepeat,
    timeScale = 1,
    fade = FADE_SEC,
    startFromEnd = false,
  ): T.AnimationAction | null {
    const clip =
      s.body.clips.get(clipName) ??
      s.body.clips.get(s.seated ? "Rest" : "Idle") ??
      s.body.clips.get("Idle");
    if (!clip) return null;
    if (
      s.activeClipName === clip.name &&
      s.activeAction &&
      loop === T.LoopRepeat &&
      !startFromEnd &&
      s.activeAction.timeScale * timeScale > 0
    ) {
      s.activeAction.timeScale = timeScale;
      return s.activeAction;
    }
    const next = s.body.mixer.clipAction(clip);
    next.enabled = true;
    next.setLoop(loop, loop === T.LoopOnce ? 1 : Infinity);
    next.clampWhenFinished = loop === T.LoopOnce;
    next.reset();
    next.timeScale = timeScale;
    if (startFromEnd) next.time = clip.duration;
    if (s.activeAction && s.activeAction !== next) {
      next.play();
      s.activeAction.crossFadeTo(next, fade, false);
    } else {
      next.play();
    }
    s.activeAction = next;
    s.activeClipName = clip.name;
    return next;
  }

  private claimSpot(s: ResidentState, spotId: string | null) {
    if (s.spotId && this.occupied.get(s.spotId) === s.body.id) {
      this.occupied.delete(s.spotId);
    }
    s.spotId = spotId;
    if (spotId) this.occupied.set(spotId, s.body.id);
  }

  private isInElevator(s: ResidentState): boolean {
    return s.phase === "lift-board" || s.phase === "lift-ride" || s.phase === "lift-exit";
  }

  /* ==================== P1-5: 4-Stage Work Emotion Loop ==================== */

  private checkWorkStatus(s: ResidentState) {
    const justFinishedWork = !s.wantsWork && s.prevWantsWork;
    s.prevWantsWork = s.wantsWork;

    // Stage 1: Trigger accept-order response when work starts (wait only for brief atomic transitions).
    if (s.wantsWork && !s.atDesk && s.workStage !== "accept" && s.workStage !== "going" && s.workStage !== "working") {
      if (this.isInElevator(s) || s.phase === "sit-down" || s.phase === "stand-up") return;
      this.triggerWorkAccept(s);
      return;
    }

    // Stage 3: Work finished -> play TypingEnd + excited completion badge + after-work reward.
    if (!s.wantsWork && s.atDesk && (s.phase === "typing" || s.phase === "typing-start")) {
      s.rewardPending = true;
      s.workStage = "done";
      const endClip = s.body.clips.get("TypingEnd");
      if (endClip) {
        this.playClip(s, "TypingEnd", T.LoopOnce, 1, 0.16);
        s.phase = "typing-end";
        s.timer = endClip.duration;
      } else {
        this.beginStandUp(s, false);
      }
      return;
    }

    // If work ended before reaching desk, cleanly return to daily life.
    if (justFinishedWork && !s.atDesk && (s.workStage === "accept" || s.workStage === "going")) {
      s.headingToDesk = false;
      s.workStage = "none";
      if (s.phase === "work-accept") {
        this.chooseNextLifeSpot(s);
      }
    }
  }

  private triggerWorkAccept(s: ResidentState) {
    if (this.isInElevator(s) || s.atDesk || this.atDoor(s)) return;
    if (s.chatPartner) this.endChatWith(s);
    this.claimSpot(s, null);
    s.targetSpot = null;
    s.pendingSpot = null;
    s.liftDest = null;
    s.headingToDesk = false;
    s.rewardPending = false;
    s.workStage = "accept";
    this.stats.workAccepted++;

    if (s.seated) {
      this.beginStandUp(s, true);
      return;
    }
    this.enterWorkAcceptPhase(s);
  }

  private enterWorkAcceptPhase(s: ResidentState) {
    s.phase = "work-accept";
    s.targetYaw = this.cameraYaw;
    s.baseYaw = this.cameraYaw;
    this.setExpr(s, "excited");
    const wave = s.body.clips.get("Wave");
    this.playClip(s, "Wave", T.LoopOnce, 1.05, 0.16);
    s.timer = Math.min(1.65, wave ? wave.duration * 0.9 : 1.4);
    this.say(s, {
      text: this.pickLine(s, BUBBLE_LINES.work.accept[s.body.id]),
      tone: "work",
      duration: 3.4,
    });
  }

  private proceedToWorkDesk(s: ResidentState) {
    const desk = WORK_DESKS[s.body.id];
    s.workStage = "going";
    s.headingToDesk = true;
    this.setExpr(s, "focus");
    if (s.floor === "f2") {
      this.beginWalkToNode(s, desk.approachNode, desk.approachX, desk.approachZ);
    } else {
      this.beginCrossFloorTrip(s, { floor: "f2", toDesk: true });
    }
  }

  private enterWorkDonePhase(s: ResidentState) {
    s.phase = "work-done";
    s.workStage = "done";
    this.stats.workCompleted++;
    s.targetYaw = this.cameraYaw;
    s.baseYaw = this.cameraYaw;
    this.setExpr(s, "excited");
    const wave = s.body.clips.get("Wave");
    this.playClip(s, "Wave", T.LoopOnce, 1.0, 0.18);
    s.timer = Math.min(2.1, wave ? wave.duration : 1.8);
    this.say(s, {
      text: this.pickLine(s, BUBBLE_LINES.work.done[s.body.id]),
      tone: "done",
      badge: true,
      duration: 4.2,
    });
  }

  private startAfterWorkReward(s: ResidentState) {
    s.rewardPending = false;
    s.workStage = "reward";
    this.stats.rewardsStarted++;
    this.setExpr(s, "happy");
    this.say(s, {
      text: this.pickLine(s, BUBBLE_LINES.work.reward[s.body.id]),
      tone: "life",
      duration: 3.6,
    });
    const rewardIds = REWARD_SPOT_IDS[s.body.id];
    for (const spotId of rewardIds) {
      const spot = LIFE_SPOTS.find((sp) => sp.id === spotId);
      if (spot && (!this.occupied.has(spot.id) || this.occupied.get(spot.id) === s.body.id)) {
        this.goToSpot(s, spot);
        return;
      }
    }
    this.chooseNextLifeSpot(s);
  }

  /* ==================== P1-4: Transparent Panoramic Elevator ==================== */

  private beginCrossFloorTrip(s: ResidentState, dest: LiftDestination) {
    if (dest.floor === s.floor) {
      if (dest.toDesk) {
        const desk = WORK_DESKS[s.body.id];
        s.headingToDesk = true;
        this.beginWalkToNode(s, desk.approachNode, desk.approachX, desk.approachZ);
      } else if (dest.spot) {
        s.targetSpot = dest.spot;
        this.beginWalkToNode(s, dest.spot.node, dest.spot.x, dest.spot.z);
      }
      return;
    }
    s.liftDest = dest;
    const lobby = FLOOR_GRAPHS[s.floor].nodes.lift_lobby!;
    const queueSlot = this.queueIndexOnFloor(s.floor, s.body.id);
    const off = LIFT_QUEUE_OFFSETS[s.floor][queueSlot % 4]!;
    this.beginWalkToNode(s, "lift_lobby", lobby[0] + off[0], lobby[1] + off[1]);
  }

  private queueIndexOnFloor(floor: ResidentFloor, id: ResidentId): number {
    let idx = 0;
    for (const other of this.residents.values()) {
      if (other.body.id === id) break;
      if (other.floor === floor && other.liftDest !== null && !this.isInElevator(other)) idx++;
    }
    return idx;
  }

  private buildLiftEntryPath(floor: ResidentFloor, slotIdx: number): [number, number][] {
    const slot = LIFT_CABIN_SLOTS[slotIdx % LIFT_CABIN_SLOTS.length]!;
    const cx = LIFT_CX + slot[0];
    const cz = LIFT_CZ + slot[1];
    if (floor === "f3") {
      return [
        [1.58, -1.92],
        [cx, cz],
      ];
    }
    return [
      [LIFT_CX, -1.32],
      [cx, cz],
    ];
  }

  private buildLiftExitPath(floor: ResidentFloor): [number, number][] {
    const lobby = FLOOR_GRAPHS[floor].nodes.lift_lobby!;
    if (floor === "f3") {
      return [
        [1.58, -1.92],
        [lobby[0], lobby[1]],
      ];
    }
    return [
      [LIFT_CX, -1.32],
      [lobby[0], lobby[1]],
    ];
  }

  private syncElevatorCarVisual() {
    if (!this.elevatorCar) return;
    this.elevatorCar.position.set(LIFT_CX, this.elevator.y, LIFT_CZ);
    // Show elevator car whenever the nearest visible floor's elevator shaft segment is visible.
    const nearestFloor: ResidentFloor =
      this.elevator.y < (FLOOR_Y.f1 + FLOOR_Y.f2) * 0.5
        ? "f1"
        : this.elevator.y < (FLOOR_Y.f2 + FLOOR_Y.f3) * 0.5
          ? "f2"
          : "f3";
    const seg = this.elevatorSegments[nearestFloor];
    this.elevatorCar.visible = seg ? seg.visible : true;
  }

  private attachToCar(s: ResidentState) {
    const slot = LIFT_CABIN_SLOTS[s.liftSlotIndex % LIFT_CABIN_SLOTS.length]!;
    if (this.elevatorCar) {
      if (s.body.anchor.parent !== this.elevatorCar) {
        this.elevatorCar.add(s.body.anchor);
      }
      s.body.anchor.position.set(slot[0], LIFT_PAD_Y, slot[1]);
    } else {
      s.body.anchor.position.set(LIFT_CX + slot[0], this.elevator.y - FLOOR_Y[s.floor] + LIFT_PAD_Y, LIFT_CZ + slot[1]);
    }
  }

  private detachToFloor(s: ResidentState, floor: ResidentFloor, worldX: number, worldZ: number) {
    s.floor = floor;
    const floorGroup = this.floors[floor];
    if (floorGroup && s.body.anchor.parent !== floorGroup) {
      floorGroup.add(s.body.anchor);
    }
    s.body.anchor.position.set(worldX, 0, worldZ);
  }

  private tickElevator(dt: number) {
    const el = this.elevator;
    el.modeTimer += dt;

    // Collect waiting residents
    const waiters = [...this.residents.values()].filter(
      (r) => r.phase === "lift-wait" && r.liftDest !== null,
    );

    if (el.mode === "idle") {
      if (waiters.length > 0) {
        // Prioritize working riders first, then earliest waiter
        const primary = waiters.find((w) => w.wantsWork) ?? waiters[0]!;
        el.pickupFloor = primary.floor;
        el.destFloor = primary.liftDest!.floor;
        el.riders = [];
        el.modeTimer = 0;
        el.boardWait = 0;
        if (Math.abs(el.y - FLOOR_Y[el.pickupFloor]) < 0.02) {
          el.y = FLOOR_Y[el.pickupFloor];
          el.floor = el.pickupFloor;
          el.mode = "boarding";
        } else {
          el.mode = "moving-to-pickup";
        }
      }
      this.syncElevatorCarVisual();
      return;
    }

    if (el.mode === "moving-to-pickup" && el.pickupFloor) {
      const targetY = FLOOR_Y[el.pickupFloor];
      const diff = targetY - el.y;
      const step = Math.sign(diff) * Math.min(Math.abs(diff), LIFT_CAR_SPEED * dt);
      el.y += step;
      if (Math.abs(targetY - el.y) < 0.01) {
        el.y = targetY;
        el.floor = el.pickupFloor;
        el.mode = "boarding";
        el.modeTimer = 0;
        el.boardWait = 0;
      }
      this.syncElevatorCarVisual();
      return;
    }

    if (el.mode === "boarding" && el.pickupFloor && el.destFloor) {
      // Admit up to 4 waiters on pickupFloor heading to the same destination floor!
      for (const w of waiters) {
        if (
          w.floor === el.pickupFloor &&
          w.liftDest?.floor === el.destFloor &&
          el.riders.length < 4 &&
          !el.riders.includes(w.body.id)
        ) {
          const slotIdx = el.riders.length;
          el.riders.push(w.body.id);
          w.liftSlotIndex = slotIdx;
          w.liftPath = this.buildLiftEntryPath(el.pickupFloor, slotIdx);
          w.liftPathIdx = 0;
          w.phase = "lift-board";
          this.playClip(w, "Walk", T.LoopRepeat, 1, 0.16);
          if (slotIdx === 0 || this.rand(w) < 0.45) {
            this.say(w, {
              text: this.pickLine(w, w.wantsWork ? BUBBLE_LINES.elevator.workBoard : BUBBLE_LINES.elevator.board),
              tone: w.wantsWork ? "work" : "life",
              duration: 2.8,
            });
          }
        }
      }

      // Check if all admitted riders have finished boarding
      const activeRiders = el.riders
        .map((id) => this.residents.get(id))
        .filter((r): r is ResidentState => Boolean(r));

      if (activeRiders.length === 0) {
        // Nobody boarded (e.g. cancelled) -> reset cleanly
        el.mode = "idle";
        el.pickupFloor = null;
        el.destFloor = null;
        this.syncElevatorCarVisual();
        return;
      }

      const allAboard = activeRiders.every((r) => r.phase === "lift-ride");
      // Check if another roommate on pickupFloor is walking toward the lift for the same destination
      const coRiderApproaching = [...this.residents.values()].some(
        (r) =>
          r.floor === el.pickupFloor &&
          r.phase === "walk" &&
          r.liftDest?.floor === el.destFloor &&
          !el.riders.includes(r.body.id),
      );

      if (allAboard) {
        el.boardWait += dt;
        const readyToDepart = !coRiderApproaching || el.boardWait >= 1.2 || el.riders.length >= 4;
        if (readyToDepart) {
          el.mode = "moving-to-dest";
          el.modeTimer = 0;
          this.stats.elevatorTrips++;
        }
      } else if (el.modeTimer > 5.5) {
        // Watchdog: snap any straggler cleanly into cabin so elevator can never deadlock.
        for (const r of activeRiders) {
          if (r.phase !== "lift-ride") {
            this.attachToCar(r);
            r.phase = "lift-ride";
            this.playClip(r, "Idle", T.LoopRepeat, RESIDENT_SEEDS[r.body.id].idleScale, 0.15);
          }
        }
        el.mode = "moving-to-dest";
        el.modeTimer = 0;
        this.stats.elevatorTrips++;
      }
      this.syncElevatorCarVisual();
      return;
    }

    if (el.mode === "moving-to-dest" && el.destFloor) {
      const targetY = FLOOR_Y[el.destFloor];
      const diff = targetY - el.y;
      const step = Math.sign(diff) * Math.min(Math.abs(diff), LIFT_CAR_SPEED * dt);
      el.y += step;

      // Sync fallback rider Y when elevatorCar mesh isn't mounted (headless tests)
      if (!this.elevatorCar) {
        for (const id of el.riders) {
          const r = this.residents.get(id);
          if (r && r.phase === "lift-ride") {
            r.body.anchor.position.y = el.y - FLOOR_Y[r.floor] + LIFT_PAD_Y;
          }
        }
      }

      if (Math.abs(targetY - el.y) < 0.01) {
        el.y = targetY;
        el.floor = el.destFloor;
        el.mode = "exiting";
        el.modeTimer = 0;
        for (const id of el.riders) {
          const r = this.residents.get(id);
          if (!r) continue;
          const slot = LIFT_CABIN_SLOTS[r.liftSlotIndex % LIFT_CABIN_SLOTS.length]!;
          this.detachToFloor(r, el.destFloor, LIFT_CX + slot[0], LIFT_CZ + slot[1]);
          r.liftPath = this.buildLiftExitPath(el.destFloor);
          r.liftPathIdx = 0;
          r.phase = "lift-exit";
          this.playClip(r, "Walk", T.LoopRepeat, 1, 0.16);
        }
      }
      this.syncElevatorCarVisual();
      return;
    }

    if (el.mode === "exiting" && el.destFloor) {
      const stillExiting = el.riders.some((id) => this.residents.get(id)?.phase === "lift-exit");
      if (!stillExiting || el.modeTimer > 4.5) {
        if (stillExiting) {
          const lobby = FLOOR_GRAPHS[el.destFloor].nodes.lift_lobby!;
          for (const id of el.riders) {
            const r = this.residents.get(id);
            if (r && r.phase === "lift-exit") {
              this.detachToFloor(r, el.destFloor, lobby[0], lobby[1]);
              r.node = "lift_lobby";
              this.onExitedElevator(r);
            }
          }
        }
        el.riders = [];
        el.mode = "idle";
        el.pickupFloor = null;
        el.destFloor = null;
        el.modeTimer = 0;
      }
      this.syncElevatorCarVisual();
    }
  }

  private onExitedElevator(s: ResidentState) {
    const dest = s.liftDest;
    s.liftDest = null;
    s.node = "lift_lobby";
    s.phase = "idle"; // Exited the elevator cabin cleanly before routing next action.

    // If work status changed mid-ride, honor current priority immediately.
    if (s.wantsWork && !s.atDesk) {
      if (s.workStage !== "going") {
        this.triggerWorkAccept(s);
      } else if (s.floor === "f2") {
        const desk = WORK_DESKS[s.body.id];
        s.headingToDesk = true;
        this.beginWalkToNode(s, desk.approachNode, desk.approachX, desk.approachZ);
      } else {
        this.beginCrossFloorTrip(s, { floor: "f2", toDesk: true });
      }
      return;
    }

    if (dest?.toDesk && s.wantsWork && s.floor === "f2") {
      const desk = WORK_DESKS[s.body.id];
      s.headingToDesk = true;
      this.beginWalkToNode(s, desk.approachNode, desk.approachX, desk.approachZ);
      return;
    }
    if (dest?.spot && dest.spot.floor === s.floor) {
      s.targetSpot = dest.spot;
      this.claimSpot(s, dest.spot.id);
      this.beginWalkToNode(s, dest.spot.node, dest.spot.x, dest.spot.z);
      return;
    }
    this.chooseNextLifeSpot(s);
  }

  /* ==================== P0-2: 24h Schedule & Group Gatherings ==================== */

  private tickGatherings(dt: number) {
    this.gatheringCooldown -= dt;
    if (this.gatheringCooldown > 0) return;

    const period = getSchedulePeriod(this.nowDate());
    const free = [...this.residents.values()].filter(
      (r) =>
        !r.wantsWork &&
        !r.atDesk &&
        !this.isInElevator(r) &&
        !this.atDoor(r) &&
        r.phase !== "opening" &&
        r.phase !== "work-accept" &&
        r.phase !== "work-done" &&
        r.phase !== "chat" &&
        r.liftDest === null,
    );

    if (free.length < 2) {
      this.gatheringCooldown = 18;
      return;
    }

    if (period === "mealtime") {
      this.startMealGathering(free);
      this.gatheringCooldown = 55;
      return;
    }

    if (period === "evening") {
      const kind = this.lastGatheringKind === "sofa" ? "rug" : "sofa";
      this.lastGatheringKind = kind;
      if (kind === "sofa") this.startSofaGathering(free);
      else this.startRugGathering(free);
      this.gatheringCooldown = 58;
      return;
    }

    // Even in daytime/morning, occasionally invite a small cross-floor visit so rooms stay lively!
    this.gatheringCooldown = 48;
  }

  private startMealGathering(free: ResidentState[]) {
    for (const r of free) {
      const spotId =
        r.body.id === "gemini" && this.rand(r) < 0.45
          ? "f1_kitchen_stove"
          : DINING_SPOT_ID[r.body.id];
      const spot = LIFE_SPOTS.find((sp) => sp.id === spotId);
      if (spot && (!this.occupied.has(spot.id) || this.occupied.get(spot.id) === r.body.id)) {
        this.say(r, { text: r.body.id === "gemini" ? "开饭啦，我去准备热菜~" : "开饭啦！去一楼餐桌~", tone: "social", duration: 3.2 });
        this.sendToSpotInterruptible(r, spot);
      }
    }
  }

  private startSofaGathering(free: ResidentState[]) {
    const spots = ["f1_living_sofa", "f1_living_sofa_mid", "f1_living_chaise", "f1_living_hearth"];
    let idx = 0;
    for (const r of free) {
      const spot = LIFE_SPOTS.find((sp) => sp.id === spots[idx]);
      idx++;
      if (spot && (!this.occupied.has(spot.id) || this.occupied.get(spot.id) === r.body.id)) {
        this.say(r, { text: "去一楼沙发烤壁炉聊天吧~", tone: "social", duration: 3.2 });
        this.sendToSpotInterruptible(r, spot);
      }
    }
  }

  private startRugGathering(free: ResidentState[]) {
    const spots = ["f3_attic_tea", "f3_attic_center", "f3_attic_bench", "f3_attic_window"];
    let idx = 0;
    for (const r of free) {
      const spot = LIFE_SPOTS.find((sp) => sp.id === spots[idx]);
      idx++;
      if (spot && (!this.occupied.has(spot.id) || this.occupied.get(spot.id) === r.body.id)) {
        this.say(r, { text: "去三楼地毯开睡衣茶话会~", tone: "social", duration: 3.2 });
        this.sendToSpotInterruptible(r, spot);
      }
    }
  }

  private sendToSpotInterruptible(s: ResidentState, spot: LifeSpot) {
    if (s.seated) {
      s.pendingSpot = spot;
      this.beginStandUp(s, false);
      return;
    }
    this.goToSpot(s, spot);
  }

  /* ==================== P0-3: Encounter Chat & Spectator Attraction ==================== */

  private tryTriggerEncounterChat(s: ResidentState): boolean {
    if (s.chatCooldown > 0 || s.wantsWork || s.liftDest || s.seated) return false;
    const ax = s.body.anchor.position.x;
    const az = s.body.anchor.position.z;
    for (const other of this.residents.values()) {
      if (other === s || other.floor !== s.floor || this.atDoor(other)) continue;
      if (other.chatCooldown > 0 || other.wantsWork || other.liftDest || other.seated) continue;
      const otherAvailable =
        other.phase === "walk" ||
        other.phase === "idle" ||
        other.phase === "yield" ||
        (other.phase === "action" && other.spotId !== "f1_kitchen_stove");
      if (!otherAvailable) continue;
      const dx = other.body.anchor.position.x - ax;
      const dz = other.body.anchor.position.z - az;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.40 && dist < 1.55) {
        // 35% chance to pause face-to-face for a 5-7s roommate chat!
        if (this.rand(s) < 0.35) {
          this.startEncounterChat(s, other);
          return true;
        }
        // Prevent rolling every frame while passing each other.
        s.chatCooldown = 3.0;
      }
    }
    return false;
  }

  private startEncounterChat(a: ResidentState, b: ResidentState) {
    this.stats.encounterChats++;
    const pair = BUBBLE_LINES.chatPairs[Math.floor(this.rand(a) * BUBBLE_LINES.chatPairs.length)]!;
    const duration = this.range(a, 5.2, 6.8);
    const dx = b.body.anchor.position.x - a.body.anchor.position.x;
    const dz = b.body.anchor.position.z - a.body.anchor.position.z;
    const yawAB = Math.atan2(dx, dz);
    const yawBA = Math.atan2(-dx, -dz);

    a.phase = "chat";
    a.chatPartner = b.body.id;
    a.timer = duration;
    a.targetYaw = yawAB;
    a.baseYaw = yawAB;
    a.chatReplyLine = null;
    a.chatReplyAt = 0;
    a.chatCooldown = 26;
    this.setExpr(a, "smile");
    this.playClip(a, "Talk", T.LoopRepeat, 1, 0.22);
    this.say(a, { text: pair[0], tone: "social", duration: 3.2 });

    b.phase = "chat";
    b.chatPartner = a.body.id;
    b.timer = duration;
    b.targetYaw = yawBA;
    b.baseYaw = yawBA;
    b.chatReplyLine = pair[1];
    b.chatReplyAt = duration - 2.3;
    b.chatCooldown = 26;
    this.setExpr(b, "shy");
    this.playClip(b, "Talk", T.LoopRepeat, 1, 0.22);
  }

  private endChatWith(s: ResidentState) {
    const partner = s.chatPartner ? this.residents.get(s.chatPartner) : undefined;
    s.chatPartner = null;
    s.chatReplyLine = null;
    if (partner && partner.chatPartner === s.body.id) {
      partner.chatPartner = null;
      partner.chatReplyLine = null;
      if (partner.phase === "chat") {
        this.chooseNextLifeSpot(partner);
      }
    }
  }

  /** Check if someone on the same floor is playing piano or cooking -> walk over to watch! */
  private pickSpectatorSpot(s: ResidentState): LifeSpot | null {
    for (const other of this.residents.values()) {
      if (other === s || other.floor !== s.floor) continue;
      const busyAtStage = other.phase === "action" || other.phase === "idle" || other.phase === "sit-down";
      if (!busyAtStage) continue;
      if (other.spotId === "f2_piano_play" && !this.occupied.has("f2_piano_nook")) {
        if (this.rand(s) < 0.65) {
          this.stats.spectatorWatches++;
          return LIFE_SPOTS.find((sp) => sp.id === "f2_piano_nook") ?? null;
        }
      }
      if (other.spotId === "f1_kitchen_stove" && !this.occupied.has("f1_kitchen_island")) {
        if (this.rand(s) < 0.60) {
          this.stats.spectatorWatches++;
          return LIFE_SPOTS.find((sp) => sp.id === "f1_kitchen_island") ?? null;
        }
      }
    }
    return null;
  }

  /* ==================== Movement & Spot Selection ==================== */

  private beginStandUp(s: ResidentState, thenWork: boolean) {
    const desk = WORK_DESKS[s.body.id];
    const sitClip = s.body.clips.get("Sit");
    s.headingToDesk = thenWork && s.floor === "f2" && s.workStage !== "accept";
    s.seatFromX = s.body.anchor.position.x;
    s.seatFromZ = s.body.anchor.position.z;
    if (s.atDesk || (!s.targetSpot && s.floor === "f2")) {
      s.seatToX = desk.approachX;
      s.seatToZ = desk.approachZ;
      s.node = desk.approachNode;
    } else if (s.targetSpot && s.targetSpot.floor === s.floor) {
      s.seatToX = s.targetSpot.x;
      s.seatToZ = s.targetSpot.z;
      s.node = s.targetSpot.node;
    } else {
      const n = FLOOR_GRAPHS[s.floor].nodes[s.node];
      s.seatToX = n ? n[0] : s.seatFromX;
      s.seatToZ = n ? n[1] : s.seatFromZ;
    }
    s.seatToY = 0;
    s.seatDuration = sitClip ? Math.min(1.15, sitClip.duration) : 0.9;
    s.seatElapsed = 0;
    s.atDesk = false;
    if (!thenWork && !s.rewardPending) s.workStage = "none";
    if (sitClip) {
      this.playClip(s, "Sit", T.LoopOnce, -1, 0.2, true);
    } else {
      this.playClip(s, "Idle", T.LoopRepeat, RESIDENT_SEEDS[s.body.id].idleScale);
    }
    s.phase = "stand-up";
  }

  private beginSitDown(s: ResidentState, toX: number, toZ: number, toY: number, yaw: number, isBed = false) {
    const sitClip = isBed ? s.body.clips.get("Sleep") : s.body.clips.get("Sit");
    s.seatFromX = s.body.anchor.position.x;
    s.seatFromZ = s.body.anchor.position.z;
    s.seatToX = toX;
    s.seatToZ = toZ;
    s.seatToY = toY;
    s.targetYaw = yaw;
    s.baseYaw = yaw;
    s.seatDuration = isBed ? 0.9 : sitClip ? Math.min(1.15, sitClip.duration) : 0.9;
    s.seatElapsed = 0;
    if (isBed) {
      this.playClip(s, "Sleep", T.LoopRepeat, 1, 0.28);
    } else if (sitClip) {
      this.playClip(s, "Sit", T.LoopOnce, 1, 0.2);
    } else {
      this.playClip(s, "Rest", T.LoopRepeat, 1);
    }
    s.phase = "sit-down";
  }

  private beginWalkToNode(s: ResidentState, destNode: string, finalX?: number, finalZ?: number) {
    const graph = FLOOR_GRAPHS[s.floor];
    const nodeIds = findGraphPath(s.floor, s.node, destNode);
    const pts: [number, number][] = [];
    const nodes: string[] = [];
    for (let i = 1; i < nodeIds.length; i++) {
      const id = nodeIds[i]!;
      const p = graph.nodes[id]!;
      pts.push([p[0], p[1]]);
      nodes.push(id);
    }
    if (finalX !== undefined && finalZ !== undefined) {
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(last[0] - finalX, last[1] - finalZ) > 0.02) {
        pts.push([finalX, finalZ]);
        nodes.push(destNode);
      }
    }
    if (!pts.length) {
      s.node = destNode;
      this.onArrived(s);
      return;
    }
    s.waypoints = pts;
    s.waypointNodes = nodes;
    s.waypointIndex = 0;
    this.prepareSegment(s);
  }

  private prepareSegment(s: ResidentState) {
    const target = s.waypoints[s.waypointIndex]!;
    const ax = s.body.anchor.position.x;
    const az = s.body.anchor.position.z;
    const dx = target[0] - ax;
    const dz = target[1] - az;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.02) {
      s.waypointIndex++;
      if (s.waypointIndex >= s.waypoints.length) {
        this.onArrived(s);
      } else {
        this.prepareSegment(s);
      }
      return;
    }
    s.segStartX = ax;
    s.segStartZ = az;
    s.segDist = dist;
    s.segProgress = 0;
    s.targetYaw = Math.atan2(dx, dz);
    const reached = s.waypointNodes[s.waypointIndex];
    if (s.floor === "f1" &&
        ((s.node === TEA_DOOR.inside && reached === TEA_DOOR.teaSide) ||
         (s.node === TEA_DOOR.teaSide && reached === TEA_DOOR.inside))) {
      this.playClip(s, "Idle", T.LoopRepeat, RESIDENT_SEEDS[s.body.id].idleScale, .14);
      s.phase = "door-wait";
      return;
    }
    const diff = Math.abs(shortestAngle(s.body.anchor.rotation.y, s.targetYaw));
    if (diff > 0.38 && s.activeClipName !== "Walk") {
      this.playClip(s, "Idle", T.LoopRepeat, RESIDENT_SEEDS[s.body.id].idleScale);
      s.phase = "turn-to-walk";
    } else {
      this.playClip(s, "Walk", T.LoopRepeat, 1, 0.22);
      s.phase = "walk";
    }
  }

  private onArrived(s: ResidentState) {
    // Arrived at elevator lobby to take a cross-floor trip!
    if (s.liftDest && s.liftDest.floor !== s.floor) {
      s.phase = "lift-wait";
      s.timer = 0;
      const doorYaw = s.floor === "f3" ? -Math.PI / 2 : Math.PI;
      s.targetYaw = doorYaw;
      s.baseYaw = doorYaw;
      this.playClip(s, "Idle", T.LoopRepeat, RESIDENT_SEEDS[s.body.id].idleScale, 0.2);
      return;
    }

    if (s.headingToDesk) {
      const desk = WORK_DESKS[s.body.id];
      s.targetYaw = desk.yaw;
      s.baseYaw = desk.yaw;
      s.phase = "turn-to-pose";
      this.playClip(s, "Idle", T.LoopRepeat, RESIDENT_SEEDS[s.body.id].idleScale);
      return;
    }

    const spot = s.targetSpot;
    if (!spot) {
      this.chooseNextLifeSpot(s);
      return;
    }
    s.targetYaw = spot.seat ? spot.seat.yaw : spot.yaw;
    s.baseYaw = s.targetYaw;
    this.playClip(s, "Idle", T.LoopRepeat, RESIDENT_SEEDS[s.body.id].idleScale);
    s.phase = "turn-to-pose";
  }

  private enterStandingIdle(s: ResidentState, seconds: number) {
    s.phase = "idle";
    s.timer = Math.min(seconds, 3.6);
    s.glanceTimer = this.range(s, 1.4, 2.4);
    s.fidgetAt = s.timer * this.range(s, 0.35, 0.6);
    s.fidgetLeft = 0;
    s.fidgetDone = false;
  }

  private startSpotActivity(s: ResidentState) {
    const spot = s.targetSpot;
    if (!spot) {
      this.enterStandingIdle(s, this.range(s, 2.0, 3.2));
      return;
    }
    const pick = spot.actions[Math.floor(this.rand(s) * spot.actions.length)]!;
    const clip = s.body.clips.get(pick.clip);
    s.actionClip = pick.clip;
    s.idleAfter = Math.min(this.range(s, pick.idleAfter[0], pick.idleAfter[1]), spot.seat ? 4.6 : 3.0);

    // Check if we arrived as a spectator watching piano or cooking!
    const watchingPiano =
      spot.id === "f2_piano_nook" &&
      [...this.residents.values()].some((o) => o !== s && o.spotId === "f2_piano_play" && o.phase === "action");
    const watchingCook =
      spot.id === "f1_kitchen_island" &&
      [...this.residents.values()].some((o) => o !== s && o.spotId === "f1_kitchen_stove" && o.phase === "action");

    const period = getSchedulePeriod(this.nowDate(), s.body.id);
    if (watchingPiano) {
      this.setExpr(s, "excited");
      this.say(s, { text: this.pickLine(s, BUBBLE_LINES.watchPiano), tone: "social", duration: 3.4 });
    } else if (watchingCook) {
      this.setExpr(s, "happy");
      this.say(s, { text: this.pickLine(s, BUBBLE_LINES.watchCook), tone: "social", duration: 3.4 });
    } else {
      const expr: ExpressionId =
        period === "sleep" ? "sleepy" : pick.expression ?? (s.workStage === "reward" ? "happy" : "smile");
      this.setExpr(s, expr);
      if (pick.bubbleKey && (s.workStage === "reward" || this.rand(s) < 0.72)) {
        this.say(s, {
          text: this.pickLine(s, BUBBLE_LINES.action[pick.bubbleKey]),
          tone: "life",
          duration: 3.5,
        });
      }
    }

    if (s.workStage === "reward") s.workStage = "none";

    if (clip && pick.clip !== "Idle") {
      this.playClip(s, pick.clip, T.LoopRepeat, 1, 0.26);
      s.phase = "action";
      s.timer = Math.max(2.6, Math.min(9.0, clip.duration * pick.loops));
    } else if (s.seated) {
      this.playClip(s, "Rest", T.LoopRepeat, RESIDENT_SEEDS[s.body.id].idleScale, 0.26);
      s.phase = "idle";
      s.timer = s.idleAfter + this.range(s, 1.8, 3.4);
      s.fidgetDone = true;
    } else {
      this.playClip(s, "Idle", T.LoopRepeat, RESIDENT_SEEDS[s.body.id].idleScale, 0.26);
      this.enterStandingIdle(s, s.idleAfter + this.range(s, 0.4, 1.0));
    }
  }

  private goToSpot(s: ResidentState, spot: LifeSpot) {
    this.claimSpot(s, spot.id);
    s.targetSpot = spot;
    if (spot.floor === s.floor) {
      this.beginWalkToNode(s, spot.node, spot.x, spot.z);
    } else {
      this.beginCrossFloorTrip(s, { floor: spot.floor, toDesk: false, spot });
    }
  }

  private spotWeight(s: ResidentState, spot: LifeSpot, period: SchedulePeriod): number {
    const id = s.body.id;
    const tags = spot.tags ?? [];
    // One early visit shows the door in the ordinary scene, not a looping demo.
    if (spot.id === TEA_VISIT) return 0; // only the one explicit first visit
    let w = 1.0;

    // Sleep period: strongly head to own bed!
    if (period === "sleep") {
      if (spot.id === SLEEP_SPOT_ID[id]) return 18.0;
      if (tags.includes("sleep")) return 0;
      return 0.15;
    }
    // Never sleep on beds outside sleep hours
    if (tags.includes("sleep")) return 0;

    // Exclusive spots belong to their owner only
    if (spot.owner && spot.owner !== id) return 0;

    // Personality home affinity + cross-floor favorite affinity
    if (tags.includes(`home_${id}`)) w *= 2.2;
    if (tags.includes(`visit_${id}`)) w *= 2.6;
    if (spot.residents[0] === id) w *= 1.35;

    // 24h schedule weights
    if (period === "morning") {
      if (tags.includes("morning")) w *= 3.4;
      if (spot.id === "f3_attic_wash" || spot.id === "f1_dressing_mirror" || spot.id === "f1_kitchen_stove") w *= 2.2;
    } else if (period === "mealtime") {
      if (tags.includes("mealtime") || tags.includes("dining")) w *= 4.0;
    } else if (period === "evening") {
      if (tags.includes("evening") || tags.includes("sofa_party") || tags.includes("rug_party")) w *= 3.2;
      if (spot.id === "f3_attic_bath" || spot.id === "f3_attic_telescope") w *= 2.4;
    } else {
      if (tags.includes("day")) w *= 1.6;
    }
    return w;
  }

  private pickWeightedSpot(s: ResidentState, preferId?: string): LifeSpot | null {
    const period = getSchedulePeriod(this.nowDate(), s.body.id);

    if (preferId) {
      const exact = LIFE_SPOTS.find((sp) => sp.id === preferId);
      if (exact && (!this.occupied.has(exact.id) || this.occupied.get(exact.id) === s.body.id)) {
        return exact;
      }
    }

    // Sleep time: directly claim own bed!
    if (period === "sleep") {
      const bed = LIFE_SPOTS.find((sp) => sp.id === SLEEP_SPOT_ID[s.body.id]);
      if (bed && (!this.occupied.has(bed.id) || this.occupied.get(bed.id) === s.body.id)) {
        return bed;
      }
    }

    // Spectator attraction: if someone on same floor is playing piano or cooking!
    const spectator = this.pickSpectatorSpot(s);
    if (spectator) return spectator;

    // 60% home floor vs 40% cross-floor visiting!
    const homeFloor = HOME_FLOOR[s.body.id];
    const wantCrossFloor = this.rand(s) < 0.40;
    const allValid = LIFE_SPOTS.filter(
      (sp) =>
        sp.id !== s.spotId &&
        sp.residents.includes(s.body.id) &&
        (!sp.owner || sp.owner === s.body.id) &&
        (!this.occupied.has(sp.id) || this.occupied.get(sp.id) === s.body.id) &&
        this.spotWeight(s, sp, period) > 0,
    );
    if (!allValid.length) return null;

    const preferredPool = allValid.filter((sp) =>
      wantCrossFloor ? sp.floor !== homeFloor : sp.floor === homeFloor,
    );
    const pool = preferredPool.length ? preferredPool : allValid;

    let totalW = 0;
    const weights = pool.map((sp) => {
      const w = this.spotWeight(s, sp, period);
      totalW += w;
      return w;
    });
    let r = this.rand(s) * totalW;
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i]!;
      if (r <= 0) return pool[i]!;
    }
    return pool[pool.length - 1]!;
  }

  private chooseNextLifeSpot(s: ResidentState, preferId?: string) {
    const goSeeTeaRoom = !preferId && s.teaVisitPending && s.floor === "f1" &&
      s.spotId === "f1_foyer_greet" && getSchedulePeriod(this.nowDate(), s.body.id) !== "sleep";
    const next = this.pickWeightedSpot(s, goSeeTeaRoom ? TEA_VISIT : preferId);
    if (next?.id === TEA_VISIT) s.teaVisitPending = false;
    if (!next) {
      if (s.seated) {
        s.phase = "idle";
        s.timer = this.range(s, 2.5, 4.0);
        s.fidgetDone = true;
      } else {
        this.enterStandingIdle(s, this.range(s, 2.0, 3.2));
      }
      return;
    }
    this.goToSpot(s, next);
  }

  private isBlockedAhead(s: ResidentState, tx: number, tz: number): boolean {
    if (s.yieldIgnoreTimer > 0) return false;
    const ax = s.body.anchor.position.x;
    const az = s.body.anchor.position.z;
    const vx = tx - ax;
    const vz = tz - az;
    const vLen = Math.hypot(vx, vz);
    if (vLen < 1e-4) return false;
    const nx = vx / vLen;
    const nz = vz / vLen;
    for (const other of this.residents.values()) {
      if (other === s || other.floor !== s.floor || this.isInElevator(other)) continue;
      const ox = other.body.anchor.position.x - ax;
      const oz = other.body.anchor.position.z - az;
      const dist = Math.hypot(ox, oz);
      if (dist < PERSONAL_SPACE && ox * nx + oz * nz > 0.05) return true;
    }
    return false;
  }

  private advanceState(s: ResidentState, dt: number) {
    const cfg = RESIDENT_SEEDS[s.body.id];
    const anchor = s.body.anchor;

    switch (s.phase) {
      case "opening": {
        if (s.atDesk && s.wantsWork) {
          s.phase = "typing";
          s.workStage = "working";
          this.setExpr(s, "focus");
          s.timer = this.range(s, 10, 16);
          return;
        }
        s.timer -= dt;
        if ((s.body.id === "chii" || s.body.id === "gemini") && s.timer < 0.30 && s.timer > 0) {
          const stroll = OPENING_ACTOR_STROLLS.find((st) => st.id === s.body.id);
          if (stroll) {
            const k = smoothstep01((0.30 - s.timer) / 0.30);
            anchor.rotation.y += shortestAngle(anchor.rotation.y, stroll.yaw) * Math.min(1, k * 0.45 + dt * 5);
          }
        }
        if (s.timer <= 0) {
          if (s.atDesk && !s.wantsWork) {
            const endClip = s.body.clips.get("TypingEnd");
            if (endClip) {
              this.playClip(s, "TypingEnd", T.LoopOnce, 1, 0.16);
              s.phase = "typing-end";
              s.timer = endClip.duration;
            } else {
              this.beginStandUp(s, false);
            }
          } else {
            this.chooseNextLifeSpot(s, cfg.firstSpot);
          }
        }
        break;
      }

      case "work-accept": {
        const d = shortestAngle(anchor.rotation.y, s.targetYaw);
        anchor.rotation.y += Math.sign(d) * Math.min(Math.abs(d), TURN_SPEED * 1.5 * dt);
        s.timer -= dt;
        if (s.timer <= 0) {
          if (s.wantsWork) {
            this.proceedToWorkDesk(s);
          } else {
            s.workStage = "none";
            this.chooseNextLifeSpot(s);
          }
        }
        break;
      }

      case "work-done": {
        const d = shortestAngle(anchor.rotation.y, s.targetYaw);
        anchor.rotation.y += Math.sign(d) * Math.min(Math.abs(d), TURN_SPEED * 1.5 * dt);
        s.timer -= dt;
        if (s.timer <= 0) {
          if (s.wantsWork) {
            this.triggerWorkAccept(s);
          } else {
            this.startAfterWorkReward(s);
          }
        }
        break;
      }

      case "turn-to-walk": {
        const d = shortestAngle(anchor.rotation.y, s.targetYaw);
        const step = Math.sign(d) * Math.min(Math.abs(d), TURN_SPEED * dt);
        anchor.rotation.y += step;
        if (Math.abs(d - step) < 0.03) {
          anchor.rotation.y = s.targetYaw;
          this.playClip(s, "Walk", T.LoopRepeat, 1, 0.2);
          s.phase = "walk";
        }
        break;
      }

      case "door-wait": {
        const d = shortestAngle(anchor.rotation.y, s.targetYaw);
        anchor.rotation.y += Math.sign(d) * Math.min(Math.abs(d), TURN_SPEED*dt);
        if (this.doors.request(s.body.id, this.salonOccupants(s)) &&
            Math.abs(shortestAngle(anchor.rotation.y, s.targetYaw)) < .03) {
          anchor.rotation.y = s.targetYaw;
          this.playClip(s, "Walk", T.LoopRepeat, 1, .16);
          s.phase = "walk";
        }
        break;
      }

      case "walk": {
        const target = s.waypoints[s.waypointIndex];
        if (!target) {
          this.onArrived(s);
          return;
        }
        const crossing = this.doors.owns(s.body.id);
        if (!crossing && this.tryTriggerEncounterChat(s)) return;
        if (!crossing && this.isBlockedAhead(s, target[0], target[1])) {
          this.playClip(s, "Idle", T.LoopRepeat, cfg.idleScale, 0.2);
          s.phase = "yield";
          s.timer = this.range(s, 0.55, 1.0);
          if (s.yieldBubbleCooldown <= 0) {
            s.yieldBubbleCooldown = 8.0;
            this.setExpr(s, "shy");
            this.say(s, {
              text: this.pickLine(s, BUBBLE_LINES.yield),
              tone: "social",
              duration: 2.8,
            });
          }
          return;
        }

        const dYaw = shortestAngle(anchor.rotation.y, s.targetYaw);
        anchor.rotation.y += Math.sign(dYaw) * Math.min(Math.abs(dYaw), TURN_SPEED * 1.4 * dt);

        s.segProgress = Math.min(s.segDist, s.segProgress + WALK_SPEED * dt);
        const frac = s.segDist > 1e-4 ? s.segProgress / s.segDist : 1;
        anchor.position.x = s.segStartX + (target[0] - s.segStartX) * frac;
        anchor.position.z = s.segStartZ + (target[1] - s.segStartZ) * frac;
        if (frac >= 1) {
          if (crossing) this.doors.release(s.body.id);
          const reached = s.waypointNodes[s.waypointIndex];
          if (reached) s.node = reached;
          s.waypointIndex++;
          if (s.waypointIndex >= s.waypoints.length) {
            this.onArrived(s);
          } else {
            this.prepareSegment(s);
          }
        }
        break;
      }

      case "yield": {
        s.timer -= dt;
        if (s.timer <= 0) {
          const target = s.waypoints[s.waypointIndex];
          if (target && !this.isBlockedAhead(s, target[0], target[1])) {
            this.playClip(s, "Walk", T.LoopRepeat, 1, 0.18);
            s.phase = "walk";
          } else if (s.liftDest || s.headingToDesk) {
            // Brief courtesy pass-through window so two roommates heading to the lift never deadlock.
            s.yieldIgnoreTimer = 2.6;
            this.playClip(s, "Walk", T.LoopRepeat, 1, 0.18);
            s.phase = "walk";
          } else {
            this.chooseNextLifeSpot(s);
          }
        }
        break;
      }

      case "chat": {
        const d = shortestAngle(anchor.rotation.y, s.targetYaw);
        anchor.rotation.y += Math.sign(d) * Math.min(Math.abs(d), TURN_SPEED * dt);
        s.timer -= dt;
        if (s.chatReplyLine && s.timer <= s.chatReplyAt) {
          const reply = s.chatReplyLine;
          s.chatReplyLine = null;
          this.setExpr(s, "happy");
          this.say(s, { text: reply, tone: "social", duration: 3.2 });
        }
        if (s.timer <= 0) {
          this.endChatWith(s);
          if (s.targetSpot && s.targetSpot.floor === s.floor) {
            this.beginWalkToNode(s, s.targetSpot.node, s.targetSpot.x, s.targetSpot.z);
          } else {
            this.chooseNextLifeSpot(s);
          }
        }
        break;
      }

      case "lift-wait": {
        const d = shortestAngle(anchor.rotation.y, s.targetYaw);
        anchor.rotation.y += Math.sign(d) * Math.min(Math.abs(d), TURN_SPEED * dt);
        s.timer += dt;
        // Subtle live wave/glance while waiting if wait exceeds 2.2s so nobody freezes in Idle
        if (s.timer > 2.2 && s.activeClipName === "Idle") {
          this.playClip(s, "Wave", T.LoopOnce, 1, 0.22);
        }
        break;
      }

      case "lift-board": {
        const pt = s.liftPath[s.liftPathIdx];
        if (!pt) {
          this.attachToCar(s);
          s.targetYaw = this.cameraYaw;
          s.baseYaw = this.cameraYaw;
          s.phase = "lift-ride";
          this.setExpr(s, s.wantsWork ? "focus" : "smile");
          this.playClip(s, "Idle", T.LoopRepeat, cfg.idleScale, 0.18);
          return;
        }
        const dx = pt[0] - anchor.position.x;
        const dz = pt[1] - anchor.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.03) {
          anchor.position.x = pt[0];
          anchor.position.z = pt[1];
          s.liftPathIdx++;
          if (s.liftPathIdx >= s.liftPath.length) {
            this.attachToCar(s);
            s.targetYaw = this.cameraYaw;
            s.baseYaw = this.cameraYaw;
            s.phase = "lift-ride";
            this.setExpr(s, s.wantsWork ? "focus" : "smile");
            this.playClip(s, "Idle", T.LoopRepeat, cfg.idleScale, 0.18);
          }
        } else {
          const yaw = Math.atan2(dx, dz);
          const d = shortestAngle(anchor.rotation.y, yaw);
          anchor.rotation.y += Math.sign(d) * Math.min(Math.abs(d), TURN_SPEED * 1.6 * dt);
          const step = Math.min(dist, LIFT_BOARD_SPEED * dt);
          anchor.position.x += (dx / dist) * step;
          anchor.position.z += (dz / dist) * step;
        }
        break;
      }

      case "lift-ride": {
        // Face outward toward the camera through the panoramic glass!
        const d = shortestAngle(anchor.rotation.y, this.cameraYaw);
        anchor.rotation.y += Math.sign(d) * Math.min(Math.abs(d), TURN_SPEED * 1.3 * dt);
        break;
      }

      case "lift-exit": {
        const pt = s.liftPath[s.liftPathIdx];
        if (!pt) {
          this.onExitedElevator(s);
          return;
        }
        const dx = pt[0] - anchor.position.x;
        const dz = pt[1] - anchor.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.03) {
          anchor.position.x = pt[0];
          anchor.position.z = pt[1];
          s.liftPathIdx++;
          if (s.liftPathIdx >= s.liftPath.length) {
            this.onExitedElevator(s);
          }
        } else {
          const yaw = Math.atan2(dx, dz);
          const d = shortestAngle(anchor.rotation.y, yaw);
          anchor.rotation.y += Math.sign(d) * Math.min(Math.abs(d), TURN_SPEED * 1.6 * dt);
          const step = Math.min(dist, LIFT_BOARD_SPEED * dt);
          anchor.position.x += (dx / dist) * step;
          anchor.position.z += (dz / dist) * step;
        }
        break;
      }

      case "turn-to-pose": {
        const d = shortestAngle(anchor.rotation.y, s.targetYaw);
        const step = Math.sign(d) * Math.min(Math.abs(d), TURN_SPEED * dt);
        anchor.rotation.y += step;
        if (Math.abs(d - step) < 0.03) {
          anchor.rotation.y = s.targetYaw;
          if (s.headingToDesk) {
            const desk = WORK_DESKS[s.body.id];
            this.beginSitDown(s, desk.x, desk.z, desk.y - FLOOR_Y.f2, desk.yaw, false);
          } else if (s.targetSpot?.seat) {
            const seat = s.targetSpot.seat;
            this.beginSitDown(s, seat.x, seat.z, seat.yOffset, seat.yaw, Boolean(seat.isBed));
          } else {
            this.startSpotActivity(s);
          }
        }
        break;
      }

      case "sit-down": {
        s.seatElapsed += dt;
        const t = Math.min(1, s.seatElapsed / s.seatDuration);
        const posK = smoothstep01((t - 0.04) / 0.72);
        anchor.position.x = s.seatFromX + (s.seatToX - s.seatFromX) * posK;
        anchor.position.z = s.seatFromZ + (s.seatToZ - s.seatFromZ) * posK;
        anchor.position.y = s.seatToY * posK;
        if (t >= 1) {
          anchor.position.set(s.seatToX, s.seatToY, s.seatToZ);
          s.seated = true;
          if (s.headingToDesk) {
            s.headingToDesk = false;
            s.atDesk = true;
            s.workStage = "working";
            s.workBubbleTimer = this.range(s, 7, 13);
            this.setExpr(s, "focus");
            const startClip = s.body.clips.get("TypingStart");
            if (startClip) {
              this.playClip(s, "TypingStart", T.LoopOnce, 1, 0.16);
              s.phase = "typing-start";
              s.timer = startClip.duration;
            } else {
              this.playClip(s, "Typing", T.LoopRepeat, 1, 0.2);
              s.phase = "typing";
              s.timer = this.range(s, 10, 16);
            }
          } else {
            this.startSpotActivity(s);
          }
        }
        break;
      }

      case "stand-up": {
        s.seatElapsed += dt;
        const t = Math.min(1, s.seatElapsed / s.seatDuration);
        const posK = smoothstep01((t - 0.28) / 0.68);
        anchor.position.x = s.seatFromX + (s.seatToX - s.seatFromX) * posK;
        anchor.position.z = s.seatFromZ + (s.seatToZ - s.seatFromZ) * posK;
        anchor.position.y = anchor.position.y * (1 - posK);
        if (t >= 1) {
          anchor.position.set(s.seatToX, 0, s.seatToZ);
          s.seated = false;
          this.playClip(s, "Idle", T.LoopRepeat, cfg.idleScale, 0.2);
          if (s.wantsWork) {
            if (s.workStage === "accept") {
              this.enterWorkAcceptPhase(s);
            } else {
              this.proceedToWorkDesk(s);
            }
          } else if (s.rewardPending) {
            this.enterWorkDonePhase(s);
          } else if (s.pendingSpot) {
            const next = s.pendingSpot;
            s.pendingSpot = null;
            this.goToSpot(s, next);
          } else {
            this.chooseNextLifeSpot(s);
          }
        }
        break;
      }

      case "action": {
        s.timer -= dt;
        if (s.timer <= 0) {
          const isBed = Boolean(s.targetSpot?.seat?.isBed);
          const period = getSchedulePeriod(this.nowDate(), s.body.id);
          if (isBed && period === "sleep") {
            // Stay sleeping comfortably during night hours
            s.timer = this.range(s, 6.0, 9.0);
            this.setExpr(s, "sleepy");
            return;
          }
          this.playClip(s, s.seated ? "Rest" : "Idle", T.LoopRepeat, cfg.idleScale, 0.28);
          if (s.seated) {
            s.phase = "idle";
            s.timer = s.idleAfter;
            s.fidgetDone = true;
          } else {
            this.enterStandingIdle(s, s.idleAfter);
          }
        }
        break;
      }

      case "idle": {
        s.timer -= dt;
        if (!s.seated) {
          if (this.tryTriggerEncounterChat(s)) return;
          if (s.fidgetLeft > 0) {
            s.fidgetLeft -= dt;
            if (s.fidgetLeft <= 0) {
              this.playClip(s, "Idle", T.LoopRepeat, cfg.idleScale, 0.24);
            }
          } else if (!s.fidgetDone && s.timer <= s.fidgetAt) {
            s.fidgetDone = true;
            if (s.timer > 0.9) {
              const gestures = ["Talk", "Wave"].filter((n) => n !== s.activeClipName && s.body.clips.has(n));
              const name = gestures[Math.floor(this.rand(s) * gestures.length)];
              const clip = name ? s.body.clips.get(name) : undefined;
              if (name && clip) {
                this.playClip(s, name, T.LoopOnce, 1, 0.24);
                s.fidgetLeft = Math.min(clip.duration, s.timer - 0.3);
              }
            }
          }
          s.glanceTimer -= dt;
          if (s.glanceTimer <= 0) {
            const span = s.targetSpot?.glance ?? 0.26;
            let look = s.baseYaw + this.range(s, -span, span);
            for (const other of this.residents.values()) {
              if (other !== s && other.floor === s.floor && !this.isInElevator(other)) {
                const dx = other.body.anchor.position.x - anchor.position.x;
                const dz = other.body.anchor.position.z - anchor.position.z;
                if (dx * dx + dz * dz < 3.6 && this.rand(s) < 0.48) {
                  look = Math.atan2(dx, dz);
                  break;
                }
              }
            }
            s.targetYaw = look;
            s.glanceTimer = this.range(s, 1.5, 2.7);
          }
          const d = shortestAngle(anchor.rotation.y, s.targetYaw);
          anchor.rotation.y += Math.sign(d) * Math.min(Math.abs(d), 0.95 * dt);
        }
        if (s.timer <= 0) {
          if (s.seated) {
            this.beginStandUp(s, false);
          } else {
            this.chooseNextLifeSpot(s);
          }
        }
        break;
      }

      case "typing-start": {
        s.timer -= dt;
        if (s.timer <= 0) {
          this.playClip(s, "Typing", T.LoopRepeat, this.range(s, 0.96, 1.05), 0.16);
          s.phase = "typing";
          s.timer = this.range(s, 10, 16);
        }
        break;
      }

      case "typing": {
        s.timer -= dt;
        s.workBubbleTimer -= dt;
        if (s.workBubbleTimer <= 0) {
          s.workBubbleTimer = this.range(s, 16, 26);
          this.say(s, {
            text: this.pickLine(s, BUBBLE_LINES.work.progress),
            tone: "work",
            duration: 3.4,
          });
        }
        if (s.timer <= 0) {
          if (s.activeAction) s.activeAction.timeScale = this.range(s, 0.92, 1.07);
          s.timer = this.range(s, 9, 15);
        }
        break;
      }

      case "typing-end": {
        s.timer -= dt;
        if (s.timer <= 0) {
          this.beginStandUp(s, false);
        }
        break;
      }
    }
  }
}
