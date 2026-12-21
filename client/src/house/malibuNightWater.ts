import * as T from "three";
import type { DayPhase } from "../houseConfig";
import { singlePhase, weighted, type PhaseWeights } from "./continuousEnvironment";

/** Clean sea surface (Jade 2026-12-20): no wave-like texture at all -- no
 * baked bands or horizon glints (removed in malibu.ts). By day the sea is
 * its authored gradient with a soft sky reflection; at night a bright, low-saturation
 * grey-blue-to-misty-violet gradient under the romantic dusk sky (Jade
 * 2026-12-21: gentle twilight, never a black abyss; brightness kept
 * from the exposed-up pass) with a fine low-amplitude slow shader
 * ripple perturbing only the reflection, fresnel sky reflection at
 * grazing angles, a narrow silver highlight and a light
 * cyan soft lace edge where the authored gradient peaks at the shore.
 * Rain rings only while it actually rains. The
 * raised pool sharing this draw keeps its own caustics (poolCaustics.ts)
 * and phase scale. */
export function installNightWater(material:T.MeshBasicMaterial){
  const phase={value:0},weather={value:0},rain={value:0};
  const clock={value:0},lunar={value:new T.Vector3(0,-1,0)};
  material.customProgramCacheKey=()=>"malibu-clean-sea-v13";
  material.onBeforeCompile=shader=>{
    shader.uniforms.malibuNightWater=phase;shader.uniforms.bayWeather=weather;shader.uniforms.bayRain=rain;
    shader.uniforms.baySkyClock=clock;shader.uniforms.bayLunar=lunar;
    shader.vertexShader=shader.vertexShader
      .replace("#include <common>","#include <common>\nvarying float vMalibuSea; varying vec3 vBaySeaPoint;")
      .replace("#include <begin_vertex>","#include <begin_vertex>\nvMalibuSea = 1.0 - smoothstep(-0.137, -0.120, position.y); vBaySeaPoint=(modelMatrix*vec4(position,1.0)).xyz;");
    shader.fragmentShader=shader.fragmentShader
      .replace("#include <common>","#include <common>\nvarying float vMalibuSea; varying vec3 vBaySeaPoint; uniform float malibuNightWater,baySkyClock,bayWeather,bayRain; uniform vec3 bayLunar;")
      .replace("#include <opaque_fragment>",`
        // Derive depth from the original shore colours, before the night
        // multiplier. A changing exposure must not move the shoreline.
        float level=smoothstep(.15,.73,dot(vColor.rgb,vec3(.21,.72,.07)));
        // Four-stop ramp spread over the whole level range (Jade
        // 2026-12-20): the old two-stop mix saturated into a bright
        // near-shore band with hard edges. Each stop eases in over a
        // wide smoothstep and the shore peak sits lower, so far sea,
        // mid sea and shallows melt into one another.
        // Romantic dusk sea (Jade 2026-12-21): brightness kept from
        // the exposed-up pass (nothing falls to black), hues softened
        // from sapphire→peacock to low-saturation grey-blue and misty
        // violet so the water sits under the purple-pink sky.
        vec3 nightSea=mix(vec3(0.020,0.055,0.125),vec3(0.025,0.085,0.185),smoothstep(.04,.42,level));
        nightSea=mix(nightSea,vec3(0.035,0.140,0.245),smoothstep(.36,.74,level));
        nightSea=mix(nightSea,vec3(0.050,0.195,0.300),smoothstep(.68,1.0,level)*.9);
        outgoingLight=mix(outgoingLight,nightSea,vMalibuSea*malibuNightWater);
        if(vMalibuSea>.01){
          // Filter distant ripples and keep the moon inside a narrow highlight.
          vec3 ray=normalize(vBaySeaPoint-cameraPosition);
          vec2 p=vBaySeaPoint.xz;
          float rippleDetail=1.-smoothstep(.12,.75,max(length(dFdx(p)),length(dFdy(p))));
          float rip=rippleDetail*sin(p.x*.85+baySkyClock*.30)*sin(p.y*2.4-baySkyClock*.24);
          vec3 nrm=normalize(vec3(rip*.012,1.,sin(p.x*.55-p.y*1.9+baySkyClock*.20)*.015*rippleDetail));
          vec3 reflected=reflect(ray,nrm);
          float align=max(dot(reflected,bayLunar),0.);
          float moonUp=smoothstep(.015,.16,bayLunar.y);
          float sheen=pow(align,135.)*.085;
          float glint=pow(align,360.)*(.50+.50*rip)*.12*rippleDetail;
          outgoingLight+=vMalibuSea*malibuNightWater*moonUp*(sheen+glint)*vec3(.76,.84,1.)*(1.-bayWeather*.85);
          // Fresnel: grazing angles reflect the misty purple-pink
          // horizon sky, separating sea from sky without a hard line.
          float fres=pow(1.-max(dot(-ray,vec3(0.,1.,0.)),0.),3.);
          // Reuse the moon ripple and grazing angle, without another texture.
          float clearDay=(1.-smoothstep(.0,.18,malibuNightWater))*(1.-bayWeather*.8);
          float skyWeight=clamp(.52*fres+.036*rip*(1.-fres),0.,.55);
          outgoingLight=mix(outgoingLight,vec3(.44,.75,.96),vMalibuSea*clearDay*skyWeight);
          outgoingLight=mix(outgoingLight,vec3(.16,.19,.32),vMalibuSea*malibuNightWater*fres*.38*(1.-bayWeather*.5));
          // Light-cyan soft shore lace where the authored gradient
          // peaks, breathing slowly; wide and weak, never a hard line.
          float lace=smoothstep(.76,1.0,level+.012*sin(baySkyClock*.45+length(p)*.8));
          outgoingLight+=vMalibuSea*malibuNightWater*lace*vec3(.030,.075,.085);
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
