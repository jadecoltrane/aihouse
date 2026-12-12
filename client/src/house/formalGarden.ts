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
  [-.77,4.07,.30,2.64],[1.92,4.27,.37,.85], // porch steps
];
export const GATE_CLUSTERS:readonly Cluster[]=[
  [-.99,7.67,.55,2.77],[2.02,7.55,.48,.30],
];

function plantCluster(batch:GardenSink,[cx,cz,r,angle]:Cluster,base:number,key:number){
  const c=COLOURS;
  const P=(u:number,h:number,v:number):Point=>[
    cx+r*(u*Math.cos(angle)-v*Math.sin(angle)), base+h*r, cz+r*(v*Math.cos(angle)+u*Math.sin(angle)),
  ];
  // Tall clipped foliage, a lower flowering shoulder and an off-centre toe.
  // Different overlap and changing species ratios keep the outline loose.
  function mound(u:number,v:number,w:number,d:number,h:number,id:number){
    const turn=angle+id*1.7,shade=id%2?c.leaf:c.moss,tip=id===2?c.sprig:c.sage;
    const side=(k:number,level:number)=>{
      const a=k*Math.PI/4+turn,q=level===1?1:level===2?.72:.81;
      return P(u+w*q*Math.cos(a),h*[0,.35,.80][level]!,v+d*q*Math.sin(a));
    };
    const peak=P(u,h,v);
    for(let j=0;j<8;j++){
      const a=side(j,2),b=side(j+1,2);
      batch.quad(side(j,0),side(j,1),side(j+1,1),side(j+1,0),shade);
      batch.quad(side(j,1),a,b,side(j+1,1),tip,tip,tip,shade);
      batch.tri(peak,b,a,j%2?tip:c.sage);
    }
    if(id===0)return;
    // Lobed hydrangea heads in cream and pale cherry pink.
    const pink=(key+id)%2===0, tint=pink?c.rose:c.ivory,heart=pink?c.pink:c.petal;
    for(let j=0;j<5;j++){
      const a=turn+j*Math.PI/2,s=j===4?0:.41;
      const x=u+w*s*Math.cos(a),z=v+d*s*Math.sin(a),y=h*(s?.96:1.14),size=w*.34;
      const disk=P(x,y+size*.79,z),bottom=P(x,y-size*.74,z);
      const edge=(n:number)=>P(x+size*Math.cos(a+n*2*Math.PI/5),y+size*.13,z+size*Math.sin(a+n*1.257));
      for(let n=0;n<5;n++){
        const l=edge(n),b=edge((n+1)%5);
        batch.tri(disk,b,l,n%2?tint:heart,tint,tint);
        batch.tri(bottom,l,b,tint);
      }
    }
  }
  mound(-.18,-.17,.57,.49,.60+.08*Math.cos(key),0);
  mound(.44,.06,.50,.38,.40+.07*Math.sin(key),1);
  mound(-.21,.42,.37,.30,.29,2);
  if(key%3!==1)mound(.34,-.49,.26,.28,.33,3);

  for(const [u,v] of [[-.66,.16],[.26,.44],[.76,-.26]] as const){
    for(let j=0;j<7;j++){
      const a=j*2.4+key,root=P(u,0,v);
      const end=P(u+.23*Math.cos(a),.29+.15*Math.sin(j*1.81),v+.23*Math.sin(a));
      const mid=P(u-.061*Math.sin(a),.16,v+.061*Math.cos(a));
      batch.tri(root,mid,end,c.sage,c.sprig,c.sprig);
      batch.tri(root,end,mid,c.sprig);
    }
  }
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
