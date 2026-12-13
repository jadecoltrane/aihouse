import * as T from "three";
import { FLOOR_Y } from "./house/villaConfig";
import { seatsOf, seatRotation } from "./house/furnitureConfig";
import { OPENING_ACTOR_STROLLS } from "./openingActorPlacement";

export type ResidentId = "chii" | "gemini" | "gpt" | "grok";
export type ResidentFloor = "f1" | "f2" | "f3";

export type LifeAction = Readonly<{
  clip: string;
  loops: number;
  idleAfter: readonly [number, number];
}>;

export type SeatPose = Readonly<{
  x: number;
  z: number;
  yOffset: number;
  yaw: number;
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
      salon_hub: [0.55, 0.48],
      dining_east: [0.65, -0.80],
      living_sofa_app: [1.80, -0.45],
      living_hearth: [1.75, -1.65],
      dining_north: [0.12, -1.20],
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
      ["salon_center", "salon_hub"],
      ["salon_hub", "dining_east"],
      ["salon_hub", "living_sofa_app"],
      ["dining_east", "living_sofa_app"],
      ["living_sofa_app", "living_hearth"],
      ["dining_east", "dining_north"],
      ["dining_north", "kitchen_pass"],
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
      hall_mid: [-0.15, 0.10],
      reading_linen_app: [0.20, 0.64],
      reading_rose_app: [0.20, 1.42],
      hall_sea_view: [-0.15, 2.05],
      hall_se: [0.48, 2.04],
      bedroom_window: [1.65, 2.15],
      bedroom_mid: [1.55, 1.25],
      piano_nook: [1.75, -0.85],
      east_window: [2.75, -0.75],
    },
    edges: [
      ["desk_s2_app", "desk_n2_app"],
      ["desk_n2_app", "studio_bookcase"],
      ["desk_s2_app", "hall_mid"],
      ["desk_s2_app", "piano_nook"],
      ["hall_mid", "reading_linen_app"],
      ["reading_linen_app", "reading_rose_app"],
      ["reading_rose_app", "hall_sea_view"],
      ["hall_mid", "hall_sea_view"],
      ["hall_sea_view", "hall_se"],
      ["hall_se", "bedroom_window"],
      ["bedroom_window", "bedroom_mid"],
      ["piano_nook", "east_window"],
    ],
  },
  f3: {
    nodes: {
      attic_bench_app: [2.00, 2.16],
      attic_window: [2.12, 1.98],
      attic_tea: [2.16, 1.48],
      attic_bed_south: [2.16, 1.08],
      attic_aisle: [1.85, 0.60],
      attic_center: [1.95, -0.35],
      attic_north: [2.15, -1.15],
      attic_bath_view: [2.20, -1.45],
    },
    edges: [
      ["attic_bench_app", "attic_window"],
      ["attic_window", "attic_tea"],
      ["attic_tea", "attic_bed_south"],
      ["attic_bed_south", "attic_aisle"],
      ["attic_aisle", "attic_center"],
      ["attic_center", "attic_north"],
      ["attic_north", "attic_bath_view"],
    ],
  },
};

