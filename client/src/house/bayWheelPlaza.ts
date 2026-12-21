import { BAY_WHEEL } from "./bayWheel";
import * as T from "three";
import type { PaintBatch } from "./malibu";
import { ISLAND_SAND, ISLAND_SAND_WET } from "./islandSand";

type P=[number,number,number];
const {x,z}=BAY_WHEEL, yaw=Math.atan2(-x,-z),c=Math.cos(yaw),s=Math.sin(yaw), TAU=Math.PI*2;
const IVORY=0xfff8ee, CREAM=0xf5e9d7, WHITE=0xfffff7;
// The sand skirt uses the island-wide sand (islandSand.ts); only the
// paved plaza apron above it keeps its ivory/cream stone.
const SAND=ISLAND_SAND, WET=ISLAND_SAND_WET;
const SAND_MID=new T.Color(ISLAND_SAND).lerp(new T.Color(ISLAND_SAND_WET),.45);
const Y=.265,R=4.24,LAUNCH=4.08,DOCK_END=7.35,PIER_HALF=.64;
export const BAY_WHEEL_PLAZA={y:Y,radius:R,dockStart:LAUNCH,dockEnd:DOCK_END,half:PIER_HALF,
  archDistance:2.24, archHalfWidth:.82, stairEnd:.385,yaw} as const;
export const bayPlazaPoint=(u:number,y:number,v:number):P=>[x+u*c+v*s,y,z-u*s+v*c];
const P0=bayPlazaPoint;
const paint=(base:number,shade:number)=>new T.Color(base).multiplyScalar(shade);
const slice=(r:number,y:number,a:number):P=>P0(Math.sin(a)*r,y,Math.cos(a)*r);

/** Replace the old western mounds. The wheel samples this actual surface for
 * each foot; all sand and pavers are part of the existing static batch. */
export function addBayWheelTerrain(land:PaintBatch,water:PaintBatch,waterY:number){
  const N=48,theta=(i:number)=>TAU*i/N;
  const iris=(a:number)=>1+.185*Math.cos(a+.35)+.042*Math.sin(a*3-.1);
  const surf=(r:number,y:number,i:number)=>slice(r,y,theta(i));
  for(let i=0;i<N;i++){
    const a=i,b=i+1;
    // Small color variations read as laid limestone, not painted pie wedges.
    for(const [j,r,v] of [[0,0,1.46],[1,1.46,2.82],[2,2.82,3.96],[3,3.96,R]] as const){
      const shade=paint(j===3?IVORY:CREAM, .97+((Math.floor(i/3)+j*2)%5)*.014);
      if(r===0)land.tri(P0(0,Y,0),surf(v,Y,a),surf(v,Y,b),shade);
      else land.quad(surf(r,Y,a),surf(v,Y,a),surf(v,Y,b),surf(r,Y,b),shade);
    }
    const sandy=(r:number,y:number,j:number)=>surf(R+(r-R)*iris(theta(j)),y,j);
    const a0=surf(R,Y,a),b0=surf(R,Y,b), a1=surf(R+.027,Y-.073,a),b1=surf(R+.027,Y-.073,b);
    land.quad(a0,a1,b1,b0,IVORY,CREAM,CREAM,IVORY);
    const a2=sandy(R+.20,Y-.127,a),b2=sandy(R+.20,Y-.127,b);
    land.quad(a1,a2,b2,b1,CREAM);
    const tiers=[[R+.20,Y-.127,SAND],[5.05,.094,SAND],[5.75,-.056,SAND_MID],[6.25,waterY-.062,WET]] as const;
    for(let j=0;j<tiers.length-1;j++){
      const [r,Y,U]=tiers[j]!,[d,V,D]=tiers[j+1]!;
      land.quad(sandy(r,Y,a),sandy(d,V,a),sandy(d,V,b),sandy(r,Y,b),U,D,D,U);
    }
    const W=(r:number,i:number,height=0)=>sandy(r,waterY+.002+height,i);
    water.quad(W(5.94,a),W(6.29,a),W(6.29,b),W(5.94,b),0x91e7d0,0x74d4d5,0x74d4d5,0x91e7d0);
    water.quad(W(6.29,a),W(7.01,a),W(7.01,b),W(6.29,b),0x74d4d5,0x419ccf,0x419ccf,0x74d4d5);
    if (i%12<9) {
      const r=6.12+.038*Math.sin(i*.71);
      water.quad(W(r,a,.0009),W(r+.036,a,.0009),W(r+.036,b,.0009),W(r,b,.0009),0xe4f4de);
    }
  }
}

