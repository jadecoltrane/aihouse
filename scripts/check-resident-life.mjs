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
import {
  FLOOR_GRAPHS,
  LIFE_SPOTS,
  WORK_DESKS,
  ResidentLifeDirector,
  findGraphPath,
} from "../client/src/residentLife.ts";
import { FLOOR_Y } from "../client/src/house/villaConfig.ts";

globalThis.self = globalThis;
globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });

// 1. Verify every waypoint node & graph edge against real 3D villa geometry.
const villa = buildVilla({ manualViewAnimation: true });
try {
  const geom = captureVillaWalkGeometry(villa.group, villa.groups);
  const nav = createVillaNavigator(geom, { radius: 0.22, height: 1.08 });
  const floorNums = { f1: 1, f2: 2, f3: 3 };
  for (const [fk, graph] of Object.entries(FLOOR_GRAPHS)) {
    const f = floorNums[fk];
    for (const [name, [x, z]] of Object.entries(graph.nodes)) {
      assert(nav.clear({ floor: f, x, z }), `Node ${fk}.${name} (${x},${z}) must be collision-free`);
    }
    for (const [a, b] of graph.edges) {
      const pa = graph.nodes[a];
      const pb = graph.nodes[b];
      assert(pa && pb, `Edge ${fk} ${a}->${b} references valid nodes`);
      assert(
        nav.clearSegment({ floor: f, x: pa[0], z: pa[1] }, { floor: f, x: pb[0], z: pb[1] }),
        `Edge ${fk} ${a}->${b} must be collision-free`,
      );
    }
    // Graph connectivity check on each floor.
    const keys = Object.keys(graph.nodes);
    for (const k of keys.slice(1)) {
      const path = findGraphPath(fk, keys[0], k);
      assert(path[0] === keys[0] && path.at(-1) === k, `Floor ${fk} must connect ${keys[0]} -> ${k}`);
    }
  }
  console.log("Graph geometry check: all 1F–3F nodes, edges, and connectivity verified against real villa meshes.");
} finally {
  villa.dispose();
}

// 2. Load real GLBs & simulate ResidentLifeDirector across idle + working transitions.
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const mkFloor = (y) => { const g = new THREE.Group(); g.position.set(0, y, 0); return g; };
const groups = {
  furn_1f: mkFloor(FLOOR_Y.f1),
  furn_2f: mkFloor(FLOOR_Y.f2),
  furn_3f: mkFloor(FLOOR_Y.f3),
};
const director = new ResidentLifeDirector(groups);
const anchors = new Map();
const bodies = new Map();
const clipMaps = new Map();

for (const p of OPENING_ACTOR_PLACEMENTS) {
  const bytes = fs.readFileSync(new URL(`../assets/models/${p.id}.glb`, import.meta.url));
  const gltf = await loader.parseAsync(Uint8Array.from(bytes).buffer, "");
  const clips = prepareResidentMotion(p.id, gltf.animations, gltf.scene);
  const map = new Map(clips.map((c) => [c.name, c]));
  clipMaps.set(p.id, map);

  // Every required clip must exist on this resident's GLB.
  for (const req of ["Idle", "Walk", "Sit", "Rest", "TypingStart", "Typing", "TypingEnd"]) {
    assert(map.has(req), `${p.id}.glb missing clip ${req}`);
  }
  for (const spot of LIFE_SPOTS.filter((s) => s.residents.includes(p.id))) {
    assert(FLOOR_GRAPHS[spot.floor].nodes[spot.node], `Spot ${spot.id} node ${spot.node} exists`);
    for (const act of spot.actions) {
      assert(map.has(act.clip), `${p.id}.glb missing action clip ${act.clip} for ${spot.id}`);
    }
  }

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
  };
  bodies.set(p.id, body);
  director.register(body, p.floor, Boolean(p.seated), p.clips[0]);
}

