import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {createMaterials} from "../client/src/house/materials.ts";
import {createTabletopFinishes} from "../client/src/house/tabletopFinishes.ts";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {buildSalonDining} from "../client/src/house/salonDining.ts";
import {buildStudioStudy} from "../client/src/house/studioDesign.ts";
const atlas="villa_refined_tabletop_atlas";
const materials=[],textures=[];
const material=createTabletopFinishes(materials,textures);
function assertUnchanged(build){
  const vertices=o=>{
    const arr=[];
    o.group.updateMatrixWorld(true);
    o.group.traverse(node=>{
      if(node.isMesh)arr.push({
        name:node.name,
        matrix:node.matrixWorld.elements,
        position:node.geometry.attributes.position.array,
        normal:node.geometry.attributes.normal.array,
        index:node.geometry.index?.array,
      });
    });
    return arr;
  };
  assert.deepEqual(vertices(build(material)),vertices(build()));
}
assertUnchanged(buildSalonDining);
assertUnchanged(buildStudioStudy);
const furniture=buildFurniture(createMaterials(2),{fullCollection:true});
const {furn_1f:f1,furn_2f:f2}=furniture.groups;
f1.updateMatrixWorld(true);f2.updateMatrixWorld(true);
const tops=[
 [f1,"salon_tabletop",null,"round-marquetry"],
 [f1,"collection_table_island","collection_tabletop","honed-cream"],
 [f1,"collection_table_living_coffee","collection_tabletop","limestone"],
 [f1,"collection_table_sunroom","collection_tabletop","opal"],
 [f1,"collection_table_tea","collection_tabletop","porcelain"],
 [f1,"collection_cabinet_tea","collection_cabinet_top","honed-cream"],
 [f2,"studio_writing_surface",null,"satin-ash"],
 [f2,"collection_table_study","collection_tabletop","porcelain"],
];
const maps=new Set();
for(const [floor,owner,child,finish] of tops){
 const g=floor.getObjectByName(owner), mesh=child?g?.getObjectByName(child):g;
 assert(mesh?.isMesh,owner);
 assert.equal(mesh.userData.topFinish,finish);
 assert.equal(mesh.material.map.name,atlas);
 maps.add(mesh.material.map);
}
const counters=f1.children.filter(o=>o.name==="kitchen_honed_worktop");
assert.equal(counters.length,3);
for(const o of counters){
 assert.equal(o.userData.topFinish,"honed-cream");
 maps.add(o.material.map);
 assert(Math.abs(new T.Box3().setFromObject(o).max.y-1.07)<1e-6,"previous kitchen counter height");
}
assert.equal(maps.size,1,"independent finishes must use the same atlas and batch");
assert.equal(furniture.extraTextures.filter(t=>t.name===atlas).length,1,"texture owned by Villa disposal");
console.log("Surfaces OK: six distinct finishes, one atlas; positions, transforms, indices and normals of every dining/studio fixture mesh unchanged.");
