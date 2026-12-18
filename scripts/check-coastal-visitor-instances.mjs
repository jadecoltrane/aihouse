import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import { buildVilla } from "../client/src/house/index.ts";
import { bindCoastalLife } from "../client/src/house/coastalLife.ts";
import { CAMERA_CONFIG, VIEW_CAMERA, coastCamera } from "../client/src/houseConfig.ts";

const name = "malibu_coastal_life_actors";
const instanced = "coastal_visitors_instanced";
const villa = buildVilla({ mobile: true, lowCostGlass: true, manualViewAnimation: true });
const coast = villa.group.getObjectByName(name);
assert(coast && typeof coast.userData.bindVisitorInstances === "function");
const tick = bindCoastalLife(villa.group);
let bindings;
const data = new T.Matrix4(), model = new T.Matrix4(), tint = new T.Color();
const frustum = new T.Frustum(), clip = new T.Matrix4();
function committedCamera(view, turn = 0) {
  const aspect = 390 / 844;
  const wide = view === "coast" ? coastCamera(aspect) : null;
  const pose = wide ?? VIEW_CAMERA[view];
  const camera = new T.PerspectiveCamera(pose.fov, aspect, CAMERA_CONFIG.near, wide ? 142 : CAMERA_CONFIG.far);
  // Same portrait fit and compass convention as Scene3D.
  const tan = Math.tan(T.MathUtils.degToRad(CAMERA_CONFIG.fov) / 2);
  const { houseW, houseH, margin, widthCrop } = CAMERA_CONFIG.fit;
  const fit = Math.max((houseH / 2 + margin) / tan, (houseW / 2 + margin) / (tan * aspect) * widthCrop);
  const dist = wide?.distance ?? (view === "show" ? fit * 1.10 : view === "daily" ? fit :
    Math.max(CAMERA_CONFIG.floorFocus.minDistance, fit * CAMERA_CONFIG.floorFocus.distanceScale));
  const target = new T.Vector3(pose.target.x, pose.target.y + (view === "show" || view === "daily" ? .25 : 0), pose.target.z);
  const a = T.MathUtils.degToRad(pose.azimuthDeg + turn), e = T.MathUtils.degToRad(pose.elevationDeg);
  camera.position.set(target.x + dist * Math.cos(e) * Math.sin(a),
    target.y + dist * Math.sin(e), target.z - dist * Math.cos(e) * Math.cos(a));
  camera.lookAt(target);
  camera.updateWorldMatrix(true, false);
  return camera;
}
function sceneSnapshot(cam) {
  clip.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  frustum.setFromProjectionMatrix(clip, cam.coordinateSystem, cam.reversedDepth);
  const world = { draws: 0, triangles: 0 };
  const coastTotals = { draws: 0, triangles: 0 };
  const meshes = new Map();
  function walk(object, isCoast) {
    if (!object.visible) return;
    isCoast ||= object === coast;
    if (object instanceof T.Mesh && object.layers.test(cam.layers) &&
      (!object.frustumCulled || frustum.intersectsObject(object))) {
      const g = object.geometry, instances = object instanceof T.InstancedMesh ? object.count : 1;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      const drawGroups = Array.isArray(object.material) ? g.groups : [{start: 0, count: g.index?.count ?? g.attributes.position.count, materialIndex: 0}];
      for (const group of drawGroups) {
        const mat = materials[group.materialIndex ?? 0];
        if (!mat?.visible || !instances) continue;
        const pass = mat.transparent && mat.side === T.DoubleSide && !mat.forceSinglePass ? 2 : 1;
        world.draws += pass;
        world.triangles += (group.count / 3) * instances * pass;
        if (!isCoast) continue;
        coastTotals.draws += pass;
        coastTotals.triangles += (group.count / 3) * instances * pass;
        const {metadata,uuid,name,color,userData,...shader}=mat.toJSON();
        const key = `${g.uuid}/${JSON.stringify(shader)}/${group.start}/${group.count}`;
        let values = meshes.get(key);
        if (!values) meshes.set(key, values = []);
        for (let i = 0; i < instances; i++) {
          tint.setRGB(1,1,1);
          if (object instanceof T.InstancedMesh) {
            if(object.instanceColor) object.getColorAt(i,tint);
            object.getMatrixAt(i, data);
            model.multiplyMatrices(object.matrixWorld, data);
          } else model.copy(object.matrixWorld);
          if(mat.color) tint.multiply(mat.color);
          values.push([...model.toArray(),tint.r,tint.g,tint.b]);
        }
      }
    }
    for (const child of object.children) walk(child, isCoast);
  }
  walk(villa.group, false);
  return { world, coastTotals, meshes };
}
function compare(a, b, label) {
  assert.deepEqual([...a.meshes.keys()].sort(), [...b.meshes.keys()].sort(), label + " geometry/material shader states");
  assert.equal(a.world.triangles, b.world.triangles, label + " triangles");
  assert.equal(a.coastTotals.triangles, b.coastTotals.triangles, label + " coastal triangles");
  for (const [key, old] of a.meshes) {
    const next = [...b.meshes.get(key)];
    assert.equal(next.length, old.length, label + " visible instances");
    for (const x of old) {
      const where = next.findIndex(y => y.every((v, i) => Math.abs(v - x[i]) <= (i<16?3e-6:2e-7)));
      assert.notEqual(where, -1, label + " instance world transform and linear color");
      next.splice(where, 1);
    }
  }
}
const records = [];
try {
  for (const [label, phase, rain, awake, view, turn] of [
    ["daily/day", "day", 0, 1, "daily", 0],
    ["coast/day", "day", 0, 1, "coast", 0],
    ["coast/rain turned", "day", .8, 1, "coast", 70],
    ["show/night", "night", 0, 1, "show", 0],
    ["coast/night", "night", 0, 1, "coast", 0],
    ["coast/asleep", "night", 0, 0, "coast", 0],
    ["coast/day returned", "day", 0, 1, "coast", 0],
  ]) {
    const cam = committedCamera(view, turn);
    villa.setView(view);
    villa.advanceView(performance.now() + 1000);
    villa.setPhaseMix({ day: [0,1,0,0], night: [0,0,0,1] }[phase], awake);
    coast.userData.setCoastalWeather(rain, 0);
    for (let i = 0; i < 21; i++) tick(.06, false);
    villa.group.updateWorldMatrix(true, true);
    const before = sceneSnapshot(cam);
    bindings = coast.userData.bindVisitorInstances(false);
    bindings.prepare(cam, true);
    const prior = sceneSnapshot(cam);
    bindings.dispose();
    bindings = coast.userData.bindVisitorInstances();
    bindings.prepare(cam, true);
    const after = sceneSnapshot(cam);
    compare(before, prior, label+" exact-material");
    compare(before, after, label+" per-instance tint");
    assert(after.world.draws <= prior.world.draws, label + " tint consolidation avoids extra draws");
    assert(after.world.draws <= before.world.draws, label + " avoids extra draws");
    records.push({ label, scene: [before.world.draws, prior.world.draws, after.world.draws], coastalActors: [before.coastTotals.draws, prior.coastTotals.draws, after.coastTotals.draws] });
    bindings.dispose();
  }
  assert(records.some(x => x.scene[0] - x.scene[1] >= 20), "existing rigid instancing regression");
  assert(records.some(x => x.scene[1] - x.scene[2] >= 8), "tint path saves at least eight further visible draw submissions");
  bindings.dispose();
  assert(!coast.getObjectByName(instanced), "dispose removes instance objects");
  coast.traverse(o => assert(o.layers.mask !== 0, "desktop/source render layers restored"));
  console.log("Exact mesh/material and transformed-instance equivalence; camera-visible main-pass draw estimates:", JSON.stringify(records));
} finally {
  bindings?.dispose();
  villa.dispose();
}