/** Existing batches only, with a single shoreline gap for the yacht pier. */
export function addBayWheelPlaza(land:PaintBatch,night:PaintBatch){
  const pipe=(a:P,b:P,r:number,k=IVORY,n=5,top=r)=>land.tube(a,b,r,top,k,n,true);
  const light=(p:P,r:number,k=0xffdfab)=>night.geo(new T.OctahedronGeometry(r).translate(...p),k);
  const box=(u:number,y:number,v:number,w:number,h:number,d:number,k:number,a=0)=>land.box(...P0(u,y,v),w,h,d,k,yaw+a);
  const n=42, a=(i:number)=>TAU*i/n;
  const railR=4.045, hand=.455, beam=.225;
  for(let i=2;i<=n-2;i++){
    const t=a(i),p=slice(railR,Y,t);p[1]-=.006;
    pipe(p,slice(railR,Y+hand+.012,t),.034,IVORY,6,.026);
    if(i%6===2)light(slice(railR,Y+hand+.025,t),.026,0xdcb680);
    if(i===n-2)break;
    for(const [h,r] of [[hand,.028],[beam,.016]] as const)
      pipe(slice(railR,Y+h,t),slice(railR,Y+h,a(i+1)),r,WHITE,4);
  }
  // Two low closing piers bookend the uninterrupted dock opening.
  for(const j of [2,n-2]){
    const t=a(j),u=railR*Math.sin(t),v=railR*Math.cos(t);
    box(u,Y+.075,v,.19,.15,.19,CREAM);
    box(u,Y+.46,v,.117,.069,.117,WHITE);
  }

  // Cream boarding stairs join the existing gondola loading deck at +.545.
  // Use open riser trim and tiny pale-gold collars instead of dark stringers.
  const stairTop=Y+.545,th=.13625,span=(1.98-.385)/4;
  for(let i=0;i<4;i++){
    const hi=stairTop-i*th,va=.385+i*span,vb=va+span;
    box(0,(Y+hi)/2,(va+vb)/2,1.46,hi-Y,span,i%2?IVORY:0xfdf3e4);
    box(0,hi-.023,vb-.002,1.52,.045,.08,WHITE);
  }
  for(const sign of [-1,1]){
    const u=sign*.76,st=.47,en=2.01;
    for(const [v,h] of [[st,stairTop],[1.25,stairTop-2*th],[en,Y]] as const){
      pipe(P0(u,h-.008,v),P0(u,h+.37,v),.026,IVORY,6,.019);
      pipe(P0(u,h+.31,v),P0(u,h+.356,v),.028,0xe8cca4,6,.023);
    }
    pipe(P0(u,stairTop+.36,st),P0(u,Y+.49,en),.028,WHITE,6);
  }
  const gate=BAY_WHEEL_PLAZA.archDistance,gw=.82, spring=Y+1.23;
  const C=(i:number,v:number=gate)=>P0(gw*Math.cos(i*Math.PI/16),spring+.51*Math.sin(i*Math.PI/16),v);
  for(const sign of [-1,1]){
    const u=sign*gw;
    box(u,Y+.083,gate,.232,.173,.25,IVORY);
    pipe(P0(u,Y+.126,gate),P0(u,spring,gate),.069,WHITE,8,.06);
    pipe(P0(u,spring-.085,gate),P0(u,spring-.031,gate),.074,0xf4dfc1,8,.067);
  }
  for(let i=0;i<16;i++){
    pipe(C(i),C(i+1),.061,WHITE,6);
    if(i%4===2)light(C(i+1,gate+.051),.028,0xe2bc88);
  }
  // Delicate brass inlay on the arch, without a signboard or building roof.
  box(0,spring+.524,gate,.149,.093,.146,0xf3debd);
  light(P0(0,spring+.563,gate+.065),.028,0xe8c490);

  // Two cream benches with neat petal-pink cushions, both facing the sea.
  const bench=(u:number,v:number,angle:number)=>{
    const C=Math.cos(angle),S=Math.sin(angle);
    const b=(x:number,y:number,z:number)=>P0(u+x*C+z*S,y,v-x*S+z*C);
    const B=(x:number,y:number,z:number,w:number,h:number,d:number,k:number)=>
      land.box(...b(x,y,z),w,h,d,k,yaw+angle);
    for(const side of [-1,1]){
      const xx=side*.45;
      for(const zz of [-.172,.172])pipe(b(xx,Y+.006,zz),b(xx,Y+.247,zz),.042,IVORY,6,.031);
      pipe(b(xx,Y+.22,-.17),b(xx,Y+.56,-.203),.031,IVORY,6,.025);
      pipe(b(side*.50,Y+.27,.20),b(side*.50,Y+.357,-.19),.033,IVORY,6,.028);
      pipe(b(side*.50,Y+.27,.20),b(side*.50,Y+.334,.20),.033,IVORY,6,.027);
    }
    B(0,Y+.235,0,1.16,.091,.42,WHITE);
    B(0,Y+.295,.014,1.04,.08,.354,0xf1b8c5);
    for(const dy of [.444,.520])B(0,Y+dy,-.201,1.07,.044,.048,IVORY);
  };
  bench(-2.68,1.48,-.83);bench(2.68,1.48,.83);
  const pot=(u:number,v:number,n:number)=>{
    const h=.307;
    pipe(P0(u,Y+.009,v),P0(u,Y+h,v),.15,IVORY,10,.197);
    pipe(P0(u,Y+h-.057,v),P0(u,Y+h,v),.198,WHITE,10,.209);
    land.geo(new T.CircleGeometry(.195,10).rotateX(-Math.PI/2).translate(...P0(u,Y+h-.005,v)),0x9a866e);
    for(let i=0;i<6;i++){
      const a=2.39996*i+n,du=u+Math.sin(a)*(.107+.016*(i%2)),dv=v+Math.cos(a)*(.107+.024*(i%2));
      const q=P0(du,Y+h+.137+.04*(i%3),dv),leaf=P0(du,Y+h+.055,dv);
      land.ball(...leaf,.071,.034,.059,i%2?0x7da279:0x608d68);
      land.ball(...q,.092,.070,.089,i%2?0xffeee8:0xf4c6d5);
      for(let j=0;j<2;j++){
        const p=P0(du+.046*Math.sin(a+j*2.4),q[1]+.041,dv+.043*Math.cos(a+j*2.4));
        land.ball(...p,.053,.046,.049,i%2?0xfffbef:0xf7d7de);
      }
    }
  };
  pot(-2.57,2.35,1);pot(2.63,2.38,2);pot(-2.55,-2.1,3);

  // Exactly two palms, beyond the wheel envelope and behind the seating.
  const palm=(u:number,v:number,h:number,a:number)=>{
    const base=(t:number):P=>P0(u+.37*Math.sin(a)*t*t,Y+h*t,v+.37*Math.cos(a)*t*t);
    for(let i=0;i<5;i++)pipe(base(i/5),base((i+1)/5),.093-i*.009,i%2?0xb79168:0xc09d76,6,.083-i*.009);
    // Flush sandstone tree wells surround the two trunks, not bare poles through tile.
    const well=P0(u,Y+.017,v);
    land.geo(new T.CylinderGeometry(.32,.345,.040,12).translate(...well),IVORY);
    land.geo(new T.CircleGeometry(.266,12).rotateX(-Math.PI/2).translate(...P0(u,Y+.039,v)),0xdbba8f);
    const tip=base(1);land.ball(...tip,.14,.092,.12,0x63885f);
    for(let j=0;j<7;j++){
      const az=a+j*2.39996,L=.83+(j%3)*.13, droop=.23+.07*(j%3);
      const petal=(t:number,edge:number):P=>{
        const width=Math.sin(Math.PI*t)*.138,lat=edge*width,H=Math.sin(Math.PI*t)*.34-droop*t*t;
        return [tip[0]+Math.sin(az)*L*t+Math.cos(az)*lat,tip[1]+H-edge*edge*.05*Math.sin(Math.PI*t),tip[2]+Math.cos(az)*L*t-Math.sin(az)*lat];
      };
      for(let k=0;k<4;k++){
        const a=k/4,b=(k+1)/4;
        for(const e of [-1,1]){
          const A=petal(a,0),B=petal(b,0),C=petal(b,e),D=petal(a,e);
          const K=e<0?0x7eb27d:0x5a976c;
          if(k===0){land.tri(A,B,C,K);land.tri(A,C,B,0x8cad77);}
          else if(k===3){land.tri(A,B,D,K);land.tri(A,D,B,0x8cad77);}
          else {land.quad(A,B,C,D,K);land.quad(A,D,C,B,0x8cad77);}
        }
      }
    }
  };
  palm(-3.48,-.74,2.53,-.53);palm(3.48,-1.05,2.24,.65);

  // Keep the central boarding axis open. The two small kiosks sit in the
  // existing outer bays, not in the wheel's loading or dock clearance.
  for(const [u,v,accent,snacks] of [[-1.75,3.08,0xe9a9bf,false],[1.75,3.08,0xa7d5c6,true]] as const){
    box(u,Y+.043,v,.86,.086,.69,IVORY);
    box(u,Y+.35,v-.19,.74,.61,.21,CREAM);
    box(u,Y+.25,v+.075,.74,.42,.36,accent);
    box(u,Y+.482,v+.105,.80,.065,.46,IVORY);
    for(const side of [-1,1])pipe(P0(u+side*.32,Y+.48,v+.23),P0(u+side*.32,Y+1.06,v+.23),.025,WHITE,6);
    box(u,Y+1.055,v,.85,.08,.69,IVORY);
    // Six alternating soft pastel awning stripes, no extra textures.
    for(let j=0;j<6;j++){
      const a=u-.45+j*.15,b=a+.15;
      const A=P0(a,Y+1.105,v-.32),B=P0(b,Y+1.105,v-.32),C=P0(b,Y+.985,v+.40),D=P0(a,Y+.985,v+.40);
      land.quad(A,D,C,B,j%2?IVORY:accent);
      land.quad(D,A,B,C,j%2?IVORY:accent);
      box((a+b)/2,Y+.955,v+.40,.15,.06,.028,j%2?IVORY:accent);
    }
    // A simple sculpted ticket / ice-cream icon instead of a blurry sign texture.
    box(u,Y+.72,v+.035,.32,.19,.029,IVORY);
    if(snacks){
      pipe(P0(u,Y+.685,v+.058),P0(u,Y+.77,v+.058),.018,0xd4ac80,6,.055);
      land.ball(...P0(u,Y+.795,v+.058),.058,.052,.029,0xf2b9cd);
    }else{
      box(u,Y+.725,v+.057,.20,.089,.024,0xe8b3c3);
      for(const side of [-1,1])box(u+side*.058,Y+.725,v+.071,.013,.047,.008,IVORY);
    }
    light(P0(u,Y+.925,v+.26),.033,0xffe4bb);
  }

  // Pier points toward the villa (+Z in wheel space). Its first board
  // overlaps the plaza by a small strip and then the deck rests on pilings.
  const planks=[0xe8c398,0xe2b58b,0xeac49e,0xdcb290,0xeac4a4];
  const deck=Y+.013;
  const dock=(a:number,h:number,b:number)=>P0(a,h,b);
  const N=15, step=(DOCK_END-LAUNCH)/N;
  for(let i=0;i<N;i++){
    const v=LAUNCH+i*step,vv=v+step,half=i>=11?PIER_HALF+.15:PIER_HALF;
    const h=i?deck:Y+.004;
    land.quad(dock(-half,h,v+.006),dock(-half,deck,vv-.006),dock(half,deck,vv-.006),dock(half,h,v+.006),planks[i%5]!);
    for(const side of [-1,1]){
      const w=side*half,A=dock(w,h,v+.006),B=dock(w,deck,vv-.006),
        C=dock(w,deck-.104,vv-.006),D=dock(w,h-.104,v+.006);
      if(side<0)land.quad(A,B,C,D,0xc89775);
      else land.quad(A,D,C,B,0xc89775);
    }
  }
  const halfEnd=PIER_HALF+.15;
  land.quad(dock(-halfEnd,deck,DOCK_END-.005),dock(halfEnd,deck,DOCK_END-.005),
    dock(halfEnd,deck-.104,DOCK_END-.005),dock(-halfEnd,deck-.104,DOCK_END-.005),0xc89775);
  for(const v of [4.47,5.56,6.6,7.20])for(const side of [-1,1]){
    const half=v>=6.6?PIER_HALF+.15:PIER_HALF,u=side*(half-.071);
    pipe(dock(u,-.376,v),dock(u,deck+.035,v),.072,0xc39573,7,.051);
  }
  const post=(u:number,v:number)=>{
    pipe(dock(u,deck,v),dock(u,deck+.35,v),.042,IVORY,7,.033);
    box(u,deck+.314,v,.118,.050,.115,WHITE);
    light(dock(u,deck+.36,v),.047,0xffd69d);
  };
  post(-.55,4.67);post(.55,4.67);post(-.69,7.08);post(.69,7.08);
  // Seaward landing clear: short mooring cleats, no fence blocking boarding.
  for(const v of [6.51,7.03])for(const d of [-1,1]){
    const u=d*.74;
    pipe(dock(u,deck-.005,v),dock(u,deck+.116,v),.036,0xd3a87d,6,.031);
  }
}
