import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { buildVilla } from "../client/src/house/index.ts";
import { captureVillaWalkGeometry } from "../client/src/house/villaWalkGeometry.ts";
import { createVillaNavigator } from "../client/src/house/villaWalkRoute.ts";
import { OPENING_ACTOR_PLACEMENTS } from "../client/src/openingActorPlacement.ts";
import { prepareResidentMotion } from "../client/src/residentWalk.ts";
import { attachResidentExpression } from "../client/src/residentExpressions.ts";
import { ResidentBubbleLayer } from "../client/src/residentBubbles.ts";
import {
  FLOOR_GRAPHS,
  LIFE_SPOTS,
  WORK_DESKS,
  ResidentLifeDirector,
  findGraphPath,
  getSchedulePeriod,
} from "../client/src/residentLife.ts";
import { bindResidentDoors, TEA_DOOR } from "../client/src/house/residentDoors.ts";
import { FLOOR_Y } from "../client/src/house/villaConfig.ts";

globalThis.self = globalThis;
globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });

// 1. Verify every waypoint node & graph edge against real 3D villa geometry.
const villa = buildVilla({ manualViewAnimation: true });
try {
  const geom = captureVillaWalkGeometry(villa.group, villa.groups);
  const nav = createVillaNavigator(geom, { radius: 0.22, height: 1.08 });
  const doors = bindResidentDoors(villa.groups);
  doors.request("geometry-check", []);
  doors.tick(1, []);
  const opened = createVillaNavigator(captureVillaWalkGeometry(villa.group,villa.groups),{radius:.22,height:1.08});
  const floorNums = { f1: 1, f2: 2, f3: 3 };
  for (const [fk, graph] of Object.entries(FLOOR_GRAPHS)) {
    const f = floorNums[fk];
    assert(graph.nodes.lift_lobby, `${fk} must have lift_lobby`);
    for (const [name, [x, z]] of Object.entries(graph.nodes)) {
      assert(nav.clear({ floor: f, x, z }), `Node ${fk}.${name} (${x},${z}) must be collision-free`);
    }
    for (const [a, b] of graph.edges) {
      const pa = graph.nodes[a];
      const pb = graph.nodes[b];
      assert(pa && pb, `Edge ${fk} ${a}->${b} references valid nodes`);
      assert(
        (a === TEA_DOOR.inside && b === TEA_DOOR.teaSide ? opened : nav).clearSegment(
          { floor: f, x: pa[0], z: pa[1] }, { floor: f, x: pb[0], z: pb[1] }),
        `Edge ${fk} ${a}->${b} must be collision-free`,
      );
    }
    const keys = Object.keys(graph.nodes);
    for (const k of keys.slice(1)) {
      const path = findGraphPath(fk, keys[0], k);
      assert(path[0] === keys[0] && path.at(-1) === k, `Floor ${fk} must connect ${keys[0]} -> ${k}`);
    }
  }
  assert(villa.groups.elevator_car, "villa exposes movable elevator_car group");
  console.log("Graph geometry check: all 1F–3F nodes, lift lobbies, edges, and connectivity verified.");
} finally {
  villa.dispose();
}

// 2. Verify 24h schedule periods including Grok night-owl exception.
assert.equal(getSchedulePeriod(new Date(2026, 11, 13, 8, 0), "chii"), "morning");
assert.equal(getSchedulePeriod(new Date(2026, 11, 13, 10, 30), "chii"), "daytime");
assert.equal(getSchedulePeriod(new Date(2026, 11, 13, 12, 30), "chii"), "mealtime");
assert.equal(getSchedulePeriod(new Date(2026, 11, 13, 19, 0), "gpt"), "mealtime");
assert.equal(getSchedulePeriod(new Date(2026, 11, 13, 21, 30), "gemini"), "evening");
assert.equal(getSchedulePeriod(new Date(2026, 11, 13, 0, 15), "chii"), "sleep");
assert.equal(getSchedulePeriod(new Date(2026, 11, 13, 0, 15), "grok"), "evening", "Grok stays awake until 01:00");
assert.equal(getSchedulePeriod(new Date(2026, 11, 13, 1, 30), "grok"), "sleep");
console.log("Schedule check: all 5 real-time periods + Grok night-owl rule verified.");

