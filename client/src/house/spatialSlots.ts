import { Box3, Matrix4, Object3D, Vector3 } from "three";

type XYZ = readonly [number, number, number];
export type SpatialContact =
  | Readonly<{ kind:"surface"; object:Object3D }>
  | Readonly<{ kind:"floor"; localY:number }>;
export type SpatialSlot = Readonly<{
  id:string;
  room:string;
  // Relative to the actual support/architecture datum, not another world XYZ.
  support:Object3D;
  position:XYZ;
  yaw?:number;
  maxSize:XYZ;
  contact?:SpatialContact;
  // Landscape placements are forbidden to intrude into occupied interior air.
  exterior?:boolean;
}>;
export type SpatialClaim = Readonly<{slot:SpatialSlot;ownerModule:string;object:Object3D}>;

/** One independent registry per build; it never leaks occupancy to a second villa. */
export function createSpatialSlots() {
  const slots=new Map<string,SpatialSlot>();
  const claims=new Map<string,SpatialClaim>();
  const occupied=new WeakSet<Object3D>();
  function register(slot:SpatialSlot) {
    if(!slot.id||!slot.room||![...slot.position,slot.yaw??0].every(Number.isFinite)
      ||slot.maxSize.some(n=>!Number.isFinite(n)||n<=0))
      throw Error("Invalid spatial slot: "+slot.id);
    if(slots.has(slot.id))throw Error("Duplicate spatial slot: "+slot.id);
    slots.set(slot.id,slot);
    return slot;
  }
  function claim<T extends Object3D>(slotId:string,ownerModule:string,object:T,attach:boolean):T {
    const slot=slots.get(slotId);
    if(!slot)throw Error("Unknown spatial slot: "+slotId);
    const previous=claims.get(slotId);
    if(previous)throw Error(`Slot ${slotId} is already occupied by ${previous.ownerModule} (requested by ${ownerModule})`);
    if(!ownerModule||occupied.has(object))throw Error("Invalid/repeated object claim for "+slotId);
    for(let p:Object3D|null=slot.support;p;p=p.parent)
      if(p===object)throw Error("Cyclic spatial slot: "+slotId);
    if(attach){
      if(object.parent)throw Error("mountProp expects unattached geometry: "+slotId);
      object.position.set(...slot.position);
      object.rotation.y=slot.yaw??0;
      slot.support.add(object);
    }else if(object.parent!==slot.support){
      throw Error("Existing prop is not a child of its registered support: "+slotId);
    }
    claims.set(slotId,{slot,ownerModule,object});
    occupied.add(object);
    return object;
  }
  return {
    register,
    mountProp:<T extends Object3D>(id:string,owner:string,object:T)=>claim(id,owner,object,true),
    /** Migration only: validate an existing relative placement without moving it. */
    claimExisting:<T extends Object3D>(id:string,owner:string,object:T)=>claim(id,owner,object,false),
    get slots():ReadonlyMap<string,SpatialSlot>{return slots;},
    get claims():ReadonlyMap<string,SpatialClaim>{return claims;},
  };
}
export type SpatialSlots=ReturnType<typeof createSpatialSlots>;

export function measureSlotLocal(claim:SpatialClaim):Box3 {
  const {slot,object}=claim;
  object.updateWorldMatrix(true,true);
  const inv=slot.support.matrixWorld.clone().invert();
  const local=new Matrix4(),v=new Vector3(),bounds=new Box3();
  object.traverse(o=>{
    const p=(o as {geometry?:{attributes?:{position?:Parameters<Vector3["fromBufferAttribute"]>[0]}}}).geometry?.attributes?.position;
    if(!p)return;
    const i=o as Object3D & {isInstancedMesh?:boolean;count?:number;getMatrixAt?: (i:number,m:Matrix4)=>void};
    for(let k=0;k<(i.isInstancedMesh?i.count??0:1);k++){
      local.multiplyMatrices(inv,o.matrixWorld);
      if(i.isInstancedMesh){const mat=new Matrix4();i.getMatrixAt!(k,mat);local.multiply(mat);}
      for(let j=0;j<p.count;j++)bounds.expandByPoint(v.fromBufferAttribute(p,j).applyMatrix4(local));
    }
  });
  return bounds;
}
