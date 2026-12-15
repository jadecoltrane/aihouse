import * as T from "three";
import { box, type Materials } from "./materials";

/** A stepped limestone profile with the hidden return inside the old wall.
 * Uses one white-finish batch and replaces the old narrow west trim block. */
export function westStoneBelt(m:Materials){
  const outline=[
    [-3.656,.015],[-3.75,.015],[-3.78,.044],[-3.81,.065],
    [-3.81,.14],[-3.77,.175],[-3.656,.175],
  ] as const;
  const geo=new T.BufferGeometry();
  const p:number[]=[],uv:number[]=[],idx:number[]=[];
  // Taper the last short return into the curved terrace cornice.
  // The old constant-depth cap protruded like a squared-off wall corner.
  const stations=[[-2.970,1],[.28,1],[.480,.23]] as const;
  const n=stations.length;
  for(const [x,y] of outline)for(const [z,scale] of stations){
    const xx=-3.656+(x+3.656)*scale;
    p.push(xx,y,z);uv.push(z,xx);
  }
  for(let i=0;i<outline.length;i++)for(let j=0;j<n-1;j++){
    const a=i*n+j,b=((i+1)%outline.length)*n+j;
    idx.push(a,b+1,b,a,a+1,b+1);
  }
  for(const [a,b,c] of T.ShapeUtils.triangulateShape(outline.map(([x,y])=>new T.Vector2(x,y)),[])){
    const A=outline[a!]!,B=outline[b!]!,C=outline[c!]!;
    const up=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]);
    const [l,r]=up>0?[b!,c!]:[c!,b!];
    idx.push(a!*n,r*n,l*n,a!*n+n-1,l*n+n-1,r*n+n-1);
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
  const w=.225,d=.09;
  for(const [width,y,h] of [[w,.566,1.098]] as const)void width,void y,void h;
  for(const [width,y,h,extra] of [[w,1.253,2.284,0],[w+.049,.067,.078,.008],[w+.033,2.442,.063,.007]] as const){
    const part=box(xNormal?d+extra:width,h,xNormal?width:d+extra,m.windowTrim,x,y,z,false);
    part.name="limestone_corner_return";
    part.castShadow=false;part.receiveShadow=true;parent.add(part);
  }
}
