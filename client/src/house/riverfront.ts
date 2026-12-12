import * as T from "three";

type Point = [number, number, number];
type Tint = number | T.Color;
type Batch = {
  tri(a:Point,b:Point,c:Point,ca:Tint,cb?:Tint,cc?:Tint):void;
  quad(a:Point,b:Point,c:Point,d:Point,color:Tint):void;
  geometry(geo:T.BufferGeometry,color:number):void;
  slab(x:number,y:number,z:number,w:number,h:number,d:number,color:number,angle?:number):void;
  tapered(x:number,y:number,z:number,rt:number,rb:number,h:number,color:number,sides?:number):void;
  limb(a:Point,b:Point,ra:number,rb:number,color:number,n?:number):void;
};
export const RIVER = { west:-15.15, east:-9.05, water:-.092, deck:.135, landing0:-.96, landing1:.20 } as const;
const {min,max,cos,sin,PI}=Math;
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const ivory=0xf9f0dd, milk=0xfff0e0, blush=0xd994a3, rose=0xc97f92;
const bronze=0x756355, trim=0x9b7859, timber=0xa87b5b;
const plank=[0xcc9d75,0xd4a580,0xc39672,0xc99b77,0xd7a784,0xba8d6b];
const stone=[0xd6c5aa,0xdecdb3,0xd1bca2,0xe1d3b8];

// Shore cuts, quays, and the water all use the same piecewise centreline.
export const RIVER_BENDS=[[-94,16.0],[-54,16.0],[-44,14.1],[-37,8.4],[-31,3.75],[-26,1.38],[-20,0],
  [20,0],[26,-.95],[33,-3.7],[41,-7.4],[52,-9.1],[94,-9.1]] as const;
export function riverShift(z:number) {
  for(let i=1;i<RIVER_BENDS.length;i++){
    const [b,k]=RIVER_BENDS[i]!;
    if(z<=b){const [a,j]=RIVER_BENDS[i-1]!;return mix(j,k,max(0,(z-a)/(b-a)));}
  }
  return RIVER_BENDS[RIVER_BENDS.length-1]![1];
}
export function curveRiverPoint([x,y,z]:Point):Point { return [x+riverShift(z),y,z]; }

export function clipRiverBank(poly:Point[], edge:number, side:-1|1, axis:0|2=0):Point[] {
  const out:Point[]=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[(i+poly.length-1)%poly.length]!, b=poly[i]!;
    const inA=(a[axis]-edge)*side>=0, inB=(b[axis]-edge)*side>=0;
    if(inA!==inB){
      const f=(edge-a[axis])/(b[axis]-a[axis]);
      out.push(axis===0?[edge,mix(a[1],b[1],f),mix(a[2],b[2],f)]:[mix(a[0],b[0],f),mix(a[1],b[1],f),edge]);
    }
    if(inB)out.push(b);
  }
  return out;
}

