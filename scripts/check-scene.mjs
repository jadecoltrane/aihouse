#!/usr/bin/env bun
// 无 WebGL 的确定性视角回归；几何和主渲染预算按全屋统计，真机验收另做。
import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as THREE from "three";
import { buildVilla } from "../client/src/house/index.ts";
import { ROOM_FOCUS, FLOOR_VIEW_ORDER } from "../client/src/houseConfig.ts";
import { buildRoof } from "../client/src/house/roof.ts";
import { buildShell } from "../client/src/house/shell.ts";
import { createMaterials, projectRoofTiles, wallWithHoles } from "../client/src/house/materials.ts";
import { projectedOverlap, nearbyPairs } from "./triangle-overlap.mjs";

const v = (x,y,z=0) => new THREE.Vector3(x,y,z);
const n = v(0,0,1);
const face = [v(0,0), v(6,0), v(0,6)];
assert.equal(projectedOverlap(face, [v(0,0), v(0,-2), v(6,0)], n), 0);
assert.equal(projectedOverlap(face, face, n), 18);
assert.equal(projectedOverlap(face, [v(0,0), v(0,1), v(1,0)], n), 0.5);
const tri = pts => ({ n, box: new THREE.Box3().setFromPoints(pts).expandByScalar(0.0125),
  c: new THREE.Triangle(...pts).getMidpoint(v()) });
assert.equal([...nearbyPairs([tri(face), tri([v(0,0,.01), v(1,0,.01), v(0,1,.01)])], .025)].length, 1);
for (const roundTop of [true,false]) {
  const wall = wallWithHoles(3, 2.55, 0.15, new THREE.MeshBasicMaterial({side:THREE.DoubleSide}),
    [{c0:1, c1:2, y0:0, y1:2, roundTop}]);
  for (const [x, y, blocked] of [[1.5,1,false], [0.9,1,true], [1.5,2.2,true], [1.02,1.95,roundTop]]) {
    assert.equal(new THREE.Raycaster(v(x,y,1),v(0,0,-1)).intersectObject(wall).length > 0, blocked);
  }
  assert.equal(new THREE.Raycaster(v(1.5,0.5,0.07),v(0,-1,0)).intersectObject(wall).length, 0);
  wall.geometry.dispose();
  wall.material.dispose();
}