// 3. Load real GLBs & mount expressions + bubbles + elevator car.
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const mkFloor = (y) => { const g = new THREE.Group(); g.position.set(0, y, 0); return g; };
const elevatorCar = new THREE.Group();
elevatorCar.position.set(0.9, FLOOR_Y.f1, -1.975);
const groups = {
  furn_1f: mkFloor(FLOOR_Y.f1),
  furn_2f: mkFloor(FLOOR_Y.f2),
  furn_3f: mkFloor(FLOOR_Y.f3),
  elevator_car: elevatorCar,
};
const bubbles = new ResidentBubbleLayer(null);
const director = new ResidentLifeDirector(groups, bubbles);
director.setClockForTest(new Date(2026, 11, 13, 15, 0)); // Daytime free visiting

const anchors = new Map();
const bodies = new Map();
const expressions = new Map();

for (const p of OPENING_ACTOR_PLACEMENTS) {
  const bytes = fs.readFileSync(new URL(`../assets/models/${p.id}.glb`, import.meta.url));
  const gltf = await loader.parseAsync(Uint8Array.from(bytes).buffer, "");
  const clips = prepareResidentMotion(p.id, gltf.animations, gltf.scene);
  const map = new Map(clips.map((c) => [c.name, c]));

  for (const req of ["Idle", "Walk", "Sit", "Rest", "RestCushion", "Sleep", "TypingStart", "Typing", "TypingEnd"]) {
    assert(map.has(req), `${p.id}.glb missing clip ${req}`);
  }
  for (const spot of LIFE_SPOTS.filter((s) => s.residents.includes(p.id))) {
    assert(FLOOR_GRAPHS[spot.floor].nodes[spot.node], `Spot ${spot.id} node ${spot.node} exists`);
    for (const act of spot.actions) {
      assert(map.has(act.clip), `${p.id}.glb missing action clip ${act.clip} for ${spot.id}`);
    }
  }

  const expr = attachResidentExpression(p.id, gltf.scene);
  assert.equal(expr.enabled, p.id !== "grok", `${p.id} expression slot matches spec`);
  expressions.set(p.id, expr);

  const floorGroup = groups[`furn_${p.floor[1]}f`];
  const anchor = new THREE.Group();
  anchor.position.set(p.x, p.y - floorGroup.position.y, p.z);
  anchor.rotation.y = p.yaw;
  anchor.add(gltf.scene);
  floorGroup.add(anchor);
  anchors.set(p.id, anchor);

  const body = {
    id: p.id,
    anchor,
    point: new THREE.Sphere(new THREE.Vector3(p.x, p.y + 0.46, p.z), 0.72),
    reveal: { value: 1 },
    mixer: new THREE.AnimationMixer(gltf.scene),
    clips: map,
    expression: expr,
  };
  bodies.set(p.id, body);
  director.register(body, p.floor, Boolean(p.seated), p.clips[0]);
}

const ALL_IDS = ["chii", "gemini", "gpt", "grok"];
const dt = 0.05;

// Phase A: 180 seconds (3 minutes) of idle daytime observation — Jade Section 4 Criterion 1 & 2!
const seenExpressions = new Set();
const seenBubbles = new Set();
const visitedFloors = { chii: new Set(), gemini: new Set(), gpt: new Set(), grok: new Set() };
const idleSteps = { chii: 0, gemini: 0, gpt: 0, grok: 0 };
const idleStreak = { chii: 0, gemini: 0, gpt: 0, grok: 0 };
const idleStreakMax = { chii: 0, gemini: 0, gpt: 0, grok: 0 };
let sawElevatorMoving = false;
let maxRiders = 0;

