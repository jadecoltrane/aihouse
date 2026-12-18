import assert from "node:assert/strict";
import * as T from "three";
import { cacheResidentStandingSkin, ResidentBaseMapPool } from "../client/src/villaResidents.ts";

const scene = new T.Scene(), root = new T.Group();
root.rotation.y = .58;
root.position.set(.27, 1.02, .75);
scene.add(root);

function make({ transparent = false, morph = false } = {}) {
  const geometry = new T.BufferGeometry();
  const attrib = (name, x, n) => geometry.setAttribute(name, new T.Float32BufferAttribute(x, n));
  attrib("position", [.12,.29,.06, -.2,.23,.03, .31,.17,-.21], 3);
  attrib("normal", [0,0,1, 0,0,1, 0,0,1], 3);
  attrib("tangent", [1,0,0,1, 1,0,0,-1, 1,0,0,1], 4);
  attrib("uv", [0,0, .5,1, 1,0], 2);
  geometry.setAttribute("skinIndex", new T.Uint16BufferAttribute([0,1,0,0, 0,1,0,0, 0,1,0,0], 4));
  attrib("skinWeight", [.3,.7,0,0, .6,.4,0,0, .8,.2,0,0], 4);
  geometry.setIndex([0,1,2]); geometry.addGroup(0,3,0); geometry.setDrawRange(0,3);
  if (morph) geometry.morphAttributes.position = [geometry.getAttribute("position").clone()];
  const mesh = new T.SkinnedMesh(geometry, new T.MeshStandardMaterial({ transparent }));
  mesh.position.set(.02, .4, .05);
  mesh.renderOrder = 3;
  mesh.layers.enable(3);
  const bone = new T.Bone(), joint = new T.Bone();
  bone.add(joint); joint.position.set(.02,.1,0);
  mesh.add(bone);
  root.add(mesh);
  root.updateMatrixWorld(true);
  mesh.bind(new T.Skeleton([bone,joint]), mesh.matrixWorld);
  bone.rotation.z = .3; bone.scale.set(.95, 1.1, 1);
  joint.rotation.x = -.41; joint.position.x += .055;
  if (morph) {
    mesh.updateMorphTargets();
    mesh.morphTargetInfluences[0] = .35;
  }
  return mesh;
}
const source = make(), blended = make({ transparent: true }), expressed = make({ morph: true });
scene.updateMatrixWorld(true);
const original = source.geometry, originalWeights = original.getAttribute("skinWeight").array.slice();
const posed = Array.from({length: 3}, (_, i) => source.getVertexPosition(i,new T.Vector3()));
source.computeBoundingSphere();
const normalMatrix = i => {
  const w = original.getAttribute("skinWeight"), a = source.skeleton;
  const m = new T.Matrix4(), combined = new T.Matrix4();
  for (let j=0;j<2;j++) {
    m.multiplyMatrices(a.bones[j].matrixWorld, a.boneInverses[j]);
    for(let k=0;k<16;k++) combined.elements[k]=(j===0?0:combined.elements[k])+m.elements[k]*w.getComponent(i,j);
  }
  return combined.multiply(source.bindMatrix).premultiply(source.bindMatrixInverse);
};
const cache = cacheResidentStandingSkin(root);
assert.equal(cache.count, 1);
assert.equal(source.layers.mask, 0, "suppresses the original render without hiding children");
assert.equal(blended.layers.mask, 9);
assert.equal(expressed.layers.mask, 9);
assert.equal(expressed.morphTargetInfluences[0],.35);
const baked = source.children.find(node => node.isMesh);
assert(baked && !baked.isSkinnedMesh);
assert.equal(baked.layers.mask,9);
assert.equal(baked.material,source.material);
assert.equal(baked.renderOrder,source.renderOrder);
assert.equal(baked.geometry.getAttribute("skinIndex"),undefined);
assert.equal(baked.geometry.getAttribute("skinWeight"),undefined);
assert.equal(baked.geometry.getAttribute("uv"),original.getAttribute("uv"));
assert.equal(baked.geometry.index,original.index);
assert.deepEqual(baked.geometry.groups,original.groups);
assert.deepEqual(baked.geometry.drawRange,original.drawRange);
assert.deepEqual(original.getAttribute("skinWeight").array,originalWeights);
assert(baked.geometry.boundingSphere.equals(source.boundingSphere));
for(let i=0;i<3;i++) {
  const b = baked.getVertexPosition(i,new T.Vector3());
  assert(b.distanceTo(posed[i])<1e-6, "static positions equal live skin coordinates");
  const expected = new T.Vector4(0,0,1,0).applyMatrix4(normalMatrix(i));
  const n = new T.Vector3().fromBufferAttribute(baked.geometry.getAttribute("normal"),i);
  assert(n.distanceTo(new T.Vector3(expected.x,expected.y,expected.z))<1e-6,"normal equivalent to shader");
  const tangent = baked.geometry.getAttribute("tangent");
  const t = new T.Vector4(1,0,0,0).applyMatrix4(normalMatrix(i));
  assert(new T.Vector3().fromBufferAttribute(tangent,i).distanceTo(new T.Vector3(t.x,t.y,t.z))<1e-6);
  assert.equal(tangent.getW(i),i===1?-1:1);
}
root.position.set(-.28,.6,2.4); root.rotation.y=-1.2;
scene.updateMatrixWorld(true);
for(let i=0;i<3;i++) {
  const live = source.getVertexPosition(i,new T.Vector3()).applyMatrix4(source.matrixWorld);
  const frozen = baked.getVertexPosition(i,new T.Vector3()).applyMatrix4(baked.matrixWorld);
  assert(live.distanceTo(frozen)<1e-6, "moves with the resident wrapper");
}
let disposed=0;
baked.geometry.addEventListener("dispose",()=>disposed++);
cache.restore(); cache.restore();
assert.equal(source.layers.mask,9);
assert.equal(source.geometry,original);
assert.equal(baked.parent,null);
assert.equal(disposed,1);
const start=source.getVertexPosition(0,new T.Vector3());
source.skeleton.bones[1].rotation.z += .7;
scene.updateMatrixWorld(true);
assert(source.getVertexPosition(0,new T.Vector3()).distanceTo(start)>.01);
console.log("Standing cache: shader-equivalent positions/normals/tangents, preserved UVs/materials/sorting, morph and transparency fallback, movable and restorable.");

