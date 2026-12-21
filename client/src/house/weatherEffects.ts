import * as T from "three";
import type { WeatherMix } from "../weather";
import { CLEAR_WEATHER } from "../weather";
import { LAYOUT, RIDGE_Y } from "./villaConfig";

const {main,tea,teaRoof}=LAYOUT;
/** Roof allowance around authored wall planes; unchanged for the current villa. */
export const PRECIPITATION_SHELTER = [
  {cx:(main.x0+main.x1)/2,cz:(main.z0+main.z1)/2,hx:(main.x1-main.x0)/2+.45,hz:(main.z1-main.z0)/2+.45, top:RIDGE_Y+.52},
  {cx:(tea.x0+tea.x1)/2,cz:(tea.z0+tea.z1)/2+.025,hx:(tea.x1-tea.x0)/2+.30,hz:(tea.z1-tea.z0)/2+.375,top:teaRoof.ySouth+.35},
] as const;
const f=(n:number)=>n.toFixed(4);
const shelterGlsl=PRECIPITATION_SHELTER.map(({cx,cz,hx,hz,top})=>
  `(1.-step(${f(hx)},abs(p.x-(${f(cx)}))))*(1.-step(${f(hz)},abs(p.z-(${f(cz)}))))*(1.-step(${f(top)},p.y))`);
const EAVE_DRIP_X=main.x1+.30;

// Static seeds only. GPU wraps falling particles through a world-space volume.
// No CPU particle loop, collisions, shadow maps or extra lights. Suppress
// precipitation below the house roof within its footprint, even in cutaway.
export function createWeatherEffects(mobile:boolean){
  // Keep the same two GPU batches, but cover the beach as well as the villa.
  const rainCount=mobile?1000:2000,snowCount=mobile?460:900;
  const rand=(i:number,k:number)=>{const x=Math.sin(i*127.1+k*311.7)*43758.5453;return x-Math.floor(x);};
  const create=(count:number,rain:boolean)=>{
    const n=rain?2:1,positions=new Float32Array(count*n*3),seeds=new Float32Array(count*n*2);
    for(let i=0;i<count;i++){
      for(let j=0;j<n;j++){
        const k=i*n+j;
        // Reserve a small portion of the existing line batch for runoff at
        // the outer eaves; negative seed height is a private drip marker.
        if(rain&&i<28)positions.set([EAVE_DRIP_X+rand(i+1,1)*.12,-1-rand(i+1,2)*4.3,(rand(i+1,3)-.5)*5.45],k*3);
        else positions.set([(rand(i+1,1)-.5)*52,rand(i+1,2)*19,(rand(i+1,3)-.5)*52],k*3);
        seeds.set([rand(i+1,4),j],k*2);
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.BufferAttribute(positions,3));
    geometry.setAttribute("seed",new T.BufferAttribute(seeds,2));
    const uniforms={clock:{value:0},strength:{value:0},wind:{value:0},night:{value:0},pixelRatio:{value:1}};
    const material=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,depthTest:true,toneMapped:false,
      vertexShader:`
        #include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec2 seed;
        uniform float clock,strength,wind,pixelRatio;
        varying float vAlpha;
        void main(){
          float speed=${rain?"6.5+seed.x*3.5":"0.42+seed.x*.48"};
          vec3 p=position;
          p.y=mod(position.y-mod(clock*speed,19.),19.);
          p.x+=wind*(19.-p.y)*${rain?".17":".12"};
          ${rain?"p.y+=seed.y*(.37+seed.x*.21);p.x-=seed.y*wind*.095;":"p.x+=sin(clock*.65+seed.x*30.)*.55;p.z+=cos(clock*.47+seed.x*21.)*.35;"}
          float drip=1.-step(0.,position.y);
          if(drip>.5){p.x=position.x;p.z=position.z;p.y=.20+mod(-position.y-clock*3.6,5.55)+seed.y*.18;}
          float shelter=max(${shelterGlsl[0]},${shelterGlsl[1]});
          vAlpha=(1.-shelter*(1.-drip))*smoothstep(.0,.55,p.y)*(1.-smoothstep(17.5,19.,p.y))*smoothstep(seed.x-.08,seed.x+.08,strength);
          vec4 mv=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*mv;
          gl_PointSize=clamp((44.+seed.x*24.)*pixelRatio/max(1.,-mv.z),2.25*pixelRatio,8.*pixelRatio);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader:`
        #include <common>
        #include <logdepthbuf_pars_fragment>
        uniform float strength,night;
        varying float vAlpha;
        void main(){
          #include <logdepthbuf_fragment>
          float a=vAlpha*${rain?".62":".92"}*mix(1.,.90,night);
          ${rain?"":"a*=1.-smoothstep(.23,.5,length(gl_PointCoord-.5));"}
          if(a<.006)discard;
          gl_FragColor=vec4(mix(vec3(.91,.95,1.),vec3(.78,.85,1.),night),a);
          #include <colorspace_fragment>
        }`});
    const mesh=rain?new T.LineSegments(geometry,material):new T.Points(geometry,material);
    mesh.name=rain?"weather_rain_batch":"weather_snow_batch";mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=25;mesh.raycast=()=>{};
    return {mesh,uniforms,geometry,material};
  };
  const rain=create(rainCount,true),snow=create(snowCount,false),group=new T.Group();
  group.name="shanghai_weather_effects";group.add(rain.mesh,snow.mesh);
  return {group,tick(t:number,mix:WeatherMix,night:number,ratio:number,moving:boolean){
    for(const [batch,gain] of [[rain,mix.rain],[snow,mix.snow]] as const){
      const value=gain*(mobile&&moving?.85:1);
      batch.mesh.visible=value>.005;
      if(!batch.mesh.visible)continue;
      batch.uniforms.clock.value=t;batch.uniforms.strength.value=value;
      batch.uniforms.wind.value=mix.wind;batch.uniforms.night.value=night;batch.uniforms.pixelRatio.value=ratio;
    }
  },dispose(){for(const batch of [rain,snow]){batch.geometry.dispose();batch.material.dispose();}}};
}
export function blendWeather(out:WeatherMix,target:WeatherMix,dt:number,reduced:boolean){
  const t=reduced?1:1-Math.exp(-Math.min(dt,.1)/2.4);
  let changed=false;
  for(const k of Object.keys(CLEAR_WEATHER) as (keyof WeatherMix)[]){
    const old=out[k],delta=target[k]-old;
    out[k]=Math.abs(delta)<.0005?target[k]:old+delta*t;
    changed=changed||Math.abs(out[k]-old)>1e-7;
  }
  return changed;
}
