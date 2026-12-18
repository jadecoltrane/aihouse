#!/usr/bin/env bun
import "./canvas-stub.mjs";
import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {dirname} from "node:path";
import {Box3, Mesh, Matrix4, Triangle, Vector3} from "three";
import {auditLegacySpatial} from "./spatial-legacy.mjs";
import {checkAccessReservations, checkTeaDoorSweep} from "./spatial-interactions.mjs";
import {buildVilla} from "../client/src/house/index.ts";
import {measureSlotLocal, spatialOrigin} from "../client/src/house/spatialSlots.ts";
import {COURTYARD_BOUNDS, LAYOUT, VILLA_PROTECTED_INTERIOR} from "../client/src/house/villaConfig.ts";
import {captureVillaWalkGeometry} from "../client/src/house/villaWalkGeometry.ts";
import {residentSpots} from "../client/src/villaResidents.ts";
import {createVillaNavigator} from "../client/src/house/villaWalkRoute.ts";

const CONTACT_TOL=.005; // 5 mm
const OVERLAP_VOLUME=5e-6; // 5 cm³
const MIN_AXIS_OVERLAP=.002; // ignore numerical seams and thin decor
const center=new Vector3();
const vector=v=>v.toArray().map(n=>Math.round(n*1e5)/1e5);
const jsonBounds=b=>({min:vector(b.min),max:vector(b.max)});
const descendant=(o,a)=>{ for(let p=o;p;p=p.parent)if(p===a)return true; return false; };
const contains=(b,x,z)=>x>=b.x0&&x<=b.x1&&z>=b.z0&&z<=b.z1;
const extents=(a,b)=>[
  Math.min(a.max.x,b.max.x)-Math.max(a.min.x,b.min.x),
  Math.min(a.max.y,b.max.y)-Math.max(a.min.y,b.min.y),
  Math.min(a.max.z,b.max.z)-Math.max(a.min.z,b.min.z),
];
function overlap(a,b,minAxis=MIN_AXIS_OVERLAP) {
  const lengths=extents(a,b);
  return lengths.every(d=>d>minAxis)&&lengths.reduce((p,d)=>p*d,1)>OVERLAP_VOLUME;
}

function roomOf(group,bounds) {
  const {x,z}=bounds.getCenter(center);
  if(/^exterior/.test(group))return "coast";
  if(/^(courtyard|plinth|furn_courtyard)/.test(group))return "courtyard";
  if(group==="furn_1f") {
    if(contains(LAYOUT.tea,x,z))return "tea_room";
    if(Math.hypot(x-LAYOUT.sunroom.cx,z-LAYOUT.sunroom.cz)<LAYOUT.sunroom.rGlass&&x<-1.15&&z>.4)return "sunroom";
    if(x>=1.4)return z>1.30?"foyer":"living_room";
    if(x<-.9&&z<-.48)return "kitchen";
    if(x<.1&&Math.abs(z)<.9)return "dining";
    return "foyer";
  }
  if(group==="furn_2f")return z<-.55?(x<.12?"studio":"study"):(x>1.40?"bedroom":"hall_2f");
  if(group==="furn_3f")return "attic";
  const side=group.match(/^wall_[123]f_([snew])$/)?.[1];
  return side?({s:"facade_south",n:"facade_north",e:"facade_east",w:"facade_west"})[side]:"villa_structure";
}

/** Capture actual world geometry before Three.js batches unrelated furnishings into render meshes.
 * Unregistered named objects stay discoverable; unnamed leaves still act as collision candidates.
 * For legacy objects room is a layout heuristic; ownerModule is never guessed. */
export function captureSpatialScene(root, groups, slots) {
  const groupNames=new Map(Object.entries(groups).map(([name,g])=>[g,name]));
  const claims=new Map([...slots.claims.values()].map(claim=>[claim.object,claim]));
  const rows=[],solids=[],meshBounds=new Map();
  function visit(o, group, path, owner, provenance) {
    const name=groupNames.get(o)??group;
    const claim=claims.get(o)??owner;
    const origin=spatialOrigin(o)??provenance;
    const box=new Box3();
    if(o instanceof Mesh){
      box.expandByObject(o,o.children.length===0);
      if(!box.isEmpty()){
        meshBounds.set(o,box.clone());
        if(!o.userData.nonPhysicalWalk)solids.push({object:o,box:box.clone(),path,claim});
      }
    }
    for(const [i,kid] of o.children.entries())box.union(visit(kid,name,`${path}/${kid.name||kid.type}#${i}`,claim,origin));
    if(o!==root&&o.name&&!box.isEmpty()){
      const b=jsonBounds(box);
      rows.push({name:o.name, room:claim?.slot.room??origin?.room??roomOf(name,box), group:name, path, boundingBox:b,
        ownerModule:claim?.ownerModule??origin?.ownerModule??null,...(claim?{slotId:claim.slot.id}:{})});
    }
    return box;
  }
  visit(root,"villa_structure","houseRoot",undefined);
  rows.sort((a,b)=>a.path.localeCompare(b.path,"en"));
  return { rows, solids, meshBounds };
}

