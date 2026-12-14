import * as T from "three";
import type {WeatherMix} from "../weather";

// Wetness and frost are carried by existing exterior geometry. No new
// mesh, texture upload, reflection buffer, or shadow-casting light.
export function bindIslandWeather(root:T.Object3D){
  const wet={value:0},snow={value:0},clock={value:0},wind={value:0},night={value:0};
  const seen=new Set<T.Material>();
  root.traverse(o=>{
    if(!(o instanceof T.Mesh)||Array.isArray(o.material))return;
    const mat=o.material;
    const land=o.name==="malibu_coastal_static_batch";
    const roof=!!mat.userData.roofTile;
    const terrace=!!mat.userData.islandWeatherSurface;
    if(!(land||roof||terrace)||seen.has(mat))return;
    seen.add(mat);
    const sway=land&&o.geometry.hasAttribute("bayWindWeight");
    const prior=mat.onBeforeCompile,key=mat.customProgramCacheKey();
    mat.customProgramCacheKey=()=>key+"-island-weather-v1-"+(land?"land":roof?"roof":"terrace")+(sway?"-wind":"");
    mat.onBeforeCompile=(shader: Parameters<T.Material["onBeforeCompile"]>[0], renderer: Parameters<T.Material["onBeforeCompile"]>[1])=>{
      prior.call(mat,shader,renderer);
      Object.assign(shader.uniforms,{islandWet:wet,islandSnow:snow,islandClock:clock,islandWind:wind,islandNight:night});
      shader.vertexShader=shader.vertexShader
        .replace("#include <common>","#include <common>\nvarying vec3 vIslandPoint; varying float vIslandUp; uniform float islandClock,islandWind;"+(sway?"\nattribute float bayWindWeight;":""))
        .replace("#include <begin_vertex>",`#include <begin_vertex>
          ${sway?"float sway=sin(islandClock*.85+position.x*.6+position.z*.4); transformed.x+=bayWindWeight*islandWind*.10*sway; transformed.z+=bayWindWeight*islandWind*.065*cos(islandClock*.69+position.z*.55);":""}
          vIslandPoint=(modelMatrix*vec4(transformed,1.)).xyz;
          vIslandUp=normalize(mat3(modelMatrix)*objectNormal).y;`);
      shader.fragmentShader=shader.fragmentShader
        .replace("#include <common>","#include <common>\nvarying vec3 vIslandPoint; varying float vIslandUp; uniform float islandWet,islandSnow,islandNight;")
        .replace("#include <map_fragment>",`#include <map_fragment>
          float cover=smoothstep(.25,.78,vIslandUp);
          float patch=.75+.25*sin(vIslandPoint.x*5.3+vIslandPoint.z*3.7)*sin(vIslandPoint.z*6.1-vIslandPoint.x*2.5);
          float frost=islandSnow*cover*patch*${roof?".86":".62"};
          diffuseColor.rgb*=1.-islandWet*cover*.16;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.96,1.),frost);`)
        .replace("#include <opaque_fragment>",`
          // Tiny sky sheen only on upward surfaces. No hard highlights at night.
          float skySheen=pow(clamp(vIslandUp,0.,1.),3.)*islandWet*(1.-islandSnow)*mix(.040,.007,islandNight);
          outgoingLight+=vec3(.65,.82,1.)*skySheen;
          #include <opaque_fragment>`);
    };
    mat.needsUpdate=true;
  });
  return (dt:number,t:number,mix:WeatherMix,dark:number,reduced:boolean)=>{
    const approach=(value:number,target:number,rise:number,fall:number)=>reduced?target:value+(target-value)*(1-Math.exp(-Math.min(dt,.1)/(target>value?rise:fall)));
    wet.value=approach(wet.value,mix.rain,4,55);
    snow.value=approach(snow.value,mix.snow,8,85);
    wind.value=.16+mix.wind*.60;
    clock.value=t;night.value=dark;
    return wet.value*(1-Math.min(1,mix.rain*3));
  };
}