export const LIFE_SPOTS: readonly LifeSpot[] = [
  /* -------- 1F: Foyer, Sunroom, Salon, Living, Kitchen -------- */
  {
    id: "f1_foyer_greet",
    floor: "f1",
    node: "foyer_greet",
    x: -0.30,
    z: 1.92,
    yaw: 0.35,
    glance: 0.32,
    residents: ["chii"],
    actions: [
      { clip: "Wave", loops: 1, idleAfter: [2.8, 4.6] },
      { clip: "Talk", loops: 1, idleAfter: [2.4, 4.2] },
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
    residents: ["chii", "gemini"],
    actions: [
      { clip: "Watering", loops: 2, idleAfter: [2.2, 3.8] },
      { clip: "Watering", loops: 1, idleAfter: [3.0, 4.5] },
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
    residents: ["chii", "gemini"],
    actions: [
      { clip: "Idle", loops: 2, idleAfter: [1.6, 3.0] },
      { clip: "Wave", loops: 1, idleAfter: [3.2, 5.0] },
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
    residents: ["chii"],
    actions: [
      { clip: "Talk", loops: 1, idleAfter: [2.6, 4.2] },
      { clip: "Wave", loops: 1, idleAfter: [2.8, 4.4] },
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
    residents: ["chii", "gemini"],
    actions: [
      { clip: "Talk", loops: 1, idleAfter: [2.5, 4.2] },
      { clip: "Idle", loops: 2, idleAfter: [1.5, 2.8] },
    ],
  },
  {
    id: "f1_living_sofa",
    floor: "f1",
    node: "living_sofa_app",
    x: 1.80,
    z: -0.45,
    yaw: Math.PI,
    glance: 0.14,
    seat: { x: 2.37, z: -0.17, yOffset: 0, yaw: Math.PI },
    residents: ["chii", "gemini"],
    actions: [
      { clip: "Eat", loops: 2, idleAfter: [4.5, 7.0] },
      { clip: "Rest", loops: 2, idleAfter: [1.2, 2.4] },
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
    residents: ["gemini", "chii"],
    actions: [
      { clip: "Idle", loops: 2, idleAfter: [2.2, 3.8] },
      { clip: "Talk", loops: 1, idleAfter: [2.8, 4.4] },
    ],
  },
  {
    id: "f1_kitchen_island",
    floor: "f1",
    node: "kitchen_island",
    x: -1.92,
    z: -0.10,
    yaw: Math.PI,
    glance: 0.32,
    residents: ["gemini", "chii"],
    actions: [
      { clip: "Talk", loops: 1, idleAfter: [2.6, 4.4] },
      { clip: "Wave", loops: 1, idleAfter: [2.5, 4.0] },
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
    actions: [
      { clip: "Cooking", loops: 2, idleAfter: [2.0, 3.6] },
      { clip: "Cooking", loops: 1, idleAfter: [2.6, 4.2] },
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
    residents: ["gemini"],
    actions: [{ clip: "Cooking", loops: 2, idleAfter: [2.0, 3.4] }],
  },
  {
    id: "f1_kitchen_fridge",
    floor: "f1",
    node: "kitchen_fridge",
    x: -2.61,
    z: -1.32,
    yaw: -Math.PI / 2,
    glance: 0.24,
    residents: ["gemini", "chii"],
    actions: [
      { clip: "Idle", loops: 1, idleAfter: [2.4, 3.8] },
      { clip: "Talk", loops: 1, idleAfter: [2.2, 3.6] },
    ],
  },

  /* -------- 2F: Studio, Reading Nook, Piano, Bedroom A -------- */
  {
    id: "f2_studio_bookcase",
    floor: "f2",
    node: "studio_bookcase",
    x: -0.55,
    z: -2.00,
    yaw: Math.PI,
    glance: 0.24,
    residents: ["gpt"],
    actions: [
      { clip: "Talk", loops: 1, idleAfter: [3.0, 5.0] },
      { clip: "Idle", loops: 2, idleAfter: [2.2, 3.6] },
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
    residents: ["gpt"],
    actions: [
      { clip: "Rest", loops: 2, idleAfter: [1.5, 3.0] },
      { clip: "Eat", loops: 2, idleAfter: [4.5, 7.0] },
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
    residents: ["gpt"],
    actions: [{ clip: "Rest", loops: 2, idleAfter: [1.5, 3.0] }],
  },
  {
    id: "f2_hall_sea_view",
    floor: "f2",
    node: "hall_sea_view",
    x: -0.15,
    z: 2.05,
    yaw: -0.45,
    glance: 0.34,
    residents: ["gpt"],
    actions: [
      { clip: "Idle", loops: 2, idleAfter: [2.0, 3.8] },
      { clip: "Wave", loops: 1, idleAfter: [3.2, 5.2] },
    ],
  },
  {
    id: "f2_piano_nook",
    floor: "f2",
    node: "piano_nook",
    x: 1.75,
    z: -0.85,
    yaw: 2.35,
    glance: 0.26,
    residents: ["gpt"],
    actions: [
      { clip: "Talk", loops: 1, idleAfter: [3.0, 4.8] },
      { clip: "Idle", loops: 2, idleAfter: [2.0, 3.4] },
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
    residents: ["gpt"],
    actions: [{ clip: "Idle", loops: 2, idleAfter: [2.5, 4.2] }],
  },
  {
    id: "f2_bedroom_window",
    floor: "f2",
    node: "bedroom_window",
    x: 1.65,
    z: 2.15,
    yaw: 0.10,
    glance: 0.32,
    residents: ["gpt"],
    actions: [
      { clip: "Idle", loops: 2, idleAfter: [2.2, 3.8] },
      { clip: "Wave", loops: 1, idleAfter: [2.8, 4.4] },
    ],
  },

  /* -------- 3F: Attic Round Window, Bench, Tea Nook, Promenade -------- */
  {
    id: "f3_attic_window",
    floor: "f3",
    node: "attic_window",
    x: 2.12,
    z: 1.98,
    yaw: 0.30,
    glance: 0.32,
    residents: ["grok"],
    actions: [
      { clip: "Idle", loops: 2, idleAfter: [2.4, 4.2] },
      { clip: "Talk", loops: 1, idleAfter: [3.0, 5.0] },
    ],
  },
  {
    id: "f3_attic_bench",
    floor: "f3",
    node: "attic_bench_app",
    x: 2.00,
    z: 2.16,
    yaw: Math.PI,
    glance: 0.14,
    seat: { x: 1.88, z: 2.47, yOffset: 0, yaw: Math.PI },
    residents: ["grok"],
    actions: [
      { clip: "Rest", loops: 2, idleAfter: [1.8, 3.2] },
      { clip: "Eat", loops: 2, idleAfter: [4.5, 7.2] },
    ],
  },
  {
    id: "f3_attic_tea",
    floor: "f3",
    node: "attic_tea",
    x: 2.16,
    z: 1.48,
    yaw: -1.45,
    glance: 0.28,
    residents: ["grok"],
    actions: [
      { clip: "Talk", loops: 1, idleAfter: [2.8, 4.5] },
      { clip: "Wave", loops: 1, idleAfter: [2.8, 4.6] },
    ],
  },
  {
    id: "f3_attic_center",
    floor: "f3",
    node: "attic_center",
    x: 1.95,
    z: -0.35,
    yaw: -0.90,
    glance: 0.38,
    residents: ["grok"],
    actions: [
      { clip: "Wave", loops: 1, idleAfter: [3.0, 5.0] },
      { clip: "Idle", loops: 2, idleAfter: [2.0, 3.4] },
    ],
  },
  {
    id: "f3_attic_bath_view",
    floor: "f3",
    node: "attic_bath_view",
    x: 2.20,
    z: -1.45,
    yaw: 1.45,
    glance: 0.24,
    residents: ["grok"],
    actions: [
      { clip: "Idle", loops: 2, idleAfter: [2.4, 4.0] },
      { clip: "Talk", loops: 1, idleAfter: [2.6, 4.2] },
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
  chii: buildDesk("chii", "desk_s1", "f1", "f1_foyer_greet", "desk_s2_app", -2.85, -0.44),
  gemini: buildDesk("gemini", "desk_n1", "f1", "f1_kitchen_island", "desk_n2_app", -2.95, -1.82),
  grok: buildDesk("grok", "desk_n2", "f3", "f3_attic_window", "desk_n2_app", -0.60, -1.82),
  gpt: buildDesk("gpt", "desk_s2", "f2", "f2_studio_bookcase", "desk_s2_app", -0.60, -0.44),
};

const WALK_SPEED = 0.64; // Matches the 1.20s Walk clip stride (~0.76H per cycle) without foot skating.
const TURN_SPEED = 3.4; // rad/s smooth turn rate
const FADE_SEC = 0.24;
const FLOOR_DISSOLVE_SEC = 0.26;
const PERSONAL_SPACE = 0.56;

const ADJACENCY: Record<ResidentFloor, Map<string, { to: string; dist: number }[]>> = {
  f1: buildAdjacency(FLOOR_GRAPHS.f1),
  f2: buildAdjacency(FLOOR_GRAPHS.f2),
  f3: buildAdjacency(FLOOR_GRAPHS.f3),
};

function buildAdjacency(graph: GraphDef) {
  const map = new Map<string, { to: string; dist: number }[]>();
  for (const k of Object.keys(graph.nodes)) map.set(k, []);
  for (const [a, b] of graph.edges) {
    const pa = graph.nodes[a]!, pb = graph.nodes[b]!;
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

/** Deterministic per-resident LCG so the four AI residents never synchronize mechanically. */
const RESIDENT_SEEDS: Record<ResidentId, { seed: number; startDelay: number; idleScale: number; firstSpot: string; startNode: string }> = {
  chii: { seed: 1031, startDelay: OPENING_ACTOR_STROLLS[0].delaySeconds, idleScale: 1.04, firstSpot: "f1_foyer_greet", startNode: "chii_start" },
  grok: { seed: 4099, startDelay: 1.9, idleScale: 0.91, firstSpot: "f3_attic_tea", startNode: "attic_bench_app" },
  gemini: { seed: 2741, startDelay: OPENING_ACTOR_STROLLS[1].delaySeconds, idleScale: 0.97, firstSpot: "f1_kitchen_island", startNode: "kitchen_west" },
  gpt: { seed: 6197, startDelay: 2.6, idleScale: 0.94, firstSpot: "f2_studio_bookcase", startNode: "desk_s2_app" },
};

type Phase =
  | "opening"
  | "turn-to-walk"
  | "walk"
  | "yield"
  | "turn-to-pose"
  | "sit-down"
  | "stand-up"
  | "action"
  | "idle"
  | "typing-start"
  | "typing"
  | "typing-end"
  | "fade-out"
  | "fade-in";

export interface ResidentBody {
  readonly id: ResidentId;
  readonly anchor: T.Group;
  readonly point: T.Sphere;
  readonly reveal: { value: number };
  readonly mixer: T.AnimationMixer;
  readonly clips: ReadonlyMap<string, T.AnimationClip>;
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
  subTimer: number;
  glanceTimer: number;
  baseYaw: number;
  targetYaw: number;
  seated: boolean;
  atDesk: boolean;
  /** True when the resident's status lamp says they should be working at 2F desk. */
  wantsWork: boolean;
  /** True while transitioning to 2F work desk on same floor (GPT). */
  headingToDesk: boolean;
  /** Pending cross-floor transfer destination. */
  pendingTransfer: { floor: ResidentFloor; toDesk: boolean; spot?: LifeSpot } | null;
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
  /** Standing-pause fidget: seconds left in the pause when a one-shot
   *  gesture (Talk/Wave) fires, how long it runs, and whether it fired. */
  fidgetAt: number;
  fidgetLeft: number;
  fidgetDone: boolean;
  activeAction: T.AnimationAction | null;
  activeClipName: string;
  needsPoseSync: boolean;
}

export class ResidentLifeDirector {
  private readonly floors: Readonly<Record<ResidentFloor, T.Group | undefined>>;
  private readonly residents = new Map<ResidentId, ResidentState>();
  private readonly occupied = new Map<string, ResidentId>();

  constructor(groups: Record<string, T.Group | undefined>) {
    this.floors = {
      f1: groups.furn_1f,
      f2: groups.furn_2f,
      f3: groups.furn_3f,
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
    const state: ResidentState = {
      body,
      floor: initialFloor,
      node: cfg.startNode,
      spotId: null,
      targetSpot: null,
      phase: "opening",
      rng: cfg.seed,
      timer: cfg.startDelay,
      subTimer: 0,
      glanceTimer: 3.5,
      baseYaw: body.anchor.rotation.y,
      targetYaw: body.anchor.rotation.y,
      seated: initialSeated,
      atDesk: body.id === "gpt" && initialSeated,
      wantsWork: body.id === "gpt",
      headingToDesk: false,
      pendingTransfer: null,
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
      idleAfter: 3,
      fidgetAt: 0,
      fidgetLeft: 0,
      fidgetDone: true,
      activeAction,
      activeClipName: clip?.name ?? initialClip,
      needsPoseSync: false,
    };
    this.residents.set(body.id, state);
  }

  unregister(id: ResidentId) {
    const s = this.residents.get(id);
    if (s?.spotId && this.occupied.get(s.spotId) === id) this.occupied.delete(s.spotId);
    this.residents.delete(id);
  }

  /** Called on reduced-motion so nobody stays mid-fade or mid-step. */
  freezeSafe(id: ResidentId) {
    const s = this.residents.get(id);
    if (!s) return;
    if (s.phase === "fade-out" || s.phase === "fade-in") {
      s.body.reveal.value = 1;
      s.phase = s.atDesk ? "typing" : "idle";
    }
    if (s.phase === "walk" || s.phase === "turn-to-walk" || s.phase === "yield") {
      this.playClip(s, "Idle", T.LoopRepeat, RESIDENT_SEEDS[id].idleScale);
      s.phase = "idle";
      s.timer = 2.0;
    }
  }

  tickResident(id: ResidentId, dt: number, visible: boolean, working: boolean | undefined) {
    const s = this.residents.get(id);
    if (!s) return;

    // Update desired work state whenever the status lamp query has resolved.
    if (working !== undefined) {
      s.wantsWork = working;
    } else if (id === "gpt") {
      // Hold GPT cleanly at the desk until initial status resolves.
      s.wantsWork = true;
    } else {
      s.wantsWork = false;
    }

    // Check if a work-status change should interrupt a quiet idle/typing state.
    this.checkWorkStatus(s);

    // Advance state machine (lightweight even when off-screen so rooms stay alive when orbited).
    this.advanceState(s, dt);

    // Sync world bounding sphere for accurate frustum culling as residents move.
    const floorY = FLOOR_Y[s.floor];
    s.body.point.center.set(
      s.body.anchor.position.x,
      floorY + s.body.anchor.position.y + 0.46,
      s.body.anchor.position.z,
    );

    // Performance guard: only skin/update AnimationMixer when resident is visible in camera frustum.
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

  private rand(s: ResidentState): number {
    s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
    return s.rng / 4294967296;
  }

  private range(s: ResidentState, min: number, max: number): number {
    return min + (max - min) * this.rand(s);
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
    if (s.activeClipName === clip.name && s.activeAction && loop === T.LoopRepeat && !startFromEnd && s.activeAction.timeScale * timeScale > 0) {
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

  private checkWorkStatus(s: ResidentState) {
    const desk = WORK_DESKS[s.body.id];
    // Case 1: Resident should be working at their 2F desk, but is currently living/roaming.
    if (s.wantsWork && !s.atDesk && !s.headingToDesk && !s.pendingTransfer) {
      if (s.phase === "opening" || s.phase === "idle" || s.phase === "action" || s.phase === "walk" || s.phase === "yield") {
        if (s.seated) {
          // Stand up gracefully first, then proceed to desk.
          this.beginStandUp(s, true);
          return;
        }
        if (s.floor === "f2") {
          this.claimSpot(s, null);
          s.targetSpot = null;
          s.headingToDesk = true;
          this.beginWalkToNode(s, desk.approachNode, desk.approachX, desk.approachZ);
        } else {
          // Cross-floor transition (1F/3F -> 2F workstation) via smooth dither dissolve.
          this.claimSpot(s, null);
          s.targetSpot = null;
          s.pendingTransfer = { floor: "f2", toDesk: true };
          s.phase = "fade-out";
          s.timer = FLOOR_DISSOLVE_SEC;
        }
      }
      return;
    }

    // Case 2: Resident is working at desk, and status lamp switched to idle -> leave desk & live!
    if (!s.wantsWork && s.atDesk && s.phase === "typing") {
      const endClip = s.body.clips.get("TypingEnd");
      if (endClip) {
        this.playClip(s, "TypingEnd", T.LoopOnce, 1, 0.16);
        s.phase = "typing-end";
        s.timer = endClip.duration;
      } else {
        this.leaveDesk(s);
      }
    }
  }

  private leaveDesk(s: ResidentState) {
    const desk = WORK_DESKS[s.body.id];
    if (desk.homeFloor === "f2") {
      // GPT stands up right from desk_s2 and walks out into 2F.
      s.atDesk = false;
      this.beginStandUp(s, false);
    } else {
      // Chii/Gemini/Grok smoothly dissolve from their 2F desk back to their home floor.
      const home = this.pickSpotFor(s, desk.homeFloor) ?? LIFE_SPOTS.find((sp) => sp.id === desk.homeSpot)!;
      this.claimSpot(s, home.id);
      s.pendingTransfer = { floor: desk.homeFloor, toDesk: false, spot: home };
      s.phase = "fade-out";
      s.timer = FLOOR_DISSOLVE_SEC;
    }
  }

  private beginStandUp(s: ResidentState, thenWork: boolean) {
    const desk = WORK_DESKS[s.body.id];
    const sitClip = s.body.clips.get("Sit");
    s.headingToDesk = thenWork && s.floor === "f2";
    s.seatFromX = s.body.anchor.position.x;
    s.seatFromZ = s.body.anchor.position.z;
    if (s.atDesk || (!s.targetSpot && s.floor === "f2")) {
      s.seatToX = desk.approachX;
      s.seatToZ = desk.approachZ;
      s.node = desk.approachNode;
    } else if (s.targetSpot) {
      s.seatToX = s.targetSpot.x;
      s.seatToZ = s.targetSpot.z;
      s.node = s.targetSpot.node;
    } else {
      const n = FLOOR_GRAPHS[s.floor].nodes[s.node];
      s.seatToX = n ? n[0] : s.seatFromX;
      s.seatToZ = n ? n[1] : s.seatFromZ;
    }
    s.seatToY = 0;
    s.seatDuration = sitClip ? sitClip.duration : 1.0;
    s.seatElapsed = 0;
    s.atDesk = false;
    if (sitClip) {
      this.playClip(s, "Sit", T.LoopOnce, -1, 0.2, true);
    } else {
      this.playClip(s, "Idle", T.LoopRepeat, RESIDENT_SEEDS[s.body.id].idleScale);
    }
    s.phase = "stand-up";
  }

  private beginSitDown(s: ResidentState, toX: number, toZ: number, toY: number, yaw: number) {
    const sitClip = s.body.clips.get("Sit");
    s.seatFromX = s.body.anchor.position.x;
    s.seatFromZ = s.body.anchor.position.z;
    s.seatToX = toX;
    s.seatToZ = toZ;
    s.seatToY = toY;
    s.targetYaw = yaw;
    s.baseYaw = yaw;
    s.seatDuration = sitClip ? sitClip.duration : 1.0;
    s.seatElapsed = 0;
    if (sitClip) {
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
    const diff = Math.abs(shortestAngle(s.body.anchor.rotation.y, s.targetYaw));
    if (diff > 0.35 && s.activeClipName !== "Walk") {
      this.playClip(s, "Idle", T.LoopRepeat, RESIDENT_SEEDS[s.body.id].idleScale);
      s.phase = "turn-to-walk";
    } else {
      this.playClip(s, "Walk", T.LoopRepeat, 1, 0.22);
      s.phase = "walk";
    }
  }

  private onArrived(s: ResidentState) {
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

  /** Enter a standing pause that stays alive: frequent glances plus one
   *  mid-pause fidget gesture, so a resident never just stands frozen. */
  private enterStandingIdle(s: ResidentState, seconds: number) {
    s.phase = "idle";
    s.timer = seconds;
    s.glanceTimer = this.range(s, 1.6, 2.8);
    s.fidgetAt = seconds * this.range(s, 0.3, 0.55);
    s.fidgetLeft = 0;
    s.fidgetDone = false;
  }

  private startSpotActivity(s: ResidentState) {
    const spot = s.targetSpot;
    if (!spot) {
      this.enterStandingIdle(s, this.range(s, 2.2, 3.6));
      return;
    }
    const pick = spot.actions[Math.floor(this.rand(s) * spot.actions.length)]!;
    const clip = s.body.clips.get(pick.clip);
    s.actionClip = pick.clip;
    // Standing pauses stay short; seated rests may linger a little longer.
    s.idleAfter = Math.min(this.range(s, pick.idleAfter[0], pick.idleAfter[1]), spot.seat ? 5.2 : 3.4);
    if (clip && pick.clip !== "Idle") {
      this.playClip(s, pick.clip, T.LoopRepeat, 1, 0.28);
      s.phase = "action";
      s.timer = clip.duration * pick.loops;
    } else if (s.seated) {
      this.playClip(s, "Rest", T.LoopRepeat, RESIDENT_SEEDS[s.body.id].idleScale, 0.28);
      s.phase = "idle";
      s.timer = s.idleAfter + this.range(s, 2.2, 4.5);
      s.fidgetDone = true;
    } else {
      this.playClip(s, "Idle", T.LoopRepeat, RESIDENT_SEEDS[s.body.id].idleScale, 0.28);
      this.enterStandingIdle(s, s.idleAfter + this.range(s, 0.6, 1.6));
    }
  }

  private pickSpotFor(s: ResidentState, floor: ResidentFloor, preferId?: string): LifeSpot | null {
    if (preferId) {
      const exact = LIFE_SPOTS.find((sp) => sp.id === preferId && sp.floor === floor);
      if (exact && (!this.occupied.has(exact.id) || this.occupied.get(exact.id) === s.body.id)) return exact;
    }
    const candidates = LIFE_SPOTS.filter(
      (sp) =>
        sp.floor === floor &&
        sp.id !== s.spotId &&
        sp.residents.includes(s.body.id) &&
        (!this.occupied.has(sp.id) || this.occupied.get(sp.id) === s.body.id),
    );
    if (!candidates.length) return null;
    // Prefer spots where this resident is listed first (personality affinity) 70% of the time.
    const favorites = candidates.filter((sp) => sp.residents[0] === s.body.id);
    const pool = favorites.length && this.rand(s) < 0.7 ? favorites : candidates;
    return pool[Math.floor(this.rand(s) * pool.length)]!;
  }

  private chooseNextLifeSpot(s: ResidentState, preferId?: string) {
    const next = this.pickSpotFor(s, s.floor, preferId);
    if (!next) {
      if (s.seated) {
        s.phase = "idle";
        s.timer = this.range(s, 4.0, 6.5);
        s.fidgetDone = true;
      } else {
        this.enterStandingIdle(s, this.range(s, 2.6, 4.2));
      }
      return;
    }
    this.claimSpot(s, next.id);
    s.targetSpot = next;
    this.beginWalkToNode(s, next.node, next.x, next.z);
  }

  private isBlockedAhead(s: ResidentState, tx: number, tz: number): boolean {
    const ax = s.body.anchor.position.x;
    const az = s.body.anchor.position.z;
    const vx = tx - ax;
    const vz = tz - az;
    const vLen = Math.hypot(vx, vz);
    if (vLen < 1e-4) return false;
    const nx = vx / vLen;
    const nz = vz / vLen;
    for (const other of this.residents.values()) {
      if (other === s || other.floor !== s.floor) continue;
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
          // GPT is working from the start -> transition smoothly into active typing loop.
          s.phase = "typing";
          s.timer = this.range(s, 10, 18);
          return;
        }
        s.timer -= dt;
        // Preserve the smooth pre-walk turn on Chii & Gemini's opening stroll.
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
              this.leaveDesk(s);
            }
          } else {
            this.chooseNextLifeSpot(s, cfg.firstSpot);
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

      case "walk": {
        const target = s.waypoints[s.waypointIndex];
        if (!target) {
          this.onArrived(s);
          return;
        }
        if (this.isBlockedAhead(s, target[0], target[1])) {
          this.playClip(s, "Idle", T.LoopRepeat, cfg.idleScale, 0.22);
          s.phase = "yield";
          s.timer = this.range(s, 0.65, 1.15);
          return;
        }
        // Smoothly steer toward the current segment heading while walking.
        const dYaw = shortestAngle(anchor.rotation.y, s.targetYaw);
        anchor.rotation.y += Math.sign(dYaw) * Math.min(Math.abs(dYaw), TURN_SPEED * 1.4 * dt);

        s.segProgress = Math.min(s.segDist, s.segProgress + WALK_SPEED * dt);
        const frac = s.segDist > 1e-4 ? s.segProgress / s.segDist : 1;
        anchor.position.x = s.segStartX + (target[0] - s.segStartX) * frac;
        anchor.position.z = s.segStartZ + (target[1] - s.segStartZ) * frac;
        if (frac >= 1) {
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
            this.playClip(s, "Walk", T.LoopRepeat, 1, 0.2);
            s.phase = "walk";
          } else {
            // Pick another clear spot so roommates never deadlock in narrow aisles.
            this.chooseNextLifeSpot(s);
          }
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
            this.beginSitDown(s, desk.x, desk.z, desk.y - FLOOR_Y.f2, desk.yaw);
          } else if (s.targetSpot?.seat) {
            const seat = s.targetSpot.seat;
            this.beginSitDown(s, seat.x, seat.z, seat.yOffset, seat.yaw);
          } else {
            this.startSpotActivity(s);
          }
        }
        break;
      }

      case "sit-down": {
        s.seatElapsed += dt;
        const t = Math.min(1, s.seatElapsed / s.seatDuration);
        // Slide smoothly back onto the cushion as knees bend during Sit.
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
            const startClip = s.body.clips.get("TypingStart");
            if (startClip) {
              this.playClip(s, "TypingStart", T.LoopOnce, 1, 0.16);
              s.phase = "typing-start";
              s.timer = startClip.duration;
            } else {
              this.playClip(s, "Typing", T.LoopRepeat, 1, 0.2);
              s.phase = "typing";
              s.timer = this.range(s, 10, 18);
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
        // Step forward off the seat back onto clear walkable floor as legs straighten.
        const posK = smoothstep01((t - 0.28) / 0.68);
        anchor.position.x = s.seatFromX + (s.seatToX - s.seatFromX) * posK;
        anchor.position.z = s.seatFromZ + (s.seatToZ - s.seatFromZ) * posK;
        anchor.position.y = anchor.position.y * (1 - posK);
        if (t >= 1) {
          anchor.position.set(s.seatToX, 0, s.seatToZ);
          s.seated = false;
          this.playClip(s, "Idle", T.LoopRepeat, cfg.idleScale, 0.2);
          if (s.wantsWork) {
            if (s.floor === "f2") {
              const desk = WORK_DESKS[s.body.id];
              s.headingToDesk = true;
              this.beginWalkToNode(s, desk.approachNode, desk.approachX, desk.approachZ);
            } else {
              this.claimSpot(s, null);
              s.targetSpot = null;
              s.pendingTransfer = { floor: "f2", toDesk: true };
              s.phase = "fade-out";
              s.timer = FLOOR_DISSOLVE_SEC;
            }
          } else {
            this.chooseNextLifeSpot(s);
          }
        }
        break;
      }

      case "action": {
        s.timer -= dt;
        if (s.timer <= 0) {
          this.playClip(s, s.seated ? "Rest" : "Idle", T.LoopRepeat, cfg.idleScale, 0.3);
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
        // Organic gentle glance while resting or taking in the view.
        if (!s.seated) {
          // Mid-pause fidget: one short gesture (a wave, a few words) so a
          // standing pause never reads as a frozen statue, then back to Idle.
          if (s.fidgetLeft > 0) {
            s.fidgetLeft -= dt;
            if (s.fidgetLeft <= 0) {
              this.playClip(s, "Idle", T.LoopRepeat, cfg.idleScale, 0.25);
            }
          } else if (!s.fidgetDone && s.timer <= s.fidgetAt) {
            s.fidgetDone = true;
            if (s.timer > 1.1) {
              const gestures = ["Talk", "Wave"].filter((n) => n !== s.activeClipName && s.body.clips.has(n));
              const name = gestures[Math.floor(this.rand(s) * gestures.length)];
              const clip = name ? s.body.clips.get(name) : undefined;
              if (name && clip) {
                this.playClip(s, name, T.LoopOnce, 1, 0.25);
                s.fidgetLeft = Math.min(clip.duration, s.timer - 0.35);
              }
            }
          }
          s.glanceTimer -= dt;
          if (s.glanceTimer <= 0) {
            const span = s.targetSpot?.glance ?? 0.26;
            // Occasionally glance toward a nearby roommate on the same floor.
            let look = s.baseYaw + this.range(s, -span, span);
            for (const other of this.residents.values()) {
              if (other !== s && other.floor === s.floor) {
                const dx = other.body.anchor.position.x - anchor.position.x;
                const dz = other.body.anchor.position.z - anchor.position.z;
                if (dx * dx + dz * dz < 3.6 && this.rand(s) < 0.45) {
                  look = Math.atan2(dx, dz);
                  break;
                }
              }
            }
            s.targetYaw = look;
            s.glanceTimer = this.range(s, 1.7, 3.1);
          }
          const d = shortestAngle(anchor.rotation.y, s.targetYaw);
          anchor.rotation.y += Math.sign(d) * Math.min(Math.abs(d), 0.9 * dt);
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
          s.timer = this.range(s, 10, 18);
        }
        break;
      }

      case "typing": {
        // Subtle organic typing rhythm variation so long work sessions feel alive.
        s.timer -= dt;
        if (s.timer <= 0) {
          if (s.activeAction) s.activeAction.timeScale = this.range(s, 0.92, 1.07);
          s.timer = this.range(s, 9, 16);
        }
        break;
      }

      case "typing-end": {
        s.timer -= dt;
        if (s.timer <= 0) {
          this.leaveDesk(s);
        }
        break;
      }

      case "fade-out": {
        s.timer = Math.max(0, s.timer - dt);
        s.body.reveal.value = Math.max(0.01, s.timer / FLOOR_DISSOLVE_SEC);
        if (s.timer <= 0 && s.pendingTransfer) {
          const transfer = s.pendingTransfer;
          s.pendingTransfer = null;
          this.relocateFloor(s, transfer.floor, transfer.toDesk, transfer.spot);
          s.phase = "fade-in";
          s.timer = FLOOR_DISSOLVE_SEC;
        }
        break;
      }

      case "fade-in": {
        s.timer = Math.max(0, s.timer - dt);
        s.body.reveal.value = Math.min(1, 1 - s.timer / FLOOR_DISSOLVE_SEC);
        if (s.timer <= 0) {
          s.body.reveal.value = 1;
          if (s.atDesk) {
            const startClip = s.body.clips.get("TypingStart");
            if (startClip) {
              this.playClip(s, "TypingStart", T.LoopOnce, 1, 0.15);
              s.phase = "typing-start";
              s.timer = startClip.duration;
            } else {
              this.playClip(s, "Typing", T.LoopRepeat, 1, 0.15);
              s.phase = "typing";
              s.timer = this.range(s, 10, 18);
            }
          } else {
            this.startSpotActivity(s);
          }
        }
        break;
      }
    }
  }

  private relocateFloor(s: ResidentState, nextFloor: ResidentFloor, toDesk: boolean, spot?: LifeSpot) {
    const group = this.floors[nextFloor];
    if (group && s.body.anchor.parent !== group) {
      group.add(s.body.anchor);
    }
    s.floor = nextFloor;
    if (toDesk) {
      const desk = WORK_DESKS[s.body.id];
      s.body.anchor.position.set(desk.x, desk.y - FLOOR_Y.f2, desk.z);
      s.body.anchor.rotation.y = desk.yaw;
      s.baseYaw = desk.yaw;
      s.targetYaw = desk.yaw;
      s.node = desk.approachNode;
      s.seated = true;
      s.atDesk = true;
      s.targetSpot = null;
      this.playClip(s, "Typing", T.LoopRepeat, 1, 0.05);
      s.body.mixer.update(0);
    } else if (spot) {
      s.body.anchor.position.set(spot.x, 0, spot.z);
      s.body.anchor.rotation.y = spot.yaw;
      s.baseYaw = spot.yaw;
      s.targetYaw = spot.yaw;
      s.node = spot.node;
      s.seated = false;
      s.atDesk = false;
      s.targetSpot = spot;
      this.playClip(s, "Idle", T.LoopRepeat, RESIDENT_SEEDS[s.body.id].idleScale, 0.05);
      s.body.mixer.update(0);
    }
  }
}