function makeBitmap() {
  return new globalThis.ImageBitmap();
}
globalThis.ImageBitmap = class {
  width=32; height=32; closed=0;
  close() { this.closed++; }
};
function makeMaps({altered=false,filter=T.LinearFilter,offset=0,secondary=false}={}) {
  const png = new Uint8Array(32);
  png.set([137,80,78,71,13,10,26,10]);
  // Two candidates collide under the short signature but not byte comparison.
  png[12] = altered ? 1 : 0;
  const bytes = new ArrayBuffer(28+png.length), dv = new DataView(bytes);
  dv.setUint32(0,0x46546c67,true); dv.setUint32(4,2,true); dv.setUint32(8,bytes.byteLength,true);
  dv.setUint32(20,png.length,true); dv.setUint32(24,0x004e4942,true);
  new Uint8Array(bytes,28).set(png);
  const map=new T.Texture(makeBitmap());
  map.colorSpace=T.SRGBColorSpace;map.minFilter=filter;map.offset.x=offset;
  const primary=new T.MeshBasicMaterial({map});
  const group=new T.Group();
  group.add(new T.Mesh(new T.BufferGeometry(),primary));
  // A clone can share a bitmap used by another active texture property.
  const cloned=secondary?map.clone():null;
  if(cloned)group.add(new T.Mesh(new T.BufferGeometry(),new T.MeshStandardMaterial({roughnessMap:cloned})));
  const parser={json:{textures:[{source:0}],images:[{mimeType:"image/png",bufferView:0}],
    buffers:[{byteLength:png.length}],bufferViews:[{buffer:0,byteLength:png.length}]},
    associations:new Map([[map,{textures:0}]])};
  return {map,primary,group,parser,bytes,cloned};
}
const pool=new ResidentBaseMapPool();
const a=makeMaps(), b=makeMaps(), c=makeMaps({altered:true}),
  d=makeMaps({filter:T.LinearMipmapLinearFilter}), e=makeMaps({offset:.25}),
  f=makeMaps({secondary:true});
const admit=x=>pool.admit(x.group,x.parser,x.bytes);
let disposeCount=0;b.map.addEventListener("dispose",()=>disposeCount++);
assert.equal(admit(a),0);
assert.equal(admit(b),1);
assert.equal(b.primary.map,a.map);
assert.equal(disposeCount,1);
assert.equal(b.map.image.closed,1);
assert.equal(a.map.image.closed,0);
assert.equal(admit(c),0); assert.equal(c.primary.map,c.map);
assert.equal(admit(d),0); assert.equal(d.primary.map,d.map);
assert.equal(admit(e),0); assert.equal(e.primary.map,e.map);
assert.equal(admit(f),1); assert.equal(f.primary.map,a.map);
assert.equal(f.cloned.image.closed,0,"still referenced by a roughness map");
pool.clear();
const after=makeMaps();assert.equal(admit(after),0);
console.log("Embedded PNG pool: exact byte matching, distinct sampler/UV settings, safe cleanup, no cross-attachment reuse.");
