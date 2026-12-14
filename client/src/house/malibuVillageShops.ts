import * as T from "three";
import type { PaintBatch } from "./malibu";

type P=[number,number,number];
const WHITE=0xfff7ef, PINK=0xe5b6c8, MINT=0xc2ddcf, MINT_DARK=0x91b5a3; // PINK desaturated to Morandi pale pink (2026-12-14)
const TEAL=0x7ba7a5, WARM=0xffdca8, WOOD=0xcba07e;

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

  // Gelato kiosk, desaturated to the manor palette (Jade 2026-12-14):
  // cream white / Morandi pale pink / sage awning, softer body pinks.
  // Two-sided scoop totem reads in orbit.
  {
    const {x,z}=SHOP_PLAZA.ice;
    const AWNING=[WHITE,0xe7c5d3,0xb6d0c3] as const; // cream / Morandi pink / sage
    pavement(x,z+.08,2.55,1.35);
    box(x,.115,z,2.25,.142,1.36,0xf5d9ca);
    box(x,.81,z+.60,2.17,1.56,.115,0xffe3d5);
    box(x-.99,.79,z+.14,.105,1.48,.87,0xf8c1b8);
    box(x+.99,.79,z+.14,.105,1.48,.87,0xf8d1c0);
    post(x-.96,z-.57,1.58);post(x+.96,z-.57,1.58);
    box(x,.42,z-.58,1.96,.64,.20,0xe7c6cb);
    box(x,.77,z-.61,2.05,.11,.37,WHITE);
    box(x,1.54,z,2.22,.10,1.28,0xf0dade);
    // Fabric slopes down to the storefront; the scallop tips stay above the path.
    for(let i=0;i<7;i++){
      const l=x-1.18+i*.337,r=l+.337,m=(l+r)/2,k=AWNING[i%3]!;
      earth.quad([l,1.68,z+.70],[r,1.68,z+.70],[r,1.50,z-.86],[l,1.50,z-.86],k);
      front(earth,m,1.451,z-.862,.337,.098,k);
      earth.tri([l,1.405,z-.863],[m,1.367,z-.863],[r,1.405,z-.863],k);
    }
    // A second fascia reads from the ocean side; storefront still faces the path.
    for(let i=0;i<7;i++){
      const bx=x-1.01+i*.337;
      box(bx,1.424,z+.665,.325,.179,.022,AWNING[i%3]!);
    }
    box(x,1.526,z+.674,2.34,.040,.030,WHITE);
    const zz=z+.16;
    earth.tube([x,1.70,zz],[x,2.042,zz],.047,.205,0xd39460,9);
    earth.ball(x,2.16,zz,.245,.245,.239,0xf0a7bb,0);
    earth.ball(x+.106,2.32,zz-.016,.154,.153,.16,0xfff4dd,0);
    earth.ball(x+.144,2.46,zz,.058,.055,.053,0xcf7285,0);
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
    const blush=0xf0ced8, rose=0xdc8ca4, glassBlue=0x88b8c0, gold=0xe2be88;
    const point=(u:number,h:number,v:number):P=>[x+u,h,z+v];
    // Horizontally loft rounded rectangles for a rolled roof, moulded
    // waist and matching cab. No hidden lids between successive sections.
    type Section=[y:number,left:number,right:number,depth:number,radius:number,colour:number];
    const coachwork=(sections:Section[])=>{
      let prev:P[]=[];
      for(const [y,left,right,d,r,k] of sections){
        const ring:P[]=[];
        for(let i=0;i<4;i++)for(let j=0;j<=3;j++){
          const a=(i+j/3)*Math.PI/2;
          ring.push(point((i===0||i===3?right-r:left+r)+r*Math.cos(a),y,
            (i<2?d-r:r-d)+r*Math.sin(a)));
        }
        ring.forEach((p,i)=>{
          const j=(i+1)%ring.length;
          if(prev.length)earth.quad(prev[i]!,p,ring[j]!,prev[j]!,k);
          else earth.tri(point((left+right)/2,y,0),p,ring[j]!,k);
        });
        prev=ring;
      }
      const [y,l,r]=sections[sections.length-1]!;
      prev.forEach((p,i)=>earth.tri(point((l+r)/2,y,0),prev[(i+1)%prev.length]!,p,WHITE));
    };
    coachwork([
      [.214,-1.07,1.07,.424,.14,MINT_DARK],[.276,-1.14,1.14,.476,.16,MINT],
      [.670,-1.14,1.14,.476,.16,MINT],[.702,-1.14,1.14,.478,.16,blush],
      [.734,-1.13,1.13,.473,.15,WHITE],
    ]);
    coachwork([
      [.733,-1.13,.481,.473,.15,WHITE],[1.375,-1.13,.481,.473,.15,WHITE],
      [1.417,-1.146,.494,.491,.16,rose],[1.483,-1.124,.474,.469,.16,blush],
      [1.54,-1.062,.411,.402,.13,blush],[1.556,-.99,.353,.332,.11,WHITE],
    ]);
    coachwork([
      [.733,.37,1.13,.467,.14,WHITE],[.803,.37,1.13,.467,.14,MINT],
      [1.161,.37,1.075,.467,.14,WHITE],[1.198,.37,1.089,.478,.15,blush],
      [1.267,.37,1.05,.416,.14,WHITE],[1.30,.37,.986,.33,.12,WHITE],
    ]);
    // Raked split windscreen, ivory mullion, chrome grille and bumpers.
    for(const s of [-1,1]){
      const a=s*.31,b=s*.012;
      const pane=(v:number,t:number)=>point(1.133-.047*t,.816+.314*t,v);
      earth.quad(pane(Math.min(a,b),0),pane(Math.min(a,b),1),pane(Math.max(a,b),1),pane(Math.max(a,b),0),glassBlue,0xa3dfe5,0xa3dfe5,glassBlue);
      box(x+.719,.971,z+s*.468,.389,.31,.013,glassBlue);
      box(x+.571,.746,z+s*.485,.117,.024,.028,gold);
      box(x+.969,1.034,z+s*.505,.035,.035,.124,WHITE);
      box(x+.973,1.023,z+s*.575,.074,.13,.048,blush);
      earth.ball(x+1.139,.531,z+s*.321,.059,.081,.081,gold);
      earth.ball(x+1.169,.531,z+s*.321,.047,.064,.064,WHITE);
      night.ball(x+1.183,.531,z+s*.321,.040,.056,.056,WARM);
      box(x-1.141,.475,z+s*.308,.028,.106,.074,rose);
      box(x+s*1.142,.300,z,.14,.085,.87,WHITE);
      for(const u of [-1,1]){
        const xx=x-.02+u*wheelBase/2;
        disc(xx,.249,z+s*.461,.201,.116,0x574751,16);
        disc(xx,.249,z+s*.519,.145,.022,WHITE,16);
        disc(xx,.249,z+s*.532,.106,.012,blush,12);
        earth.ball(xx,.249,z+s*.535,.058,.058,.029,gold);
      }
    }
    for(const h of [.463,.524,.585])box(x+1.143,h,z,.022,.019,.326,WHITE);
    const cx=x-.32;
    // A shallow inset display and a matching beach-side souvenir panel.
    box(cx,1.043,z-.481,1.27,.556,.039,blush);
    glass(cx,1.057,z-.504,1.198,.459,true);
    box(cx,.802,z-.598,1.404,.075,.276,WHITE);
    box(cx,.786,z-.737,1.402,.031,.013,rose);
    box(cx,1.066,z+.476,1.236,.495,.024,blush);
    for(const s of [-1,1]){
      box(cx+s*.662,1.101,z-.488,.045,.590,.056,gold);
      box(cx+s*.379,1.068,z+.493,.328,.358,.018,glassBlue);
      box(cx+s*.379,1.225,z+.507,.369,.056,.04,WHITE);
    }
    // Sugared cupcakes on fluted cases, a cherry and two soda cups.
    for(const [i,k] of [rose,WHITE,MINT].entries()){
      const u=cx-.432+i*.208;
      earth.tube([u,.84,z-.62],[u,.933,z-.62],.059,.084,0xe6ae77,8);
      earth.ball(u,.955,z-.62,.084,.070,.084,k);
      earth.ball(u,1.022,z-.62,.027,.027,.027,0xe94976);
    }
    for(const u of [cx+.202,cx+.40]){
      earth.tube([u,.84,z-.605],[u,1.022,z-.605],.054,.073,u>cx+.30?blush:MINT,8);
      earth.ball(u,1.02,z-.605,.075,.036,.075,WHITE);
      earth.tube([u,1.04,z-.605],[u+.033,1.129,z-.605],.011,.011,rose,5,true);
    }
    // Slim stripes roll over the edge into individual half-round scallops.
    for(let i=0;i<13;i++){
      const w=.111,l=cx-6.5*w+i*w,r=l+w,k=i%2?WHITE:0xe2a0b4;
      const p=(u:number,h:number,d:number):P=>[u,h,z-d];
      const a=p(l,1.411,.478),b=p(r,1.411,.478),c=p(r,1.309,.835),d=p(l,1.309,.835);
      earth.quad(a,b,c,d,k);earth.quad(d,c,b,a,k);
      const mid=p(l+w/2,1.309,.835);
      const hem=(j:number)=>p(l+w*j/4,1.266-.042*Math.sin(Math.PI*j/4),.835);
      earth.tri(mid,hem(0),d,k);
      for(let j=0;j<4;j++)earth.tri(mid,hem(j+1),hem(j),k);
      earth.tri(mid,c,hem(4),k);
    }
    // Enamel heart on both sides of the sign, also on the rear panel.
    const heart=(batch:PaintBatch,y:number,v:number,s:number,size:number,k:number)=>{
      const rim=[ [0,.51],[.31,.88],[.73,.85],[.97,.54],[.93,.13],[.59,-.37],[0,-.94] ] as const;
      const o=point(-.32,y,v);
      for(const dir of [-1,1]){
        const path=rim.map(([u,h])=>point(-.32+dir*u*size,y+h*size,v));
        for(let i=1;i<path.length;i++){
          const a=path[i-1]!,b=path[i]!;
          if(s===dir)batch.tri(o,b,a,k);else batch.tri(o,a,b,k);
        }
      }
    };
    box(cx,1.572,z,.37,.064,.16,gold);
    disc(cx,1.737,z,.214,.091,rose,20);
    for(const s of [-1,1]){
      disc(cx,1.737,z+s*.046,.186,.018,WHITE,18);
      heart(earth,1.737,s*.058,s,.141,rose);
      heart(night,1.737,s*.061,s,.113,0xffb695);
    }
    heart(earth,1.053,.495,1,.156,WHITE);
    heart(earth,.492,-.481,-1,.117,WHITE);
    heart(earth,.492,-.484,-1,.088,rose);
    bulbs(cx,1.233,z-.808,1.31);
  }
}
