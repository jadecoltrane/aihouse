import * as T from "three";
import type { DayPhase } from "../houseConfig";
import { singlePhase, weighted, blendColor, type PhaseWeights } from "./continuousEnvironment";
import type { PaintBatch } from "./malibu";
import { GRASS_PHASE_GAIN } from "./islandGrass";

/** A per-vertex mask keeps distant hills readable without brightening the
 * villa, ocean, paths, or nearer foliage. The batched terrain gets no new draw. */
export function installRidgeHaze(land:T.Mesh<T.BufferGeometry,T.MeshLambertMaterial>){
  const strength={value:0},plazaGain={value:0};
  const lilac={value:new T.Color(0x56688e)};
  land.material.customProgramCacheKey=()=>"malibu-ridge-haze-and-island-v2";
  land.material.onBeforeCompile=shader=>{
    shader.uniforms.bayHazeStrength=strength;
    shader.uniforms.bayHazeColor=lilac;
    shader.uniforms.bayPlazaGain=plazaGain;
    shader.vertexShader=shader.vertexShader
      .replace("#include <common>","#include <common>\nattribute float bayRidge; attribute float bayWheelWash; varying vec2 vBayGround;")
      .replace("#include <begin_vertex>","#include <begin_vertex>\nvBayGround=vec2(bayRidge,bayWheelWash);");
    shader.fragmentShader=shader.fragmentShader
      .replace("#include <common>","#include <common>\nvarying vec2 vBayGround; uniform float bayHazeStrength; uniform vec3 bayHazeColor; uniform float bayPlazaGain;")
      .replace("#include <opaque_fragment>",
        `if(vBayGround.x > 0.001 && bayHazeStrength > 0.0){
          float relief=0.86;
          #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
            relief += vColor.g * 0.27;
          #endif
          // Lift shadows instead of flattening the ridge to a solid silhouette.
          outgoingLight = mix(outgoingLight,bayHazeColor * relief + outgoingLight * 0.33,bayHazeStrength*vBayGround.x);
        }
        // A warm wash baked into this island only. No dynamic light or shadow pass.
        #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
          outgoingLight += bayPlazaGain * vBayGround.y * vColor.rgb * vec3(1.0,0.81,0.59);
        #endif
        #include <opaque_fragment>`);
  };
  const hazeColors=[0xe9c5d3,0xa3b8d0,0xb29ac1,0x3a4a78].map(c=>new T.Color(c));
  const terrainColors=([GRASS_PHASE_GAIN.morning,GRASS_PHASE_GAIN.day,GRASS_PHASE_GAIN.dusk,GRASS_PHASE_GAIN.night] as const).map(([r,g,b])=>new T.Color(r,g,b));
  return (phase:DayPhase|PhaseWeights,awake=1)=>{
    const w=typeof phase==="string"?singlePhase(phase):phase;
    strength.value=weighted(w,[.22,.14,.38,.27]);
    plazaGain.value=weighted(w,[0,0,.09,.15])*awake;
    blendColor(lilac.value,w,hazeColors);
    blendColor(land.material.color,w,terrainColors);
  };
}

// Sparse distant hill lights share the already-existing night-only batch.
export const MALIBU_FAR_LIGHTS=[
  [26.6,-42.2],[29.35,-41.3],
  [32.1,-40.5],[35.2,-40.5],[48,-15],[48.8,-12],[50.8,0],[51.5,20],
] as const;
export function addFarShoreLights(night:PaintBatch,height:(x:number,z:number)=>number){
  // Subtle fine pin-lights strictly on elevated distant hills (never floating over water).
  for(const [index,[x,z]] of MALIBU_FAR_LIGHTS.entries()){
    const i=index+3,y=height(x,z);
    if(!Number.isFinite(y)||y<.12)continue;
    const r=.095+(i%3)*.018;
    night.geo(new T.OctahedronGeometry(1).scale(r,.60*r,.75*r).translate(x,y+.085,z),
      [0xb08a63,0xa67c58,0xb5936e][i%3]!);
    for(const [j,[dx,dz]] of ([[.52,.25],[-.72,-.34]] as const).entries()){
      if((i+j)%3===1)continue;
      const u=x+dx,v=z+dz,ground=height(u,v);
      if(!Number.isFinite(ground)||ground<.12)continue;
      const size=.068+.014*((i+j)%3);
      night.geo(new T.OctahedronGeometry(1).scale(size,size*.58,size*.68)
        .translate(u,ground+.075,v),j===1?0xa17352:0xb08a63);
    }
  }
}

/** Distant tiny amber points survive haze; pool and nearby lights retain
 * their normal fog contribution. No additional blend, shadow or light pass. */
export function installFarLightsFog(material:T.MeshBasicMaterial){
  material.customProgramCacheKey=()=>"malibu-far-lamp-fog-v1";
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace("#include <common>","#include <common>\nattribute float bayRidge; varying float vBayLamp;")
      .replace("#include <begin_vertex>","#include <begin_vertex>\nvBayLamp=bayRidge;");
    shader.fragmentShader=shader.fragmentShader
      .replace("#include <common>","#include <common>\nvarying float vBayLamp;")
      .replace("#include <fog_fragment>",`
      #ifdef USE_FOG
        #ifdef FOG_EXP2
          float fogFactor=1.0-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
        #else
          float fogFactor=smoothstep(fogNear,fogFar,vFogDepth);
        #endif
        gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,fogFactor*(1.0-vBayLamp*0.55));
      #endif`);
  };
}
