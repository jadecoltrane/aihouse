import * as T from "three";
import type { PaintBatch } from "./malibu";

type P=[number,number,number];
const WHITE=0xfff7e7, PINK=0xfb85b1, MINT=0xa3dfcb, MINT_DARK=0x4da996;
const TEAL=0x369395, WARM=0xffd7a1, WOOD=0xc9926f;

/** Grade and protected walk align with the existing square. All scenery is
 * emitted into the two parent batches, so nothing adds an individual draw. */
export const SHOP_PLAZA = {
  ice: { x:-4.28, z:16.54 },
  surf: { x:5.84, z:13.20 },
  truck: { x:-1.54, z:13.45, wheelBase:1.62 },
} as const;

export function addVillageShops(earth:PaintBatch,night:PaintBatch) {
  const box=(cx:number,y:number,cz:number,w:number,h:number,d:number,k:number)=>
    earth.box(cx,y,cz,w,h,d,k);
  // Front surfaces face toward the villa (north / -Z), not the back beach.
  const front=(batch:PaintBatch,x:number,y:number,z:number,w:number,h:number,k:number)=>
    batch.quad([x-w/2,y-h/2,z],[x-w/2,y+h/2,z],[x+w/2,y+h/2,z],[x+w/2,y-h/2,z],k);
  const post=(x:number,z:number,y:number,k=WHITE)=>box(x,(y+.06)/2,z,.073,y-.06,.074,k);
  const pavement=(x:number,z:number,w:number,d:number,y=.047,k=0xf7e1b6)=>
    earth.quad([x-w/2,y,z-d/2],[x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2],k);
  const disc=(x:number,y:number,z:number,r:number,depth:number,k:number,n=12)=>
    earth.geo(new T.CylinderGeometry(r,r,depth,n).rotateX(Math.PI/2).translate(x,y,z),k);
  const bulbs=(x:number,y:number,z:number,w:number)=>{
    for(let i=0;i<5;i++){
      const sx=x+(i/4-.5)*w;
      night.ball(sx,y-.031*Math.sin(i*Math.PI/4),z,.027,.027,.026,i%2===0?WARM:0xffb783,0);
    }
  };
  const glass=(x:number,y:number,z:number,w:number,h:number,lit:boolean)=>{
    front(earth,x,y,z,w,h,0x75958b);
    // Same depth-separated inset, geometry cropped below lintels.
    if(lit) front(night,x,y,z-.002,w*.93,h*.92,WARM);
  };

  // Strawberry-striped gelato kiosk. Two-sided scoop totem reads in orbit.
  {
    const {x,z}=SHOP_PLAZA.ice;
    pavement(x,z+.08,2.55,1.35);
    box(x,.115,z,2.25,.142,1.36,0xf5d9ca);
    box(x,.81,z+.60,2.17,1.56,.115,0xffe3d5);
    box(x-.99,.79,z+.14,.105,1.48,.87,0xf8c1b8);
    box(x+.99,.79,z+.14,.105,1.48,.87,0xf8d1c0);
    post(x-.96,z-.57,1.58);post(x+.96,z-.57,1.58);
    box(x,.42,z-.58,1.96,.64,.20,0xf3a7be);
    box(x,.77,z-.61,2.05,.11,.37,WHITE);
    box(x,1.54,z,2.22,.10,1.28,0xffc0cf);
    // Fabric slopes down to the storefront; the scallop tips stay above the path.
    for(let i=0;i<7;i++){
      const l=x-1.18+i*.337,r=l+.337,m=(l+r)/2,k=i%2===0?PINK:WHITE;
      earth.quad([l,1.68,z+.70],[r,1.68,z+.70],[r,1.50,z-.86],[l,1.50,z-.86],k);
      front(earth,m,1.451,z-.862,.337,.098,k);
      earth.tri([l,1.405,z-.863],[m,1.367,z-.863],[r,1.405,z-.863],k);
    }
    // A second fascia reads from the ocean side; storefront still faces the path.
    for(let i=0;i<7;i++){
      const bx=x-1.01+i*.337;
      box(bx,1.424,z+.665,.325,.179,.022,i%2===0?PINK:WHITE);
    }
    box(x,1.526,z+.674,2.34,.040,.030,WHITE);
    const zz=z+.16;
    earth.tube([x,1.70,zz],[x,2.042,zz],.047,.205,0xd39460,9);
    earth.ball(x,2.16,zz,.245,.245,.239,0xfd92b1,0);
    earth.ball(x+.106,2.32,zz-.016,.154,.153,.16,0xfff4dd,0);
    earth.ball(x+.144,2.46,zz,.058,.055,.053,0xe64f78,0);
    // Counter cooler with supported bins and utensil queue.
    box(x-.36,.86,z-.38,.97,.17,.38,0xaed4ca);
    box(x-.36,.959,z-.38,1.02,.055,.42,WHITE);
    for(const [i,k] of [0xfda4b8,0xc1e6b8,0xffe09f].entries()){
      const u=x-.66+.30*i;
      box(u,.995,z-.36,.245,.039,.28,0xe9f3e7);
      earth.ball(u,1.027,z-.36,.095,.049,.091,k,0);
    }
    // Shelf and glass in front of the opaque back, not floating in the opening.
    glass(x+.27,1.135,z+.53,.88,.48,true);
    box(x+.27,.894,z+.483,.98,.062,.122,WHITE);
    bulbs(x,1.408,z-.85,1.7);

    // Tables and shell seats are west of the walk stub; they never span it.
    const sx=x-1.76,sz=z-.27;
    pavement(sx,sz,1.37,1.43,.049);
    earth.tube([sx,.055,sz],[sx,.454,sz],.076,.039,WOOD,6);
    earth.geo(new T.CylinderGeometry(.254,.254,.059,10).translate(sx,.489,sz),WHITE);
    for(const side of [-1,1]){
      const q=sz+.51*side;
      for(const u of [-1,1])box(sx+u*.095,.155,q,.032,.216,.195,WHITE);
      box(sx,.28,q,.255,.047,.236,side===1?PINK:MINT);
      box(sx,.40,q+.11*side,.253,.246,.035,side===1?PINK:MINT);
    }
  }

  // Surf hut: mint parapet, blue cab, three candy-colored rental boards.
  {
    const {x,z}=SHOP_PLAZA.surf;
    pavement(x+.05,z-.21,3.07,1.72);
    box(x,.098,z,2.15,.108,1.29,0xedd3a7);
    box(x,.75,z+.55,2.08,1.31,.11,0xd3e8d4);
    box(x-.98,.73,z+.065,.112,1.32,1.09,0x9cd3c1);
    box(x+.98,.73,z+.065,.112,1.32,1.09,0x9cd3c1);
    post(x-.95,z-.56,1.43,MINT_DARK);post(x+.95,z-.56,1.43,MINT_DARK);
    box(x,1.42,z,2.30,.124,1.34,WHITE);
    box(x,1.52,z-.61,2.28,.142,.18,TEAL);
    // Open goods window; distant lit bar stays behind the threshold.
    box(x+.235,.44,z-.55,1.29,.71,.18,MINT);
    box(x+.235,.813,z-.57,1.41,.080,.285,WHITE);
    glass(x+.14,1.140,z+.48,1.52,.393,true);
    box(x-.56,.64,z+.22,.45,1.02,.13,TEAL);
    bulbs(x,1.334,z-.66,1.94);
    // Two-sided wave badge.
    disc(x,1.730,z-.48,.266,.105,0xcaf1de,12);
    for(const side of [-1,1]){
      const k=z-.48+side*.055;
      const a:P=[x-.168,1.705,k],b:P=[x-.079,1.81,k],c:P=[x+.060,1.836,k],
        d:P=[x+.162,1.735,k],e:P=[x+.010,1.755,k],f:P=[x-.040,1.690,k];
      if(side<0){earth.tri(a,b,f,TEAL);earth.quad(b,c,d,e,TEAL);earth.tri(b,e,f,TEAL);}
      else{earth.tri(a,f,b,TEAL);earth.quad(b,e,d,c,TEAL);earth.tri(b,f,e,TEAL);}
    }
    const board=(cx:number,base:number,bz:number,h:number,k:number,stripe:number,tilt:number,rake=.22)=>{
      const left:P[]=[],right:P[]=[];
      const widths=[.033,.092,.151,.157,.127,.065,.004];
      for(let i=0;i<widths.length;i++){
        const t=i/(widths.length-1),v=cx+(t-.5)*tilt,w=widths[i]!;
        left.push([v-w,base+h*t,bz+rake*t]);right.push([v+w,base+h*t,bz+rake*t]);
      }
      const back=(p:P):P=>[p[0],p[1],p[2]+.049];
      for(let i=1;i<widths.length;i++){
        const a=left[i-1]!,b=left[i]!,c=right[i]!,d=right[i-1]!,t=i===3?stripe:k;
        earth.quad(a,b,c,d,t);
        earth.quad(back(a),back(d),back(c),back(b),t);
        earth.quad(a,back(a),back(b),b,t);
        earth.quad(d,c,back(c),back(d),t);
      }
      earth.quad(left[0]!,right[0]!,back(right[0]!),back(left[0]!),k);
      const j=widths.length-1;
      earth.quad(left[j]!,back(left[j]!),back(right[j]!),right[j]!,k);
    };
    box(x+1.038,.16,z-.52,1.10,.135,.51,WOOD);
    box(x+1.038,.72,z-.27,1.08,.067,.07,WOOD);
    board(x+.695,.24,z-.71,1.19,0xffb5c5,WHITE,-.14);
    board(x+1.086,.24,z-.67,1.37,0x92d9c8,WHITE,.05);
    board(x+1.471,.24,z-.58,1.15,0xfbd59e,0xff94ba,.18);
    earth.geo(new T.TorusGeometry(.193,.062,6,12).translate(x-.67,.85,z-.722),0xfb8aa9);
    // A pair of actual sample boards hangs onto the rear display brackets.
    box(x-.175,.790,z+.648,.93,.071,.101,WHITE);
    box(x-.175,.873,z+.605,.88,.061,.065,TEAL);
    board(x-.35,.417,z+.657,.90,0xf5bfce,WHITE,-.255,.005);
    board(x+.055,.417,z+.686,.84,0x8cdcc0,WHITE,.26,-.014);

  }

  // A vintage van parked on its own bay, parallel to rather than on the avenue.
  {
    const {x,z,wheelBase}=SHOP_PLAZA.truck;
    pavement(x,z,2.72,1.34,.048,0xf3d9ac);
    box(x,.45,z,2.16,.47,.94,MINT);
    box(x+.77,.776,z,.61,.65,.96,MINT);
    // Rounded cab shoulders and white roof surface.
    earth.geo(new T.CylinderGeometry(.26,.26,.976,8,1,false,0,Math.PI)
      .rotateX(Math.PI/2).translate(x+.79,1.096,z),MINT);
    box(x-.24,1.02,z,1.77,.81,.96,WHITE);
    const roofZ=.465;
    box(x-.25,1.46,z,1.68,.115,roofZ*2,WHITE);
    for(const s of [-1,1]){
      box(x-.25,1.396,z+s*.487,1.64,.10,.06,WHITE);
      box(x+.82,.973,z+s*.486,.393,.289,.028,0x639798);
      box(x-.952,.694,z+s*.486,.105,.355,.026,0xf1c4a7);
      if(s>0){
        box(x-.30,1.054,z+.488,1.12,.408,.022,0xf6c0cc);
        box(x-.30,.853,z+.505,1.14,.049,.032,WHITE);
        disc(x-.30,1.086,z+.505,.117,.024,0xffedcc,10);
      }
    }
    box(x+1.084,.945,z,.036,.242,.69,0x74aaac);
    box(x-.22,.792,z-.498,1.10,.060,.185,0xffc5bf);
    glass(x-.22,1.073,z-.489,.97,.37,true);
    front(earth,x-.22,1.306,z-.506,1.13,.116,0xf3a5b3);
    box(x-1.092,.300,z,.152,.103,.932,0xf6e2bf);
    box(x+1.142,.306,z,.16,.094,.917,0xf6e2bf);
    for(const s of [-1,1]){
      earth.ball(x+1.092,.487,z+s*.330,.069,.073,.079,0xffe5b0,0);
      night.ball(x+1.135,.488,z+s*.330,.027,.050,.055,0xffd299,0);
      for(const u of [-1,1]){
        const xx=x-.02+u*wheelBase/2;
        disc(xx,.245,z+s*.456,.204,.103,0x56494a,10);
        disc(xx,.245,z+s*.512,.116,.021,WHITE,10);
        disc(xx,.245,z+s*.525,.049,.01,MINT_DARK,8);
      }
    }
    // Tiny sundae icon, carried by its roof mounting plaque.
    box(x-.357,1.543,z,.37,.112,.16,PINK);
    earth.tube([x-.357,1.595,z],[x-.357,1.769,z],.062,.106,0xe5ac78,8);
    earth.ball(x-.357,1.816,z,.151,.137,.145,0xffa7bd,0);
  }
}