// Phase A: 75 seconds of idle daily life across all 4 residents.
const travel = { chii: 0, gemini: 0, gpt: 0, grok: 0 };
const lastPos = new Map([...anchors].map(([id, a]) => [id, [a.position.x, a.position.z]]));
let minF1Sep = Infinity;
const dt = 0.05;
for (let step = 0; step < 1500; step++) {
  for (const id of ["chii", "gemini", "gpt", "grok"]) {
    director.tickResident(id, dt, true, false);
    const a = anchors.get(id);
    assert(Number.isFinite(a.position.x) && Number.isFinite(a.position.y) && Number.isFinite(a.position.z), `${id} finite pos`);
    const prev = lastPos.get(id);
    travel[id] += Math.hypot(a.position.x - prev[0], a.position.z - prev[1]);
    lastPos.set(id, [a.position.x, a.position.z]);
  }
  const c = anchors.get("chii").position;
  const g = anchors.get("gemini").position;
  if (anchors.get("chii").parent === groups.furn_1f && anchors.get("gemini").parent === groups.furn_1f) {
    minF1Sep = Math.min(minF1Sep, Math.hypot(c.x - g.x, c.z - g.z));
  }
}
for (const [id, dist] of Object.entries(travel)) {
  assert(dist > 2.5, `${id} should actively move around during idle life (moved ${dist.toFixed(2)}H)`);
}
assert(minF1Sep > 0.35, `1F roommates must not walk through each other (minSep=${minF1Sep.toFixed(2)}H)`);
console.log("Idle life simulation (75s):", Object.fromEntries(Object.entries(travel).map(([k, v]) => [k, `${v.toFixed(2)}H`])), `minF1Sep=${minF1Sep.toFixed(2)}H`);

// Phase B: All 4 status lamps turn working -> all 4 reach their 2F workstations.
for (let step = 0; step < 500; step++) {
  for (const id of ["chii", "gemini", "gpt", "grok"]) {
    director.tickResident(id, dt, true, true);
  }
}
for (const id of ["chii", "gemini", "gpt", "grok"]) {
  const a = anchors.get(id);
  const desk = WORK_DESKS[id];
  assert.equal(a.parent, groups.furn_2f, `${id} should be on 2F when working`);
  assert(Math.hypot(a.position.x - desk.x, a.position.z - desk.z) < 0.05, `${id} should be seated at ${desk.slotId}`);
}
console.log("Working lamp simulation: all 4 residents reached their dedicated 2F studio desks.");

// Phase C: All 4 lamps turn idle again -> Chii/Gemini return to 1F, Grok to 3F, GPT roams 2F.
for (let step = 0; step < 400; step++) {
  for (const id of ["chii", "gemini", "gpt", "grok"]) {
    director.tickResident(id, dt, true, false);
  }
}
assert.equal(anchors.get("chii").parent, groups.furn_1f, "chii returns to 1F when idle");
assert.equal(anchors.get("gemini").parent, groups.furn_1f, "gemini returns to 1F when idle");
assert.equal(anchors.get("grok").parent, groups.furn_3f, "grok returns to 3F when idle");
assert.equal(anchors.get("gpt").parent, groups.furn_2f, "gpt stays on 2F when idle");
const gptDesk = WORK_DESKS.gpt;
assert(Math.hypot(anchors.get("gpt").position.x - gptDesk.x, anchors.get("gpt").position.z - gptDesk.z) > 0.4, "gpt leaves desk when idle");
console.log("Return-to-life simulation: all 4 residents cleanly resumed home-floor daily life.");

// Phase D: 240 more seconds of idle life — nobody may stand frozen in the
// plain Idle clip for long stretches (the "傻站着" regression guard):
// standing pauses are capped, carry glances, and get a mid-pause gesture.
function dominantClip(body) {
  let best = null, bestW = 0.4;
  for (const [name, clip] of body.clips) {
    const act = body.mixer.clipAction(clip);
    if (act.isRunning() && act.getEffectiveWeight() > bestW) { best = name; bestW = act.getEffectiveWeight(); }
  }
  return best;
}
const idleSteps = { chii: 0, gemini: 0, gpt: 0, grok: 0 };
const idleStreak = { chii: 0, gemini: 0, gpt: 0, grok: 0 };
const idleStreakMax = { chii: 0, gemini: 0, gpt: 0, grok: 0 };
const LIFE_STEPS = 4800;
for (let step = 0; step < LIFE_STEPS; step++) {
  for (const id of ["chii", "gemini", "gpt", "grok"]) {
    director.tickResident(id, dt, true, false);
    if (dominantClip(bodies.get(id)) === "Idle") {
      idleSteps[id]++;
      idleStreak[id]++;
      idleStreakMax[id] = Math.max(idleStreakMax[id], idleStreak[id]);
    } else {
      idleStreak[id] = 0;
    }
  }
}
for (const id of ["chii", "gemini", "gpt", "grok"]) {
  const share = idleSteps[id] / LIFE_STEPS;
  const longest = idleStreakMax[id] * dt;
  assert(share < 0.35, `${id} spends too long in the plain Idle clip (${(share * 100).toFixed(1)}%)`);
  assert(longest < 6, `${id} stood frozen in Idle for ${longest.toFixed(1)}s straight`);
  console.log(`Liveliness: ${id} idle-clip share ${(share * 100).toFixed(1)}%, longest idle stretch ${longest.toFixed(1)}s.`);
}
console.log("Liveliness check: no resident stands frozen — pauses stay short, glanced and gestured.");
