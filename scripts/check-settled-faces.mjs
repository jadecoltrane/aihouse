import assert from "node:assert/strict";
import * as T from "three";
import { settledFaces } from "../client/src/house/settledFaces.ts";

const root = new T.Group(), camera = new T.PerspectiveCamera(60,1,.1,50);
root.name = "furn_1f";
const geo = new T.BufferGeometry();
const vertices = [-1,-1,0, 1,-1,0, 0,1,0];
geo.setAttribute("position",new T.Float32BufferAttribute(Array(300).fill(vertices).flat(),3));
geo.setIndex([0,1,2, 5,4,3]);
const mesh = new T.Mesh(geo,new T.MeshStandardMaterial());
root.add(mesh);
const faces = settledFaces(root);
function check(z, expected) {
  camera.position.set(0,0,z);
  camera.lookAt(0,0,0);
  camera.updateMatrixWorld();
  root.updateMatrixWorld();
  faces.prepare(camera);
  if (expected) {
    const g = mesh.geometry;
    assert.equal(g.attributes.position,geo.attributes.position);
    assert.deepEqual([...g.index.array.slice(0,g.drawRange.count)],expected);
  } else assert.equal(mesh.geometry,geo);
  faces.restore();
  assert.equal(mesh.geometry,geo);
}
check(4,[0,1,2]);
check(-4,[5,4,3]);
root.position.x = 20;
check(4,[]);
root.position.x = 0;
geo.setDrawRange(0,3);
check(-4,[]);
geo.index.array.set([5,4,3]);
geo.index.needsUpdate = true;
check(-4,[5,4,3]);
mesh.castShadow = true;
check(4,null);
mesh.castShadow = false;
mesh.material.side = T.DoubleSide;
check(4,null);
faces.dispose();
console.log("Settled face lists preserve source geometry, winding, visibility, LOD changes and shadow fallback.");
