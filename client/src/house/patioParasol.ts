import * as T from "three";
import type { Materials } from "./materials";
type P=[number,number,number];

export function teaParasolFabric(m:Materials,x:number,z:number,yFloor:number){
  const group=new T.Group();group.name="garden_parasol_ivory_ruffle";
  group.position.set(x,yFloor,z);
  const cloth=m.windowTrim.clone();cloth.color.setHex(0xfff6e5);cloth.side=T.DoubleSide;
  const ruffle=cloth.clone();ruffle.color.setHex(0xf3debe);
  const tassels=cloth.clone();tassels.color.setHex(0xf4e1bf);
  const p:number[]=[],v:number[]=[],t:number[]=[];
  const tri=(buffer:number[],a:P,b:P,c:P)=>buffer.push(...a,...b,...c);
  const N=36;
  const at=(j:number,f:number,y:number):P=>[Math.cos(j/N*2*Math.PI)*f,y,Math.sin(j/N*2*Math.PI)*f];
  const seam=(j:number)=>Math.cos(j/4*Math.PI*2);
  const peak:P=[0,2.36,0];
  for(let i=0;i<N;i++){
    const k=i+1;
    const a=at(i,1.09+seam(i)*.035,1.953+seam(i)*.012);
    const b=at(k,1.09+seam(k)*.035,1.953+seam(k)*.012);
    const a1=at(i,.55,2.245), b1=at(k,.55,2.245);
    const hemA=at(i,1.111+seam(i)*.032,1.875+seam(i)*.037);
    const hemB=at(k,1.111+seam(k)*.032,1.875+seam(k)*.037);
    tri(p,peak,b1,a1);tri(p,a1,b1,b);tri(p,a1,b,a);
    tri(v,b,a,hemA);tri(v,b,hemA,hemB);
    if(i%2===0){
      const thread=(u:number,d:number):P=>[
        T.MathUtils.lerp(hemA[0],hemB[0],u)*1.001,
        T.MathUtils.lerp(hemA[1],hemB[1],u)+.004-d,
        T.MathUtils.lerp(hemA[2],hemB[2],u)*1.001,
      ];
      const a=thread(.38,0),b=thread(.62,0),c=thread(.58,.064),d=thread(.41,.062);
      tri(t,b,a,d);tri(t,b,d,c);
    }
  }
  for(const [name,points,mat] of [["ivory_canopy",p,cloth],["scalloped_hem",v,ruffle],["tassel_fringe",t,tassels]] as const){
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(points,3));
    g.setAttribute("uv",new T.Float32BufferAttribute(new Float32Array(points.length/3*2),2));
    g.computeVertexNormals();
    const mesh=new T.Mesh(g,mat);mesh.name=name;mesh.castShadow=false;mesh.receiveShadow=true;
    group.add(mesh);
  }
  return {group,materials:[cloth,ruffle,tassels]};
}
