import * as T from "three";
import type { PaintBatch } from "./malibu";

type Point=[number,number,number];
type GardenSink=Pick<PaintBatch,"tri"|"quad">;
type Cluster=readonly [x:number,z:number,radius:number,angle:number];
export const COLOURS={
  leaf:0x397451,sage:0x75ac72,sprig:0xa2cb82,moss:0x508960,
  rose:0xffb9cc,pink:0xf997b1,ivory:0xfff4d9,petal:0xfffdf5,
} as const;

// Paint little asymmetrical islands into the grass, leaving long stretches
// of untouched lawn between them. The four corner trees are existing meshes.
export const COURTYARD_CLUSTERS:readonly Cluster[]=[
  [-5.45,-5.91,.72,2.35],[4.68,-6.13,.58,3.81],
  [-5.59,6.07,.70,1.33],[4.88,6.56,.42,2.63],
  [-2.13,6.29,.38,.94],[-4.62,4.96,.31,3.28], // cascade, two banks
];
export const GATE_CLUSTERS:readonly Cluster[]=[
  [-.99,7.67,.55,0],[2.02,7.55,.48,0],
];

function plantCluster(batch:GardenSink,[cx,cz,r,angle]:Cluster,base:number,key:number){
  const c=COLOURS;
  const P=(u:number,h:number,v:number):Point=>[
    cx+r*(u*Math.cos(angle)-v*Math.sin(angle)),base+h*r,cz+r*(v*Math.cos(angle)+u*Math.sin(angle))
  ];
  // A low oval limestone border and a recessed soil bed. Individual leaves
  // and tiny flowers replace the old tall polygonal foliage mounds.
  const n=14,ring=(i:number,s:number,h:number)=>P(Math.cos(i*2*Math.PI/n)*s,h,Math.sin(i*2*Math.PI/n)*s*.58);
  for(let i=0;i<n;i++){
    const j=i+1;
    batch.quad(ring(i,1,0),ring(i,1,.085),ring(j,1,.085),ring(j,1,0),0xdccdbc);
    batch.quad(ring(i,1,.085),ring(i,.89,.085),ring(j,.89,.085),ring(j,1,.085),0xf0e4d5);
    batch.quad(ring(i,.89,.085),ring(i,.89,.045),ring(j,.89,.045),ring(j,.89,.085),0xd3c3af);
    batch.tri(P(0,.045,0),ring(j,.89,.045),ring(i,.89,.045),0x89745d);
  }
  const petals=[c.rose,c.ivory,0xc5d9ee,c.pink];
  for(let i=0;i<9;i++){
    const a=i*2.399+key,rad=i===0?0:.24+.43*Math.sqrt(i/8);
    const u=Math.cos(a)*rad,v=Math.sin(a)*rad*.52,h=.14+.035*Math.sin(i*1.7+key);
    for(let j=0;j<4;j++){
      const t=a+j*Math.PI/2,du=Math.cos(t)*.17,dv=Math.sin(t)*.105;
      const root=P(u,.065,v),tip=P(u+du,h*.84,v+dv);
      const mid=P(u+du*.42,h*.72,v+dv*.42);
      const l=P(u+du*.42-dv*.35,h*.65,v+dv*.42+du*.35);
      const k=P(u+du*.42+dv*.35,h*.65,v+dv*.42-du*.35);
      batch.tri(root,l,mid,c.leaf);batch.tri(root,mid,k,c.sage);
      batch.tri(mid,l,tip,c.sprig);batch.tri(mid,tip,k,c.sage);
    }
    const center=P(u,h+.025,v);
    for(let j=0;j<5;j++){
      const t=a+j*2*Math.PI/5;
      const l=P(u+.077*Math.cos(t-.50),h+.018,v+.068*Math.sin(t-.50));
      const tip=P(u+.105*Math.cos(t),h+.025,v+.092*Math.sin(t));
      const k=P(u+.077*Math.cos(t+.50),h+.018,v+.068*Math.sin(t+.50));
      batch.tri(center,tip,l,petals[(key+i)%4]!);
      batch.tri(center,k,tip,petals[(key+i)%4]!);
    }
    const tip=P(u,h+.033,v);
    for(let j=0;j<5;j++){
      const t=j*2*Math.PI/5,b=(j+1)*2*Math.PI/5;
      batch.tri(tip,P(u+.023*Math.cos(b),h+.029,v+.023*Math.sin(b)),P(u+.023*Math.cos(t),h+.029,v+.023*Math.sin(t)),0xffe5a4);
    }
  }
}
export function addLowFlowerBed(earth:PaintBatch,x:number,z:number,r:number,angle:number,base:number,key:number){
  plantCluster(earth,[x,z,r,angle],base,key);
}

/** Keep the gate pair in the existing coastal batch; no new render pass. */
export function addFenceBorders(earth:PaintBatch){
  GATE_CLUSTERS.forEach((b,i)=>plantCluster(earth,b,.016,i));
}

/** Preserve courtyard visibility rules and opaque furniture batching. */
export function gardenClusters(materials:T.Material[]){
  const group=new T.Group();group.name="courtyard_planting_islands";
  const bins=new Map<number,number[]>();
  const tri:GardenSink["tri"]=(a,b,d,k)=>{
    const key=typeof k==="number"?k:k.getHex();
    let p=bins.get(key);if(!p){p=[];bins.set(key,p);}
    p.push(...a,...b,...d);
  };
  const sink:GardenSink={tri,quad(a,b,c,d,k){tri(a,b,c,k);tri(a,c,d,k);}};
  COURTYARD_CLUSTERS.forEach((b,i)=>plantCluster(sink,b,.025,i+3));
  for(const [colour,p] of bins){
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(p,3));
    geo.setAttribute("uv",new T.BufferAttribute(new Float32Array(2*p.length/3),2));
    geo.computeVertexNormals();
    const mat=new T.MeshStandardMaterial({color:colour,roughness:.91});
    materials.push(mat);
    const part=new T.Mesh(geo,mat);part.castShadow=false;part.receiveShadow=true;
    group.add(part);
  }
  return group;
}
