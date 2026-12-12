import * as T from "three";
import type { PaintBatch } from "./malibu";

type Point=[number,number,number];
const cos=Math.cos,sin=Math.sin,PI=Math.PI;
const milk=0xfff6df, brass=0xb7855b;
const pathCenters=[
  [-7.94,-11.48],[-6.15,-11.08],[-4.50,-11.66],[-3.14,-12.37],[-1.65,-12.66],
  [-.15,-12.13],[1.52,-11.47],[3.11,-11.29],[4.17,-11.14],[5.92,-10.97],
  [7.03,-10.04],[7.15,-8.95],[8.56,-8.32],[10.18,-7.38],[11.12,-5.16],
  [11.19,-3.68],[11.07,-1.79],[10.86,-.31],[10.83,.46],
] as const;
export function addVillageHomes(earth:PaintBatch,night:PaintBatch,ground:(x:number,z:number)=>number):void {
  // Existing path groups terminate at the east pool edge. This slim sand
  // extension curves around (not through) the rear palms and garden boundary.
  function ribbon(centers:ReadonlyArray<readonly [number,number]>,width:number){
    const pt=(i:number,sign:number):Point=>{
      const [x,z]=centers[i]!,a=centers[Math.max(0,i-1)]!,b=centers[Math.min(centers.length-1,i+1)]!;
      const dx=b[0]-a[0],dz=b[1]-a[1],r=width/Math.hypot(dx,dz),w=sign*r*(.91+.12*cos(i*2.4));
      const u=x+dz*w,v=z-dx*w;
      return [u,ground(u,v)+.023,v];
    };
    const tints=[0xe5d0a8,0xead6b1,0xe5cfa6,0xecdbb8];
    for(let i=0;i<centers.length-1;i++){
      earth.quad(pt(i,1),pt(i,-1),pt(i+1,-1),pt(i+1,1),tints[i%4]!);
    }
  }
  ribbon(pathCenters,.245);
  ribbon([[4.17,-11.14],[4.36,-11.49],[4.48,-11.78]],.24);

  // Open summerhouses instead of solid rear cottages. The peaked canvas
  // alternates ivory and rose panels; a curved valance softens each bay.
  function pavilion(x:number,z:number,r:number,turn:number,rose:number){
    const y=ground(x,z),c=cos(turn),s=sin(turn);
    const P=(u:number,v:number,q:number):Point=>[x+(u*c+q*s)*r,y+v*r,z+(q*c-u*s)*r];
    const ring=(i:number,d:number,h:number):Point=>P(d*cos(i*PI/8),h,d*sin(i*PI/8));
    const plank=(u:number,v:number,q:number,w:number,h:number,d:number,k:number)=>
      earth.box(...P(u,v,q),w*r,h*r,d*r,k,turn);
    const warm=0xffd6a1;
    for(let i=0;i<16;i++){
      const k=i%2?rose:milk;
      earth.tri(P(0,.103,0),ring(i+1,.97,.103),ring(i,.97,.103),0xf1d4ad);
      earth.quad(ring(i,.97,.103),ring(i+1,.97,.103),ring(i+1,.97,-.090),ring(i,.97,-.090),0xdfaf85);
      earth.tri(P(0,2.02,0),ring(i+1,.48,1.71),ring(i,.48,1.71),k);
      earth.quad(ring(i,.48,1.71),ring(i+1,.48,1.71),ring(i+1,1.12,1.535),ring(i,1.12,1.535),k);
      earth.tri(P(0,1.96,0),ring(i,1.12,1.525),ring(i+1,1.12,1.525),0xffddb3);
      night.tri(P(0,1.947,0),ring(i,1.10,1.509),ring(i+1,1.10,1.509),0xffce87,0xbc795d,0xbc795d);
      // Fold each individual scallop away from the matching canvas panel.
      for(let j=0;j<3;j++){
        const a=i+j/3,b=i+(j+1)/3;
        const lip=(u:number)=>ring(u,1.112,1.48-.079*sin(PI*(u-i)));
        earth.quad(ring(a,1.12,1.535),ring(b,1.12,1.535),lip(b),lip(a),k);
      }
      night.geo(new T.OctahedronGeometry(.034*r).translate(...ring(i+.50,1.125,1.405)),warm);
      night.tri(P(0,.108,0),ring(i+1,.94,.108),ring(i,.94,.108),0xb97a50,0x5f433c,0x5f433c);
    }
    for(let i=1;i<16;i+=2){
      earth.tube(ring(i,.90,.092),ring(i,.90,1.615),.038*r,.030*r,milk,5,true);
      earth.tube(ring(i,.90,.103),ring(i,.90,.245),.059*r,.047*r,milk,5,true);
      // Open spandrels leave room to see through to sunset on the water.
      for(const side of [-1,1]){
        earth.tube(ring(i,.90,1.236),ring(i+side*.77,.88,1.555),.017*r,.030*r,milk,4,true);
      }
    }
    earth.tube(P(0,1.97,0),P(0,2.087,0),.037*r,.019*r,brass,5,true);
    earth.ball(...P(0,2.094,0),.056*r,.073*r,.056*r,brass);
    earth.tube(P(0,1.94,0),P(0,1.34,0),.012*r,.012*r,brass,4,true);
    earth.ball(...P(0,1.28,0),.115*r,.14*r,.115*r,milk);
    night.ball(...P(0,1.28,0),.12*r,.147*r,.12*r,0xffdda1);
    // Blush settee below the lantern and a clear entry on the +Z side.
    plank(0,.214,-.415,1.006,.222,.377,0xdeaa89);
    plank(0,.359,-.415,1.028,.083,.408,0xffbad0);
    plank(0,.496,-.588,1.033,.262,.083,milk);
    for(const side of [-1,1])plank(.348*side,.485,-.49,.192,.17,.13,side<0?rose:0x94ded2);
  }
  pavilion(-6.15,-12.40,1.02,.16,0xff82b2);
  pavilion(4.35,-12.58,1.09,-.17,0xff9baf);

  // Continuous bougainvillea drifts along the old garden footprints.
  // Small faceted bracts sit above the foliage, not bare ground disks.
  for(const [x,z,w,n] of [[-7.85,-12.54,1.22,4],[-4.19,-13.81,1.80,5],
      [-1.82,-14.04,2.11,6],[2.68,-12.38,1.03,3],[6.31,-13.25,1.73,5]] as const){
    for(let j=0;j<n;j++){
      const a=j*2.39+z,u=x+((j+.5)/n-.5)*w,v=z+sin(a)*.23,d=.225+.118*(.5+.5*cos(a));
      const Y=ground(u,v);
      earth.geo(new T.OctahedronGeometry(1).scale(d*1.53,d*.83,d*1.23)
        .rotateY(a).translate(u,Y+.32*d,v),j%2?0x529960:0x3a965d);
      for(let k=0;k<3;k++){
        const t=a+k*2.09;
        earth.geo(new T.OctahedronGeometry(1).scale(d*.72,d*.47,d*.61).rotateY(t)
          .translate(u+cos(t)*.52*d,Y+d*(k===2?1.03:.81),v+sin(t)*.52*d),
          [0xff4f91,0xffadd1,0xfc78b1][(j+k)%3]!);
      }
    }
  }

  // A mint cruiser leans beside, never on, the central path. Flat tire
  // bands and open tube frames stay small yet readable at handset scale.
  {
    const x=-.47,z=-13.03, y=ground(x,z),a=.22;
    const P=(u:number,v:number,q=0):Point=>[x+u*cos(a)+q*sin(a),y+v,z-u*sin(a)+q*cos(a)];
    for(const cc of [-.258,.258]){
      const outline=(t:number,r:number,q:number):Point=>P(cc+cos(t)*r,.159+sin(t)*r,q);
      for(let j=0;j<12;j++){
        const t=j*PI/6,b=(j+1)*PI/6;
        const A=outline(t,.151,.013),B=outline(b,.151,.013),C=outline(b,.123,.013),D=outline(t,.123,.013);
        earth.quad(A,B,C,D,0x706b68);earth.quad(B,A,D,C,0x706b68);
      }
      for(const s of [-1,1])earth.tube(P(cc-.102,.159-s*.099),P(cc+.102,.159+s*.099),.0028,.0028,0xe8dcbc,3);
    }
    const paint=0x88ad98, C=P(-.035,.172), S=P(-.155,.351), H=P(.178,.369), M=P(.258,.156), N=P(-.258,.156);
    const links=[[C,S],[C,H],[S,H],[H,M],[N,S],[N,C],[H,P(.142,.425)]] as const;
    for(const [a,b] of links)earth.tube(a,b,.012,.010,paint,4);
    earth.box(...P(-.151,.366),.101,.023,.062,0x9e7869,a);
    earth.tube(P(.100,.423,-.068),P(.145,.423,.070),.009,.009,brass,4);
    earth.box(...P(.20,.371),.095,.077,.100,0xc1a184,a);
  }
}
