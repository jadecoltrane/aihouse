import * as T from "three";
import type { PaintBatch } from "./malibu";

type P=[number,number,number];
const C=Math.cos,S=Math.sin,lerp=T.MathUtils.lerp;
const CREAM=0xfff7ea, PINK=0xf49db5, GOLD=0xffcf9d, WATER_Y=-.141;
export const MALIBU_VILLAGE_PIER={angle:.52,landBack:2.06,len:7.24,deckY:.19,half:.84,extraHead:1.24} as const;

export function addVillagePier(earth:PaintBatch,water:PaintBatch,night:PaintBatch,shore:(a:number)=>number):void{
  const {angle,landBack,len,deckY,half,extraHead}=MALIBU_VILLAGE_PIER;
  // Posts/rigging end inside decks, rail corners or shore; omit the hidden
  // tube caps to give the mobile geometry budget back to nearby detail.
  const pipe=(a:P,b:P,ra:number,rb:number,k:number,n=7)=>{
    const A=new T.Vector3(...a),B=new T.Vector3(...b),v=B.clone().sub(A),L=v.length();
    if(L<.00001)return;
    const quat=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.divideScalar(L));
    const middle=A.lerp(B,.5);
    earth.geo(new T.CylinderGeometry(rb,ra,L,n,1,true).applyQuaternion(quat).translate(middle.x,middle.y,middle.z),k);
  };
  const ink=(pt:P,rx:number,ry:number,rz:number,k:number)=>{
    night.geo(new T.OctahedronGeometry(1).scale(rx,ry,rz).translate(...pt),k);
  };
  const c=C(angle),s=S(angle),root=shore(angle)-landBack;
  const P=(u:number,v:number,y:number):P=>[(root+u)*c-v*s,y,(root+u)*s+v*c];
  const path=(a:P,b:P,w:number)=>{
    const dx=b[0]-a[0],dz=b[2]-a[2],l=Math.hypot(dx,dz),nx=-dz/l*w,nz=dx/l*w;
    const p=(u:number,v:number,y:number):P=>[lerp(a[0],b[0],u)+nx*v,y,lerp(a[2],b[2],u)+nz*v];
    for(let k=0;k<Math.ceil(l/.52);k++){
      const u=k/Math.ceil(l/.52),v=(k+1)/Math.ceil(l/.52);
      for (let i=0;i<3;i++){
        const j=-1+i*2/3,j1=j+2/3;
        earth.quad(p(u,j,.056),p(u,j1,.056),p(v,j1,.056),p(v,j,.056),[0xf1daa9,0xf7e0b4,0xf4d9a9,0xf5dfb1][(k+i*3)%4]!);
      }
    }
  };
  // Connect at the east lip of the existing pedestrian court, behind the
  // pool and clear of the southwest viewing wedge.
  const connector:P[]=[[14.79,.056,11.12],[17.3,.056,11.23],P(-1.1,0,.056),P(0,0,.056)];
  for(let i=1;i<connector.length;i++)path(connector[i-1]!,connector[i]!,.64);

  const DEPTH=.105;
  const wood=[0xe4b889,0xecc291,0xedc899,0xe4bb8d,0xf1c99e];
  const floor=(u:number)=>lerp(.08,deckY,T.MathUtils.clamp(u/1.18,0,1));
  function plank(u:number,v:number,w:number,j:number){
    const wrap=(q:number,a:number,d=0)=>P(q,a,floor(q)-d);
    const A=wrap(u,-w),B=wrap(u,w),F=wrap(v,w),D=wrap(v,-w);
    const a=wrap(u,-w,DEPTH),b=wrap(u,w,DEPTH),f=wrap(v,w,DEPTH),d=wrap(v,-w,DEPTH);
    earth.quad(A,B,F,D,wood[j%wood.length]!);
    earth.quad(A,D,d,a,0xc69b72);
    earth.quad(F,B,b,f,0xc69b72);
    if(j===0)earth.quad(B,A,a,b,0xc79d79);
    if(v>=len-.001)earth.quad(D,F,f,d,0xc79d79);
  }
  // Narrowly inset slats on a continuous walking surface; legs are below water,
  // with a broad enough end platform for people to turn around.
  const slats=29;
  for(let j=0;j<slats;j++){
    const u=j*len/slats,v=(j+1)*len/slats,w=u>len-1.48?half+extraHead*.30:half;
    plank(u,v,w,j);
    if(j%2===0){
      const inset=.008, u1=v-.009;
      earth.quad(P(u1-inset,-w+.04,floor(u1)+.0012),P(u1-inset,w-.04,floor(u1)+.0012),
        P(u1,w-.04,floor(u1)+.0012),P(u1,-w+.04,floor(u1)+.0012),0xb7906c);
    }
  }
  for(const u of [.22,1.59,3.17,4.88,6.42,7.04]){
    const end=u>len-1.48, w=end?half+.30:half-.09;
    for(const j of [-w,w])pipe(P(u,j,-.285),P(u,j,floor(u)-.03),.073,.059,0xb98b6f,6);
    pipe(P(u,-w,deckY-.13),P(u,w,deckY-.13),.045,.045,0xc69e75,5);
  }
  // One light handrail, leaving the other edge visibly open for yacht boarding.
  for(const u of [1.05,2.02,3.01,4,5.0,6.0,7.08]){
    const w=u>len-1.48?half+.30:half-.07;
    pipe(P(u,-w,floor(u)),P(u,-w,floor(u)+.37),.034,.029,CREAM,6);
    ink(P(u,-w,floor(u)+.375),.036,.028,.035,GOLD);
  }
  for(const [from,to] of [[1.05,2.02],[2.02,3.01],[3.01,4.0],[4.0,5.0],[5.0,5.75],[6.0,7.08]] as const){
    const w=from>len-1.48?half+.30:half-.07;
    pipe(P(from,-w,floor(from)+.318),P(to,-w,floor(to)+.318),.025,.025,0xffebd5,5);
  }
  pipe(P(7.07,-1.14,deckY+.28),P(7.07,1.05,deckY+.28),.025,.025,CREAM,5);
  pipe(P(7.07,1.05,deckY),P(7.07,1.05,deckY+.36),.033,.026,CREAM,5);
  for(const u of [4.57,6.56])pipe(P(u,half+.012,deckY),P(u,half+.012,deckY+.17),.027,.036,0xc69077,6);

  const yacht=P(5.35,2.39,0);
  const local=(u:number,v:number,y:number):P=>[yacht[0]+u*c-v*s,y,yacht[2]+u*s+v*c];
  // The same berth and waterline, with a flared sheer, teak foredeck and
  // stepped open flybridge. Sections run from the bathing platform to bow.
  type Stations=readonly (readonly [number,number])[];
  const hull:Stations=[[-1.60,.43],[-1.54,.537],[-1.34,.59],[-.92,.62],[-.38,.635],
    [.18,.634],[.69,.602],[1.07,.54],[1.39,.434],[1.63,.275],[1.78,.118],[1.83,0]];
  const outline=(sections:Stations)=>[
    ...sections,...sections.filter(p=>p[1]>0).reverse().map(([u,v])=>[u,-v] as const)
  ];
  const shell=outline(hull);
  const blush=0xff96b7,berry=0xe95a91,pearl=0xfff8ef,brass=0xf7bf73;
  const sheer=(u:number)=>Math.max(0,u-.78)**2*.052;
  const deck=(u:number,v:number,h=0)=>local(u,v,.28+sheer(u)+h);
  const band=(low:P[],high:P[],k:number,k2=k)=>{
    for(let i=0;i<low.length;i++){
      const j=(i+1)%low.length;
      earth.quad(low[i]!,low[j]!,high[j]!,high[i]!,k,k,k2,k2);
    }
  };
  const ring=(w:number,h:number)=>shell.map(([u,v])=>local(u*w,v*w,h+sheer(u)));
  for(const [w0,y0,w1,y1,k] of [
    [.76,-.236,.89,-.096,0xcd6388],[.89,-.096,.91,-.064,berry],
    [.91,-.064,.978,.157,pearl],[.978,.157,.981,.179,brass],
    [.981,.179,1,.25,blush],[1,.25,1,.28,pearl]
  ] as const)band(ring(w0,y0),ring(w1,y1),k);
  // Slats follow the actual hull stations, including the raised bow.
  function teak(rows:Stations,point:(u:number,v:number)=>P){
    for(let j=1;j<rows.length;j++){
      const [a,b]=rows[j-1]!,[c,d]=rows[j]!;
      for(let i=0;i<8;i++){
        const v=i/4-1,w=v+.25,k=[0xecac84,0xffc89c,0xf4be91][i%3]!;
        const A=point(a,b*v),B=point(a,b*w),D=point(c,d*v);
        if(d===0)earth.tri(A,B,D,k);
        else earth.quad(A,B,point(c,d*w),D,k);
      }
    }
  }
  teak(hull,deck);
  // Paired pink and gold rails; open the port boarding bay at the pier.
  for(let i=0;i<shell.length;i++){
    const [a,b]=shell[i]!,[u,v]=shell[(i+1)%shell.length]!;
    pipe(deck(a,b),deck(a,b,.151),.011,.011,brass,4);
    if(b<0&&a>0&&u<0)continue;
    pipe(deck(a,b,.15),deck(u,v,.15),.014,.014,berry,5);
    pipe(deck(a,b,.073),deck(u,v,.073),.008,.008,pearl,4);
  }

  // Glazing rakes aft under the overhang. Gold uprights follow its slope.
  const bridge=outline([[-.99,.346],[-.882,.452],[.35,.452],[.598,.345],[.693,.201],[.693,0]]);
  const cabin=(t:number)=>bridge.map(([u,v])=>local(u-t*(u>0?.198:.062),v*(1-.087*t),.28+.432*t));
  band(cabin(0),cabin(.22),pearl);
  band(cabin(.22),cabin(.885),0x37748b,0xace3e6);
  band(cabin(.885),cabin(1),pearl);
  for(const [u,v] of [...bridge,[-.47,.452] as const,[-.47,-.452] as const,[.05,.452] as const,[.05,-.452] as const]){
    pipe(local(u,v,.29),local(u-(u>0?.198:.062),v*.913,.714),.023,.018,pearl,5);
  }
  const sky:Stations=[[-1.196,.342],[-1.096,.481],[.38,.481],[.615,.356],[.686,.185],[.686,0]];
  const edge=outline(sky);
  const rim=(h:number)=>edge.map(([u,v])=>local(u,v,h));
  band(rim(.698),rim(.738),berry);
  band(rim(.738),rim(.795),pearl);
  teak(sky,(u,v)=>local(u,v,.795));
  for(let i=0;i<edge.length;i++){
    const [u,v]=edge[i]!,[a,b]=edge[(i+1)%edge.length]!;
    earth.tri(local(0,0,.698),local(a,b,.698),local(u,v,.698),0xffd7ce);
    pipe(local(u,v,.795),local(u,v,.914),.01,.01,brass,4);
    pipe(local(u,v,.914),local(a,b,.914),.013,.013,berry,5);
  }
  const box=(u:number,v:number,y:number,w:number,h:number,d:number,k:number)=>
    earth.box(...local(u,v,y),w,h,d,k,-angle);
  // Upholstered benches, gold pedestal cafe table and a rose-striped
  // canvas bimini above the aft lounge, leaving the forward sun deck open.
  for(const side of [-1,1]){
    box(-.696,side*.284,.858,.67,.123,.189,blush);
    box(-.696,side*.386,.935,.708,.184,.072,berry);
    box(-.696,side*.285,.922,.644,.021,.166,0xffd2da);
    box(-.696,side*.285,.935,.076,.009,.17,pearl);
    for(const x of [-1.065,-.324])pipe(local(x,side*.415,.795),local(x,side*.367,1.262),.017,.013,brass,5);
    // Recessed cabin lighting follows the same rake as the glass.
    const pane=(u:number,t:number)=>local(u-.065*t,side*(.455-.452*.087*t),.28+.432*t);
    for(const [a,b] of [[-.858,-.536],[-.446,-.15],[.02,.16]] as const){
      const left=side===1?a:b,right=side===1?b:a;
      night.quad(pane(left,.24),pane(right,.24),pane(right,.86),pane(left,.86),
        0xb46856,0xb46856,0xffdf98,0xffdf98);
    }
    for(let j=0;j<5;j++){
      ink(local(-1.133+.208*j,side*.449,1.217),.018,.018,.018,GOLD);
    }
    // Brass-edged portholes let the hull read as a separate lower storey.
    for(const u of [-.71,-.27,.17]){
      const p=local(u,side*.6,.053);
      earth.geo(new T.CylinderGeometry(.068,.068,.021,10).rotateX(Math.PI/2).rotateY(-angle).translate(...p),brass);
      earth.geo(new T.CylinderGeometry(.050,.050,.011,10).rotateX(Math.PI/2).rotateY(-angle).translate(...local(u,side*.611,.053)),0x48798d);
    }
    // Sun pads on the forward deck and fitted cushions under the transom.
    box(.997,side*.162,.343,.532,.112,.30,blush);
    box(.823,side*.162,.413,.143,.064,.275,pearl);
    box(-1.345,side*.357,.347,.302,.13,.178,blush);
    box(-1.35,side*.462,.409,.302,.185,.065,berry);
  }
  pipe(local(.291,0,.795),local(.291,0,.944),.03,.019,brass,6);
  earth.geo(new T.CylinderGeometry(.16,.153,.035,12).translate(...local(.291,0,.944)),pearl);
  earth.ball(...local(.291,0,.988),.058,.052,.057,berry);
  for(let i=0;i<7;i++){
    const a=-1.212+i*.145,b=a+.145,k=i%2?pearl:blush;
    for(const sign of [-1,1]){
      const v=sign*.439;
      const A=local(a,v,1.248),B=local(b,v,1.248),D=local(a,0,1.326),E=local(b,0,1.326);
      earth.quad(D,A,B,E,k);
      earth.quad(E,B,A,D,k);
      const L=local(a,v,1.202),R=local(b,v,1.202);
      if(sign===1)earth.quad(L,R,B,A,k);else earth.quad(R,L,A,B,k);
    }
  }
  for(const x of [-1.212,-.197]){
    const v=x<-.7?.439:-.439;
    earth.tri(local(x,v,1.248),local(x,0,1.326),local(x,-v,1.248),blush);
  }
  pipe(P(4.57,half+.03,deckY+.11),local(-1.34,-.59,.293),.011,.011,0xd8b596,4);
  pipe(P(6.57,half+.03,deckY+.11),local(1.07,-.54,.293),.011,.011,0xd8b596,4);
  ink(deck(1.83,0,.155),.037,.029,.040,0xa9e3ca);

  // Far sailboats have proper waterline hulls and paired fabric sails. These
  // are static horizon landmarks, not pickable or animated scene objects.
  for(const [x,z,k,a] of [[-8,31,.83,.36],[7,30,1.10,-.21],[8,40,.93,-.48],[31,22,.79,.40]] as const){
    const c=C(a),s=S(a),P=(u:number,v:number,y:number):P=>[x+(u*c-v*s)*k,y,z+(u*s+v*c)*k];
    const A=P(-.65,-.23,.079),B=P(-.65,.23,.079),F=P(.83,0,.114),D=P(.0,-.29,.079),E=P(.0,.29,.079);
    earth.tri(A,B,F,CREAM);
    earth.quad(A,D,P(0,-.19,-.202),P(-.61,-.149,-.19),0xffead6);
    earth.quad(E,B,P(-.61,.149,-.19),P(0,.19,-.202),0xffead6);
    earth.tri(F,D,P(0,-.19,-.202),PINK);
    earth.tri(E,F,P(0,.19,-.202),PINK);
    earth.quad(A,B,P(-.61,.149,-.19),P(-.61,-.149,-.19),CREAM);
    pipe(P(-.13,0,.05),P(-.13,0,1.29*k),.016,.009,0xc8a48a,4);
    const sailA=P(-.15,.007,1.232*k),sailB=P(-.15,.026,.226*k),sailC=P(-.67,.105,.204*k);
    earth.tri(sailA,sailB,sailC,CREAM);earth.tri(sailA,sailC,sailB,0xffefe8);
    const f0=P(-.111,-.005,1.11*k),f1=P(-.04,-.044,.266*k),f2=P(.58,-.14,.196*k);
    earth.tri(f0,f1,f2,0xfff8ed);earth.tri(f0,f2,f1,0xf2dade);
    ink(P(.5,0,.099),.025,.024,.025,GOLD);
    const W=WATER_Y+.0074;
    water.quad(P(-1.64,-.05,W),P(-1.05,.045,W),P(-.57,.11,W),P(-.8,-.069,W),0x9aeadc);
  }
}
