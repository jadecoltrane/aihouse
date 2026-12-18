import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {createFurniturePrimitives} from "../client/src/house/furniturePrimitives.ts";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {createMaterials} from "../client/src/house/materials.ts";

const shapes = createFurniturePrimitives();
const cream = new T.MeshStandardMaterial({color:0xfff4e7});
const brass = new T.MeshStandardMaterial({color:0xe2d5e1});
const seat = shapes.box(.36,.04,.36,cream,0,.23,0,false);
const shell = shapes.box(.36,.04,.36,brass,1,2,3,true);
assert.notEqual(seat,shell);
assert.equal(seat.geometry,shell.geometry);
assert.equal(seat.material,cream);
assert.equal(shell.material,brass);
assert.deepEqual(seat.position.toArray(),[0,.23,0]);
assert.deepEqual(shell.position.toArray(),[1,2,3]);
assert.deepEqual([seat.castShadow,seat.receiveShadow,shell.castShadow,shell.receiveShadow],
  [false,true,true,true]);
assert.notEqual(seat.geometry,shapes.box(.37,.04,.36,cream).geometry);
assert.notEqual(seat.geometry,createFurniturePrimitives().box(.36,.04,.36,cream).geometry);

const leg = shapes.cyl(.018,.014,.21,cream,0,.105,0,7);
const leg2 = shapes.cyl(.018,.014,.21,brass,1,.105,0,7);
assert.equal(leg.geometry,leg2.geometry);
assert.notEqual(leg.geometry,shapes.cyl(.018,.014,.21,cream,0,.105,0,8).geometry);
assert.equal(shapes.sphere(.1,8,6),shapes.sphere(.1,8,6));
assert.notEqual(shapes.sphere(.1,8,6),shapes.sphere(.1,8,7));
assert.equal(shapes.torus(.14,.02,8,18),shapes.torus(.14,.02,8,18));
assert.notEqual(shapes.torus(.14,.02,8,18),shapes.torus(.14,.021,8,18));

function sameAttributes(pool,stock){
  assert.deepEqual(pool.groups,stock.groups);
  assert.deepEqual(pool.index.array,stock.index.array);
  for (const key of Object.keys(stock.attributes)){
    assert.deepEqual(pool.attributes[key].array,stock.attributes[key].array);
  }
  stock.dispose();
}
sameAttributes(seat.geometry,new T.BoxGeometry(.36,.04,.36));
sameAttributes(leg.geometry,new T.CylinderGeometry(.018,.014,.21,7));

const furn=buildFurniture(createMaterials(2),{fullCollection:true});
const gears = new Map();
for (const group of Object.values(furn.groups)){
  group.traverse(o=>{
    if(o.isMesh)gears.set(o.geometry,(gears.get(o.geometry)??0)+1);
  });
}
const hits=[...gears.values()].reduce((n,x)=>n+x-1,0);
assert(hits>=250,"production builder should share hundreds of repeated primitive allocations");
console.log(`Furniture primitives: exact stock geometry, independent transforms/materials, isolated lifecycle; ${hits} reused references in the full furniture collection.`);
for (const g of [seat.geometry,leg.geometry,...gears.keys()])g.dispose();
for (const m of [cream,brass,...furn.extraMaterials])m.dispose();
for (const texture of furn.extraTextures)texture.dispose();