const footprintAir=VILLA_PROTECTED_INTERIOR.map(({min,max})=>
  new Box3(new Vector3(...min),new Vector3(...max)));

// Geometry batches can span the whole island: their Box3 is only a broad-phase
// probe. Check actual triangles against the small piece rather than treating
// air between the pavilion, land and rocks as one solid obstacle.
function triangleHits(mesh,testBox) {
  const box=testBox.clone().expandByScalar(-MIN_AXIS_OVERLAP);
  if(box.isEmpty())return false;
  const {index,attributes:{position}}=mesh.geometry;
  if(!position)return false;
  const triangle=new Triangle(),world=new Matrix4();
  for(let k=0;k<(mesh.isInstancedMesh?mesh.count:1);k++){
    world.copy(mesh.matrixWorld);
    if(mesh.isInstancedMesh){const inst=new Matrix4();mesh.getMatrixAt(k,inst);world.multiply(inst);}
    const count=index?.count??position.count;
    for(let i=0;i+2<count;i+=3){
      triangle.a.fromBufferAttribute(position,index?.getX(i)??i).applyMatrix4(world);
      triangle.b.fromBufferAttribute(position,index?.getX(i+1)??i+1).applyMatrix4(world);
      triangle.c.fromBufferAttribute(position,index?.getX(i+2)??i+2).applyMatrix4(world);
      if(box.intersectsTriangle(triangle))return true;
    }
  }
  return false;
}

export function checkSpatialClaims(enabled,scene) {
  const issues=[];
  const idFor=x=>x?.slot.id;
  for(const claim of enabled.claims.values()){
    const {slot,object}=claim, id=slot.id;
    const local=measureSlotLocal(claim);
    if(local.isEmpty()){
      issues.push(`EMPTY ${id}: ${claim.ownerModule} has no physical geometry`);continue;
    }
    const [x,y,z]=slot.position;
    const [w,h,d]=slot.maxSize;
    if(local.min.x<x-w/2-CONTACT_TOL||local.max.x>x+w/2+CONTACT_TOL||
      local.min.z<z-d/2-CONTACT_TOL||local.max.z>z+d/2+CONTACT_TOL||
      local.max.y>y+h+CONTACT_TOL)
      issues.push(`SIZE ${id}: ${claim.ownerModule} exceeds the slot bounds ${slot.maxSize.join(" × ")} m`);
    const world=new Box3().setFromObject(object,true);
    const contact=slot.contact;
    if(contact){
      let baseY;
      if(contact.kind==="floor")baseY=slot.support.localToWorld(new Vector3(0,contact.localY,0)).y;
      else {
        const support=scene.meshBounds.get(contact.object)??new Box3().setFromObject(contact.object,true);
        baseY=support.max.y;
        const c=world.getCenter(center);
        if(support.isEmpty()||c.x<support.min.x||c.x>support.max.x||c.z<support.min.z||c.z>support.max.z)
          issues.push(`SUPPORT ${id}: object center falls outside its supporting surface`);
      }
      const gap=world.min.y-baseY;
      if(!Number.isFinite(gap)||Math.abs(gap)>CONTACT_TOL+1e-7)
        issues.push(`SUPPORT ${id}: ${(gap*1000).toFixed(1)} mm from support (tolerance ±5 mm)`);
    }
    const own=scene.solids.filter(p=>p.claim===claim);
    if(slot.exterior&&own.some(p=>footprintAir.some(b=>overlap(p.box,b,.010))))
      issues.push(`FOOTPRINT ${id}: exterior placement intrudes into villa interior`);
    for(const other of scene.solids) {
      if(other.claim===claim||!overlap(world,other.box))continue;
      if(contact?.kind==="surface"&&descendant(other.object,contact.object))continue;
      if(!own.some(p=>{
        if(!overlap(p.box,other.box))return false;
        const smaller=p.box, larger=other.box;
        // A small solid wholly inside another small blocking object is also
        // a collision even if neither surface crosses the smaller AABB.
        return triangleHits(other.object,smaller)
          || (larger.containsBox(smaller)&&larger.getSize(new Vector3()).length()<.6);
      }))continue;
      const otherID=idFor(other.claim);
      if(otherID&&id.localeCompare(otherID)>0)continue;
      issues.push(`OVERLAP ${id}: ${claim.ownerModule} overlaps ${otherID??other.path}`);
      break;
    }
  }
  return issues;
}

