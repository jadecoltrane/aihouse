import * as T from "three";
import { type Materials } from "./materials";

/** One folded profile follows the front and right slab. Its corner is truly
 * mitred, rather than two overlapping boxes with coplanar caps. */
export function frontRightBelt(m: Materials) {
  // [height above slab group origin, projection from the wall].
  const profile = [
    [.015, 0], [.015, .075], [.043, .075], [.065, .115],
    [.135, .115], [.15, .14], [.175, .14], [.175, 0],
  ] as const;
  const geo = new T.BufferGeometry();
  const pts: number[] = [], uv: number[] = [], indices: number[] = [];
  for (const [y, d] of profile) {
    for (const [x,z] of [[-1.20,2.971+d],[3.671+d,2.971+d],[3.671+d,-3.03]]) {
      pts.push(x!,y,z!);uv.push(x!,z!);
    }
  }
  const ring = profile.length;
  for (let i=0;i<ring;i++) {
    const n=(i+1)%ring;
    for (let j=0;j<2;j++) {
      const a=i*3+j,b=a+1,c=n*3+j,d=c+1;
      indices.push(a,b,d,a,d,c);
    }
  }
  const caps=T.ShapeUtils.triangulateShape(profile.map(([y,d])=>new T.Vector2(d,y)),[]);
  for(const [a,b,c] of caps){
    indices.push(a!*3,b!*3,c!*3,c!*3+2,b!*3+2,a!*3+2);
  }
  // Non-indexed: maintain the clean little shadow breaks on the chamfers.
  geo.setAttribute("position",new T.Float32BufferAttribute(pts,3));
  geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  const flat=geo.toNonIndexed();
  geo.dispose();flat.computeVertexNormals();
  const out=new T.Mesh(flat,m.windowTrim);
  out.castShadow=false;out.receiveShadow=true;out.name="facade_front_east_belt";
  return out;
}

