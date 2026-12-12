import * as T from "three";
import type { PaintBatch } from "./malibu";

type Point=[number,number,number];
const cos=Math.cos,sin=Math.sin,PI=Math.PI;
const milk=0xfff1dd, wood=0xb48d70, porch=0xd0aa8b, brass=0xa39070;
const pathCenters=[
  [-7.94,-11.48],[-6.15,-11.08],[-4.50,-11.66],[-3.14,-12.37],[-1.65,-12.66],
  [-.15,-12.13],[1.52,-11.47],[3.11,-11.29],[4.17,-11.14],[5.92,-10.97],
  [7.03,-10.04],[7.15,-8.95],[8.56,-8.32],[10.18,-7.38],[11.12,-5.16],
  [11.19,-3.68],[11.07,-1.79],[10.86,-.31],[10.83,.46],
] as const;
const houses=[
  {x:-6.15,z:-12.40,w:2.23,d:1.57,a:.105,roof:"gable",body:0xe7d6a8,side:0xdecda6,trim:0xfff0d8,
   roofTint:0xad967d,roofOther:0xbea489,door:0xb98192,shutter:0x94a789,cloth:0xafbd99},
  {x:-1.82,z:-14.04,w:2.25,d:1.64,a:-.092,roof:"shed",body:0xe8bdb3,side:0xd9aca5,trim:0xffead5,
   roofTint:0xada098,roofOther:0xbea99b,door:0x9fa991,shutter:0xd5aeb3,cloth:0xe59bae},
  {x:4.35,z:-12.58,w:2.34,d:1.59,a:.135,roof:"hip",body:0xb6cbc2,side:0xa8bdb3,trim:0xfdf0d6,
   roofTint:0x8eaa9f,roofOther:0x9fbaae,door:0x9a97aa,shutter:0xa6b3a9,cloth:0xd6a59a},
] as const;
type Home=typeof houses[number];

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
  ribbon([[-1.66,-12.66],[-1.78,-12.90],[-1.87,-13.31]],.20);
  ribbon([[4.17,-11.14],[4.36,-11.49],[4.48,-11.78]],.24);

  const amber=0xf6c491, innerGlow=0xeeb285, warmTop=0xf9d5a2;
  function cottage(home:Home,idx:number){
    const {x,z,w,d,a}=home, c=cos(a),s=sin(a);
    const base=Math.max(ground(x,z),ground(x-w*.44,z-d*.44),ground(x+w*.44,z+d*.44));
    const P=(u:number,v:number,q:number):Point=>[x+u*c+q*s,base+v,z-u*s+q*c];
    const B=(u:number,v:number,q:number,ww:number,h:number,dd:number,k:number)=>
      earth.box(...P(u,v,q),ww,h,dd,k,a);
    const Q=(a:Point,b:Point,c:Point,d:Point,k:number)=>
      earth.quad(P(...a),P(...b),P(...c),P(...d),k);
    const D=(a:Point,b:Point,c:Point,k:number)=>earth.tri(P(...a),P(...b),P(...c),k);
    const l=-w/2,r=w/2,n=-d/2,f=d/2;
    const eave=idx===1?1.48:1.46, trim=home.trim;
    // Masonry skirting extends below sloping terrain; the sand cannot show
    // between wall and foundation under the daylight orbit.
    B(0,-.015,0,w+.008,.165,d+.008,0xd5c2a0);
    B(0,(eave+.064)/2,0,w,eave-.064,d,home.body);
    Q([l-.003,.066,n-.001],[l-.003,.066,f+.001],[l-.003,eave,f+.001],[l-.003,eave,n-.001],home.side);
    Q([r+.003,.066,f+.001],[r+.003,.066,n-.001],[r+.003,eave,n-.001],[r+.003,eave,f+.001],home.side);
    // Raised board porch, steps, two slender painted posts with toe blocks.
    const p=l+.23,q=r-.22,front=f+.527;
    B((p+q)*.5,.076,f+.261,q-p,.131,.545,porch);
    for(let i=0;i<5;i++)Q([p,.143,f+.034+i*.093],[p,.143,f+.117+i*.093],
      [q,.143,f+.117+i*.093],[q,.143,f+.034+i*.093],i%2?0xdab593:0xe1bf9e);
    B(.014,.050,f+.635,.52,.095,.219,0xe1c29f);
    for(const xx of [p+.084,q-.084]){
      B(xx,idx===1?.849:.740,front-.046,.069,idx===1?1.418:1.200,.066,trim);
      B(xx,.191,front-.046,.095,.074,.091,milk);
      B(xx,.459,f+.267,.041,.029,.435,milk);
      B(xx,.300,f+.267,.034,.027,.435,milk);
    }
    const rt=idx===1?1.61:1.40;
    const fascia=(l:number,r:number)=>{
      // Near lean-to porch, one clean broad slope and painted fascia.
      Q([l,rt+.10,f-.067],[l,rt-.116,front+.095],[r,rt-.116,front+.095],[r,rt+.10,f-.067],home.roofOther);
      Q([r,rt-.116,front+.095],[l,rt-.116,front+.095],[l,rt-.171,front+.095],[r,rt-.171,front+.095],trim);
    };

    const E=eave+.015,frontRoof=f+.147,backRoof=n-.16,L=l-.161,R=r+.161;
    if(home.roof==="gable"){
      const h=E+.478;
      D([l,E,f+.003],[r,E,f+.003],[0,h-.026,f+.003],home.side);
      D([r,E,n-.003],[l,E,n-.003],[0,h-.026,n-.003],home.side);
      Q([L,E,frontRoof],[0,h,frontRoof],[0,h,backRoof],[L,E,backRoof],home.roofTint);
      Q([0,h,frontRoof],[R,E,frontRoof],[R,E,backRoof],[0,h,backRoof],home.roofOther);
      Q([L,E-.049,frontRoof+.002],[0,h-.046,frontRoof+.002],[0,h,frontRoof+.002],[L,E,frontRoof+.002],trim);
      Q([0,h-.046,frontRoof+.002],[R,E-.049,frontRoof+.002],[R,E,frontRoof+.002],[0,h,frontRoof+.002],trim);
      B(0,E+.155,f+.018,.222,.122,.034,trim);
      B(0,E+.155,f+.037,.158,.073,.012,0x8db2a6);
      fascia(l+.08,r-.086);
    }else if(home.roof==="shed"){
      const lH=E+.011,rH=E+.31;
      Q([r+.003,E,f],[r+.003,E,n],[r+.003,rH,n],[r+.003,rH,f],home.side);
      Q([l-.003,E,n],[l-.003,E,f],[l-.003,lH,f],[l-.003,lH,n],home.side);
      Q([l,E,f+.003],[r,E,f+.003],[r,rH,f+.003],[l,lH,f+.003],home.body);
      Q([r,E,n-.003],[l,E,n-.003],[l,lH,n-.003],[r,rH,n-.003],home.side);
      Q([L,lH,frontRoof],[R,rH,frontRoof],[R,rH,backRoof],[L,lH,backRoof],home.roofTint);
      Q([L,lH-.048,frontRoof+.002],[R,rH-.048,frontRoof+.002],[R,rH,frontRoof+.002],[L,lH,frontRoof+.002],trim);
      Q([R,rH-.035,backRoof],[R,rH-.035,frontRoof],[R,rH,frontRoof],[R,rH,backRoof],trim);
      fascia(l+.07,r-.055);
    }else{
      const h=E+.425, u=w*.281;
      Q([L,E,frontRoof],[R,E,frontRoof],[u,h,.04],[-u,h,.04],home.roofTint);
      Q([R,E,backRoof],[L,E,backRoof],[-u,h,.04],[u,h,.04],home.roofOther);
      D([R,E,frontRoof],[R,E,backRoof],[u,h,.04],home.roofOther);
      D([L,E,backRoof],[L,E,frontRoof],[-u,h,.04],home.roofOther);
      B(0,E-.014,frontRoof-.009,w+.332,.049,.049,trim);
      fascia(l+.06,r-.069);
    }
    const door=idx===1?.30:0, dy=.58;
    B(door,dy,f+.019,.410,.881,.054,trim);
    B(door,dy,f+.046,.310,.809,.018,home.door);
    B(door+.087,.598,f+.060,.034,.038,.016,brass);
    B(door,.822,f+.057,.201,.184,.019,0xabbdb3);
    // Each pane is inset inside its trim. The night-only colour overlays
    // are in front of opaque day glass but never in front of mullions.
    function window(u:number,y:number,width:number,h:number){
      B(u,y,f+.012,width+.065,h+.064,.041,trim);
      B(u,y,f+.038,width,h,.016,0x97aeb0);
      B(u,y,f+.059,.023,h,.014,milk);
      B(u,y,f+.060,width,.021,.017,milk);
      const aa=u-width/2+.005,bb=u+width/2-.005,y0=y-h/2+.006,y1=y+h/2-.004, zz=f+.049;
      for(const side of [-1,1]){
        const p=side===-1?aa:u+.014,r=side===-1?u-.014:bb;
        night.quad(P(p,y0,zz),P(r,y0,zz),P(r,y1,zz),P(p,y1,zz),
          side>0?amber:innerGlow,amber,warmTop,amber);
      }
      for(const side of [-1,1])B(u+side*(width/2+.082),y,f+.019,.090,h+.040,.032,home.shutter);
      // Sill shelf and choice of one pale flower shade, not decoration on every wall.
      B(u,y-h/2-.047,f+.072,width+.105,.044,.135,0xc1a385);
    }
    window(-w*.297,.90,idx===1?.48:.42,.48);
    if(idx!==1)window(w*.296,.90,.42,.48);
    else window(w*.299,.96,.262,.354);
    // A seaward side window makes the silhouettes read on low side views
    // and shares the same sparse amber night layer.
    const ss=idx===0?-1:1, xx=ss*(w/2+.008),sz=-.13;
    const x1=ss*(w/2+.012),x2=ss*(w/2+.024),x3=ss*(w/2+.031);
    const face=(b:PaintBatch,x:number,a:number,c:number,z1:number,z2:number,k:number)=>{
      const p=P(x,a,z1),q=P(x,c,z1),r=P(x,c,z2),s=P(x,a,z2);
      if(ss>0)b.quad(p,q,r,s,k);else b.quad(q,p,s,r,k);
    };
    face(earth,xx,.638,1.204,sz-.238,sz+.238,trim);
    face(earth,x1,.697,1.143,sz-.176,sz+.176,0x93abac);
    face(night,x2,.705,1.134,sz-.169,sz+.169,amber);
    face(earth,x3,.697,1.147,sz-.014,sz+.014,milk);
    // Simple low porch chair in the two opposite corners. Side props sit
    // off the actual entry-step axis; no loose towels floating above seats.
    const lounge=(u:number,towel:boolean)=>{
      const q=f+.262;
      for(const side of [-1,1]){
        B(u+side*.106,.202,q,.032,.118,.261,wood);
        B(u+side*.099,.287,q-.112,.025,.260,.036,wood);
      }
      B(u,.273,q,.224,.030,.222,milk);
      B(u,.386,q-.119,.221,.058,.029,home.cloth);
      B(u,.343,q-.119,.221,.031,.029,home.cloth);
      if(towel){
        const seam=u-.054;
        Q([seam-.060,.291,q-.057],[seam-.060,.291,q+.108],[seam+.073,.291,q+.108],[seam+.073,.291,q-.057],home.cloth);
        Q([seam-.060,.223,q+.118],[seam+.073,.223,q+.118],[seam+.073,.291,q+.113],[seam-.060,.291,q+.113],home.cloth);
        Q([seam-.062,.239,q+.120],[seam+.073,.239,q+.120],[seam+.073,.257,q+.119],[seam-.062,.257,q+.119],milk);
      }
    };
    if(idx!==1)lounge(idx===0?.65:-.67,true);
    if(idx===1){
      // Rolled striped towel and a short porch bench distinguish the surf hut.
      B(-.573,.253,f+.247,.438,.057,.163,0xf8dfc8);
      for(const xx of [-.73,-.412])B(xx,.202,f+.247,.045,.081,.147,wood);
      earth.geo(new T.CylinderGeometry(.043,.043,.195,8,1).rotateZ(PI/2).rotateY(a)
        .translate(...P(-.565,.321,f+.252)),home.cloth);
    }
  }
  houses.forEach(cottage);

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
