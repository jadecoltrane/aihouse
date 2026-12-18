import * as T from "three";

/**
 * Keep the coast's single opaque draw and its authored vertex/index order.
 * The mobile pass sends only triangles in spatial cells intersecting the
 * camera frustum. A cell encloses *whole* triangles, even at its boundary.
 * Original color/normal/shader attributes and the actor hierarchy are untouched.
 */
export function bindMobileCoastFrustum(land:T.Mesh) {
  const geometry=land.geometry;
  const original=geometry.index, position=geometry.getAttribute("position");
  if(!original||!position||original.count%3!==0||geometry.groups.length||
    geometry.drawRange.start!==0||geometry.drawRange.count<original.count||
    !(original.array instanceof Uint16Array||original.array instanceof Uint32Array))return;

  const full=original.array;
  const compact=full.slice();
  const active=new T.BufferAttribute(compact,1).setUsage(T.DynamicDrawUsage);
  const cellSize=6, pad=.35;
  const ids=new Map<string,number>(), boxes:T.Box3[]=[];
  const perTriangle=new Uint16Array(full.length/3);
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  for(let i=0;i<full.length;i+=3){
    a.fromBufferAttribute(position,full[i]!);
    b.fromBufferAttribute(position,full[i+1]!);
    c.fromBufferAttribute(position,full[i+2]!);
    const x=Math.floor((a.x+b.x+c.x)/(3*cellSize));
    const z=Math.floor((a.z+b.z+c.z)/(3*cellSize));
    const key=x+":"+z;
    let cell=ids.get(key);
    if(cell===undefined){cell=boxes.length;ids.set(key,cell);boxes.push(new T.Box3());}
    boxes[cell]!.expandByPoint(a).expandByPoint(b).expandByPoint(c);
    perTriangle[i/3]=cell;
  }
  if(boxes.length<2||boxes.length>65535)return;
  for(const box of boxes)box.expandByScalar(pad);

  const clip=new T.Matrix4(), lastClip=new T.Matrix4(), frustum=new T.Frustum();
  let lastEnabled:boolean|undefined;
  const visible=new Uint8Array(boxes.length).fill(1);
  geometry.setIndex(active);
  // Run before WebGLRenderer projects the scene and uploads geometry buffers.
  // onBeforeRender on Mesh is too late for the index upload on that frame.
  return (camera:T.Camera,enabled=true)=>{
    camera.updateMatrixWorld();
    land.updateWorldMatrix(true,false);
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(land.matrixWorld);
    if(lastEnabled===enabled&&clip.equals(lastClip))return;
    lastClip.copy(clip);
    lastEnabled=enabled;
    frustum.setFromProjectionMatrix(clip,camera.coordinateSystem,camera.reversedDepth);
    let changed=false;
    for(let i=0;i<boxes.length;i++){
      const next=Number(!enabled||frustum.intersectsBox(boxes[i]!));
      if(visible[i]!==next){visible[i]=next;changed=true;}
    }
    if(!changed)return;
    // Stable compaction retains original depth ties and uploads no unused suffix.
    let count=0;
    for(let i=0;i<full.length;i+=3){
      if(!visible[perTriangle[i/3]!])continue;
      compact[count++]=full[i]!;
      compact[count++]=full[i+1]!;
      compact[count++]=full[i+2]!;
    }
    geometry.setDrawRange(0,count);
    active.clearUpdateRanges();
    if(count){active.addUpdateRange(0,count);active.needsUpdate=true;}
  };
}
