import * as T from "three";
import type {DayPhase} from "../houseConfig";
import type {PaintBatch} from "./malibu";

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
  return (phase:DayPhase)=>{
    strength.value=phase==="day"?0:phase==="dusk"?.36:.57;
    plazaGain.value=phase==="day"?0:phase==="dusk"?.24:.46;
    lilac.value.setHex(phase==="dusk"?0x8a687e:0x56688e);
  };
}

// Sparse coastal village lights share the already-existing night-only batch.
export const MALIBU_FAR_LIGHTS=[
  [-29,-50],[26.6,-42.2],[29.35,-41.3],
  [32.1,-40.5],[35.2,-40.5],[48,-15],[48.8,-12],[50.8,0],[51.5,20],
] as const;
export function addFarShoreLights(night:PaintBatch,height:(x:number,z:number)=>number){
  // Extra fine points hug the edges of the distant shore, not the villa or
  // open water. Do not turn them into separate new beacons or large sprites.
  for(const [index,[x,z]] of ([[30.25,-42.86],[32.9,-42.85],[49.68,-7.2],[50.85,6.2]] as const).entries()){
    const i=index+2,y=height(x,z);
    if(Number.isFinite(y)&&y>.025){
      const r=.068+.013*(i%3);
      night.geo(new T.OctahedronGeometry(1).scale(r,r*.62,r*.68).translate(x,y+.075,z),
        i%3===0?0xf5bf89:0xffda9b);
    }
  }
  for(const [index,[x,z]] of MALIBU_FAR_LIGHTS.entries()){
    const i=index+3,y=height(x,z);
    if(!Number.isFinite(y)||y<-.025)continue;
    const r=.177+(i%3)*.035;
    night.geo(new T.OctahedronGeometry(1).scale(r,.53*r,.75*r).translate(x,y+.110,z),
      [0xffd7a2,0xf7bd8c,0xffe0b7][i%3]!);
    // Offset neighbouring windows in groups rather than evenly spacing them.
    for(const [j,[dx,dz]] of ([[.48,.23],[-.77,-.35],[.31,-.57]] as const).entries()){
      if((i+j)%4===2)continue;
      const u=x+dx,v=z+dz,ground=height(u,v);
      if(!Number.isFinite(ground)||ground<.035)continue;
      const size=.084+.018*((i+j*2)%4);
      night.geo(new T.OctahedronGeometry(1).scale(size,size*.54,size*.68)
        .translate(u,ground+.087,v),j===1?0xf3b084:0xffd8a0);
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
        gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,fogFactor*(1.0-vBayLamp*0.68));
      #endif`);
  };
}
