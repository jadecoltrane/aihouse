import * as T from "three";
import { PHASE_LOOK } from "../houseConfig";
import { PHASES, weighted, type PhaseWeights } from "./continuousEnvironment";
import type { Materials } from "./materials";

// Shared with the un-tone-mapped conservatory garland. This is a display
// reference for the luminous face, not a global room exposure setting.
export const TERRACE_BULB_REFERENCE=0xffe3a2;
// Night pool gain (Jade 2026-12-20, second pass): the first pass only
// touched dead PHASE_LOOK interiorLight* values and read as no change on
// the phone. These powers feed roomLightBudget's shader pools directly,
// so they are raised by ~45% / ~47% for an unmistakable warm pool.
export const NORMAL_LAMP_POWER=1.45;
export const MAIN_LAMP_EXTRA=1.25;

export function installIndoorLampFinish(root:T.Group,m:Materials){
  const reference=new T.Color(TERRACE_BULB_REFERENCE);
  const active={value:0};
  const sources=new Map<T.MeshStandardMaterial,T.MeshStandardMaterial>();
  const original=new Map<T.MeshStandardMaterial,number>();
  const withinRoom=(o:T.Object3D)=>{
    for(let p:T.Object3D|null=o;p;p=p.parent){
      if(/^(furn_[123]f|slab_2f_pendants|slab_3f_pendant|west_roof_pendant|tea_pendant|room_pendant_.*)$/.test(p.name))return true;
    }
    return false;
  };
  root.traverse(o=>{
    if(!(o instanceof T.Mesh)||!(o.material instanceof T.MeshStandardMaterial)||o.material.transparent||!withinRoom(o))return;
    const src=o.material;
    // Only actual lamps: never brighten the furniture, metals, mirror,
    // display screens or non-emitting decorative crystals.
    const named=/^(cozy_opaque_pleated_shade|piano_lamp_pleated_ivory_shade|salon_warm_lamp_shade|attic_warm_star_chain)$/.test(o.name);
    if(src!==m.lampWarm&&src!==m.sleepDecor&&src.name!=="salon_lace_glow"&&!named)return;
    // The two star/moon night ornaments keep their existing sleep setting.
    const sleep=src===m.sleepDecor;
    let mat=sources.get(src);
    if(!mat){
      mat=src.clone();mat.name=sleep?"villa_indoor_sleep_lamp":"villa_indoor_lamp_reference";
      mat.userData={...src.userData,keepPhaseMaterial:true,indoorLampReference:true};
      original.set(mat,src.emissiveIntensity);
      const previous=src.onBeforeCompile;
      const key=src.customProgramCacheKey();
      mat.customProgramCacheKey=()=>key+"-terrace-lamp-reference-v1";
      mat.onBeforeCompile=(shader,renderer)=>{
        previous.call(src,shader,renderer);
        shader.uniforms.indoorLampReference={value:reference};
        shader.uniforms.indoorLampActive=active;
        shader.fragmentShader="uniform vec3 indoorLampReference; uniform float indoorLampActive;\n"+shader.fragmentShader.replace(
          "#include <tonemapping_fragment>",`#include <tonemapping_fragment>
          // Match the visible bulb after tone mapping, before display encoding.
          // Keep a little shade detail while removing the dim material mismatch.
          vec3 lampReference=indoorLampReference*mix(.90,1.,clamp(dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722)),0.,1.));
          gl_FragColor.rgb=mix(gl_FragColor.rgb,lampReference,indoorLampActive);`);
      };
      sources.set(src,mat);
    }
    o.material=mat;
  });
  const setMix=(w:PhaseWeights,awake=1)=>{
    active.value=w[3]*awake;
    for(const [src,mat] of sources){
      if(src===m.lampWarm||src===m.sleepDecor){
        mat.emissive.copy(src.emissive);
        mat.emissiveIntensity=weighted(w,PHASES.map(p=>PHASE_LOOK[p].lampEmissive))*awake;
        if(src===m.sleepDecor)mat.emissiveIntensity+=.17*w[3]*(1-awake);
      }else{
        // Preserve the authored daytime finish and fade the original
        // emissive contribution too, so sleep does not leave lit shades.
        mat.emissiveIntensity=(original.get(mat)??0)*(1-w[3]*(1-awake));
      }
    }
  };
  return {setMix};
}
