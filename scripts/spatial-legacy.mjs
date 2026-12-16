import {createHash} from "node:crypto";
import {Box3, Matrix4, Ray, Triangle, Vector3} from "three";
import {FLOOR_Y, LAYOUT, WALL_T} from "../client/src/house/villaConfig.ts";

const DEPTH=.003,VOLUME=5e-6,GAP=.005;
const PARTS=/^(wall_|slab_|part_)/;
const LANDSCAPES=/^(courtyard|furn_courtyard|exterior)/;
const GROUNDED=/(?:chair|sofa|sectional|table|cabinet|dresser|wardrobe|bookshelf|bookcase|bed|ottoman|bench|floor_lamp|stool|piano)(?:_|$)/i;
const SURFACE=/(?:open_book|tea_tray|tea_service|desk_bits|vase|posy|saucer|tabletop_decor|desk_lamp|candle)(?:_|$)/i;
const FIXED=/(?:wall_|pendant|balcony|ceiling|chair_pivot|knob|shelf_|leg_|_leg(?:_|$)|_frame|_base|_pad|_rug|_top(?:_|$))/i;
const treePath=p=>p.split("/").slice(1).map(k=>k.replace(/#\d+$/g,""));
const roomOf=o=>o.parts[0]?.match(/^furn_([123])f$/)?.[1];
const vec=(v,d)=>[v.x,v.y,v.z].map(x=>Math.round(x/d)).join(",");
const worldBox=(b,d=.01)=>vec(b.min,d)+":"+vec(b.max,d);
function layers(solid,nodeRows) {
  const parts=treePath(solid.path), row=nodeRows.get(solid.object);
  return {...solid,parts,assembly:row??solid.object};
}
function aabb(a,b) {
  const dx=Math.min(a.max.x,b.max.x)-Math.max(a.min.x,b.min.x);
  const dy=Math.min(a.max.y,b.max.y)-Math.max(a.min.y,b.min.y);
  const dz=Math.min(a.max.z,b.max.z)-Math.max(a.min.z,b.min.z);
  return dx>DEPTH&&dy>DEPTH&&dz>DEPTH?dx*dy*dz:0;
}
const tri=new Triangle(),matrix=new Matrix4(),instance=new Matrix4();
function anyTriangle(p,onTriangle) {
  const m=p.object,{index,attributes:{position}}=m.geometry??{attributes:{}};
  if(!position)return false;
  for(let k=0;k<(m.isInstancedMesh?m.count:1);k++){
    matrix.copy(m.matrixWorld);
    if(m.isInstancedMesh){m.getMatrixAt(k,instance);matrix.multiply(instance);}
    for(let j=0;j+2<(index?.count??position.count);j+=3){
      tri.a.fromBufferAttribute(position,index?.getX(j)??j).applyMatrix4(matrix);
      tri.b.fromBufferAttribute(position,index?.getX(j+1)??j+1).applyMatrix4(matrix);
      tri.c.fromBufferAttribute(position,index?.getX(j+2)??j+2).applyMatrix4(matrix);
      if(onTriangle(tri))return true;
    }
  }
  return false;
}
function meshHitsBox(p,b) {
  const inner=b.clone().expandByScalar(-DEPTH/2);
  return !inner.isEmpty()&&anyTriangle(p,t=>inner.intersectsTriangle(t));
}
const down=new Vector3(0,-1,0);
function topAt(p,x,y,z) {
  if(x<p.box.min.x||x>p.box.max.x||z<p.box.min.z||z>p.box.max.z||p.box.min.y>y)return -Infinity;
  const ray=new Ray(new Vector3(x,y,z),down), point=new Vector3(), normal=new Vector3();
  let closest=-Infinity;
  anyTriangle(p,t=>{
    if(t.getNormal(normal).y<.65)return false; // upward-facing supporting faces only
    if(ray.intersectTriangle(t.a,t.b,t.c,true,point))closest=Math.max(closest,point.y);
    return false;
  });
  return closest;
}
const suffix=o=>o.parts.slice(1).filter(x=>!["Group","Mesh","InstancedMesh"].includes(x)).join("/")||o.object.type;
const label=o=>[o.parts[0],suffix(o)].filter(Boolean).join("/");
const key=o=>label(o)+" "+worldBox(o.box);
const fixed=s=>FIXED.test(s);
function ownerObject(o) {
  // Most builders nest all primitive parts in one furniture assembly. View
  // helper collections and furniture itself are different things: keep a
  // semantic child furniture unit distinct if nested under a room collection.
  let boundary=o;
  for(let p=o.parent;p?.parent;p=p.parent){
    if(/^furn_[123]f$/.test(p.name))break;
    if(p.name&&(!/pendants|furnishings|collection_(?:room|all)/i.test(p.name)||p.parent?.name?.startsWith("furn_")))boundary=p;
  }
  return boundary;
}
function stableId(rule,participants) {
  return rule+":"+createHash("sha256").update(participants.join("\0")).digest("hex").slice(0,20);
}
const interiorAir=[
  new Box3(new Vector3(LAYOUT.main.x0+WALL_T/2,FLOOR_Y.f1+.01,LAYOUT.main.z0+WALL_T/2),
    new Vector3(LAYOUT.main.x1-WALL_T/2,FLOOR_Y.f3,LAYOUT.main.z1-WALL_T/2)),
  new Box3(new Vector3(LAYOUT.tea.x0+WALL_T/2,FLOOR_Y.f1+.01,LAYOUT.tea.z0+WALL_T/2),
    new Vector3(LAYOUT.tea.x1-WALL_T/2,FLOOR_Y.f2,LAYOUT.tea.z1)),
];

export function validateLegacyBaseline(baseline) {
  const ids=new Set();
  if(!baseline||baseline.version!==1||!Array.isArray(baseline.findings)
    ||baseline.findings.some(f=>{
      if(!f||!/^(?:overlap|support|exterior):[a-f0-9]{20}$/.test(f.id)
        ||f.rule!==f.id.split(":")[0]||ids.has(f.id)||!Number.isSafeInteger(f.count)||f.count<1
        ||!Number.isSafeInteger(f.severity)||f.severity<0)return true;
      ids.add(f.id);return false;
    }))throw Error("Invalid legacy spatial baseline");
  return baseline;
}

/** Brownfield audit: findings are explicit geometry signatures, never global
 * ignores. A vanished signature automatically loses its exemption by default
 * when a maintainer ratchets the reviewed baseline. */
export function auditLegacySpatial(snapshot,baseline) {
  if(baseline!==undefined)validateLegacyBaseline(baseline);
  const findingsById=new Map();
  function report(rule,ids,description,severity) {
    const id=stableId(rule,ids);
    const prev=findingsById.get(id);
    if(prev){prev.count++;prev.severity=Math.max(severity,prev.severity);}
    else findingsById.set(id,{id,rule,description,severity,count:1});
  }
  const byObject=new Map();
  for(const s of snapshot.solids){
    if(!s.claim&&/^furn_[123]f#/.test(s.path.split("/")[1]??""))byObject.set(s.object,ownerObject(s.object));
  }
  const solids=snapshot.solids.filter(s=>!s.claim).map(s=>layers(s,byObject));
  const furniture=solids.filter(o=>roomOf(o)&&o.box.getSize(new Vector3()).y>DEPTH);
  const structural=solids.filter(o=>PARTS.test(o.parts[0]??"")&&o.box.getSize(new Vector3()).y>.022);
  const overlapCandidates=[...furniture,...structural].sort((a,b)=>a.box.min.x-b.box.min.x);
  for(let i=0;i<overlapCandidates.length;i++){
    const a=overlapCandidates[i];
    for(let j=i+1;j<overlapCandidates.length;j++){
      const b=overlapCandidates[j];
      if(b.box.min.x>=a.box.max.x-DEPTH)break;
      if((!roomOf(a)&&!roomOf(b))||a.assembly===b.assembly)continue;
      if(roomOf(a)&&roomOf(b)&&roomOf(a)!==roomOf(b))continue;
      const v=aabb(a.box,b.box);
      if(v<=VOLUME)continue;
      if(!meshHitsBox(a,b.box)||!meshHitsBox(b,a.box))continue;
      report("overlap",[key(a),key(b)].sort(),[label(a),label(b)].sort().join(" ↔ "),Math.ceil(v*1e6));
    }
  }

  // Known legacy semantic types, checked against actual surfaces: groups too
  // generic to tell apart a table from its components are reported as uncovered.
  const grouped=new Map();
  for(const o of furniture){
    if(o.assembly===o.object||!o.assembly.name)continue;
    let g=grouped.get(o.assembly);
    if(!g){g={parts:[],box:new Box3()};grouped.set(o.assembly,g);}
    g.parts.push(o);g.box.union(o.box);
  }
  let supportCandidates=0;
  for(const [owner,g] of grouped){
    const name=owner.name;
    const floor=+roomOf(g.parts[0]);
    const floorY=[0,FLOOR_Y.f1,FLOOR_Y.f2,FLOOR_Y.f3][floor];
    const surface=SURFACE.test(name);
    if(!surface&&(!GROUNDED.test(name)||fixed(name)))continue;
    const y=g.box.min.y;
    const c=g.box.getCenter(new Vector3());
    const supports=furniture.filter(o=>o.assembly!==owner&&roomOf(o)===String(floor)&&o.box.max.y>=floorY-.01
      &&o.box.min.y<y+.045);
    let supportY=floorY;
    if(surface)for(const p of supports)supportY=Math.max(supportY,topAt(p,c.x,y+.045,c.z));
    else {
      // A normal piece can stand on an authored rug/low plinth but not on
      // another furniture body somewhere under its centre.
      for(const p of supports)if(p.box.max.y<=floorY+.025&&p.box.min.y>=floorY-.025)
        supportY=Math.max(supportY,topAt(p,c.x,y+.025,c.z));
    }
    supportCandidates++;
    const gap=y-supportY;
    if(Math.abs(gap)>GAP+1e-6)
      report("support",[String(floor),name,worldBox(g.box)],`${name}: ${(gap*1000).toFixed(1)} mm ${gap<0?"below":"above"} support`,
        Math.round(Math.abs(gap)*1000));
  }
  let exteriorSolids=0;
  for(const o of solids){
    if(!LANDSCAPES.test(o.parts[0]??""))continue;
    // The coastal animation owns these transforms and places actors after
    // this snapshot. Rest-pose meshes at the world origin aren't scenery.
    if(o.parts.includes("malibu_coastal_life_actors"))continue;
    exteriorSolids++;
    for(const [i,air] of interiorAir.entries()){
      const v=aabb(o.box,air);
      if(v<=VOLUME||!meshHitsBox(o,air))continue;
      report("exterior",[key(o),String(i)],`${label(o)} enters ${i?"tea-room":"main-house"} interior`,Math.ceil(v*1e6));
    }
  }
  const findings=[...findingsById.values()].sort((a,b)=>a.id.localeCompare(b.id));
  const original=new Map((baseline?.findings??[]).map(f=>[f.id,f]));
  const regressions=findings.filter(f=>{
    const old=original.get(f.id);
    return !old||f.count>old.count||f.severity>old.severity+Math.max(2,old.severity*.04);
  });
  return {findings,regressions,counts:{
    furnishingSolids:furniture.length,structuralSolids:structural.length,supportCandidates,exteriorSolids,
  }};
}
export function makeLegacyBaseline(findings) {
  return {version:1,findings:findings.map(({id,rule,description,count,severity})=>({id,rule,description,count,severity}))};
}
