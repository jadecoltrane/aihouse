import * as T from "three";
import type { DayPhase } from "../houseConfig";
import {singlePhase,weighted,type PhaseWeights} from "./continuousEnvironment";

/** Clean sea surface (Jade 2026-12-20): no wave-like texture at all -- no
 * ripple/swell modulation, no foam bands, no celestial glint streaks and
 * no baked foam or horizon glints (removed in malibu.ts). The sea is its
 * authored colour gradient by day and a deep-blue gradient at night, with
 * only rain rings while it actually rains, plus one narrow, smooth
 * moonlight band (no ripple perturbation, so no wave texture). The
 * raised pool sharing this
 * draw keeps its own caustics (poolCaustics.ts) and phase scale. */
export function installNightWater(material:T.MeshBasicMaterial){
  const phase={value:0},weather={value:0},rain={value:0};
  const clock={value:0},lunar={value:new T.Vector3(0,-1,0)};
  material.customProgramCacheKey=()=>"malibu-clean-sea-v7";
  material.onBeforeCompile=shader=>{
    shader.uniforms.malibuNightWater=phase;shader.uniforms.bayWeather=weather;shader.uniforms.bayRain=rain;
    shader.uniforms.baySkyClock=clock;shader.uniforms.bayLunar=lunar;
    shader.vertexShader=shader.vertexShader
      .replace("#include <common>","#include <common>\nvarying float vMalibuSea; varying vec3 vBaySeaPoint;")
      .replace("#include <begin_vertex>","#include <begin_vertex>\nvMalibuSea = 1.0 - smoothstep(-0.137, -0.120, position.y); vBaySeaPoint=(modelMatrix*vec4(position,1.0)).xyz;");
    shader.fragmentShader=shader.fragmentShader
      .replace("#include <common>","#include <common>\nvarying float vMalibuSea; varying vec3 vBaySeaPoint; uniform float malibuNightWater,baySkyClock,bayWeather,bayRain; uniform vec3 bayLunar;")
      .replace("#include <opaque_fragment>",`
        float level=clamp(dot(outgoingLight,vec3(0.21,0.72,0.07))*9.0,0.0,1.0);
        vec3 nightSea=mix(vec3(0.004,0.020,0.055),vec3(0.020,0.075,0.135),level);
        outgoingLight=mix(outgoingLight,nightSea,vMalibuSea*malibuNightWater);
        if(vMalibuSea>.01){
          // Narrow moonlight band on the clean gradient (Jade 2026-12-20:
          // the earlier broad lobe washed the whole near sea grey-white).
          // A tight specular core plus a faint skirt, no ripple/wave
          // perturbation; the rest of the sea stays gem-to-deep blue.
          vec3 ray=normalize(vBaySeaPoint-cameraPosition);
          vec3 reflected=reflect(ray,vec3(0.,1.,0.));
          float align=max(dot(reflected,bayLunar),0.);
          float sheen=(pow(align,90.)*.45+pow(align,24.)*.10)*smoothstep(-.015,.09,bayLunar.y);
          outgoingLight+=vMalibuSea*malibuNightWater*sheen*vec3(.30,.36,.46)*(1.-bayWeather*.85);
          outgoingLight=mix(outgoingLight,outgoingLight*vec3(.84,.91,1.),bayWeather*.35*vMalibuSea);
          if(bayRain>.005){
            vec2 p=vBaySeaPoint.xz;
            float footprint=max(length(dFdx(p)),length(dFdy(p)));
            float detail=1.-smoothstep(.16,1.35,footprint);
            vec2 cell=floor(p*2.2),q=fract(p*2.2)-.5;
            float seed=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);
            float time=fract(baySkyClock*1.2+seed);
            float ring=1.-smoothstep(.012,.042,abs(length(q)-time*.42));
            outgoingLight+=vec3(.20,.25,.32)*ring*(1.-time)*bayRain*vMalibuSea*.20*detail;
          }
        }
        #include <opaque_fragment>`);
  };
  return {setPhase(p:DayPhase|PhaseWeights){phase.value=weighted(typeof p==="string"?singlePhase(p):p,[.04,0,.18,1]);},
    setBodies(_sun:T.Vector3,moon:T.Vector3){lunar.value.copy(moon);},
    setWeather(cloud:number,wet:number){weather.value=cloud;rain.value=wet;},
    tick(t:number){clock.value=t;}};
}
