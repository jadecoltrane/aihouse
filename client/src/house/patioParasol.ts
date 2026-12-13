import * as T from "three";
import type { Materials } from "./materials";
type P=[number,number,number];

export function teaParasolFabric(m:Materials,x:number,z:number,yFloor:number){
  const group=new T.Group();group.name="garden_parasol_ivory_ruffle";
  group.position.set(x,yFloor,z);
  const cloth=m.windowTrim.clone();cloth.color.setHex(0xfffdf8);cloth.roughness=0.72;cloth.side=T.DoubleSide;
  const silkPanel=cloth.clone();silkPanel.color.setHex(0xfbf6ec);
  const ruffle=cloth.clone();ruffle.color.setHex(0xfffaf2);
  const tassels=cloth.clone();tassels.color.setHex(0xf4ecdd);
  const p:number[]=[],pSilk:number[]=[],v:number[]=[],t:number[]=[];
  const tri=(buffer:number[],a:P,b:P,c:P)=>buffer.push(...a,...b,...c);
  const N=36;
  const at=(j:number,f:number,y:number):P=>[Math.cos(j/N*2*Math.PI)*f,y,Math.sin(j/N*2*Math.PI)*f];
  const seam=(j:number)=>Math.cos(j/4*Math.PI*2);
  const laceWave=(j:number)=>Math.cos(j/2*Math.PI*2);
  const peak:P=[0,2.34,0];
  for(let i=0;i<N;i++){
    const k=i+1;
    const a=at(i,.94+seam(i)*.030,1.965+seam(i)*.011);
    const b=at(k,.94+seam(k)*.030,1.965+seam(k)*.011);
    const a1=at(i,.48,2.235), b1=at(k,.48,2.235);
    const hemA=at(i,.965+seam(i)*.026,1.875+seam(i)*.028+laceWave(i)*.014);
    const hemB=at(k,.965+seam(k)*.026,1.875+seam(k)*.028+laceWave(k)*.014);
    const gore=Math.floor(i/3)%2===0?p:pSilk;
    tri(gore,peak,b1,a1);tri(gore,a1,b1,b);tri(gore,a1,b,a);
    tri(v,b,a,hemA);tri(v,b,hemA,hemB);
    // Fine palace-lace hanging fringe scallops all around the rim
    const thread=(u:number,d:number):P=>[
      T.MathUtils.lerp(hemA[0],hemB[0],u)*1.002,
      T.MathUtils.lerp(hemA[1],hemB[1],u)+.004-d,
      T.MathUtils.lerp(hemA[2],hemB[2],u)*1.002,
    ];
    const tA=thread(.28,0),tB=thread(.72,0),tC=thread(.56,.064),tD=thread(.44,.064);
    tri(t,tB,tA,tD);tri(t,tB,tD,tC);
  }
  for(const [name,points,mat] of [["ivory_canopy",p,cloth],["silk_ivory_canopy",pSilk,silkPanel],["scalloped_lace_hem",v,ruffle],["lace_tassel_fringe",t,tassels]] as const){
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(points,3));
    g.setAttribute("uv",new T.Float32BufferAttribute(new Float32Array(points.length/3*2),2));
    g.computeVertexNormals();
    const mesh=new T.Mesh(g,mat);mesh.name=name;mesh.castShadow=false;mesh.receiveShadow=true;
    group.add(mesh);
  }
  return {group,materials:[cloth,silkPanel,ruffle,tassels]};
}