const WALK_TESTS=[
  [1,.55,1.8,.9,-.79,.325], // entrance to lift hall
  [2,.9,-.79,-.4,-1.8,.325], // hall to studio
  [3,2,.15,2,.8,.325], // attic south aisle; the old north endpoint is obstructed
];
export function checkSpatialRoutes(root,groups) {
  const data=captureVillaWalkGeometry(root,groups), navs=new Map();
  const issues=[];
  for (const spot of residentSpots) {
    const nav = createVillaNavigator(data, {radius: spot.radius, height: 1.31});
    if (!nav.clear(spot)) issues.push(`RESIDENT ${spot.id}: blocked or unsupported on ${spot.floor}F`);
  }
  for(const [floor,x,z,tx,tz,radius] of WALK_TESTS){
    if(!navs.has(radius))navs.set(radius,createVillaNavigator(data,{radius,height:1.08}));
    const plan=navs.get(radius).plan("chii",{floor,x,z},{floor,x:tx,z:tz});
    if(!plan.ok)issues.push(`ROUTE ${floor}F (${x}, ${z}) → (${tx}, ${tz}): ${plan.reason} (${2*radius} m baseline clearance)`);
  }
  return issues;
}

function run(args) {
  let location, inventoryOnly=false, coreOnly=false;
  for(let i=0;i<args.length;i++){
    if(args[i]==="--manifest"&&args[i+1]&&!args[i+1].startsWith("--"))location=args[++i];
    else if(args[i]==="--inventory-only")inventoryOnly=true;
    else if(args[i]==="--core-only")coreOnly=true;
    else throw Error("Usage: bun scripts/check-spatial-reality.mjs [--manifest PATH] [--inventory-only] [--core-only]");
  }
  let manifest,issues=[];
  const baseline=inventoryOnly?null:JSON.parse(
    readFileSync(new URL("../.aihouse/spatial-legacy-baseline.json",import.meta.url),"utf8"));
  const villa=buildVilla({manualViewAnimation:true,onSpatialSnapshot(root,groups,slots){
    const snapshot=captureSpatialScene(root,groups,slots);
    manifest={version:1,protectedInterior:VILLA_PROTECTED_INTERIOR,courtyardBounds:COURTYARD_BOUNDS,objects:snapshot.rows,slots:[...slots.slots.values()].map(slot=>({
      id:slot.id, room:slot.room, ownerModule:slots.claims.get(slot.id)?.ownerModule??null,
      anchor:vector(slot.support.localToWorld(new Vector3(...slot.position))),
      maxSize:slot.maxSize, contact:slot.contact?.kind??null,
    }))};
    manifest.frames=[...slots.frames.values()].map(frame=>({
      id:frame.id, room:frame.room, kind:frame.kind, ownerModule:frame.ownerModule,
      occupantModule:frame.occupantModule??null, occupied:!!frame.occupant, yaw:frame.yaw,
      worldPosition:vector(frame.support.localToWorld(new Vector3(...frame.position))),
    }));
    if(!inventoryOnly){
      const legacy=auditLegacySpatial(snapshot,baseline);
      manifest.legacyAudit={...legacy.counts,knownFindings:legacy.findings.length-legacy.regressions.length,
        regressions:legacy.regressions};
      issues=[...checkSpatialClaims(slots,snapshot),...checkSpatialRoutes(root,groups),
        ...checkAccessReservations(),...checkTeaDoorSweep(root,groups,snapshot),
        ...legacy.regressions.map(f=>`LEGACY ${f.rule}: ${f.description} (${f.id})`)];
      console.log("Legacy inventory audit:",JSON.stringify(manifest.legacyAudit));
    }
  }});
  try {
    if(location){mkdirSync(dirname(location),{recursive:true});writeFileSync(location,JSON.stringify(manifest,null,2)+"\n");}
    if(issues.length){
      for(const issue of issues)console.error(issue);
      process.exitCode=1;
    }
    console.log(`Spatial reality: ${manifest.objects.length} named objects; ${manifest.slots.length} registered slots; ${inventoryOnly?"inventory only":`${issues.length} failures`}.`);
  } finally {villa.dispose();}
  if(!inventoryOnly&&!coreOnly&&!issues.length){
    for(const name of ["check-door-cutaways.mjs","check-rose-walk-clearance.mjs","check-sunroom-tea.mjs","check-dining-seat-heights.mjs","check-indoor-lamp-reference.mjs","check-spatial-weather.mjs","check-outdoor-night-balance.mjs"]){
      const path=fileURLToPath(new URL(name,import.meta.url));
      const checked=spawnSync(process.execPath,[path],{stdio:"inherit",timeout:60_000});
      if(checked.error||checked.status!==0){
        console.error(`SPATIAL REGRESSION ${name}: ${checked.error?.message??checked.signal??checked.status}`);
        process.exitCode=1;
      }
    }
  }
}
if(import.meta.main)run(process.argv.slice(2));
