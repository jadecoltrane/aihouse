import * as T from "three";

/**
 * Keep the coast's single opaque draw and its authored vertex/index order.
 * The mobile pass sends only triangles in spatial cells intersecting the
 * camera frustum. A cell encloses *whole* triangles, even at its boundary.
 * Once the camera rests, tighten boundary cells and omit faces the ordinary
 * front-sided rasterizer would reject anyway. Orbit only uses coarse cells.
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
  let lastEnabled:boolean|undefined,lastFine=false;
  const cellPlanes=new Uint8Array(boxes.length);
  const localCamera=new T.Vector3(), invWorld=new T.Matrix4();
  const edge1=new T.Vector3(),edge2=new T.Vector3(),normal=new T.Vector3(),ray=new T.Vector3();
  // An edge-on face or a point at the frustum plane is always kept.
  const epsilon=1e-5;
  // Keep a second, conservative face-plane band: rasterizer sub-pixel
  // rounding can retain a sliver on distant, nearly edge-on triangles.
  const faceEpsilon=.12;
  const visible=new Uint8Array(boxes.length).fill(1);
  geometry.setIndex(active);
  // Run before WebGLRenderer projects the scene and uploads geometry buffers.
  // onBeforeRender on Mesh is too late for the index upload on that frame.
  return (camera:T.Camera,enabled=true,settled=true)=>{
    camera.updateMatrixWorld();
    land.updateWorldMatrix(true,false);
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(land.matrixWorld);
    const fine=enabled&&settled;
    if(lastEnabled===enabled&&lastFine===fine&&clip.equals(lastClip))return;
    let changed=lastFine!==fine||fine;
    lastFine=fine;
    lastClip.copy(clip);
    lastEnabled=enabled;
    frustum.setFromProjectionMatrix(clip,camera.coordinateSystem,camera.reversedDepth);
    for(let i=0;i<boxes.length;i++){
      const next=Number(!enabled||frustum.intersectsBox(boxes[i]!));
      if(visible[i]!==next){visible[i]=next;changed=true;}
      if(!fine||!next)continue;
      // If the support vertex furthest outside a plane is safely inside,
      // no triangle in the cell can cross that plane.
      const box=boxes[i]!;
      let mask=0;
      for(let j=0;j<frustum.planes.length;j++){
        const {normal:n,constant}=frustum.planes[j]!;
        const d=constant+n.x*(n.x<0?box.max.x:box.min.x)+n.y*(n.y<0?box.max.y:box.min.y)
          +n.z*(n.z<0?box.max.z:box.min.z);
        if(d<epsilon)mask|=1<<j;
      }
      cellPlanes[i]=mask;
    }
    if(!changed)return;
    const backfaces=fine&&camera instanceof T.PerspectiveCamera&&!land.castShadow&&
      !Array.isArray(land.material)&&land.material.side===T.FrontSide;
    if(backfaces)localCamera.setFromMatrixPosition(camera.matrixWorld)
      .applyMatrix4(invWorld.copy(land.matrixWorld).invert());
    // Stable compaction retains original depth ties and uploads no unused suffix.
    let count=0,dirty=false;
    for(let i=0;i<full.length;i+=3){
      const cell=perTriangle[i/3]!;
      if(!visible[cell])continue;
      const mask=fine?cellPlanes[cell]!:0;
      const ia=full[i]!, ib=full[i+1]!, ic=full[i+2]!;
      if(mask||backfaces){
        a.fromBufferAttribute(position,ia);
        b.fromBufferAttribute(position,ib);
        c.fromBufferAttribute(position,ic);
        let outside=false;
        for(let j=0;mask>>j;j++)if(mask&(1<<j)){
          const plane=frustum.planes[j]!;
          if(plane.distanceToPoint(a)<-epsilon&&plane.distanceToPoint(b)<-epsilon&&plane.distanceToPoint(c)<-epsilon){
            outside=true;break;
          }
        }
        if(outside)continue;
        if(backfaces){
          normal.crossVectors(edge1.subVectors(b,a),edge2.subVectors(c,a));
          if(normal.dot(ray.subVectors(localCamera,a)) < -faceEpsilon*normal.length())continue;
        }
      }
      if(compact[count]!==ia||compact[count+1]!==ib||compact[count+2]!==ic)dirty=true;
      compact[count++]=ia;
      compact[count++]=ib;
      compact[count++]=ic;
    }
    geometry.setDrawRange(0,count);
    if(dirty&&count){
      active.clearUpdateRanges();
      active.addUpdateRange(0,count);
      active.needsUpdate=true;
    }
  };
}
