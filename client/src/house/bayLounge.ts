import * as T from "three";
import type { PaintBatch } from "./malibu";

type P=[number,number,number];
const IVORY=0xe6d9bf, CORAL=0xd98a9c, OAK=0xb98a63;
// The lounge layout below is authored on its original frame: fire at
// (X, Z), swing seaward of it, seat facing north out to sea.
const X=6.35, Z=-19.39;
// Jade (2026-12-16, repeated): in her coast view the group still sat on
// the LEFT — move it to the RIGHT side of that view, at the water's edge
// and facing the sea. In world space that is the north-east shore: the
// wrapper rotates the authored frame about the fire anchor by YAW so
// the seat looks along the shore normal (out over the NE bay), then
// translates it to ANCHOR. DROP grounds the footings on the sloping
// sand (shore grade falls ~4cm across the swing's seaward reach).
const ANCHOR={x:16.8,z:-9.7}, YAW=-Math.PI/3, DROP=.04;
// Swing remains on the NE shore. The two chairs, tea table and hearth
// form a separate small seating nook farther left along the beach.
export const BAY_SEATING_ANCHOR={x:10.8,z:-15.3} as const;
const SEATING_YAW=-.62;
const subdued=(hex:number,gain:number)=>new T.Color(hex).multiplyScalar(gain).getHex();

/** Rigidly re-frames every authored point: rotate about (X, Z) by YAW,
 *  translate to ANCHOR, drop by DROP. Geometry, counts and colours are
 *  untouched — only the frame changes. */
class MovedBatch {
  constructor(private inner:PaintBatch,private anchor:{x:number;z:number}=ANCHOR,private yaw=YAW,private drop=DROP){}
  private pt(p:P):P{
    const dx=p[0]-X, dz=p[2]-Z;
    const c=Math.cos(this.yaw),s=Math.sin(this.yaw);
    return [this.anchor.x+dx*c+dz*s,p[1]-this.drop,this.anchor.z-dx*s+dz*c];
  }
  tri(a:P,b:P,c:P,k:number,kb=k,kc=k){ this.inner.tri(this.pt(a),this.pt(b),this.pt(c),k,kb,kc); }
  quad(a:P,b:P,c:P,d:P,k:number,kb=k,kc=k,kd=k){ this.inner.quad(this.pt(a),this.pt(b),this.pt(c),this.pt(d),k,kb,kc,kd); }
  geo(g:T.BufferGeometry,k:number){
    g.translate(-X,0,-Z); g.rotateY(this.yaw); g.translate(this.anchor.x,-this.drop,this.anchor.z);
    this.inner.geo(g,k);
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,k:number,a=0){
    const [wx,wy,wz]=this.pt([x,y,z]); this.inner.box(wx,wy,wz,w,h,d,k,a+this.yaw);
  }
  tube(a:P,b:P,ra:number,rb:number,k:number,n=7,open=false){
    this.inner.tube(this.pt(a),this.pt(b),ra,rb,k,n,open);
  }
}

/** Open to the sea and the western approach: no platform or tall structure
 * across the neck. Footings embed in the gentle .027–.031 grass grade. */
