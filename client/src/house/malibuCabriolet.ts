import * as T from "three";
import type { PaintBatch } from "./malibu";

type P=[number,number,number];
const lerp=T.MathUtils.lerp;
const FUCHSIA=0xf45da5, ROSE=0xde4a92, BUBBLE=0xff82bc, HIGHLIGHT=0xffbadb;
const IVORY=0xffeedc, CHROME=0xfbe7e1, INK=0x4a3443, TIRE=0x493940, TAU=Math.PI*2;
export const MALIBU_CABRIOLET={
  x:3.63,z:9.4,grade:.055,angle:Math.PI,
  wheelRadius:.155,wheelX:[-.56,.54],wheelSide:.356,
  bay:{x0:2.46,x1:4.8,z0:8.77,z1:10.13},
} as const;

export function addMalibuCabriolet(earth:PaintBatch,_night?:PaintBatch):void {
  const {x,z,grade,angle,wheelRadius,wheelX,wheelSide,bay}=MALIBU_CABRIOLET;
  const c=Math.cos(angle),s=Math.sin(angle);
  const P=(u:number,y:number,v:number):P=>[x+c*u+s*v,grade+y,z-s*u+c*v];
  const qp=(A:P,B:P,C:P,D:P,k:number,kb=k,kc=k,kd=k)=>{
    earth.quad(P(...A),P(...B),P(...C),P(...D),k,kb,kc,kd);
  };
  const tp=(A:P,B:P,C:P,k:number,kb=k,kc=k)=>earth.tri(P(...A),P(...B),P(...C),k,kb,kc);
  const box=(u:number,y:number,v:number,w:number,h:number,d:number,k:number)=>earth.box(...P(u,y,v),w,h,d,k,angle);
  const tx=(g:T.BufferGeometry,k:number)=>{
    earth.geo(g.rotateY(angle).translate(x,grade,z),k);
  };
  const pipe=(a:P,b:P,r1:number,r2:number,k:number,n=6)=>{
    const A=new T.Vector3(...P(...a)),B=new T.Vector3(...P(...b)),v=B.clone().sub(A),L=v.length();
    const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.divideScalar(L));
    const o=A.lerp(B,.5);
    earth.geo(new T.CylinderGeometry(r2,r1,L,n,1,true).applyQuaternion(q).translate(o.x,o.y,o.z),k);
  };

  // A shallow, separate limestone parking pad abuts but never covers the
  // seaside road. Keep the full corridor from gate to promenade untouched.
  for(let i=0;i<6;i++)for(let j=0;j<3;j++){
    const l=lerp(bay.x0,bay.x1,i/6),r=lerp(bay.x0,bay.x1,(i+1)/6);
    const a=lerp(bay.z0,bay.z1,j/3),b=lerp(bay.z0,bay.z1,(j+1)/3);
    earth.quad([l,grade,a],[l,grade,b],[r,grade,b],[r,grade,a],
      [0xf2d7b2,0xf5deb9,0xf0d9b5,0xf6e0b8][(i+j*3)%4]!);
  }
  for(const [x0,x1,z0,z1] of [[bay.x0,bay.x1,bay.z0,bay.z0+.047],
    [bay.x0,bay.x0+.05,bay.z0+.047,bay.z1-.11],[bay.x1-.05,bay.x1,bay.z0+.047,bay.z1-.11]] as const)
    earth.box((x0+x1)/2,.046,(z0+z1)/2,x1-x0,.047,z1-z0,0xf3e3c8);
  // Fixed, diffuse contact tint; this is not a dynamic shadow pass.
  for(let i=0;i<16;i++){
    const a=i/16*TAU,b=(i+1)/16*TAU;
    tp([0,.0016,0],[.83*Math.cos(b),.0016,.48*Math.sin(b)],[.83*Math.cos(a),.0016,.48*Math.sin(a)],
      0xbca18f,0xdec1a4,0xdec1a4);
  }

  // Body shoulder follows the wheel arch; center panels drop into a short
  // useful sill. Each station follows the curved fenders, not a box chassis.
  const sections=[
    [-.925,.165,.217,.305,.268],[-.870,.253,.197,.366,.342],
    [-.772,.326,.194,.397,.378],[-.693,.374,.234,.408,.395],
    [-.56,.390,.313,.407,.398],[-.427,.365,.228,.389,.387],
    [-.33,.331,.130,.360,.364],[-.15,.323,.113,.362,.370],[.11,.331,.113,.374,.386],
    [.31,.360,.151,.393,.392],[.405,.387,.245,.411,.398],
    [.54,.400,.317,.421,.396],[.665,.390,.243,.414,.386],
    [.782,.342,.167,.389,.362],[.879,.270,.152,.352,.331],[.953,.180,.166,.311,.294],
  ] as const;
  type Section=(typeof sections)[number];
  for(let i=1;i<sections.length;i++)for(const side of [-1,1]){
    const A=sections[i-1]!,B=sections[i]!;
    const points=([u,w,low,top]:Section):[P,P,P,P]=>[
      [u,low,w*side*.946],[u,lerp(low,top,.63),w*side],
      [u,top-.013,w*side*.948],[u,top,w*side*.843],
    ];
    const a=points(A),b=points(B);
    const sw=[ROSE,FUCHSIA,BUBBLE,HIGHLIGHT];
    for(let j=0;j<3;j++){
      // The light band runs along the curve and is built into the same mesh.
      if(side>0)qp(a[j]!,b[j]!,b[j+1]!,a[j+1]!,sw[j]!,sw[j]!,sw[j+1]!,sw[j+1]!);
      else qp(b[j]!,a[j]!,a[j+1]!,b[j+1]!,sw[j]!,sw[j]!,sw[j+1]!,sw[j+1]!);
    }
  }
  // Bonnet and trunk are independent; middle absolutely remains roofless.
  function panels(first:number,last:number){
    const curve=(q:Section,t:number):P=>{
      const [u,w,_b,shoulder,crown]=q;
      return [u,lerp(shoulder,crown,1-Math.abs(t)**1.45),w*.845*t];
    };
    const spans=[-1,-.78,-.4,0,.4,.78,1],col=[BUBBLE,HIGHLIGHT,BUBBLE,0xff94c4,0xff9fcc,HIGHLIGHT,BUBBLE];
    for(let i=first+1;i<=last;i++)for(let j=1;j<spans.length;j++){
      const a=sections[i-1]!,b=sections[i]!,l=spans[j-1]!,r=spans[j]!;
      qp(curve(a,l),curve(a,r),curve(b,r),curve(b,l),col[j-1]!,col[j]!,col[j]!,col[j-1]!);
    }
  }
  panels(0,6);panels(9,sections.length-1);
  const caps=[sections[0]!,sections.at(-1)!];
  for(const [i,[u,w,low,top]] of caps.entries()){
    const a:P=[u,low,-w*.92],b:P=[u,low,w*.92],C:P=[u,top,w*.85],d:P=[u,top,-w*.85];
    if(i===0)qp(a,b,C,d,FUCHSIA);else qp(b,a,d,C,FUCHSIA);
  }
  // Open cabin bucket, ivory upholstery and a visible wheel at the front.
  box(-.002,.210,0,.665,.093,.52,0x965673);
  for(const sign of [-1,1]){
    box(-.073,.270,.276*sign,.61,.10,.10,0xe289ac);
    const seat=.133*sign;
    box(-.073,.264,seat,.245,.081,.226,IVORY);
    tx(new T.BoxGeometry(.058,.261,.232).rotateZ(.16).translate(-.194,.365,seat),0xf9d7c6);
    tx(new T.BoxGeometry(.027,.169,.205).rotateZ(.16).translate(-.157,.364,seat),IVORY);
    box(-.205,.493,seat,.062,.051,.166,0xffeadb);
    for(const se of [-.047,.048]){
      qp([-.115,.306,seat+se],[-.112,.306,seat+se+.007],[.035,.306,seat+se+.007],[.035,.306,seat+se],0xe7beae);
    }
    // Door handle and small forward mirror.
    pipe([-.10,.345,sign*.332],[-.027,.348,sign*.331],.011,.011,CHROME,5);
    pipe([.225,.362,sign*.336],[.222,.432,sign*.417],.012,.012,CHROME,4);
    tx(new T.OctahedronGeometry(1).scale(.055,.030,.033).translate(.218,.436,.417*sign),CHROME);
  }
  box(.254,.369,0,.114,.104,.565,0xe99cae);
  tx(new T.TorusGeometry(.063,.008,4,12).rotateY(Math.PI/2).translate(.182,.421,.132),0xad6b72);
  box(.181,.418,.132,.012,.017,.087,CHROME);
  pipe([.187,.421,.132],[.256,.363,.132],.013,.013,CHROME,5);

  // Bright blue-glass glints painted as a thin windshield panel; two-sided
  // from all orbit angles while remaining in the one opaque paint batch.
  const W1:P=[.301,.426,-.302],W2:P=[.301,.426,.302],W3:P=[.222,.606,.247],W4:P=[.222,.606,-.247];
  qp(W1,W2,W3,W4,0xaed7d6,0x7eacb8,0xceebea,0xf1efef);
  qp(W2,W1,W4,W3,0xa8ccd2,0x91bdc7,0xf4f0eb,0xbae3df);
  for(const [A,B] of [[W1,W2],[W2,W3],[W3,W4],[W4,W1]] as const)pipe(A,B,.009,.009,CHROME,5);

  // Four fully modeled whitewall tires, with their lowest vertex on the bay.
  const face=(u:number,y:number,v:number,rr:number,n:number,k:number,sign:number)=>{
    for(let i=0;i<n;i++){
      const a=i/n*TAU,b=(i+1)/n*TAU,A:P=[u+rr*Math.cos(a),y+rr*Math.sin(a),v],B:P=[u+rr*Math.cos(b),y+rr*Math.sin(b),v];
      if(sign>0)tp([u,y,v],A,B,k);else tp([u,y,v],B,A,k);
    }
  };
  const N=12;
  for(const u of wheelX)for(const side of [-1,1]){
    const inward=side*(wheelSide-.058),outward=side*(wheelSide+.061);
    const edge=(a:number,r:number,v:number):P=>[u+r*Math.cos(a),wheelRadius+r*Math.sin(a),v];
    for(let i=0;i<N;i++){
      const a=i/N*TAU,b=(i+1)/N*TAU;
      const A=edge(a,wheelRadius,inward),B=edge(b,wheelRadius,inward),C=edge(b,wheelRadius,outward),D=edge(a,wheelRadius,outward);
      if(side>0)qp(A,B,C,D,TIRE);else qp(B,A,D,C,TIRE);
    }
    face(u,wheelRadius,outward,wheelRadius,N,TIRE,side);
    face(u,wheelRadius,outward+.0016*side,.128,N,IVORY,side);
    face(u,wheelRadius,outward+.0032*side,.078,N,0xb88c96,side);
    face(u,wheelRadius,outward+.0048*side,.045,8,CHROME,side);
    face(u,wheelRadius,outward+.0064*side,.017,6,ROSE,side);
  }
  // Narrow chrome bumpers, grille, satin enamel lamps and a tiny emblem.
  for(const f of [-1,1]){
    const xx=f<0?-.916:.951;
    const a:P=[xx-f*.043,.183,-.219],b:P=[xx+f*.020,.188,-.121],c:P=[xx+f*.024,.190,.125],d:P=[xx-f*.049,.183,.233];
    for(const [A,B] of [[a,b],[b,c],[c,d]] as const)pipe(A,B,.021,.021,CHROME,6);
  }
  box(.958,.238,0,.016,.088,.285,0x845d70);
  for(let i=0;i<5;i++)box(.969,.207+i*.015,0,.010,.006,.252,CHROME);
  for(const side of [-1,1]){
    tx(new T.OctahedronGeometry(1).scale(.034,.039,.045).translate(.854,.323,.215*side),0xdfb9b8);
    tx(new T.OctahedronGeometry(1).scale(.032,.033,.036).translate(.888,.325,.217*side),0xffedd1);
    tx(new T.OctahedronGeometry(1).scale(.020,.038,.035).translate(-.896,.307,.209*side),0xe26183);
  }
  tx(new T.OctahedronGeometry(1).scale(.027,.009,.029).translate(.875,.339,0),0xffe4bd);
}
