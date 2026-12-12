import * as T from "three";
import type { PaintBatch } from "./malibu";

type P=[number,number,number];
const {sin,cos,PI}=Math;
const milk=0xfffef9;

// Unit lateral offset on the normal, so the walkway stays the same width
// through the long seaward turn. Both ends sink into their own shore.
export function bridgePoint(t:number,offset=0,lift=0):P{
  const dz=55.95,dx=7.65*PI*cos(PI*t)-44*t;
  const k=offset/Math.hypot(dx,dz);
  return [2.14+7.65*sin(PI*t)-22*t*t+k*dz,
    .032+2.56*sin(PI*t)**2+.13*t+lift,-22.55-dz*t+k*dx];
}

export function addSeaBridge(land:PaintBatch,night:PaintBatch){
  const segments=40;
  const pt=(i:number,x=0,y=0)=>bridgePoint(i/segments,x,y);
  const outer=.55,edge=.505;
  for(let i=0;i<segments;i++){
    const n=i+1;
    land.quad(pt(i,-outer),pt(i,outer),pt(n,outer),pt(n,-outer),milk);
    land.quad(pt(i,outer,-.167),pt(i,-outer,-.167),pt(n,-outer,-.167),pt(n,outer,-.167),0xe9f0f8);
    for(const side of [-1,1]){
      const a=side===1?i:n,b=side===1?n:i;
      land.quad(pt(a,side*outer),pt(a,side*outer,-.167),pt(b,side*outer,-.167),pt(b,side*outer),milk);
      if(i>=segments-2)continue; // let the last boards meet the distant shore
      const rail=(j:number)=>pt(j,side*edge,.43);
      land.tube(rail(i),rail(n),.032,.032,milk,3,true);
      land.tube(pt(i,side*edge),rail(i),.025,.022,milk,3,true);
      if(i%3===1){
        const lamp=pt(i,side*edge,.49);
        land.tube(rail(i),lamp,.049,.055,milk,4,true);
        night.geo(new T.OctahedronGeometry(.104).translate(...lamp),0xffe6ad);
      }
    }
    // Paired upward flares on slender tapered piers, never a wall across
    // the water. Leave space below the central span for the little sloop.
    if(i%4===2){
      const [x,y,z]=pt(i);
      if(y<=.22)land.tube([x,-.31,z],[x,y-.145,z],.125,.16,milk,5,true);
      else{
        land.tube([x,-.31,z],[x,y-.32,z],.136,.094,milk,5,true);
        land.tube([x,y-.32,z],[x,y-.145,z],.094,.37,milk,5,true);
      }
    }
  }

  for(const side of [-1,1]){
    land.tube(pt(segments-2,side*edge),pt(segments-2,side*edge,.43),.025,.022,milk,3,true);
  }

  // One small double-sided white sail and jib in the new bay. The two
  // original cove boats, marina and far-west sails stay in place.
  const p=(u:number,y:number,v=0):P=>[-5.45+u*.966-v*.259,y,-39+u*.259+v*.966];
  land.tube(p(-.095,.03),p(-.095,2.13),.019,.011,milk,4,true);
  for(const side of [-1,1]){
    const sail=[p(-.095,side>0?2.07:1.74),p(-.095,.235),p(side*.86,.28,.07)] as const;
    land.tri(...sail,milk);
    land.tri(sail[0],sail[2],sail[1],milk);
    const q=(x:number,y:number,w:number)=>p(side*x,y,side*w);
    land.quad(q(-.97,.098,.25),q(-.78,-.207,.14),q(.78,-.207,.14),q(.97,.098,.25),milk);
    land.quad(q(.97,.098,.25),q(.78,-.207,.14),q(.78,-.207,-.14),q(.97,.098,-.25),milk);
  }
  land.quad(p(-.97,.098,.25),p(.97,.098,.25),p(.97,.098,-.25),p(-.97,.098,-.25),milk);
}

// Soft blue-grey silhouette at the landing. Only a low narrow strip of
// coast, with submerged edges all round, in the existing ridge haze batch.
export function addLanding(earth:PaintBatch){
  const profile=(x:number,d:number):P=>{
    const end=Math.max(0,1-((x+18)/48)**2);
    const z=-86.7+13*end*d+2.6*sin(x*.22);
    const h=1.05+1.23*Math.exp(-(((x+32)/8)**2))
      +.95*Math.exp(-(((x+16)/7)**2))+1.27*Math.exp(-(((x-1)/10)**2));
    return [x,-.25+h*end*(1-d*d)**2,z];
  };
  const tint=([,y]:P)=>new T.Color(0x99c0d8).lerp(new T.Color(0xb7dbeb),Math.max(0,y*.46));
  for(let i=0;i<27;i++)for(let j=0;j<5;j++){
    const x=-66+96*i/27,u=x+96/27,v=1-j*.4,w=1-(j+1)*.4;
    const a=profile(x,v),b=profile(u,v),c=profile(u,w),d=profile(x,w);
    if(i===0)earth.tri(a,b,c,tint(a),tint(b),tint(c));
    else if(i===26)earth.tri(a,c,d,tint(a),tint(c),tint(d));
    else earth.quad(a,b,c,d,tint(a),tint(b),tint(c),tint(d));
  }
}
