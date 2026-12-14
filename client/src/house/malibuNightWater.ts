import * as T from "three";
import type { DayPhase } from "../houseConfig";
import {singlePhase,weighted,type PhaseWeights} from "./continuousEnvironment";
import type { PaintBatch } from "./malibu";

/** Night tint is confined to the tide-height vertices of the shared ocean/pool
 * draw. The pool and bright shallow ribbons retain their normal phase scale.
 * No mirror camera, render target, blend pass, or per-frame upload. */
export function installNightWater(material:T.MeshBasicMaterial){
  const phase={value:0};
  const deep=new T.Color(0x08192f),blue=new T.Color(0x0d2442);
  material.customProgramCacheKey=()=>"malibu-night-water-v1";
  material.onBeforeCompile=shader=>{
    shader.uniforms.malibuNightWater=phase;
    shader.vertexShader=shader.vertexShader
      .replace("#include <common>","#include <common>\nvarying float vMalibuSea;")
      .replace("#include <begin_vertex>","#include <begin_vertex>\nvMalibuSea = 1.0 - smoothstep(-0.137, -0.120, position.y);");
    shader.fragmentShader=shader.fragmentShader
      .replace("#include <common>","#include <common>\nvarying float vMalibuSea; uniform float malibuNightWater;")
      .replace("#include <opaque_fragment>",`
        float level=clamp(dot(outgoingLight,vec3(0.21,0.72,0.07))*9.0,0.0,1.0);
        vec3 nightSea=mix(vec3(0.010,0.030,0.083),vec3(0.036,0.112,0.190),level);
        outgoingLight=mix(outgoingLight,nightSea,vMalibuSea*malibuNightWater);
        #include <opaque_fragment>`);
  };
  return (p:DayPhase|PhaseWeights)=>{phase.value=weighted(typeof p==="string"?singlePhase(p):p,[.04,0,.18,1]);};
}

type Point=[number,number,number];
const SEA_EDGE=new T.Color(0x29436d);
const AMBER=[0xebbe9a,0xfad7a2,0xca8c85,0xffca9f].map(c=>new T.Color(c));

/** Broken glints line up from the inner bay toward existing amber shore
 * lights. Opaque, feathered vertex colour rather than a glowing flat stripe. */
export function addShoreLightReflections(
  night:PaintBatch,shore:(angle:number)=>number,waterY:number,anchors:readonly (readonly [number,number])[],
){
  const countBefore=night.p.length/3;
  for(const [i,[anchorX,anchorZ]] of anchors.entries()){
    const dir=Math.atan2(anchorZ,anchorX),radius=Math.hypot(anchorX,anchorZ);
    const dirX=Math.cos(dir),dirZ=Math.sin(dir),edge=shore(dir);
    if(radius<edge+4)continue;
    for(let j=0;j<8;j++){
      const gap=1.18+j*1.10+(i%3)*.16+.31*Math.sin(i*2+j*3.1);
      const r=radius-gap;
      if(r<edge+1.75)continue;
      const lateral=Math.sin(j*2.7+i)*(.14+j*.037);
      const x=dirX*r-dirZ*lateral,z=dirZ*r+dirX*lateral;
      const y=waterY+.0051, w=.20+.039*j+.055*(i%3),d=.055+.006*(j%4);
      const pt=(along:number,across:number):Point=>[x-dirZ*along+dirX*across,y,z+dirX*along+dirZ*across];
      const bright=SEA_EDGE.clone().lerp(AMBER[i%AMBER.length]!,.17+.21*(1-j/8)+.08*Math.cos(j*3+i));
      const vertices=[pt(-w,0),pt(-w*.36,-d),pt(w*.38,-d*.69),pt(w,0),pt(w*.33,d),pt(-w*.48,d*.66)];
      for(let v=0;v<vertices.length;v++)
        night.tri(pt(0,0),vertices[v]!,vertices[(v+1)%vertices.length]!,bright,SEA_EDGE,SEA_EDGE);
    }
  }
  return (night.p.length/3-countBefore)/3;
}
