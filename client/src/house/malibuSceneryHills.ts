import type { PaintBatch } from "./malibu";

type P=[number,number,number];
const TAU=Math.PI*2;
const CREAM=0xfff0dd, ROSE=0xef7b9e, CORAL=0xef6495, DARK=0x58847e, STONE=0xe4c3a7;
export const MALIBU_LIGHTHOUSE={x:27.45,z:-40.05,height:3.68} as const;
const BELTS=[
  // West/island faces: gaps between the groves leave the hill contours legible.
  [-36.4,-20.8,4.0,2.0,5,.10],[-42.2,-11.2,3.7,2.5,4,.57],
  [-37.5,-33.8,4.2,2.1,4,1.12],[-15.1,-44.7,4.2,2.5,5,1.60],
  // Cove headland: deliberately leave the lighthouse shoulder open.
  [17.6,-43.4,3.8,2.5,6,.42],[24.3,-47.6,3.3,2.9,5,2.3],
  // The mainland ridges are not a second identical ring of trees.
  [51.3,-13.3,3.8,2.3,4,.47],[54.7,16.0,4.8,2.8,4,2.16],
] as const;
const greens=[0x5fae79,0x65b67f,0x73bf88,0x54a97b,0x84bf7a] as const;

export function addMalibuSceneryHills(earth:PaintBatch,night:PaintBatch,height:(x:number,z:number)=>number):void {
  const tree=(x:number,z:number,y:number,h:number,i:number,phase:number)=>{
    const dx=Math.sin(phase)*h*.09,dz=Math.cos(phase)*h*.065,w=h*(.34+.058*(i%3));
    const turn=phase*.65+i*1.12;
    const A:P=[x+dx,y+h,z+dz];
    const ring=(j:number,l:number,r:number,shift:number):P=>{
      const a=turn+j*TAU/4+shift,f=w*r*(1+.12*Math.cos(j*1.7+i));
      return [x+dx*l+Math.cos(a)*f,y+h*l,z+dz*l+Math.sin(a)*f];
    };
    const base=(j:number,l:number,r:number):P=>{
      const a=turn+j*TAU/3;
      return [x+dx*l+Math.cos(a)*r,y+h*l,z+dz*l+Math.sin(a)*r];
    };
    for(let j=0;j<3;j++){
      // Trunks start just inside the triangulated slope, not at datum y=0.
      earth.quad(base(j,-.073,h*.050),base(j,.43,h*.026),
        base(j+1,.43,h*.026),base(j+1,-.073,h*.050),0x957f5e);
    }
    for(let j=0;j<4;j++){
      const a=ring(j,.285,.52,-.08),b=ring(j,.54,.99,.11),
        c=ring(j+1,.54,.99,.11),d=ring(j+1,.285,.52,-.08);
      const k=greens[(i+j%2)%greens.length]!, shade=greens[(i+3+j%2)%greens.length]!;
      earth.quad(a,b,c,d,shade,k,k,shade);
      earth.tri(b,A,c,k,greens[(i+2)%greens.length]!,k);
      earth.tri(d,[x+dx*.30,y+h*.27,z+dz*.30],a,shade);
    }
  };
  for(const [cx,cz,rx,rz,n,turn] of BELTS){
    for(let i=0;i<n;i++){
      // Irregular radial offsets keep alternating dense clusters and gaps.
      const a=turn+i*2.39996,f=i===0?.12:.42+.48*((i*7%11)/10);
      const x=cx+Math.cos(a)*rx*f+(i%2)*.21,z=cz+Math.sin(a)*rz*f;
      const y=height(x,z);
      if(!Number.isFinite(y)||y<.20)continue;
      const h=1.08+.17*(i%3)+.28*(Math.sin(turn+i*.97)+1)+.17*(n===6?1:0);
      tree(x,z,y,h,i+Math.floor(turn*3),a);
    }
  }

  // Low clustered undergrowth on the visible shoulders joins the silhouettes
  // into groves. These four-face wedges are almost free at this distance.
  for(const [cx,cz,a] of [[-37,-18, .6],[-40,-9,2.9],[-16,-42,1.0],[21,-42,2.2],[54,17,2.8]] as const){
    for(let i=0;i<6;i++){
      const q=a+i*2.39996,r=.50+i*.31,x=cx+Math.cos(q)*r,z=cz+Math.sin(q)*r;
      const y=height(x,z);if(!Number.isFinite(y)||y<.32)continue;
      const w=.30+i%3*.055,c=greens[(i+2)%greens.length]!,top:P=[x+.11,y+.55+(i%3)*.13,z-.15];
      const ring=(j:number):P=>[x+w*Math.cos(q+j*TAU/4),y-.14,z+w*Math.sin(q+j*TAU/4)];
      for(let j=0;j<4;j++)earth.tri(ring(j),top,ring(j+1),c);
    }
  }

  const {x,z,height:top}=MALIBU_LIGHTHOUSE;
  const segments=8,turn=Math.PI/8;
  const p=(r:number,y:number,i:number):P=>{
    const a=turn+i*TAU/segments;
    return [x+r*Math.cos(a),y,z+r*Math.sin(a)];
  };
  const centerY=height(x,z);
  if(!Number.isFinite(centerY)||centerY<.17)return;
  const footprint=Array.from({length:segments},(_,i)=>p(.70,0,i));
  const samples=footprint.map(([u,,v])=>height(u,v));
  if(samples.some(h=>!Number.isFinite(h)||h<.045))return;
  // A horizontal octagonal plinth with a sloped, embedded lower edge.
  const y=Math.max(centerY,...samples)+.07;
  for(let i=0;i<segments;i++){
    const a=footprint[i]!,d=footprint[(i+1)%segments]!;
    a[1]=samples[i]!-.095;
    d[1]=samples[(i+1)%segments]!-.095;
    const u=p(.70,y,i),v=p(.70,y,i+1);
    earth.quad(a,u,v,d,STONE);
    earth.tri(u,[x,y,z],v,0xf7dab7);
  }
  const bands=(a:number,b:number,r:number,s:number,color:number,batch=earth)=>{
    for(let i=0;i<segments;i++){
      batch.quad(p(r,y+a,i),p(s,y+b,i),p(s,y+b,i+1),p(r,y+a,i+1),color);
    }
  };
  // Pink and milk-white bands share edge rings, so cream does not z-fight pink.
  const rings=[
    [.0,.530],[.21,.530],[.63,.491],[1.05,.453],[1.47,.414],
    [1.89,.373],[2.32,.337],[2.62,.317],
  ] as const;
  for(let i=0;i<rings.length-1;i++){
    const [a,r]=rings[i]!,[b,s]=rings[i+1]!;
    bands(a,b,r,s,i===0?STONE:i%2?CREAM:ROSE);
  }
  bands(2.62,2.74,.318,.455,ROSE);
  bands(2.74,2.84,.455,.455,CREAM);
  bands(2.84,2.98,.455,.355,ROSE);
  // Opaque glass sits in its real gallery, with unobtrusive emissive upper band.
  bands(2.98,3.34,.296,.296,DARK);
  bands(3.035,3.285,.298,.298,0xffc38c,night);
  const mullions=new Set([0,2,4,6]);
  for(const i of mullions){
    const [u,,v]=p(.307,0,i);
    earth.box(u,y+3.16,v,.062,.367,.064,CREAM);
  }
  bands(3.34,3.42,.337,.388,CREAM);
  for(let i=0;i<segments;i++)earth.tri(p(.388,y+3.42,i),[x,y+top,z],p(.388,y+3.42,i+1),CORAL);
  // The southwest wall is visible from the default front overview.
  const inFace=(i:number,h:number,r:number,w:number,t:number,k:number)=>{
    const a=turn+(i+.5)*TAU/segments;
    const X=x+Math.cos(a)*r,Z=z+Math.sin(a)*r;
    const vx=-Math.sin(a)*w*.5,vz=Math.cos(a)*w*.5;
    earth.quad([X-vx,y+h-t*.5,Z-vz],[X-vx,y+h+t*.5,Z-vz],
      [X+vx,y+h+t*.5,Z+vz],[X+vx,y+h-t*.5,Z+vz],k);
  };
  inFace(2,.349,.491,.189,.310,DARK);
  inFace(2,1.217,.409,.084,.127,0xa26e73);
  inFace(2,2.071,.338,.084,.129,0x9a7379);
}
