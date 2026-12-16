import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {buildShell} from "../client/src/house/shell.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {WINDOWS} from "../client/src/house/villaConfig.ts";
import {installAtMount} from "../client/src/house/architectureMounts.ts";

const m = createMaterials(2, true), anchors = new Map();
const raw = buildShell(m, {onMount(support, mount) {
  assert(!anchors.has(mount.id), "mount IDs must be unique");
  anchors.set(mount.id, {support,mount});
}});
const expectedBoxes = ["w2f_n_studio","w2f_n_study","w2f_e_a1","w2f_e_a2","w2f_w_studio"];
assert.equal([...anchors.values()].filter(x=>x.mount.kind==="window-sill").length, WINDOWS.length);
for (const w of WINDOWS) {
  const {support,mount} = anchors.get(w.id);
  support.updateWorldMatrix(true, false);
  const expected = support.localToWorld(new T.Vector3(...mount.position));
  assert(Math.abs(expected.y-w.sillY)<1e-8);
  assert.equal(mount.span, w.width);
  const flower = support.getObjectByName("facade_box_"+w.id);
  assert.equal(!!flower,expectedBoxes.includes(w.id));
  if (flower) {
    assert(flower.getWorldPosition(new T.Vector3()).distanceTo(expected)<1e-8);
    assert(new T.Box3().setFromObject(flower).max.y < w.sillY-.015);
  }
}
for (const id of ["entry.canopy","entry.jamb.west","entry.jamb.east","tea.roof.center"])
  assert(anchors.get(id), "missing lamp attachment " + id);
assert(raw.wall_1f_s.getObjectByName("portico_lanterns").parent.userData.hideWhenCut);
assert.equal(raw.tea_pendant.userData.hideWithWall,"roof_tea");

// An alternate kit attaches a local asset to a rotated and raised wall
// without needing to know its coordinates or changing its window cutout.
const custom = new T.Group();
const bare = buildShell(m,{mountedDecor:false,onMount(support,mount){
  if(mount.id==="w2f_w_studio") installAtMount(support,mount,custom);
}});
assert(!bare.wall_1f_s.getObjectByName("portico_lanterns"));
assert.equal(bare.tea_pendant,undefined);
assert(!bare.wall_2f_e.getObjectByName("facade_box_w2f_e_a1"));
assert.equal(custom.parent.userData.hideWhenCut,true);
const wall = custom.parent.parent;
wall.rotation.y = .4; wall.position.set(4,2,1);
wall.updateMatrixWorld(true);
assert(custom.getWorldPosition(new T.Vector3()).distanceTo(wall.localToWorld(custom.position.clone()))<1e-8);

for (const mobile of [false,true]) {
  const white = buildVilla({architecturePreview:true,mobile,manualViewAnimation:true});
  const dressed = buildVilla({mobile,manualViewAnimation:true});
  const noMounts = buildVilla({architectureDecor:false,mobile,manualViewAnimation:true});
  for(const v of [white,dressed,noMounts]) {
    v.setView("show");
    v.advanceView(performance.now()+950);
  }
  for (const name of ["slab_1f","slab_2f","roof_main","roof_tea","plinth_base","elevator_f1"])
    assert(white.groups[name], "preview dropped key structure: " + name);
  assert(!Object.keys(white.groups).some(name=>/^(furn_|courtyard|exterior_)/.test(name)));
  assert(noMounts.groups.furn_1f && noMounts.groups.courtyard);
  assert(white.stats().triangles<noMounts.stats().triangles);
  assert(noMounts.stats().triangles<dressed.stats().triangles);
  assert(noMounts.stats().drawCalls<=dressed.stats().drawCalls);
  for(const v of [white,dressed,noMounts])v.dispose();
}
console.log("Architecture mounts follow the supporting frames; shell and dressed views use the production builder.");
