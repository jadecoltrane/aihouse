import * as T from "three";
import { box, type Materials } from "./materials";

/** A stepped limestone profile with the hidden return inside the old wall.
 * Uses one white-finish batch and replaces the old narrow west trim block. */
export function westStoneBelt(m:Materials){
  const outline=[
    [-3.656,.084],[-3.716,.084],[-3.738,.099],[-3.751,.114],
    [-3.751,.150],[-3.723,.168],[-3.656,.168],
  ] as const;
  const geo=new T.BufferGeometry();
  const p:number[]=[],uv:number[]=[],idx:number[]=[];
  for(const [x,y] of outline)for(const z of [-2.970,.480]){p.push(x,y,z);uv.push(z,x);}
  for(let i=0;i<outline.length;i++){
    const a=i*2,b=((i+1)%outline.length)*2;
    idx.push(a,b+1,b,a,a+1,b+1);
  }
  for(const [a,b,c] of T.ShapeUtils.triangulateShape(outline.map(([x,y])=>new T.Vector2(x,y)),[])){
    const A=outline[a!]!,B=outline[b!]!,C=outline[c!]!;
    const up=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]);
    const [l,r]=up>0?[b!,c!]:[c!,b!];
    idx.push(a!*2,r*2,l*2,a!*2+1,l*2+1,r*2+1);
  }
  geo.setAttribute("position",new T.Float32BufferAttribute(p,3));
  geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);
  const flat=geo.toNonIndexed();geo.dispose();flat.computeVertexNormals();
  const mld=new T.Mesh(flat,m.windowTrim);mld.name="west_limestone_belt";
  mld.castShadow=false;mld.receiveShadow=true;return mld;
}

/** Style-matched, shallow pilaster. Owner passes the supporting wall's
 * cutaway decoration node so the added trim never stands in the opening. */
export function cornerPilaster(parent:T.Group,m:Materials,x:number,z:number,xNormal:boolean){
  const w=.132,d=.042;
  for(const [width,y,h] of [[w,.566,1.098]] as const)void width,void y,void h;
  for(const [width,y,h,extra] of [[w,1.253,2.284,0],[w+.049,.067,.078,.008],[w+.033,2.442,.063,.007]] as const){
    const part=box(xNormal?d+extra:width,h,xNormal?width:d+extra,m.windowTrim,x,y,z,false);
    part.name="limestone_corner_return";
    part.castShadow=false;part.receiveShadow=true;parent.add(part);
  }
}