export function addBayLounge(landIn:PaintBatch,nightIn:PaintBatch){
  let land=new MovedBatch(landIn), night=new MovedBatch(nightIn);
  const swingZ=-21.15;
  const SX=X+1.0;
  for(const side of [-1,1]){
    const x=SX+side*1.04;
    for(const d of [-1,1]){
      land.tube([x,.018,swingZ+d*.49],[x,2.08,swingZ],.055,.046,IVORY,5,true);
      land.tube([SX+side*.75,.43,swingZ+d*.202],[SX+side*.75,2.08,swingZ],.016,.016,OAK,3,true);
    }
    land.box(SX+side*.761,.591,swingZ,.048,.051,.48,IVORY);
  }
  land.box(SX,2.08,swingZ,2.41,.11,.12,IVORY);
  land.box(SX,.415,swingZ,1.56,.087,.468,IVORY);
  land.box(SX,.492,swingZ-.032,1.45,.07,.36,CORAL);
  land.geo(new T.BoxGeometry(1.55,.43,.06).rotateX(.18).translate(SX,.654,swingZ+.211),IVORY);
  for(const side of [-1,1]){
    land.geo(new T.BoxGeometry(.35,.278,.125).rotateZ(side*.18).translate(SX+.455*side,.671,swingZ+.104),
      side===1?0x8fc4b8:0xdba9b4);
  }
  // Two shallow swags tacked to the front of the swing rail.
  const point=(i:number):P=>[SX+(i-4)*.272,2.074-.183*Math.sin(Math.PI*(i%4)/4),swingZ-.071];
  for(let i=0;i<=8;i++){
    const [x,y,z]=point(i);
    if(i)land.tube(point(i-1),[x,y,z],.009,.009,OAK,3,true);
    land.geo(new T.TetrahedronGeometry(.034).translate(x,y-.021,z),IVORY);
    night.geo(new T.OctahedronGeometry(.044).translate(x,y-.02,z),subdued(i%2?0xc7a468:0xd9c69c,.42));
  }

  // Re-frame only the seating cluster. Its footings start on the flat
  // grass just inland of the sand, without moving the swing or its bulbs.
  land=new MovedBatch(landIn,BAY_SEATING_ANCHOR,SEATING_YAW,.012);
  night=new MovedBatch(nightIn,BAY_SEATING_ANCHOR,SEATING_YAW,.012);
  // Slung stripe canvas with crossed timber supports; each chair toes in
  // toward the embers. Front and back share the same narrow stripe layout.
  for(const side of [-1,1]){
    const a=side*.53, c=Math.cos(a),s=Math.sin(a);
    const pt=(x:number,y:number,z:number):P=>[X+side*.766+c*x+s*z,y,-18.18-s*x+c*z];
    const hue=side<0?0x6db8ae:0xd98a9c;
    for(let i=0;i<7;i++){
      const x=(i-3.5)*.084,k=i%2?IVORY:hue;
      for(const [y,z,yy,zz] of [[.31,-.406,.245,.075],[.245,.075,.856,.455]] as const){
        const A=pt(x,y,z),B=pt(x,yy,zz),C=pt(x+.084,yy,zz),D=pt(x+.084,y,z);
        land.quad(A,B,C,D,k);land.quad(D,C,B,A,k);
      }
    }
    for(const edge of [-.298,.298]){
      land.tube(pt(edge,.021,-.318),pt(edge,.866,.461),.025,.025,IVORY,4,true);
      land.tube(pt(edge,.021,.382),pt(edge,.31,-.406),.023,.023,OAK,4,true);
    }
    for(const [y,z] of [[.31,-.406],[.856,.455]] as const)
      land.tube(pt(-.307,y,z),pt(.307,y,z),.018,.018,OAK,3,true);
  }
  land.tube([X,.021,-18.088],[X,.336,-18.088],.109,.047,OAK,6,true);
  land.tube([X,.33,-18.088],[X,.378,-18.088],.226,.236,IVORY,8);
  for(const side of [-1,1])land.tube([X+side*.084,.376,-18.08],[X+side*.084,.487,-18.08],.034,.047,side>0?CORAL:0x91daca,5);

  // Three crossed charred logs and a low coral ember bed stay in daylight.
  land.tube([X,.022,Z],[X,.10,Z],.356,.284,0x966353,9);
  land.tube([X,.10,Z],[X,.116,Z],.234,.229,0xf36a43,8,true);
  for(let i=0;i<3;i++){
    const a=i*Math.PI/3, dx=.262*Math.cos(a), dz=.262*Math.sin(a), y=.135+i*.027;
    land.tube([X-dx,y,Z-dz],[X+dx,y+.029,Z+dz],.053,.05,0xbd7651,5);
  }
  for(const [dx,dz,h,r] of [[0,0,.525,.151],[-.139,.051,.295,.087],[.115,.061,.362,.096],[.076,-.13,.275,.082]] as const){
    const foot=(i:number):P=>[X+dx+r*Math.cos(i*Math.PI/3),.177,Z+dz+r*Math.sin(i*Math.PI/3)];
    for(let j=0;j<6;j++)night.tri(foot(j),[X+dx*.76,.177+h,Z+dz*.76],foot(j+1),
      subdued(0xc96a34,.62),subdued(0xe8c98a,.62),subdued(0xd98d4c,.62));
  }
}

/** Compose after the existing bay-lamp fog hook. The night batch has no
 * other points in the fire bowl above the hearth, so no new attribute,
 * fragment shader, light, material, shadow or draw pass is required. */
export function installBayFire(mat:T.MeshBasicMaterial){
  const clock={value:0}, prior=mat.onBeforeCompile, key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+"-bay-fire";
  mat.onBeforeCompile=(shader,renderer)=>{
    prior.call(mat,shader,renderer);
    shader.uniforms.bayFireClock=clock;
    shader.vertexShader="uniform float bayFireClock;\n"+shader.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
      if(position.y>.16 && position.y<.74 && distance(position.xz,vec2(${BAY_SEATING_ANCHOR.x},${BAY_SEATING_ANCHOR.z}))<.30){
        float tip=max(0.,position.y-.177);
        float wave=sin(bayFireClock*4.35 + position.x*19.)*.63 + sin(bayFireClock*7.7+position.z*11.)*.37;
        transformed.x += wave*tip*.115;
        transformed.y += wave*tip*.19;
        #ifdef USE_COLOR
          vColor.g *= 1.+wave*.16;
        #endif
      }`);
  };
  return clock;
}

export function bindBayFire(root:T.Object3D){
  const lights=root.getObjectByName("malibu_night_accents");
  const clock=lights?.userData.bayFireClock as {value:number}|undefined;
  return (time:number,reduced:boolean)=>{
    if(clock&&(lights?.visible||reduced))clock.value=reduced?0:time;
  };
}