// Opaque roof segments use the same metric/phase even when manufactured in
// separate pieces. U runs along the eave and V falls 1/1.44 per downhill metre.
const tileCross = v(0,0,1), tileDown = v(-Math.SQRT1_2,-Math.SQRT1_2,0);
const tileGeo = () => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([
    0,0,0, ...tileDown.toArray(), ...tileCross.toArray(),
  ], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0,0,0,0,0,0], 2));
  return g;
};
const tileA = new THREE.Mesh(tileGeo()), tileB = new THREE.Mesh(tileGeo());
tileB.position.copy(tileDown);
projectRoofTiles(tileA, tileCross, tileDown);
projectRoofTiles(tileB, tileCross, tileDown);
const uvA = tileA.geometry.attributes.uv, uvB = tileB.geometry.attributes.uv;
assert(Math.abs(uvA.getX(2) - 1 / 1.2) < 1e-6);
assert(Math.abs(uvA.getY(1) + 1 / 1.44) < 1e-6);
assert.equal(uvA.getY(1), uvB.getY(0));
tileA.geometry.dispose(); tileB.geometry.dispose();
// Ray probes along both west-wing eaves: roof surface, not a protruding wall cap.
// Raw geometry preserves material identity, unlike the shared render batches.
const roofMats = createMaterials(2);
const rawRoofs = buildRoof(roofMats);
const rawShell = buildShell(roofMats);
for (const o of [rawRoofs.roof_main, rawRoofs.roof_west_low, rawRoofs.roof_orangerie, rawShell.roof_tea, rawShell.wall_2f_n, rawShell.wall_2f_s]) {
  o.updateMatrixWorld(true);
}
for (const [wall, x0, x1, z0, z1] of [
  ["wall_2f_n", -3.60, -0.12, -2.973, -2.828],
  ["wall_2f_s", -3.51, -1.23, 0.327, 0.473],
]) {
  for (let xi = 0; xi <= 12; xi++) {
    for (let zi = 0; zi <= 4; zi++) {
      const x = x0 + (x1 - x0) * xi / 12, z = z0 + (z1 - z0) * zi / 4;
      const top = new THREE.Raycaster(v(x, 10, z), v(0, -1, 0)).intersectObjects(
        [rawRoofs.roof_main, rawRoofs.roof_west_low, rawShell[wall]], true,
      ).find(hit => !hit.object.isInstancedMesh);
      assert(top?.object.material === roofMats.roof,
        `opaque tile covers full ${wall} wall thickness at (${x},${z})`);
    }
  }
}
for (const [x, z, material] of [
  [-0.80, -0.48, roofMats.glass], [-0.66, 1.84, roofMats.glass],
  [1.80, -4.15, roofMats.roof],
]) {
  const top = new THREE.Raycaster(v(x, 10, z), v(0, -1, 0)).intersectObjects(
    [rawRoofs.roof_main, rawRoofs.roof_west_low, rawRoofs.roof_orangerie, rawShell.roof_tea], true,
  )[0];
  assert(top?.object.material === material, `retain both glazed roofs and opaque tea roof at ${x},${z}`);
}
// Flat orangerie must not cover the low tiled overhang in plan, even at a
// different Y. Check the actual rotated tile mesh bounds (including thickness).
const patioRoof = rawRoofs.roof_orangerie;
const tileEaveZ = Math.max(...rawRoofs.roof_west_low_s.children
  .filter(mesh => mesh.isMesh && mesh.material.map === roofMats.roof.map)
  .map(mesh => new THREE.Box3().setFromObject(mesh, true).max.z));
for (const mesh of patioRoof.children.filter(mesh => mesh.material === roofMats.glass || mesh.material === roofMats.trim)) {
  const b = new THREE.Box3().setFromObject(mesh, true);
  assert(b.min.z > tileEaveZ + 0.01, `glazing/rails are clear of the tiled eave: ${b.min.z} vs ${tileEaveZ}`);
  assert(b.min.x >= -1.22001 && b.max.x <= 0.07501 && b.max.z <= 2.92001,
    "no piece of canopy glazing or framing escapes the rest of its aperture");
}
for (const x of [-1.25, -1.2, -1.15]) {
  for (const z of [0.483, 0.515, 0.542, 0.55]) {
    const hit = new THREE.Raycaster(v(x, 8, z), v(0, -1, 0)).intersectObjects(
      [rawRoofs.roof_west_low_s, rawShell.wall_2f_s], true,
    ).find(hit => !hit.object.isInstancedMesh);
    assert(hit?.object.material.map === roofMats.roof.map,
      `opaque tile stays above the tucked portico beam tip at (${x},${z})`);
  }
}
for (const x of [-1.16, -0.9, -0.56, -0.3]) {
  for (const z of [0.543, 0.562, 0.576, 0.582, 0.588]) {
    const hits = new THREE.Raycaster(v(x, 8, z), v(0, -1, 0)).intersectObject(patioRoof, true);
    assert(hits.some(hit => hit.object.material === roofMats.wall),
      `solid underlapping closure seals junction beneath the glazing at (${x},${z})`);
  }
  const light = new THREE.Raycaster(v(x, 8, 0.65), v(0, -1, 0)).intersectObject(patioRoof, true);
  assert(light[0]?.object.material === roofMats.glass, "daylight survives immediately inside the relocated glazing");
}
const disposedRoofGeometry = new Set();
for (const o of new Set([...Object.values(rawRoofs), ...Object.values(rawShell)])) {
  o.traverse(mesh => { if (mesh.isMesh) disposedRoofGeometry.add(mesh.geometry); });
}
for (const geometry of disposedRoofGeometry) geometry.dispose();
for (const mat of Object.values(roofMats)) if (mat?.isMaterial) mat.dispose();
for (const texture of roofMats.textures) texture.dispose();


