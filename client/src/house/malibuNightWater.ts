import * as T from "three";
import type { DayPhase } from "../houseConfig";
import {singlePhase,weighted,type PhaseWeights} from "./continuousEnvironment";

/** Clean sea surface (Jade 2026-12-20): no wave-like texture at all -- no
 * baked bands or horizon glints (removed in malibu.ts). By day the sea is
 * its authored colour gradient; at night a clear sapphire-to-peacock
 * gradient (far #103D70, mid #12658C, near shore #36A6B6, night-scaled)
 * with a fine low-amplitude slow shader ripple perturbing only the
 * reflection, fresnel sky reflection at grazing angles, silver-blue
 * glints inside one narrow moonlight band, and a pale lace edge where
 * the authored gradient peaks at the shore. Rain rings only while it
 * actually rains. The raised pool sharing this draw keeps its own
 * caustics (poolCaustics.ts) and phase scale. */
export function installNightWater(material:T.MeshBasicMaterial){
  const phase={value:0},weather={value:0},rain={value:0};
  const clock={value:0},lunar={value:new T.Vector3(0,-1,0)};
  material.customProgramCacheKey=()=>"malibu-clean-sea-v9";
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
        // Four-stop ramp spread over the whole level range (Jade
        // 2026-12-20): the old two-stop mix saturated into a bright
        // near-shore band with hard edges. Each stop eases in over a
        // wide smoothstep and the shore peak sits lower, so far sea,
        // mid sea and shallows melt into one another.
        // Pressed one notch darker (Jade 2026-12-21 scheme): sky and
        // sea sat at the same brightness as the lawn and the far view
        // went grey. Stops keep their sapphire→peacock hues at ~72%
        // value; the moon glints below stay at full strength so the
        // silver sparkle pops harder against the darker water.
        vec3 nightSea=mix(vec3(0.002,0.025,0.084),vec3(0.003,0.050,0.120),smoothstep(.04,.42,level));
        nightSea=mix(nightSea,vec3(0.006,0.090,0.154),smoothstep(.36,.74,level));
        nightSea=mix(nightSea,vec3(0.011,0.132,0.176),smoothstep(.68,1.0,level)*.9);
        outgoingLight=mix(outgoingLight,nightSea,vMalibuSea*malibuNightWater);
        if(vMalibuSea>.01){
          // Narrow moonlight band on the clean gradient (Jade 2026-12-20:
          // the earlier broad lobe washed the whole near sea grey-white).
          // Fine low-amplitude slow shader ripple perturbs the reflection
          // only; silver-blue glints stay inside the band.
          vec3 ray=normalize(vBaySeaPoint-cameraPosition);
          vec2 p=vBaySeaPoint.xz;
          float rip=sin(p.x*1.7+baySkyClock*.35)*sin(p.y*1.3-baySkyClock*.27);
          vec3 nrm=normalize(vec3(rip*.018,1.,sin(p.x*.9-p.y*1.1+baySkyClock*.22)*.018));
          vec3 reflected=reflect(ray,nrm);
          float align=max(dot(reflected,bayLunar),0.);
          float sheen=(pow(align,90.)*.45+pow(align,24.)*.10)*smoothstep(-.015,.09,bayLunar.y);
          float glint=pow(align,260.)*(.55+.45*sin(baySkyClock*1.4+p.x*7.1+p.y*5.3))*smoothstep(-.015,.09,bayLunar.y);
          outgoingLight+=vMalibuSea*malibuNightWater*(sheen*vec3(.30,.36,.46)+glint*.35*vec3(.55,.84,1.))*(1.-bayWeather*.85);
          // Fresnel: grazing angles reflect the lavender-silver horizon sky,
          // separating sea (teal sapphire) from sky (indigo violet).
          float fres=pow(1.-max(dot(-ray,vec3(0.,1.,0.)),0.),3.);
          outgoingLight=mix(outgoingLight,vec3(.10,.12,.25),vMalibuSea*malibuNightWater*fres*.32*(1.-bayWeather*.5));
          // Faint shore sheen where the authored gradient peaks,
          // breathing slowly; wide and weak so it never draws a line.
          float lace=smoothstep(.76,1.0,level+.012*sin(baySkyClock*.45+length(p)*.8));
          outgoingLight+=vMalibuSea*malibuNightWater*lace*vec3(.016,.030,.034);
          outgoingLight=mix(outgoingLight,outgoingLight*vec3(.84,.91,1.),bayWeather*.35*vMalibuSea);
          if(bayRain>.005){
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
