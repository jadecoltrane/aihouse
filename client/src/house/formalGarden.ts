import * as T from "three";
import type { PaintBatch } from "./malibu";

type Point=[number,number,number];
type GardenSink=Pick<PaintBatch,"tri"|"quad">;
type Border=readonly [x:number,z:number,length:number,width:number,alongZ:boolean];
export const FORMAL_COLOURS={
  limestone:0xf7e7d1, chalk:0xfff3df, shade:0xd9c6ac, leaf:0x417955, sage:0x75ac72,
  sprig:0x9ac985, moss:0x477954, rose:0xffb7c9, pink:0xf899b0, ivory:0xfff5dc,
  petal:0xfffbf3, violet:0xd0b7ed, lavender:0xb89ad8,
} as const;

// Leave the garden thresholds, the whole eastern wall and southeast façade
// unplanted. No border crosses a path, the cabriolet bay or a pool step.
export const FENCE_BORDERS:readonly Border[]=[
  [-6.88,-3.41,4.84,.61,true],[-6.88,2.07,4.48,.61,true],
  [5.82,-3.38,4.55,.62,true],[5.82,2.63,5.28,.62,true],
  [-3.37,-7.26,5.13,.57,false],[2.77,-7.26,4.33,.57,false],
  [-.76,8.70,2.20,.62,true],[1.85,8.70,2.20,.62,true],
  [-3.08,9.70,3.10,.57,false],[6.65,9.70,3.25,.57,false],
];
export const WALK_BORDERS:readonly Border[]=[
  [-3.04,6.82,3.89,.39,false],[3.19,6.80,2.45,.39,false],
  [-6.07,3.11,3.62,.43,true],[-.66,6.05,.81,.43,true],
  [1.74,6.13,.51,.43,true],[-.71,4.31,.79,.44,true],[1.825,4.53,1.25,.49,true],
];

function ribbon(batch:GardenSink,[cx,cz,len,width,alongZ]:Border,base:number,key:number){
  const c=FORMAL_COLOURS;
  const P=(u:number,h:number,v:number):Point=>alongZ?[cx-v,base+h,cz+u]:[cx+u,base+h,cz+v];
  // Slender mitred limestone edging with eased corners. One uninterrupted
  // dark leaf bed below the drifts keeps exposed lawn out of the planting.
  const boundary=(i:number,inset:number,height:number)=>{
    const a=len/2-inset,b=width/2-inset,r=Math.min(.089,b*.63);
    const [u,v]=[[-a+r,-b],[-a,-b+r],[-a,b-r],[-a+r,b],[a-r,b],[a,b-r],[a,-b+r],[a-r,-b]][i%8]!;
    return P(u!,height,v!);
  };
  for(let i=0;i<8;i++){
    const j=i+1;
    const A=boundary(i,0,.065),B=boundary(j,0,.065);
    const a=boundary(i,.038,.065),b=boundary(j,.038,.065);
    batch.quad(boundary(i,0,0),boundary(j,0,0),B,A,c.shade,c.shade,c.limestone,c.limestone);
    batch.quad(A,B,b,a,i%3===0?c.chalk:c.limestone);
    batch.tri(P(0,.055,0),a,b,c.moss);
  }

  // Staggered low hummocks, not one sphere per flower. The upper facets
  // shade from cool, dark undersides to pale green sun-facing leaf tips.
  const count=Math.max(1,Math.round(len/(width*.79))),step=(len-.089)/count;
  for(let i=0;i<count;i++){
    const seed=i+key*5,u=(i-(count-1)/2)*step,v=.037*Math.sin(seed*3.7);
    const w=step*.61,d=width*(.332+.054*Math.cos(seed*.77)),h=width*(.33+.08*Math.sin(seed*1.8));
    const root=.042, top=h+root, turn=seed*.71, shade=seed%3?c.leaf:c.moss, tip=seed%2?c.sage:c.sprig;
    const side=(k:number,level:number)=>{
      const a=k*Math.PI/3+turn,q=level?.84:1;
      return P(u+w*q*Math.cos(a),root+level*h*.74,v+d*q*Math.sin(a));
    };
    const peak=P(u,top,v);
    for(let j=0;j<6;j++){
      const a=side(j,1),b=side(j+1,1);
      batch.quad(side(j,0),a,b,side(j+1,0),shade,tip,tip,shade);
      batch.tri(peak,b,a,tip,j%2?tip:c.sage,tip);
    }
    // Small offset lobes and cupped rose petals share the same opaque draw.
    const flower=(x:number,y:number,z:number,size:number,tint:number,heart:number,n:number)=>{
      const ring=(j:number)=>{
        const r=n===8&&j%2===0?.68*size:size;
        return P(x+Math.cos(turn+j*2*Math.PI/n)*r,y+(j%2?.37:.17)*size,z+Math.sin(turn+j*2*Math.PI/n)*r);
      };
      const disk=P(x,y+.59*size,z),bottom=P(x,y-.70*size,z);
      for(let j=0;j<n;j++){
        const a=ring(j),b=ring(j+1);
        batch.tri(disk,b,a,j%2?tint:heart,tint,tint);
        batch.tri(bottom,a,b,shade,tint,tint);
      }
    };
    const mode=seed%7;
    if(mode===0||mode===4){
      for(let j=0;j<4;j++){
        const a=turn+j*2.094,r=j===3?0:width*.119;
        flower(u+r*Math.cos(a),top+width*(j===3?.103:.042),v+r*Math.sin(a),width*.133,c.ivory,c.petal,5);
      }
    }else if(mode===1||mode===3||mode===6){
      for(const j of [-1,1])flower(u+j*w*.32,top+width*(j===1?.045:.001),v+j*d*.23,width*.157,c.rose,c.pink,8);
    }else{
      for(let j=0;j<6;j++){
        const a=j*2.4+turn,r=d*.93,base=P(u,.065,v);
        const x=u+.66*r*Math.cos(a),z=v+.66*r*Math.sin(a),y=top+width*(.086+(j%3)*.076);
        const end=P(x,y,z),offset=P(u+w*.16*Math.sin(a),top*.81,v-d*.13*Math.cos(a));
        batch.tri(base,offset,end,c.leaf,c.sage,c.sprig);batch.tri(base,end,offset,c.leaf,c.sprig,c.sage);
        if(mode===2&&j%2===0)flower(x,y,z,.062*width,c.violet,c.lavender,4);
      }
    }
  }
}

/** Outside the fence: bake into the same three coastal batches as before. */
export function addFenceBorders(earth:PaintBatch){
  FENCE_BORDERS.forEach((b,i)=>ribbon(earth,b,.016,i));
}

/** Inside, group by opaque vertex colour using the existing furniture pipeline.
 * Keep the plantings in furn_courtyard for the original visibility rules. */
export function gardenRibbons(materials:T.Material[]){
  const group=new T.Group();group.name="formal_courtyard_borders";
  const bins=new Map<number,number[]>();
  const tri:GardenSink["tri"]=(a,b,d,k)=>{
    const key=typeof k==="number"?k:k.getHex();
    let p=bins.get(key);if(!p){p=[];bins.set(key,p);}
    p.push(...a,...b,...d);
  };
  const sink:GardenSink={tri,quad(a,b,c,d,k){tri(a,b,c,k);tri(a,c,d,k);}};
  WALK_BORDERS.forEach((b,i)=>ribbon(sink,b,.025,i+3));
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
