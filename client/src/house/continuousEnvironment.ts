import * as T from "three";
import { type DayPhase } from "../houseConfig";
import { createSunlitSky, createCoastalMorningSky, createCoastalDuskSky, createCoastalEveningSky, phaseLook } from "./sunlitSky";

export const PHASES = ["morning","day","dusk","night"] as const;
export type PhaseWeights = readonly [number,number,number,number];
export const singlePhase = (phase:DayPhase):PhaseWeights =>
  PHASES.map(p=>p===phase?1:0) as unknown as PhaseWeights;
export function mixWeights(a:PhaseWeights,b:PhaseWeights,t:number):PhaseWeights {
  return [0,1,2,3].map(i=>T.MathUtils.lerp(a[i]!,b[i]!,t)) as unknown as PhaseWeights;
}
export function dominantPhase(w:PhaseWeights):DayPhase {
  return PHASES[w.indexOf(Math.max(...w))]!;
}
// Device local clock, including seconds. The repeated midnight endpoint is
// intentional: no discontinuity at 23:59:59 / 00:00:00.
const clockStops:readonly (readonly [number,DayPhase])[]=[
  [0,"night"],[4.5,"night"],[7,"morning"],[11,"day"],[15,"day"],
  [18,"dusk"],[20,"night"],[24,"night"],
];
export function localHour(date:Date){return date.getHours()+date.getMinutes()/60+date.getSeconds()/3600+date.getMilliseconds()/3600000;}
// Local bedtime, independent of the sky and weather. Lights fade over
// the last 12 seconds before 23:00, and wake gently at 06:00.
const smoothStep=(x:number)=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};
export function awakeLighting(hour:number){
  const h=((hour%24)+24)%24;
  return smoothStep((h-6)*60)*smoothStep((23-h)*300);
}
export function clockWeights(date:Date|number):PhaseWeights {
  const hour=typeof date==="number"?date:localHour(date);
  for(let i=1;i<clockStops.length;i++){
    const [end,b]=clockStops[i]!,[start,a]=clockStops[i-1]!;
    if(hour<=end){
      const x=(hour-start)/(end-start);
      return mixWeights(singlePhase(a),singlePhase(b),smoothStep(x));
    }
  }
  return singlePhase("night");
}
export function weighted(w:PhaseWeights, values:readonly number[]) {
  return w.reduce((sum,k,i)=>sum+k*values[i]!,0);
}
export function blendColor(out:T.Color,w:PhaseWeights,colors:readonly T.Color[]) {
  out.setRGB(0,0,0);
  for(let i=0;i<4;i++){
    const c=colors[i]!,k=w[i]!;
    out.r+=c.r*k;out.g+=c.g*k;out.b+=c.b*k;
  }
  return out;
}
// Art-directed island orbit, periodic at midnight. Not an astronomical
// ephemeris: sunrise 06:00, sunset 18:00; one crescent opposite the sun.
export const PREVIEW_HOURS:Record<DayPhase,number>={morning:7,day:12,dusk:17.7,night:23};
export function mixHours(a:number,b:number,t:number){
  return ((a+(((b-a+36)%24)-12)*t)%24+24)%24;
}
// Low, phone-friendly visual orbit. The main architectural light can keep
// its original higher elevation to preserve the established villa shading.
export function celestialDirections(hour:number,peakAltitude=10){
  const angle=(hour-6)*Math.PI/12;
  const altitude=Math.sin(angle)*Math.PI*peakAltitude/180;
  const azimuth=angle-0.30;
  const sun=new T.Vector3(Math.cos(azimuth)*Math.cos(altitude),Math.sin(altitude),Math.sin(azimuth)*Math.cos(altitude));
  const moon=sun.clone().negate();
  return {sun,moon};
}
// One sky draw, immutable textures. No canvas redraws, per-frame texture
// uploads, additional lights, environment-map rebakes or postprocessing.
export function createContinuousSky(){
  const maps=[createCoastalMorningSky(),createSunlitSky(),createCoastalDuskSky(),createCoastalEveningSky()]
    .map((map,i)=>{
      if(map){
        // Longitude is periodic; no mipmap discontinuity at atan's wrap.
        map.wrapS=T.RepeatWrapping;map.wrapT=T.ClampToEdgeWrapping;
        map.generateMipmaps=false;map.minFilter=T.LinearFilter;map.magFilter=T.LinearFilter;
        return map;
      }
      const hex=new T.Color(phaseLook(PHASES[i]!).bg).getHex();
      const fallback=new T.DataTexture(new Uint8Array([hex>>16&255,hex>>8&255,hex&255,255]),1,1);
      fallback.wrapS=T.RepeatWrapping;fallback.wrapT=T.ClampToEdgeWrapping;
      fallback.generateMipmaps=false;fallback.minFilter=T.LinearFilter;fallback.magFilter=T.LinearFilter;
      fallback.colorSpace=T.SRGBColorSpace;fallback.needsUpdate=true;return fallback;
    });
  const uniforms={
    skyInverseProjection:{value:new T.Matrix4()},skyCameraWorld:{value:new T.Matrix4()},
    morningMap:{value:maps[0]},dayMap:{value:maps[1]},duskMap:{value:maps[2]},nightMap:{value:maps[3]},
    weights:{value:new T.Vector4(0,1,0,0)},nightRotation:{value:0},clock:{value:0},
    sunDir:{value:new T.Vector3(0,1,0)},moonDir:{value:new T.Vector3(0,-1,0)},weatherCloud:{value:0},weatherMist:{value:0},weatherRain:{value:0},weatherSnow:{value:0},afterRain:{value:0},
  };
  const material=new T.ShaderMaterial({
    uniforms,side:T.FrontSide,depthWrite:false,depthTest:false,toneMapped:false,fog:false,
    vertexShader:`
      uniform mat4 skyInverseProjection,skyCameraWorld;
      varying vec3 direction;
      void main(){
        // One oversized screen triangle: no sphere seams, no horizon cracks,
        // no near/far clipping, and no shared internal triangle edge.
        vec4 ray=skyInverseProjection*vec4(position.xy,1.,1.);
        direction=mat3(skyCameraWorld)*ray.xyz;
        gl_Position=vec4(position.xy,1.,1.);
      }`,
    fragmentShader:`
      uniform sampler2D morningMap,dayMap,duskMap,nightMap;
      uniform vec4 weights;
      uniform float nightRotation,clock;
      uniform vec3 sunDir,moonDir;
      uniform float weatherCloud,weatherMist,weatherRain,weatherSnow,afterRain;
      varying vec3 direction;
      vec2 skyUV(vec3 d){return vec2(atan(d.z,d.x)*0.159154943+.5,asin(clamp(d.y,-1.,1.))*.318309886+.5);}
      // Seam-free sampling (Jade 2026-12-21, 天上的竖线): atan wraps u
      // 1->0 at one azimuth, so the implicit screen-space derivative of
      // u spikes by a full turn on that column and mobile GPUs paint it
      // as a faint vertical line -- one for uv (morning/day) and a
      // second, rotated one for nUV (dusk/night). Hand the sampler
      // explicit gradients with the wrap removed from the derivative;
      // with RepeatWrapping on longitude the sample itself is then
      // periodic and no azimuth can draw a line, at any camera angle.
      vec2 seamGrad(vec2 g){g.x-=round(g.x);return g;}
      vec3 skySample(sampler2D map,vec2 uv){
        return textureGrad(map,uv,seamGrad(dFdx(uv)),seamGrad(dFdy(uv))).rgb;
      }
      void main(){
        vec3 d=normalize(direction);
        vec2 uv=skyUV(d);
        float c=cos(nightRotation),s=sin(nightRotation);
        vec2 nUV=skyUV(vec3(c*d.x-s*d.z,d.y,s*d.x+c*d.z));
        vec3 col=vec3(0.);
        if(weights.x>0.)col+=skySample(morningMap,uv)*weights.x;
        if(weights.y>0.)col+=skySample(dayMap,uv)*weights.y;
        if(weights.z>0.)col+=skySample(duskMap,nUV)*weights.z;
        if(weights.w>0.){
          vec3 night=skySample(nightMap,nUV);
          float star=smoothstep(.20,.65,max(night.r,max(night.g,night.b)));
          float seed=sin(dot(d,vec3(47.3,67.1,91.7)))*2.8+sin(dot(d,vec3(103.5,-57.9,33.7)));
          night*=1.+star*.10*sin(clock*.65+seed);
          col+=night*weights.w;
        }
        // Angular discs and halos in world direction, not painted into the
        // phase maps. A single sun and moon remain coherent during a blend.
        float sd=length(d-sunDir), md=length(d-moonDir);
        float sunVis=smoothstep(-.025,.015,sunDir.y);
        float moonVis=smoothstep(-.018,.025,moonDir.y);
        float warm=1.-smoothstep(.015,.16,sunDir.y);
        vec3 solar=mix(vec3(1.,.89,.61),vec3(1.,.59,.34),warm);
        float sunAA=clamp(fwidth(sd),.001,.004);
        float disc=1.-smoothstep(.024-sunAA,.024+sunAA,sd);
        float halo=exp(-sd*sd/.009)*.16+exp(-sd*sd/.0011)*.24;
        col+=solar*halo*sunVis;
        col=mix(col,solar,disc*sunVis);
        col+=vec3(1.,.55,.38)*exp(-sd*sd/.18)*warm*.12*smoothstep(-.14,.03,sunDir.y);
        vec3 right=normalize(cross(vec3(0.,1.,0.),moonDir));
        vec3 up=cross(moonDir,right);
        vec2 mp=vec2(dot(d,right),dot(d,up));
        mp=mat2(.943,.333,-.333,.943)*mp;
        float moonAA=clamp(fwidth(md),.0007,.003);
        float outer=1.-smoothstep(.016-moonAA,.016+moonAA,md);
        float cutout=1.-smoothstep(.016-moonAA,.016+moonAA,length(mp+vec2(.009,0.)));
        float crescent=outer*(1.-cutout);
        // No moon halo (Jade 2026-12-20): clean milky disc only.
        col=mix(col,vec3(1.,.95,.86),crescent*moonVis);
        // Weather overlay on the existing sky draw. Muted lavender-silver
        // clouds retain the original time-of-day palette and obscure stars.
        if(weatherCloud>.001){
          float layer=.64+.18*sin(d.x*8.+d.z*5.+clock*.025)+.14*sin(d.z*15.-d.y*7.-clock*.017);
          float veil=weatherCloud*mix(.28,.98,smoothstep(.27,.76,layer+weatherCloud*.22));
          // Pearl-lavender overcast, rain in sea-glass blue, snow in
          // frosted ivory. All are linear RGB; night stays genuinely dark.
          vec3 pearl=mix(vec3(.64,.65,.75),vec3(.023,.032,.072),weights.w);
          pearl=mix(pearl,vec3(.72,.54,.67),weights.z*.38);
          vec3 rainTint=mix(vec3(.43,.54,.66),vec3(.020,.031,.063),weights.w);
          vec3 snowTint=mix(vec3(.81,.84,.92),vec3(.051,.070,.132),weights.w);
          vec3 overcast=mix(pearl,rainTint,weatherRain*.75);
          overcast=mix(overcast,snowTint,weatherSnow*.86);
          col=mix(col,overcast*(.90+.14*layer),veil);
        }
        col=mix(col,mix(vec3(.70,.72,.80),vec3(.068,.084,.145),weights.w),weatherMist*.32*(1.-smoothstep(.0,.4,abs(d.y))));
        // A restrained, natural-position rainbow only after showers with
        // low sunlight and a clearing sky. No extra sky geometry.
        if(afterRain>.01 && sunDir.y>.01 && sunDir.y<.45 && weights.w<.01){
          float arc=acos(clamp(dot(d,-sunDir),-1.,1.));
          float red=exp(-pow((arc-.742)/.006,2.));
          float green=exp(-pow((arc-.725)/.006,2.));
          float blue=exp(-pow((arc-.708)/.007,2.));
          float fade=smoothstep(.01,.10,d.y)*(1.-weatherCloud)*afterRain*.10;
          col+=vec3(red,green,blue)*fade;
        }
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  });
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  const mesh=new T.Mesh(geometry,material);
  mesh.name="continuous_island_sky";mesh.frustumCulled=false;mesh.renderOrder=-10000;
  mesh.raycast=()=>{};
  mesh.onBeforeRender=(_renderer,_scene,camera)=>{
    uniforms.skyInverseProjection.value.copy(camera.projectionMatrixInverse);
    uniforms.skyCameraWorld.value.copy(camera.matrixWorld);
  };
  return {mesh,set(w:PhaseWeights,rotation:number){uniforms.weights.value.set(...w);uniforms.nightRotation.value=rotation;},
    setBodies(sun:T.Vector3,moon:T.Vector3){uniforms.sunDir.value.copy(sun);uniforms.moonDir.value.copy(moon);},
    setWeather(cloud:number,mist:number,rain=0,snow=0){uniforms.weatherCloud.value=cloud;uniforms.weatherMist.value=mist;uniforms.weatherRain.value=rain;uniforms.weatherSnow.value=snow;},
    setAfterRain(value:number){uniforms.afterRain.value=value;},
    tick(t:number){uniforms.clock.value=t;},dispose(){geometry.dispose();material.dispose();maps.forEach(m=>m.dispose());}};
}

