import * as T from "three";
import type {PaintBatch} from "./malibu";

type P=[number,number,number];
const IVORY=0xfff6dc, CORAL=0xff93ac, OAK=0xd99866;
const X=4.55, Z=-19.39;

/** Open to the sea and the western approach: no platform or tall structure
 * across the neck. Footings embed in the gentle .027–.031 grass grade. */
export function addBayLounge(land:PaintBatch,night:PaintBatch){
  const swingZ=-20.72;
  for(const side of [-1,1]){
    const x=X+side*1.04;
    for(const d of [-1,1]){
      land.tube([x,.018,swingZ+d*.49],[x,2.08,swingZ],.055,.046,IVORY,5,true);
      land.tube([X+side*.75,.43,swingZ+d*.202],[X+side*.75,2.08,swingZ],.016,.016,OAK,3,true);
    }
    land.box(X+side*.761,.591,swingZ,.048,.051,.48,IVORY);
  }
  land.box(X,2.08,swingZ,2.41,.11,.12,IVORY);
  land.box(X,.415,swingZ,1.56,.087,.468,IVORY);
  land.box(X,.492,swingZ+.032,1.45,.07,.36,CORAL);
  land.geo(new T.BoxGeometry(1.55,.43,.06).rotateX(-.18).translate(X,.654,swingZ-.211),IVORY);
  for(const side of [-1,1]){
    land.geo(new T.BoxGeometry(.35,.278,.125).rotateZ(side*.18).translate(X+.455*side,.671,swingZ-.104),
      side===1?0xa2e1d5:0xffc3ce);
  }
  // Two shallow swags tacked to the front of the swing rail.
  const point=(i:number):P=>[X+(i-4)*.272,2.074-.183*Math.sin(Math.PI*(i%4)/4),swingZ+.071];
  for(let i=0;i<=8;i++){
    const [x,y,z]=point(i);
    if(i)land.tube(point(i-1),[x,y,z],.009,.009,OAK,3,true);
    land.geo(new T.TetrahedronGeometry(.034).translate(x,y-.021,z),IVORY);
    night.geo(new T.OctahedronGeometry(.052).translate(x,y-.02,z),i%2?0xffde98:0xfff0be);
  }

  // Slung stripe canvas with crossed timber supports; each chair toes in
  // toward the embers. Front and back share the same narrow stripe layout.
  for(const side of [-1,1]){
    const a=side*.53, c=Math.cos(a),s=Math.sin(a);
    const pt=(x:number,y:number,z:number):P=>[X+side*.766+c*x+s*z,y,-18.18-s*x+c*z];
    const hue=side<0?0x73dfd5:0xff9aac;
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
  // A small ground gradient instead of an extra point light or alpha quad.
  for(let j=0;j<14;j++){
    const rim=(i:number):P=>[X+.66*Math.cos(i*Math.PI/7),.036,Z+.66*Math.sin(i*Math.PI/7)];
    night.tri([X,.036,Z],rim(j+1),rim(j),0xf7994b,0x284525,0x284525);
  }
  for(const [dx,dz,h,r] of [[0,0,.525,.151],[-.139,.051,.295,.087],[.115,.061,.362,.096],[.076,-.13,.275,.082]] as const){
    const foot=(i:number):P=>[X+dx+r*Math.cos(i*Math.PI/3),.177,Z+dz+r*Math.sin(i*Math.PI/3)];
    for(let j=0;j<6;j++)night.tri(foot(j),[X+dx*.76,.177+h,Z+dz*.76],foot(j+1),
      0xff8a34,0xffed99,0xffae4c);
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
      if(position.y>.16 && position.y<.74 && distance(position.xz,vec2(${X},${Z}))<.30){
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