let now = 0, id = 0, shadows = 0;
const queue = new Map();
Object.defineProperty(performance, "now", {value: () => now});
globalThis.requestAnimationFrame = cb => { queue.set(++id, cb); return id; };
globalThis.cancelAnimationFrame = key => queue.delete(key);
function step(ms=300) {
  now += ms;
  const work = [...queue.values()];
  queue.clear();
  for (const cb of work) cb(now);
}
const villa = buildVilla({maxAniso: 2, onShadowRefresh: () => shadows++});
const stats = villa.stats();
assert(stats.drawCalls <= 150 && stats.triangles <= 300000);
const { groups } = villa;
const batches = villa.group.children.filter(o => o.userData.wallRanges);
assert(batches.length > 0);
const original = batches.map(b => b.geometry.attributes.position.array.slice());
const normalVersions = batches.map(b => b.geometry.attributes.normal.version);
const posVersions = batches.map(b => b.geometry.attributes.position.version);
function checkWalls() {
  for (const [i,batch] of batches.entries()) {
    const geo = batch.geometry, ranges = batch.userData.wallRanges;
    let used = 0;
    for (const [j,r] of ranges.entries()) {
      const wall = groups[r.name.replace(/_cutdecor$/, "")];
      if (!wall.visible || (r.name.endsWith("_cutdecor") && !wall.getObjectByName(r.name).visible)) continue;
      const end = ranges[j+1]?.start ?? geo.attributes.position.count;
      assert.equal(geo.index.getX(used), r.start);
      for (let k = r.start; k < end; k+=31) {
        const y = wall.userData.baseY ?? wall.position.y;
        const expected = y + (original[i][3*k+1] - y) * wall.scale.y + (wall.userData.sinkOffset ?? 0);
        const slot=geo.attributes.villaWallSlot.getX(k);
        const state=batch.userData.wallTransforms;
        assert.equal(slot,r.slot);
        assert(Math.abs(geo.attributes.position.getY(k)*state[slot*2]+state[slot*2+1]-expected)<1e-5,r.name);
        assert.equal(geo.attributes.position.getY(k),original[i][3*k+1]);
      }
      used += end-r.start;
    }
    assert.equal(batch.visible, used > 0);
    assert.equal(geo.attributes.position.version,posVersions[i]);
    assert.equal(geo.attributes.normal.version,normalVersions[i]);
    assert.equal(Math.min(geo.drawRange.count,geo.index.count), used);
  }
}
step();
assert.equal(shadows, 1);
villa.setAzimuth(180);
step();
assert(groups.wall_3f_n_gable.visible);
villa.setAzimuth(0);
step();
assert(!groups.wall_3f_n_gable.visible);
assert.equal(shadows, 1);
const mounted = [];
villa.group.traverse(o => { if (o.userData.mountRanges) mounted.push(o); });
assert(mounted.length > 0);
function mountVisible(support) {
  for (const mesh of mounted) {
    const geo = mesh.geometry;
    for (const part of mesh.userData.mountRanges) {
      if (part.support !== support) continue;
      for (let i = 0; i < geo.drawRange.count; i++) {
        const source = geo.index.getX(i);
        if (source >= part.start && source < part.start + part.count) return true;
      }
    }
  }
  return false;
}
villa.setView("show"); step();
for (const support of ["roof_tea","roof_main","slab_2f","slab_3f"]) {
  assert(mountVisible(support), support + " support active in show");
}
villa.setView("open"); step();
for (const support of ["roof_tea","roof_main"]) {
  assert(!mountVisible(support), support + " hidden/reduced in open");
}
assert(mountVisible("slab_2f"));
villa.setView("f1"); step();
assert(!mountVisible("slab_2f"), "1F lamps hide when actual ceiling slab is absent");
villa.setView("f1");step();villa.setAzimuth(270);step();
const cutRay=new THREE.Raycaster(new THREE.Vector3(-5,1.80,-1.88),new THREE.Vector3(1,0,0),0,2);
const cutHit=cutRay.intersectObjects(batches).find(h=>h.point.x < -3.4);
assert(!cutHit,"CPU picking must see through a shader-cut facade");
villa.setAzimuth(90);step();
const fullHit=cutRay.intersectObjects(batches).find(h=>h.point.x < -3.4);
assert(fullHit,"CPU picking must still hit the full facade");
villa.setView("daily"); step();
for (const view of FLOOR_VIEW_ORDER) {
  villa.setView(view);
  step(80);
  checkWalls();
  step();
  checkWalls();
  for (const az of [45,135,225,315]) {
    villa.setAzimuth(az);
    step();
    checkWalls();
  }
}
for (const [name,{floor}] of Object.entries(ROOM_FOCUS)) {
  villa.setView("focus",name);
  step();
  for (const f of [1,2,3]) {
    for (const key of [`furn_${f}f`,`slab_${f}f`,`elevator_f${f}`]) {
      assert.equal(groups[key].visible, f === floor, name + " " + key);
    }
  }
  checkWalls();
}
const other = buildVilla();
other.setView("focus","厨房");
villa.setView("show");
step();
assert(other.groups.furn_1f.visible && !other.groups.furn_2f.visible);
assert(groups.furn_2f.visible && groups.roof_main.visible);
other.dispose();
const manual=buildVilla({manualViewAnimation:true});
assert.equal(queue.size,0,"manual wall transitions must not enqueue a second RAF");
manual.setView("open");
assert.equal(queue.size,0);
manual.advanceView(now+50);
assert.equal(queue.size,0);
manual.advanceView(now+300);
assert(manual.groups.furn_2f.visible);
manual.dispose();
villa.setView("f1");
step(50);
villa.setView("studio");
step();
checkWalls();
assert(!groups.furn_1f.visible && groups.furn_2f.visible && !groups.furn_3f.visible);
const layers = new Set();
villa.group.traverse(o => {
  if (!o.isMesh) return;
  const m = o.material;
  if (m.map) assert(m.map.anisotropy <= 2);
  if (m.transparent) assert(!o.castShadow && !o.receiveShadow);
  if (m.transparent && m.roughness <= .12) {
    assert(m.forceSinglePass && !m.depthWrite && m.side === THREE.DoubleSide);
    layers.add(o.renderOrder);
  }
});
assert.deepEqual([...layers].sort(), [10,11,12]);
for (const phase of ["day", "dusk", "night"]) villa.setPhase(phase);
const whiteModel = buildVilla({architecturePreview:true});
whiteModel.setView("show"); step();
for (const name of ["slab_1f", "slab_2f", "slab_3f", "roof_main", "wall_1f_e", "plinth_base", "elevator_f1"]) {
  assert(whiteModel.groups[name]?.visible, "white model should preserve " + name);
}
assert(!Object.keys(whiteModel.groups).some(name => /^(furn_|courtyard|exterior_)/.test(name)));
whiteModel.dispose();
const diningDesign = buildVilla({furniturePreview:{lowDiningChair:true,diningDesign:true}});
const designStats = diningDesign.stats();
assert(designStats.drawCalls <= 150 && designStats.triangles <= 300000,"dining material study exceeds the scene budget");
diningDesign.dispose();
villa.setView("open");
villa.dispose();
assert.equal(queue.size, 0);
console.log("Scene OK", stats, "10 views, 9 rooms, 3 glass layers; dining review:", designStats);
