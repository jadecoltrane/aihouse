import * as T from "three";
import type { DayPhase } from "../houseConfig";
import {singlePhase,weighted,type PhaseWeights} from "./continuousEnvironment";

/** Clean sea surface (Jade 2026-12-20): no wave-like texture at all -- no
 * baked bands or horizon glints (removed in malibu.ts). By day the sea is
 * its authored colour gradient; at night a bright moonlit sapphire-to-
 * peacock gradient (Jade 2026-12-21: she fears the night sea, so it is
 * exposed up -- moonlight spread over the whole surface, never a black
 * abyss; the deep-blue sky stays as the dark backdrop) with a fine
 * low-amplitude slow shader ripple perturbing only the reflection,
 * fresnel sky reflection at grazing angles, silver-blue glints inside
 * one moonlight band, and a pale lace edge where the authored gradient
 * peaks at the shore. Rain rings only while it actually rains. The
 * raised pool sharing this draw keeps its own caustics (poolCaustics.ts)
 * and phase scale. */
export function installNightWater(material:T.MeshBasicMaterial){
  const phase={value:0},weather={value:0},rain={value:0};
  const clock={value:0},lunar={value:new T.Vector3(0,-1,0)};
  material.customProgramCacheKey=()=>"malibu-clean-sea-v10";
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
        // Exposed up (Jade 2026-12-21, reversing the same-day press-
        // darker pass): she fears the night sea, so the water reads as
        // moonlight spread over the whole surface -- every stop roughly
        // doubles in linear value, far sea lifted most so nothing falls
        // to black, hues stay sapphire→peacock. The sky keeps its deep
        // blue as backdrop; only the sea comes up.
        vec3 nightSea=mix(vec3(0.006,0.055,0.160),vec3(0.008,0.095,0.210),smoothstep(.04,.42,level));
        nightSea=mix(nightSea,vec3(0.014,0.155,0.270),smoothstep(.36,.74,level));
        nightSea=mix(nightSea,vec3(0.022,0.215,0.320),smoothstep(.68,1.0,level)*.9);
        outgoingLight=mix(outgoingLight,nightSea,vMalibuSea*malibuNightWater);
        if(vMalibuSea>.01){
          // Moonlight band on the clean gradient, widened and
          // strengthened 2026-12-21 so the moonlight visibly spreads
          // and the sparkle reads across more of the surface (still a
          // band, not the old broad wash that greyed the whole near
          // sea). Fine low-amplitude slow shader ripple perturbs
          // the reflection only; silver-blue glints stay inside the band.
          vec3 ray=normalize(vBaySeaPoint-cameraPosition);
          vec2 p=vBaySeaPoint.xz;
          float rip=sin(p.x*1.7+baySkyClock*.35)*sin(p.y*1.3-baySkyClock*.27);
          vec3 nrm=normalize(vec3(rip*.018,1.,sin(p.x*.9-p.y*1.1+baySkyClock*.22)*.018));
          vec3 reflected=reflect(ray,nrm);
          float align=max(dot(reflected,bayLunar),0.);
          float sheen=(pow(align,60.)*.55+pow(align,16.)*.16)*smoothstep(-.015,.09,bayLunar.y);
          float glint=pow(align,200.)*(.55+.45*sin(baySkyClock*1.4+p.x*7.1+p.y*5.3))*smoothstep(-.015,.09,bayLunar.y);
          outgoingLight+=vMalibuSea*malibuNightWater*(sheen*vec3(.30,.36,.46)+glint*.50*vec3(.55,.84,1.))*(1.-bayWeather*.85);
          // Fresnel: grazing angles reflect the lavender-silver horizon sky,
          // separating sea (teal sapphire) from sky (indigo violet).
          float fres=pow(1.-max(dot(-ray,vec3(0.,1.,0.)),0.),3.);
          outgoingLight=mix(outgoingLight,vec3(.14,.17,.32),vMalibuSea*malibuNightWater*fres*.38*(1.-bayWeather*.5));
          // Faint shore sheen where the authored gradient peaks,
          // breathing slowly; wide and weak so it never draws a line.
          float lace=smoothstep(.76,1.0,level+.012*sin(baySkyClock*.45+length(p)*.8));
          outgoingLight+=vMalibuSea*malibuNightWater*lace*vec3(.024,.045,.050);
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
