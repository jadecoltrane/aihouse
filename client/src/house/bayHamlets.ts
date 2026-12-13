import type { PaintBatch } from "./malibu";
type P=[number,number,number];

// Tiny hamlets step across three distant slopes, not around the villa's island.
// Irregular elevations, gaps and window occupancy keep the night view starlike.
export const BAY_HAMLET_HOMES=[
  [60.4,-40.1,1.04,.55],[64.4,-38.9,1.43,.73],[61.3,-43.9,.95,.61],
  [67.4,-45.6,1.21,.52],[62.7,-47.6,.92,.55],
  [31.0,-47.2,1.39,.67],[34.6,-48.7,1.13,.56],[37.2,-49.6,.91,.49],
  [29.6,-51.0,.95,.64],[33.3,-53.7,1.15,.63],[38.5,-53.1,1.44,.72],
  [53.7,-22.9,1.08,.56],[48.5,-21.6,1.34,.63],[51.4,-16.6,1.04,.60],
  [53.4,-10.2,1.42,.71],[55.7,-4.0,.94,.61],
] as const;

export function addBayHamlets(land:PaintBatch,night:PaintBatch,height:(x:number,z:number)=>number){
  for(const [i,[x,z,w,h]] of BAY_HAMLET_HOMES.entries()){
    const yaw=Math.atan2(-x,-z)+(i%4-1.5)*.13,c=Math.cos(yaw),s=Math.sin(yaw);
    const d=.55+(i%4)*.068;
    const grade=(u:number,v:number)=>height(x+c*u+s*v,z-s*u+c*v);
    const corners=[grade(0,0),...[-1,1].flatMap(j=>[-1,1].map(k=>grade(j*w/2,k*d/2)))];
    const bottom=Math.min(...corners),y=Math.max(...corners);
    if(!Number.isFinite(bottom)||bottom<.11||y-bottom>.64)continue;
    const p=(u:number,l:number,v:number):P=>[x+c*u+s*v,y+l,z-s*u+c*v];
    const roof=[0xa0838d,0x7f9ba9,0xbe908a,0x94a1ad][i%4]!;
    const wall=[0xf4dec5,0xd7e1dc,0xe7d2ca,0xd6dbea][(i*3)%4]!;
    const lower=y-bottom+.035;
    land.box(...p(0,(h-lower)/2,0),w,h+lower,d,wall,yaw);
    const e=w/2+.058,front=d/2+.062,top=h+.19+.052*(i%4);
    land.tri(p(-e,h,front),p(e,h,front),p(0,top,front),wall);
    land.tri(p(e,h,-front),p(-e,h,-front),p(0,top,-front),wall);
    land.quad(p(-e,h,front),p(0,top,front),p(0,top,-front),p(-e,h,-front),roof);
    land.quad(p(0,top,front),p(e,h,front),p(e,h,-front),p(0,top,-front),roof);
    if(i%4===1)land.box(...p(-w*.23,top-.025,0),.12,.27,.13,wall,yaw);
    const v=d/2+.006,lights=i%4===2?1:2;
    for(let k=0;k<2;k++){
      const u=(k-.5)*w*.51,base=.22+(i%3)*.036,half=.072+(i%4)*.012;
      const glass=(batch:PaintBatch,f:number,color:number)=>batch.quad(
        p(u-half,base,f),p(u+half,base,f),p(u+half,base+.145,f),p(u-half,base+.145,f),color);
      glass(land,v,0x72839c);
      if(k<lights)glass(night,v+.009,[0xffcf92,0xffdfa6,0xf3ad79][(i+k)%3]!);
    }
  }
}