function dominantClip(body) {
  let best = null, bestW = 0.4;
  for (const [name, clip] of body.clips) {
    const act = body.mixer.clipAction(clip);
    if (act.isRunning() && act.getEffectiveWeight() > bestW) { best = name; bestW = act.getEffectiveWeight(); }
  }
  return best;
}

const OBS_STEPS = 3600; // 180s
for (let step = 0; step < OBS_STEPS; step++) {
  director.tickShared(dt);
  const elState = director.getElevatorState();
  if (elState.mode === "moving-to-dest" || elState.mode === "moving-to-pickup") sawElevatorMoving = true;
  maxRiders = Math.max(maxRiders, elState.riders.length);

  for (const id of ALL_IDS) {
    director.tickResident(id, dt, true, false);
    const a = anchors.get(id);
    assert(Number.isFinite(a.position.x) && Number.isFinite(a.position.y) && Number.isFinite(a.position.z), `${id} finite pos`);
    const snap = director.getResidentSnapshot(id);
    visitedFloors[id].add(snap.floor);
    seenExpressions.add(snap.expression);
    if (snap.bubble) seenBubbles.add(snap.bubble);

    if (dominantClip(bodies.get(id)) === "Idle") {
      idleSteps[id]++;
      idleStreak[id]++;
      idleStreakMax[id] = Math.max(idleStreakMax[id], idleStreak[id]);
    } else {
      idleStreak[id] = 0;
    }
  }
  bubbles.tick(dt, null, new Map(), true);
}

assert(director.stats.elevatorTrips >= 1 && sawElevatorMoving, `Expected >=1 real elevator trip in 3 min (got ${director.stats.elevatorTrips})`);
assert(
  director.stats.encounterChats + director.stats.spectatorWatches >= 1,
  `Expected >=1 encounter chat or spectator watch in 3 min (chats=${director.stats.encounterChats}, watches=${director.stats.spectatorWatches})`,
);
assert(seenExpressions.size >= 3, `Expected multiple facial expressions active (got ${[...seenExpressions].join(",")})`);
assert(seenBubbles.size >= 4, `Expected multiple overhead speech bubbles (got ${seenBubbles.size})`);
for (const id of ALL_IDS) {
  const share = idleSteps[id] / OBS_STEPS;
  const longest = idleStreakMax[id] * dt;
  assert(share < 0.35, `${id} idle share too high (${(share * 100).toFixed(1)}%)`);
  assert(longest < 6.5, `${id} stood frozen in Idle for ${longest.toFixed(1)}s`);
}
console.log(
  "3-min observation OK:",
  `elevatorTrips=${director.stats.elevatorTrips}, maxRiders=${maxRiders},`,
  `chats=${director.stats.encounterChats}, watches=${director.stats.spectatorWatches},`,
  `expressions=[${[...seenExpressions].join(",")}], uniqueBubbles=${seenBubbles.size}`,
);

// Phase B: Full 4-Stage Work Emotion Loop (Jade Section 4 Criterion 3!)
// Trigger work for ALL 4 residents -> accept wave -> elevator to 2F -> exclusive desk chair typing -> completion badge -> reward!
let sawAccept = false;
let sawElevatorToWork = false;
for (let step = 0; step < 900; step++) { // 45s generous window for real elevator queueing & co-riding
  director.tickShared(dt);
  for (const id of ALL_IDS) {
    director.tickResident(id, dt, true, true);
    const snap = director.getResidentSnapshot(id);
    if (snap.phase === "work-accept") sawAccept = true;
    if (snap.inElevator && snap.workStage === "going") sawElevatorToWork = true;
  }
  bubbles.tick(dt, null, new Map(), true);
}
assert(sawAccept, "Residents must wave & accept order before heading to desk");
assert(sawElevatorToWork || director.stats.elevatorTrips >= 2, "Off-2F residents must ride panoramic elevator to 2F desk");
for (const id of ALL_IDS) {
  const a = anchors.get(id);
  const desk = WORK_DESKS[id];
  const snap = director.getResidentSnapshot(id);
  assert.equal(a.parent, groups.furn_2f, `${id} should be on 2F when working`);
  assert(Math.hypot(a.position.x - desk.x, a.position.z - desk.z) < 0.05, `${id} seated at exclusive desk ${desk.slotId}`);
  assert.equal(snap.expression, "focus", `${id} has focus expression while typing`);
}
console.log("Work Stages 1 & 2 OK: accept wave -> panoramic elevator -> all 4 seated & focused at exclusive 2F desks.");

