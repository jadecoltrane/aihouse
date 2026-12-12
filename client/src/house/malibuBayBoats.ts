import * as T from "three";
import type { PaintBatch } from "./malibu";

type Point=[number,number,number];
const ivory=0xfff9ed, rose=0xf681a2, timber=0xcc9167, brass=0xe9b477, warm=0xffd49b;
export const BAY_BOATS=[
  {kind:"sloop",x:-8.76,z:-21.99,angle:-.36,scale:1},
  {kind:"launch",x:14.04,z:-22.85,angle:Math.PI+.45,scale:1.15},
] as const;

/** The two lee coves, not the two existing marinas. Everything shares
 * the coastal draws; the reflection fragments turn off with their lamps. */
export function addBayBoats(earth:PaintBatch,water:PaintBatch,night:PaintBatch,tide:number){
  for(const {kind,x,z,angle,scale} of BAY_BOATS){
    const c=Math.cos(angle),s=Math.sin(angle);
    const p=(u:number,h:number,v=0):Point=>[x+scale*(u*c-v*s),tide+scale*h,z+scale*(u*s+v*c)];
    const lamp=(a:Point,r:number)=>night.geo(new T.OctahedronGeometry(r).translate(...a),warm);
    const rail=(a:Point,b:Point,r=.014)=>earth.tube(a,b,r,r,brass,4,true);

    // Flared topsides rising to a pointed stem. The lower chine stays
    // underwater around the full perimeter, including the transom.
    const hull=[[1.18,0],[.66,.351],[.04,.413],[-.72,.371],[-1,.282],
      [-1,-.282],[-.72,-.371],[.04,-.413],[.66,-.351]] as const;
    function ring(i:number,height:number,k:number){
      const [u,v]=hull[i%hull.length]!;
      return p(u*k,height+Math.max(u-.55,0)*.09,v*k);
    }
    hull.forEach((_,i)=>{
      const j=i+1,a=ring(i,.27,1),b=ring(j,.27,1),l=ring(i,.198,.955),r=ring(j,.198,.955);
      earth.quad(ring(i,-.094,.75),l,r,ring(j,-.094,.75),kind==="sloop"?ivory:0xffbed5);
      earth.quad(l,a,b,r,kind==="sloop"?0x57afbd:rose);
      earth.tri(p(0,.27),b,a,ivory);
    });
    for(const side of [-1,1]){
      const a=p(-.81,.005,side*.306),b=p(-1.9,.005,side*.55),d=p(-1.36,.005,side*.332);
      if(side>0)water.tri(a,d,b,0xe2ffed,0x8ce4e3,0x5ed1e0);
      else water.tri(a,b,d,0xe2ffed,0x5ed1e0,0x8ce4e3);
    }

    if(kind==="sloop"){
      rail(p(-.055,.267),p(-.055,2.49),.021);
      rail(p(-.84,.45,.038),p(-.055,.45));
      // Curved panels have two windings for the fully orbitable view.
      for(const side of [-1,1]){
        const foot=side>0?.92:-.825,head=side>0?2.19:2.39;
        const panel=(t:number,left:boolean):Point=>{
          const mast=-.055+.017*side;
          return p(mast+(left?0:(foot-mast)*(1-t)),.462+(head-.462)*t,
            left?0:side*(.033*(1-t)+.13*Math.sin(Math.PI*t)));
        };
        for(const [lo,hi] of [[0,.105],[.105,.49],[.49,1]] as const){
          const a=panel(lo,true),b=panel(lo,false),d=panel(hi,true),e=panel(hi,false);
          const tint=lo===0?(side<0?rose:0x9eddd5):ivory;
          earth.tri(a,b,d,tint);earth.tri(a,d,b,tint);
          if(hi<1){earth.tri(b,e,d,tint);earth.tri(b,d,e,tint);}
        }
      }
      const a=p(-.055,2.48),b=p(-.055,2.333),d=p(-.419,2.416,.053);
      earth.tri(a,b,d,rose);earth.tri(a,d,b,rose);
      lamp(p(-.055,2.49),.044);lamp(p(.88,.302),.045);
    }else{
      // A low cabin cruiser with a wraparound raked windshield and rose hardtop.
      const corners=[[-.56,-.278],[.51,-.278],[.51,.278],[-.56,.278]] as const;
      const cabin=(i:number,h:number,width:number,nose:number)=>{
        const [u,v]=corners[i%4]!;
        return p(u>0?nose:u,h,width*v);
      };
      for(let i=0;i<4;i++){
        const j=i+1;
        const band=(h:number,w:number,n:number,H:number,W:number,N:number,k:number)=>
          earth.quad(cabin(i,h,w,n),cabin(i,H,W,N),cabin(j,H,W,N),cabin(j,h,w,n),k);
        band(.27,1.11,.63,.42,1,.494,ivory);
        band(.42,1,.494,.66,.86,.261,0x4589a2);
        band(.66,.86,.261,.713,.99,.339,rose);
      }
      earth.quad(cabin(0,.713,.99,.339),cabin(3,.713,.99,.339),cabin(2,.713,.99,.339),cabin(1,.713,.99,.339),ivory);
      for(const side of [-1,1]){
        rail(p(-.53,.417,side*.278),p(-.53,.674,side*.239),.02);
        rail(p(.018,.417,side*.278),p(.018,.674,side*.239),.019);
        rail(p(.667,.282,side*.316),p(.667,.445,side*.316));
        rail(p(.667,.445,side*.316),p(1.109,.455));
        lamp(p(-.554,.688,side*.269),.044);
        const a=p(-.452,.452,side*.277),b=p(-.452,.624,side*.252);
        const d=p(-.107,.452,side*.277),e=p(-.107,.624,side*.252);
        if(side>0)night.quad(a,d,e,b,warm);else night.quad(a,b,e,d,warm);
      }
      rail(p(1.109,.314),p(1.109,.455));lamp(p(1.109,.455),.041);
      earth.box(...p(-.788,.329),.28*scale,.117*scale,.50*scale,timber,-angle);
    }

    // Four broken pin-light streaks, feathered into the sea toward the villa.
    const len=Math.hypot(x,z),dx=x/len,dz=z/len;
    for(let j=0;j<4;j++){
      const gap=.58*scale+j*.19,drift=.063*Math.sin(j*4+angle),w=.25-.027*j;
      const pt=(a:number,b:number):Point=>[x-dx*(gap-b)-dz*(a+drift),tide+.009,z-dz*(gap-b)+dx*(a+drift)];
      const rim=[pt(-w,0),pt(0,-.052),pt(w,0),pt(.026,.058)];
      const edge=0x275274,center=new T.Color(0xf4be92).lerp(new T.Color(edge),.14+.14*j);
      for(let i=0;i<4;i++)night.tri(pt(0,0),rim[i]!,rim[(i+1)%4]!,center,edge,edge);
    }
  }
}
