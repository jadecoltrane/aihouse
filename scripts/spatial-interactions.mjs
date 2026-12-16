import {Box3, Matrix4, Triangle, Vector3} from "three";
import {OBB} from "three/addons/math/OBB.js";
import {bindResidentDoors, RESIDENT_DOOR_LEAF, TEA_DOOR} from "../client/src/house/residentDoors.ts";
import {F2_WARDROBE} from "../client/src/house/secondFloorWardrobe.ts";
import {FURNITURE_CATALOG} from "../client/src/house/furnitureConfig.ts";
import {DOOR_H,FLOOR_Y} from "../client/src/house/villaConfig.ts";

const xzOverlap=(a,b)=>Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0)>.005
  && Math.min(a.z1,b.z1)-Math.max(a.z0,b.z0)>.005;
const pBounds=(p,r)=>({x0:p.x-r,x1:p.x+r,z0:p.z-r,z1:p.z+r});

export function checkAccessReservations(catalog=FURNITURE_CATALOG) {
  const issues=[];
  // The villa is miniature. These are its authored sizes, not human-scale defaults.
  const bedIDs=["bed_a1","bed_a2","bed_b1","bed_b2"];
  for(const item of catalog){
    for(const slot of item.slots??[]) {
      if(slot.seatHeight!==undefined && (!Number.isFinite(slot.seatHeight)||slot.seatHeight<.11||slot.seatHeight>.47))
        issues.push(`DIMENSION ${slot.id}: seat outside villa range (0.11–0.47 m)`);
      if(slot.seatHeight!==undefined&&slot.seatTarget&&Math.abs(slot.seatTarget.y-slot.y-slot.seatHeight)>.005)
        issues.push(`DIMENSION ${slot.id}: target does not match the authored seat height`);
      if(!bedIDs.includes(item.id)&&slot.id!=="study_piano_slot")continue;
      const reserve=pBounds(slot,.225);
      for(const blocker of catalog){
        if(blocker===item||blocker.floor!==item.floor||!blocker.blocking||!blocker.footprint)continue;
        // The keyboard station is approached from the bench, not through the piano.
        if(slot.id==="study_piano_slot"&&blocker.id==="study_bench")continue;
        if(xzOverlap(reserve,blocker.footprint))
          issues.push(`CLEARANCE ${slot.id}: ${blocker.id} blocks the authored 45 cm approach`);
      }
    }
  }
  // The wardrobe's local +Z faces the aisle. Reserve 45 cm beyond the
  // closed front from the same authored translation and yaw as its model.
  const {x,z,w,d,turn}=F2_WARDROBE;
  const corners=[-w/2,w/2].flatMap(u=>[d/2,d/2+.45].map(v=>({
    x:x+u*Math.cos(turn)+v*Math.sin(turn),z:z-u*Math.sin(turn)+v*Math.cos(turn),
  })));
  const access={x0:Math.min(...corners.map(p=>p.x)),x1:Math.max(...corners.map(p=>p.x)),
    z0:Math.min(...corners.map(p=>p.z)),z1:Math.max(...corners.map(p=>p.z))};
  for(const item of catalog)if(item.floor===2&&item.id!=="second_floor_french_wardrobe"&&item.blocking
    &&item.footprint&&xzOverlap(access,item.footprint))
      issues.push(`CLEARANCE second_floor_french_wardrobe: ${item.id} obstructs the cabinet front`);
  for(const chair of catalog.find(x=>x.id==="dining_table")?.slots??[])
    if(Math.abs((chair.seatHeight??-1)-.28)>.001)issues.push(`DIMENSION ${chair.id}: dining seat not 0.28 m`);
  return issues;
}

export function checkTeaDoorSweep(root,groups,snapshot) {
  const wall=groups[TEA_DOOR.wall], furn=groups.furn_1f;
  const leaves=[];
  wall?.traverse(o=>{if(o.name===RESIDENT_DOOR_LEAF)leaves.push(o)});
  if(leaves.length!==2||!furn) return ["DOOR_SWEEP tea door or first-floor furnishing layer missing"];
  const nearDoor=new Box3(new Vector3(1.35,FLOOR_Y.f1+.015,TEA_DOOR.hingeZ-.075),
    new Vector3(2.65,FLOOR_Y.f2,TEA_DOOR.hingeZ+TEA_DOOR.span+.10));
  const inside=(o)=>{for(let p=o;p;p=p.parent)if(p===furn)return true;return false};
  const solids=snapshot.solids.filter(x=>inside(x.object)&&x.box.intersectsBox(nearDoor));
  const candidates=solids.map(({object,box,path})=>({object,box,path}));
  const start=leaves.map(leaf=>leaf.rotation.y);
  const controller=bindResidentDoors(groups);
  const issues=new Set();
  const triangles=new Map();
  for(const entry of candidates){
    const {object}=entry, geometry=object.geometry;
    const verts=geometry.attributes.position;
    if(!verts)continue;
    const index=geometry.index, result=[];
    for(let k=0;k<(object.isInstancedMesh?object.count:1);k++){
      const world=object.matrixWorld.clone();
      if(object.isInstancedMesh){const matrix=new Matrix4();object.getMatrixAt(k,matrix);world.multiply(matrix);}
      for(let i=0;i+2<(index?.count??verts.count);i+=3) {
        const pts=[i,i+1,i+2].map(j=>new Vector3().fromBufferAttribute(verts,index?.getX(j)??j).applyMatrix4(world));
        if(new Box3().setFromPoints(pts).intersectsBox(nearDoor))result.push(new Triangle(...pts));
      }
    }
    triangles.set(object,result);
  }
  try {
    controller.request("spatial-test",[]);
    for(let step=0;step<=32;step++){
      if(step>0)controller.tick(.55/32,[]);
      root.updateMatrixWorld(true);
      for(const leaf of leaves){
        const side=leaf.userData.residentDoorSide;
        const slab=new Box3(new Vector3(side>0?-TEA_DOOR.span:0,.02,-.022),
          new Vector3(side>0?0:TEA_DOOR.span,DOOR_H,.022));
        const broad=slab.clone().applyMatrix4(leaf.matrixWorld);
        const inv=leaf.matrixWorld.clone().invert();
        for(const {object,box,path} of candidates){
          if(!broad.intersectsBox(box))continue;
          const hits=triangles.get(object)?.some(t=>{
            const local=new Triangle(t.a.clone().applyMatrix4(inv),t.b.clone().applyMatrix4(inv),t.c.clone().applyMatrix4(inv));
            return slab.intersectsTriangle(local);
          });
          if(hits||new OBB().fromBox3(slab).applyMatrix4(leaf.matrixWorld).containsPoint(box.getCenter(new Vector3())))
            issues.add(`DOOR_SWEEP ${side<0?"west":"east"} tea leaf hits ${path}`);
        }
      }
    }
  } finally {
    leaves.forEach((leaf,i)=>{leaf.rotation.y=start[i]});
    root.updateMatrixWorld(true);
  }
  return [...issues];
}