// Phase C: Work finishes -> Stage 3 completion feedback -> Stage 4 after-work relaxation reward!
let sawDone = false;
let sawReward = false;
let lastLiftMode = director.getElevatorState().mode;
let sameLiftModeSec = 0;
let maxNonIdleLiftSec = 0;
for (let step = 0; step < 800; step++) { // 40s
  director.tickShared(dt);
  const el = director.getElevatorState();
  if (el.mode !== "idle" && el.mode === lastLiftMode) {
    sameLiftModeSec += dt;
    maxNonIdleLiftSec = Math.max(maxNonIdleLiftSec, sameLiftModeSec);
  } else {
    lastLiftMode = el.mode;
    sameLiftModeSec = 0;
  }
  for (const id of ALL_IDS) {
    director.tickResident(id, dt, true, false);
    const snap = director.getResidentSnapshot(id);
    if (snap.phase === "work-done") sawDone = true;
    if (snap.workStage === "reward") sawReward = true;
  }
  bubbles.tick(dt, null, new Map(), true);
}
assert(sawDone && director.stats.workCompleted >= 4, "All 4 residents must show completion feedback");
assert(sawReward && director.stats.rewardsStarted >= 4, "All 4 residents must trigger after-work relaxation rewards");
for (const id of ALL_IDS) {
  const snap = director.getResidentSnapshot(id);
  assert(!snap.atDesk, `${id} left desk after work completed`);
}
assert(maxNonIdleLiftSec < 10, `Elevator must never stall in a non-idle mode (max=${maxNonIdleLiftSec.toFixed(1)}s)`);
console.log(`Work Stages 3 & 4 OK: excited completion badge -> after-work relaxation reward (maxLiftMode=${maxNonIdleLiftSec.toFixed(1)}s).`);

// Phase D: Mealtime gathering (12:30) + Night sleep (02:00)
director.setClockForTest(new Date(2026, 11, 13, 12, 30));
let sawDining = false;
for (let step = 0; step < 900; step++) {
  director.tickShared(dt);
  for (const id of ALL_IDS) {
    director.tickResident(id, dt, true, false);
    if (director.getResidentSnapshot(id).spotId?.startsWith("f1_dining_")) sawDining = true;
  }
  bubbles.tick(dt, null, new Map(), true);
}
assert(sawDining, "Mealtime window should bring roommates to 1F exclusive dining seats");

director.setClockForTest(new Date(2026, 11, 13, 2, 0));
let sawSleepyBed = false;
for (let step = 0; step < 900; step++) {
  director.tickShared(dt);
  for (const id of ALL_IDS) {
    director.tickResident(id, dt, true, false);
    const snap = director.getResidentSnapshot(id);
    if (snap.spotId?.includes("_bed_") && snap.expression === "sleepy") sawSleepyBed = true;
  }
  bubbles.tick(dt, null, new Map(), true);
}
assert(sawSleepyBed, "Night sleep window should send residents to their beds with sleepy expression");
console.log("Mealtime & Night sleep OK: 24h schedule drives dining gathering and bedtime cleanly.");

for (const expr of expressions.values()) expr.dispose();
bubbles.dispose();