export function addRiverfront(b:Batch,ground:(x:number,z:number)=>number) {
  const {tri,quad,geometry,slab,tapered,limb}=b;
  const {west,east,water,deck,landing0,landing1}=RIVER;
  const plane=(x0:number,x1:number,z0:number,z1:number,y:number,c:Tint)=>
    quad([x0,y,z0],[x0,y,z1],[x1,y,z1],[x1,y,z0],c);
  const wood={low:timber,mid:0xc59a74,high:0xe2bc94};
  // One opaque tinted underside/distant surface. The deep blue middle and
  // lighter teal shallows lend depth without a reflection pass.
  const xs=[west,west+.24,west+.74,west+2.12,west+4.32,east-.64,east-.21,east];
  const rows=(decorated:number[])=>[...new Set([...RIVER_BENDS.map(p=>p[0]),...decorated])].sort((a,b)=>a-b);
  const zs=rows([-48,-24,-14,-9,-5,-1,3,7,10.4,12.8,16,23,40,66]);
  const blue=[0x85b9b5,0x8bc4c1,0x75b9c5,0x5da8c7,0x68b0ce,0x83c5ce,0x9bcac7,0x8bbbb9];
  const tint=(i:number,z:number)=>new T.Color(blue[i]!).lerp(new T.Color(0xb3d3cd),
    .09+.055*sin(z*.28+i*.81)+.27*min(1,max(0,(Math.abs(z)-14)/42)));
  for(let i=0;i<xs.length-1;i++)for(let j=0;j<zs.length-1;j++){
    const u=xs[i]!,v=xs[i+1]!,s=zs[j]!,t=zs[j+1]!;
    const a:Point=[u,water,s],d:Point=[v,water,s],c:Point=[v,water,t],g:Point=[u,water,t];
    tri(...[a,g,c].map(curveRiverPoint) as [Point,Point,Point],tint(i,s),tint(i,t),tint(i+1,t));tri(...[a,c,d].map(curveRiverPoint) as [Point,Point,Point],tint(i,s),tint(i+1,t),tint(i+1,s));
  }
  // Short, sparse reflected strokes taper to transparency in colour rather
  // than using a transparent overlay/material or moving the whole water body.
  for(let i=0;i<74;i++){
    const z=-20+i*.55+sin(i*8.8)*.18;
    if(z>10.35&&z<12.70)continue;
    const hash=sin(i*75.785+19.31)*36693.016;
    const baseX=west+.50+(hash-Math.floor(hash))*5.03,x=baseX+riverShift(z);
    const l=.12+((i*113)%29)/29*.67,y=water+.0018+(i%3)*.00024,d=.026+(i%5)*.006;
    const base=tint(baseX<west+1.8?2:baseX>east-1.55?5:3,z);
    const highlight=base.clone().lerp(new T.Color(i%4===0?0xa8d3d7:0xd1e4dc),i%3?.28:.48);
    tri([x-l/2,y,z],[x-l*.12,y,z+d],[x+l/2,y,z+d*.04],base,highlight,base);
    tri([x-l/2,y,z],[x+l/2,y,z+d*.04],[x+l*.15,y,z-d],base,base,highlight);
  }
  // Backed stone quays; each bank extends beneath the water line. No open cut edge.
  for(const x of [west,east]){
    const stones=rows(Array.from({length:38},(_,i)=>-94+i*(188/37))).filter(z=>Math.abs(z)<=20);
    for(let i=0;i<stones.length-1;i++){
      const z=stones[i]!, zz=stones[i+1]!;
      const a=-.23, ya=ground(x,z)+.025, yb=ground(x,zz)+.025;
      const p=curveRiverPoint([x,a,z]),q=curveRiverPoint([x,a,zz]),r=curveRiverPoint([x,yb,zz]),s=curveRiverPoint([x,ya,z]);
      // Two-sided here means coastal walls remain solid from above, below and through bridge arches.
      quad(p,q,r,s,stone[i%4]!);quad(p,s,r,q,stone[(i+1)%4]!);
    }
  }
  // Deck: .60H clear continuous walking core. Chairs, umbrella stems, carts and benches
  // stay in bay on the inland side between it and the original miniature tray.
  const inner=-6.98,outer=east-.18,begin=-11.86,end=9.98;
  slab((inner+outer)/2,.066,(begin+end)/2,inner-outer,.104,end-begin,wood.low);
  const board=(x0:number,x1:number,z0:number,z1:number,y:number,index:number)=>{
    const split=mix(x0,x1,index%2?.37:.68), gap=.008;
    plane(x0,split-gap,z0,z1,y,plank[index%plank.length]!);
    plane(split+gap,x1,z0,z1,y,plank[(index*3+1)%plank.length]!);
  };
  for(let i=0;i<94;i++){
    const start=mix(begin,end,i/94);
    board(outer+.037,inner-.023,start+.007,mix(begin,end,(i+1)/94)-.007,deck,i);
  }
  for(const x of [outer+.022,inner-.015])slab(x,deck-.012,(begin+end)/2,.035,.034,end-begin,wood.high);
  // Limestone connectors at the unchanged road and north-end garden path.
  for(const [z0,z1] of [[end,10.57],[-12.47,begin]] as const){
    slab((inner+outer)/2,.048,(z0+z1)/2,inner-outer,.061,z1-z0,stone[1]!);
    const near=z0===end?z1:z0,far=z0===end?z0:z1;
    const a:Point=[outer,.078,near],c:Point=[inner,deck,far],d:Point=[inner,.078,near],g:Point=[outer,deck,far];
    quad(a,g,c,d,stone[3]!);quad(a,d,c,g,stone[3]!);
  }
  function railing(x:number,z0:number,z1:number){
    const n=Math.ceil((z1-z0)/.685), h=.296;
    for(let i=0;i<=n;i++){
      const z=mix(z0,z1,i/n);
      slab(x,deck+h/2,z,.047,h,.045,ivory);
      slab(x,deck+h+.014,z,.066,.028,.063,milk);
    }
    for(const y of [.093,.225])slab(x,deck+y,(z0+z1)/2,.032,.039,z1-z0,ivory);
    for(let i=0;i<n;i++)slab(x,deck+.155,mix(z0,z1,(i+.5)/n),.021,.175,.021,ivory);
  }
  railing(outer+.108,begin+.048,landing0);
  railing(outer+.108,landing1,end-.047);

  function vintageLamp(x:number,z:number){
    const y=deck, gold=0xaa8a64, glass=0xf2cd9a;
    tapered(x,y+.039,z,.055,.076,.078,bronze,7);
    tapered(x,y+.100,z,.035,.052,.066,gold,7);
    tapered(x,y+.392,z,.014,.024,.549,bronze,7);
    tapered(x,y+.681,z,.040,.019,.055,gold,8);
    tapered(x,y+.765,z,.058,.036,.125,glass,4);
    for(const dx of [-1,1])for(const dz of [-1,1])
      limb([x+dx*.025,y+.703,z+dz*.025],[x+dx*.041,y+.828,z+dz*.041],.005,.005,bronze,4);
    tapered(x,y+.854,z,.017,.070,.055,bronze,4);
    tapered(x,y+.893,z,.016,.012,.031,gold,7);
  }
  for(const z of [-10.72,-7.57,-4.16,-1.59,1.76,4.65,7.49,9.24])vintageLamp(outer+.136,z);

  function bloom(x:number,y:number,z:number,r:number,pink:number,phase:number){
    for(let a=0;a<4;a++){
      const k=a*PI/2+phase,xx=x+r*.58*cos(k),zz=z+r*.58*sin(k);
      geometry(new T.OctahedronGeometry(1).scale(r*.63,r*.23,r*.58).translate(xx,y,zz),pink);
    }
    tapered(x,y+.012,z,r*.20,r*.19,.020,0xf0cf9d,5);
  }
  function flowers(x:number,y:number,z:number,s:number,c:number,i:number){
    tapered(x,y+s*.108,z,s*.107,s*.074,s*.215,c,7);
    tapered(x,y+s*.219,z,s*.112,s*.108,s*.032,c,7);
    tapered(x,y+s*.238,z,s*.091,s*.090,.015,0x73634e,6);
    for(let j=0;j<4;j++){
      const t=j*2.4+i,p:Point=[x+cos(t)*s*.08,y+s*(.330+.032*(j%3)),z+sin(t)*s*.08];
      limb([x,y+s*.226,z],p,.0065*s,.006*s,0x748c56,4);
      bloom(...p,.045*s,[0xe7a2ac,0xf0bcca,0xf3ddd0,0xf0c1b5][(j+i)%4]!,t);
    }
  }
  function cafe(x:number,z:number,a:number){
    const y=deck;
    tapered(x,y+.041,z,.061,.090,.072,bronze,7);
    tapered(x,y+.199,z,.016,.026,.269,bronze,7);
    tapered(x,y+.349,z,.174,.172,.034,ivory,14);
    tapered(x,y+.370,z,.168,.167,.011,0xe4cdb6,14);
    for(const s of [-1,1]){
      const q=z+s*.373;
      for(const dx of [-.07,.07])for(const dz of [-.061,.061])
        slab(x+dx,y+.093,q+dz,.015,.187,.015,bronze);
      slab(x,y+.187,q,.184,.037,.146,ivory);
      for(const dx of [-.076,.076])slab(x+dx,y+.270,q+s*.072,.016,.162,.018,bronze);
      slab(x,y+.310,q+s*.076,.172,.056,.020,s===1?0xe2acb2:0xead7c4);
    }
    // Canopy is a shaped crown with curved drop and alternating stitched
    // panels. The point of the parasol remains centered on the side bay.
    tapered(x,y+.628,z,.012,.012,1.254,bronze,7);
    tapered(x,y+1.258,z,.020,.021,.040,bronze,8);
    const p=(r:number,h:number,t:number):Point=>[x+r*cos(t),y+h,z+r*sin(t)];
    for(let i=0;i<12;i++){
      const turn=(k:number)=>a+k*PI/6;
      const s=turn(i),t=turn(i+1),c=i%2?ivory:(i%3?blush:0xe5aab1);
      tri([x,y+1.25,z],p(.29,1.195,t),p(.29,1.195,s),c);
      quad(p(.29,1.195,s),p(.29,1.195,t),p(.573,1.036,t),p(.573,1.036,s),c);
      quad(p(.573,1.036,t),p(.573,.985,t),p(.573,.985,s),p(.573,1.036,s),c);
      tri(p(.573,.985,t),p(.566,.958,(s+t)/2),p(.573,.985,s),i%2?0xf6e5d3:rose);
      // Lighter underside stays visible when walking under the parasol.
      tri([x,y+1.245,z],p(.573,1.033,s),p(.573,1.033,t),i%2?0xe3d1be:0xc78494);
    }
    for(const [dx,dz] of [[.076,.049],[-.078,-.033]] as const){
      tapered(x+dx,y+.380,z+dz,.040,.036,.010,0xf8e8d4,8);
      tapered(x+dx,y+.397,z+dz,.024,.019,.027,dx>0?blush:milk,8);
    }
  }
  cafe(-7.37,-7.84,.11);cafe(-7.37,-5.72,-.14);cafe(-7.37,3.05,.1);
  function bench(x:number,z:number){
    for(const zz of [-.294,.294]){
      slab(x-.068,deck+.110,z+zz,.037,.219,.035,bronze);
      slab(x+.073,deck+.179,z+zz,.037,.357,.035,bronze);
      slab(x,deck+.287,z+zz,.178,.023,.032,bronze);
    }
    for(let i=0;i<3;i++)slab(x-.078+i*.071,deck+.213,z,.061,.030,.725,0xddae88);
    for(let i=0;i<2;i++)slab(x+.102,deck+.276+i*.052,z,.027,.043,.715,0xd9a581);
  }
  bench(-7.31,-3.63);bench(-7.31,5.38);
  function cart(x:number,z:number){
    slab(x,deck+.177,z,.283,.048,.482,0xd7aab0);
    for(const zz of [-.2,.2]){
      slab(x,deck+.225,z+zz,.284,.070,.027,blush);
      slab(x,deck+.101,z+zz,.022,.149,.023,bronze);
    }
    for(const xx of [-.144,.144]){
      slab(x+xx,deck+.225,z,.030,.070,.484,0xd69aa5);
      geometry(new T.TorusGeometry(.104,.016,4,10).rotateY(PI/2).translate(x+xx,deck+.111,z-.105),bronze);
      for(let i=0;i<4;i++)limb([x+xx,deck+.107,z-.105],[x+xx,deck+.111+.088*cos(i*PI*.5),z-.105+.088*sin(i*PI*.5)],.008,.008,trim,4);
    }
    slab(x,deck+.233,z+.295,.22,.023,.024,wood.high);
    flowers(x-.055,deck+.20,z-.137,.61,0xd8bf9c,2);
    flowers(x+.063,deck+.20,z-.039,.57,0xe7c1b3,1);
    flowers(x-.042,deck+.20,z+.108,.63,0xf0dfc3,0);
  }
  cart(-7.34,7.28);flowers(-7.28,deck,-10.39,.87,0xd7b69d,1);
  flowers(-7.29,deck,.49,.74,0xe5c3ae,0);

  const pier=-11.32;
  slab((pier+outer)/2,deck-.046,(landing0+landing1)/2,outer-pier,.072,landing1-landing0,wood.low);
  for(let i=0;i<11;i++){
    const x=mix(pier,outer,i/11)+.006,t=mix(pier,outer,(i+1)/11)-.006;
    plane(x,t,landing0,landing1,deck,plank[(i+3)%plank.length]!);
  }
  for(const z of [landing0+.069,landing1-.069])for(const x of [pier+.091,-10.06])
    tapered(x,deck-.042,z,.054,.059,.355,trim,8);
  // Planked white dinghy with open interior, visible rim, seats, cap and mooring line.
  function dinghy(cx:number,cz:number,a:number,s:number){
    const p=(x:number,y:number,z:number):Point=>[cx+s*(x*cos(a)+z*sin(a)),water+y*s,cz+s*(z*cos(a)-x*sin(a))];
    const top:readonly (readonly [number,number])[]=[[0,.87],[.222,.65],[.318,.26],[.31,-.24],[.246,-.55],[.135,-.67],
      [-.135,-.67],[-.246,-.55],[-.31,-.24],[-.318,.26],[-.222,.65]];
    const l=(i:number,sc:number,y:number)=>{const [x,z]=top[i%top.length]!;return p(x*sc,y+(z>.5?(z-.5)*.17:0),z*(sc*.45+.55));};
    for(let i=0;i<top.length;i++){
      const n=i+1;
      quad(l(i,1,.13),l(i,.66,-.055),l(n,.66,-.055),l(n,1,.13),i%4?0xf4eadb:0xe6d4bf);
      quad(l(i,.90,.13),l(n,.90,.13),l(n,.655,.026),l(i,.655,.026),0xddc5a5);
      quad(l(i,1,.13),l(n,1,.13),l(n,.90,.13),l(i,.90,.13),milk);
      tri(p(0,.026,0),l(i,.655,.026),l(n,.655,.026),0xcfab87);
      limb(l(i,1,.110),l(n,1,.110),.014*s,.014*s,0xc9a785,5);
    }
    for(const [z,w] of [[-.27,.47],[.19,.49],[.56,.29]] as const)
      slab(...p(0,.109,z),w*s,.026*s,.127*s,0xd8b38e,a);
    limb(p(-.09,.135,-.299),p(.20,.183,.55),.011*s,.011*s,wood.low,5);
    slab(...p(.199,.185,.539),.074*s,.023*s,.21*s,wood.high,a-.29);
    return p(0,.165,.70);
  }
  const bow1=dinghy(-10.55,-1.774,.24,1.03), bow2=dinghy(-10.69,.93,PI-.18,.88);
  limb(bow1,[-11.228,deck+.092,landing0+.071],.006,.007,0xa58a70,4);
  limb(bow2,[-11.228,deck+.088,landing1-.071],.006,.007,0xa58a70,4);

  // Low paving bridge keeps the perf budget and maintains street connectivity.
  // The parapet follows the hump; open space below keeps canal visible endwise.
  const z0=10.57,z1=12.38,x0=west-.89,x1=east+.89;
  const crest=(x:number)=>.060+.54*sin(PI*(x-x0)/(x1-x0));
  for(let j=0;j<24;j++){
    const x=mix(x0,x1,j/24),xx=mix(x0,x1,(j+1)/24),a=crest(x),c=crest(xx);
    const span=[z0-.16,z0,z0+.47,z0+1.00,z1,z1+.16];
    for(let i=0;i<span.length-1;i++){
      const u=span[i]!,v=span[i+1]!;
      quad([x,a,u],[x,a,v],[xx,c,v],[xx,c,u],stone[(i+j)%stone.length]!);
    }
    for(const z of [z0-.16,z1+.16]){
      for(const [lo,hi,k] of [[-.173,.031,stone[j%stone.length]!],[.028,.185,ivory],[.184,.217,0xe9d9be]] as const){
        const p:Point=[x,a+lo,z],q:Point=[xx,c+lo,z],r:Point=[xx,c+hi,z],s:Point=[x,a+hi,z];
        quad(p,q,r,s,k);quad(p,s,r,q,k);
        if(hi===.217)quad(s,[x,a+hi,z+.056],[xx,c+hi,z+.056],r,k);
      }
    }
  }
  // Shelving deep upright hedges behind silhouettes, and blossoms bright
  // enough to read without repeating the villa's small ball topiaries.
  const greens=[0x4e7151,0x5c7e50,0x638356,0x607954,0x779056,0x527151,0x6b835e];
  const willow=[0x617c52,0x708c55,0x829956,0x8e9d60,0x789859,0x65844e,0x9aa36b];
  function ellipse(x:number,y:number,z:number,a:number,w:number,h:number,d:number,c:number,tilt=0){
    // A ten-triangle irregular leaflet: save half the triangles of an ico
    // and avoid a scalloped "row of balls" silhouette on the opposite bank.
    const top:Point=[x+h*tilt,y+h,z],bottom:Point=[x-h*tilt,y-h,z];
    const p=(i:number):Point=>{
      const t=i*PI*2/5,xx=w*cos(t),zz=d*sin(t);
      return [x+xx*cos(a)+zz*sin(a),y+.14*h*cos(t*2),z-xx*sin(a)+zz*cos(a)];
    };
    for(let i=0;i<5;i++){const q=p(i),r=p(i+1);tri(top,r,q,c);tri(bottom,q,r,c);}
  }
  function grow(x:number,z:number,h:number,k:number,flower:boolean){
    const y=ground(x-riverShift(z),z), trunk=flower?0x917960:0x877459;
    const base:Point=[x,y-.039,z], fork:Point=[x+.069,y+h*.49,z+.038];
    const top:Point=[x-.039,y+h*.86,z+.010];
    limb(base,fork,h*.042,h*.029,trunk,7);
    limb(fork,top,h*.031,h*.011,trunk,6);
    const distant=Math.abs(z)>17 || x < -20;
    const n=distant?(flower?5:6):flower?9:11;
    for(let i=0;i<n;i++){
      const a=i*2.39996+k,r=h*(.18+(i%4)*.053),d=flower?.84:1.02;
      const tip:Point=[x+cos(a)*r,y+h*(.63+(i%5)*.078),z+sin(a)*r*d];
      if(i%(distant?4:3)===0)limb([fork[0],fork[1]+(i%4)*h*.045,fork[2]],tip,h*.020,h*.0045,trunk,4);
      if(flower){
        const pink=[0xbd8588,0xd29ba5,0xe0afba,0xe2b3bb,0xf0c3c1,0xf1d3ca,0xa2a477];
        ellipse(...tip,a,h*.146,h*.119,h*.151,pink[(i+k)%pink.length]!);
        if(!distant && i%3!==2)ellipse(tip[0]+cos(a)*h*.066,tip[1]+h*.084,tip[2]+sin(a)*h*.046,a,h*.089,h*.084,h*.105,pink[(i*3+k+3)%pink.length]!);
      }else{
        // Pointed draping sprays on outward branches, with shaded inner layers.
        ellipse(tip[0],tip[1]-h*.106,tip[2],a,h*.107,h*(.217+(i%3)*.067),h*.109,willow[(i+k)%willow.length]!,.17);
        if(!distant && i%3===0)ellipse(tip[0]+cos(a)*h*.067,tip[1]-h*.209,tip[2]+sin(a)*h*.063,a,h*.066,h*.191,h*.073,willow[(i*2+k+1)%willow.length]!,-.18);
      }
    }
  }
  const crownTones=[0x637858,0x708460,0x7c8e61,0x839467,0x929d72,0x687f60,0x95a27c,0xa1ab85];
  function woodland(x:number,z:number,h:number,k:number,orchard=false){
    // The trunk is embedded even on slopes. Off-center branches break up the
    // silhouette, instead of hanging single polyhedra over the backdrop.
    const y=ground(x-riverShift(z),z), trunk=0xa28b6c;
    // Ends are inside earth and crown, so only the visible taper faces.
    geometry(new T.CylinderGeometry(h*.017,h*.048,h*.79+.42,4,1,true)
      .rotateZ(-.043).translate(x+.04,y+h*.395-.21,z-.05),trunk);
    const shade=[0xc69ea1,0xd8b8b8,0xcba9a8,0xe1c2bc,0x91a174];
    const palette=orchard?shade:crownTones;
    const col=(i:number)=>palette[(i+k)%palette.length]!;
    const a=k*2.39996;
    // Round crown uses a broad interior volume with two lighter lopsided
    // shoulders, only 40 faces. Far roadside trees never need leaf meshes.
    geometry(new T.IcosahedronGeometry(1,0).scale(h*.359,h*.323,h*.327)
      .rotateY(a).translate(x,y+h*.769,z),col(0));
    ellipse(x+cos(a)*h*.252,y+h*.727,z+sin(a)*h*.19,a,h*.237,h*.206,h*.242,col(2),.05);
    ellipse(x-cos(a)*h*.203,y+h*.881,z-sin(a)*h*.18,a,h*.245,h*.202,h*.243,col(4),-.12);
  }
  function roadsideBlossom(x:number,z:number){
    const y=ground(x,z), bark=0x866a56;
    const fork:Point=[x+.08,y+1.44,z-.035];
    limb([x,y-.17,z],fork,.095,.061,bark,7);
    const crowns=[
      [x-.48,y+2.23,z-.06,.49,.43,.45,0xdcaab5],
      [x+.08,y+2.58,z-.10,.53,.42,.48,0xe2b4bf],
      [x+.56,y+2.35,z+.16,.50,.36,.50,0xd3a0b1],
      [x-.14,y+2.25,z+.48,.44,.34,.36,0xecc3c8],
      [x+.17,y+2.06,z-.48,.37,.33,.34,0xc3899a],
    ] as const;
    for(let i=0;i<crowns.length;i++){
      const [xx,yy,zz,w,h,d,k]=crowns[i]!;
      if(i!==3)limb(fork,[xx,yy-h*.49,zz],i%2?.040:.049,.017,bark,4);
      geometry(new T.IcosahedronGeometry(1,0).scale(w,h,d).rotateY(i*2.38).translate(xx,yy,zz),k);
      if(i!==2)ellipse(xx-.14,yy+h*.50,zz+.11,i*2.41,w*.63,h*.49,d*.63,i%2?0xf0c7cb:0xe7bac4);
    }
    // Small flat root/leaf collars connect the visible trunk to the verge.
    ellipse(x-.025,y+.032,z+.005,.38,.27,.045,.23,0x788555);
  }
  // The groves are spaced by landscape gaps, then arranged in depth, not on
  // a bank-parallel row. Keep the tested low southwest view corridor open.
  const copses=[
    {x:-18.03,z:-12.10,trees:[[1.18,-.36,2.74,1,0],[-.76,-1.40,3.47,4,0],[.18,1.24,2.21,6,1],[-2.65,.42,3.23,0,2],[.97,2.80,1.82,4,2]]},
    {x:-18.19,z:-3.33,trees:[[1.44,-.34,2.96,4,0],[-.99,1.02,3.60,5,0],[-.12,-2.10,2.44,0,1],[-2.60,-.47,2.67,2,2]]},
    {x:-19.21,z:2.08,trees:[[2.11,1.16,2.14,5,0],[1.21,-1.53,2.35,6,1],[-.38,-.20,2.68,3,3],[-2.88,2.61,3.4,3,2]]},
    {x:-18.85,z:17.21,trees:[[1.92,-1.43,2.92,2,1],[.52,1.42,2.52,6,0],[-1.72,2.39,3.12,1,2],[-2.17,-1.04,3.45,2,2]]},
    {x:-18.5,z:-24.77,trees:[[1.47,-1.1,2.49,0,2],[-.8,2.09,3.67,4,0],[-2.4,-.6,3.30,2,1],[-3.75,2.46,3.69,1,2]]},
    {x:-18.91,z:-32.4,trees:[[1.8,-.15,3.25,6,2],[-.49,1.9,2.66,0,2],[-2.84,2.17,3.32,3,2],[-2.22,-1.8,4.28,2,0]]},
    {x:-19.2,z:26.08,trees:[[1.47,1.2,3.4,6,2],[-.6,-1.49,2.19,7,2],[-2.2,1.45,3.3,1,2]]}
  ];
  for(const {x,z,trees} of copses)for(const [dx,dz,h,k,f] of trees){
    const zz=z+dz!,xx=x+dx!+riverShift(zz);
    if(f===2||f===3)woodland(xx,zz,h!,k!,f===3);else grow(xx,zz,h!,k!,!!f);
  }
  // Behind the old cottages and where the river loses its line of sight on
  // the inside of the curve. Low nearby shrubs hide their visual roots.
  for(const [x,z,h,k,f] of [[-7.81,-13.13,2.45,2,1],[-8.12,-13.88,2.52,6,0],[-7.93,-15.28,1.94,5,1],
    [-6.29,-16.39,3.28,2,0],[-4.39,-17.75,2.61,6,0],[-5.55,-19.28,3.53,1,0],
    [-7.58,-20.16,3.47,3,0],[-6.14,-22.16,2.8,4,0],[-4.84,-23.53,3.22,5,1],
    [-1.68,-24.86,3.62,2,0],[.32,-26.30,3.18,7,0],[1.03,-28.79,3.29,3,0],
    [-6.75,-29.45,3.84,4,0],[-7.42,-31.15,2.77,0,0],[-5.17,-32.67,4.31,6,0],[-5.57,-36.78,3.62,7,0],
    [-7.35,21.32,3.04,1,0],[-5.91,22.72,2.39,3,0],
    [-5.1,24.78,3.26,6,0],[-7.68,30.50,3.55,4,0],[-6.35,33.19,3.42,7,0],
    [-16.58,-40.35,3.6,4,0],[-16.67,-42.76,3.86,1,0],[-17.41,-38.36,3.96,2,0],
    [-18.32,-39.89,3.41,3,0],[-19.62,-42.50,3.42,4,0],[-18.92,-46.72,3.95,5,0],
    [-19.23,-36.87,3.19,4,0],[-8.06,-42.51,3.26,0,0]] as const){
    const xx=x+riverShift(z);
    if(z>-16&&z<-12)grow(xx,z,h,k,!!f);else woodland(xx,z,h,k,!!f);
  }
  roadsideBlossom(-5.82,17.19);
  // The town's eastern edge slopes up into half a dozen irregular woodlots;
  // leave breathing room behind the houses and a view along the existing road.
  for(const [x,z,h,k,f] of [[14.41,-5.84,2.05,1,0],[15.54,-3.60,2.32,2,1],[16.65,-6.92,3.0,5,1],
    [17.62,-4.60,2.48,0,0],[16.94,-1.46,1.70,6,0],[20.35,-10.76,2.53,7,0],[22.13,-8.36,2.77,4,0],
    [23.55,-11.13,2.81,4,0],[23.79,-5.22,2.25,5,1],[26.82,-7.85,2.42,7,0],[18.42,4.59,2.04,0,1],
    [20.82,3.68,2.22,6,0],[21.69,5.90,2.39,2,0],[23.80,7.63,1.95,0,0],[24.44,4.03,2.8,5,1],
    [26.88,7.24,3.04,1,0],[27.23,2.16,2.72,4,0],[30.16,5.18,3.36,7,0],
    [25.92,13.32,2.19,3,1],[29.88,14.93,2.56,2,0],[28.12,17.71,2.41,6,0],
    [33.01,11.31,2.69,1,0],[34.82,16.17,2.88,2,0],[36.93,19.11,2.83,4,0],
    [30.72,-.51,2.92,3,0],[31.5,-3.14,2.6,4,0],[35.03,-6.91,2.73,6,0],[37.96,-9.61,2.33,5,0],
    [14.74,-13.84,2.08,7,0],[15.61,-16.53,2.37,4,0],[17.50,-15.18,3.0,7,0],
    [8.16,-22.76,3.14,2,0],[10.14,-21.51,2.45,0,0],[11.74,-22.34,2.86,6,0],
    [9.93,-26.49,3.11,2,0]] as const)woodland(x+riverShift(z),z,h,k,!!f);

  function hedge(x:number,z:number,i:number,h:number){
    const y=ground(x-riverShift(z),z), far=Math.abs(z)>20||x>23;
    for(let j=0;j<(far?2:3);j++){
      const s=i*2.4+j*1.77,t=.47+(j%3)*.092;
      ellipse(x+cos(s)*.22,y+h*.50+j*.029,z+sin(s)*.22,s,t,h*.53,t*.89,greens[(i+j*2)%greens.length]!,.16);
    }
    if(i%4<2&&!far)for(let j=0;j<3;j++){
      const s=j*2.4+i;
      ellipse(x+cos(s)*.40,y+h*(.65+(j%3)*.09),z+sin(s)*.39,s,.074,.028,.068,j%3?0xda9da7:0xf0cebb);
    }
  }
  for (const [i,g] of copses.entries()){
    const centers=[[-.01,-.88],[.89,-.35],[1.34,.58],[.63,1.53],[-.67,1.34],[-1.15,-.33]];
    for(let k=0;k<centers.length;k++){
      const [dx,dz]=centers[k]!;
      const z=g.z+dz!+.22*sin(k*3.3+i),x=g.x+dx!+riverShift(z);
      hedge(x,z,i*7+k,.38+(k%4)*.108);
    }
  }
  for(const [x,z,i,h] of [[-16.42,-17.55,2,.45],[-17.2,-16.23,1,.35],[-16.05,-11.65,4,.40],
    [-15.93,-8.34,0,.33],[-16.04,-3.92,9,.36],[-15.88,2.79,5,.32],
    [-17.24,7.86,6,.30],[-18.04,8.76,0,.25],[-16.44,15.74,9,.34],
    [-7.31,-16.80,3,.52],[-6.98,-17.48,1,.44],[-7.23,-19.14,2,.61],
    [-5.77,-21.26,0,.55],[-5.17,-21.62,3,.50],[-7.66,-23.03,5,.52],
    [-7.93,-26.63,1,.52],[-7.41,-27.41,6,.60],[-7.88,-30.23,7,.58],
    [-16.79,-38.72,1,.60],[-17.20,-40.27,2,.60],[-18.32,-37.72,3,.57],[-16.92,-42.37,4,.62],
    [14.14,-5.16,1,.59],[14.74,-4.89,0,.50],[15.23,-3.02,2,.41],[16.65,-.82,3,.43],
    [18.27,4.77,1,.53],[21.38,4.39,0,.46],[24.62,6.38,3,.37],[25.55,13.01,6,.52]] as const)
    hedge(x+riverShift(z),z,i,h);
  // An uneven handful of pale roadside flowers, rooted into low leaf sprays.
  for(const [x,z,k,scale] of [[-5.12,15.83,2,.88],[-6.28,17.80,3,1.07],
    [-16.42,-4.6,1,1.0],[16.11,-2.47,5,.94]] as const){
    const y=ground(x,z);
    for(let n=0;n<2;n++)ellipse(x+n*.18,y+.055*scale,z+n*.11,n+k,.23*scale,.08*scale,.18*scale,n?0x788b5f:0x859966,.08);
    for(let n=0;n<5;n++){
      const a=n*2.38+k, r=scale*(.076+.043*n);
      const xx=x+cos(a)*r+.067,zz=z+sin(a)*r*.72+.054;
      const yy=y+(.131+n*.007)*scale,center:Point=[xx,yy+.013,zz];
      const petal=(j:number):Point=>[xx+cos(a+j*PI/2)*scale*.070,yy,zz+sin(a+j*PI/2)*scale*.062];
      for(let j=0;j<4;j++)tri(center,petal(j+1),petal(j),0xefd29e,(n+k)%3===0?0xeac4cf:0xf4e4d6,(n+k)%3===0?0xeac4cf:0xf4e4d6);
    }
  }
  for(let i=0;i<7;i++){
    const z=-15.4+i*.39;
    hedge(-7.38+i%2*.15,z,i+2,.37+i%4*.061);
  }
  for(const [x,z,i] of [[-7.26,-1.95,2],[-7.26,1.14,4],[-7.26,6.14,5],[-7.26,8.62,1]] as const){
    slab(x,deck+.063,z,.245,.126,.388,0xb39572);
    slab(x,deck+.129,z,.268,.035,.404,ivory);
    for(const side of [-1,1])flowers(x,deck+.142,z+side*.09,.58,0xd5c5a3,i);
  }
}
