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
export function clockWeights(date:Date):PhaseWeights {
  const hour=date.getHours()+date.getMinutes()/60+date.getSeconds()/3600+date.getMilliseconds()/3600000;
  for(let i=1;i<clockStops.length;i++){
    const [end,b]=clockStops[i]!,[start,a]=clockStops[i-1]!;
    if(hour<=end){
      const x=(hour-start)/(end-start);
      return mixWeights(singlePhase(a),singlePhase(b),x*x*(3-2*x));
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
// One sky draw, immutable textures. No canvas redraws, per-frame texture
// uploads, additional lights, environment-map rebakes or postprocessing.
export function createContinuousSky(){
  const maps=[createCoastalMorningSky(),createSunlitSky(),createCoastalDuskSky(),createCoastalEveningSky()]
    .map((map,i)=>{
      if(map)return map;
      const hex=new T.Color(phaseLook(PHASES[i]!).bg).getHex();
      const fallback=new T.DataTexture(new Uint8Array([hex>>16&255,hex>>8&255,hex&255,255]),1,1);
      fallback.colorSpace=T.SRGBColorSpace;fallback.needsUpdate=true;return fallback;
    });
  const uniforms={
    morningMap:{value:maps[0]},dayMap:{value:maps[1]},duskMap:{value:maps[2]},nightMap:{value:maps[3]},
    weights:{value:new T.Vector4(0,1,0,0)},nightRotation:{value:0},clock:{value:0},
  };
  const material=new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,depthTest:false,toneMapped:false,fog:false,
    vertexShader:`
      varying vec3 direction;
      void main(){
        direction=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.0);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader:`
      uniform sampler2D morningMap,dayMap,duskMap,nightMap;
      uniform vec4 weights;
      uniform float nightRotation,clock;
      varying vec3 direction;
      vec2 skyUV(vec3 d){return vec2(atan(d.z,d.x)*0.159154943+.5,asin(clamp(d.y,-1.,1.))*.318309886+.5);}
      void main(){
        vec3 d=normalize(direction);
        vec2 uv=skyUV(d);
        float c=cos(nightRotation),s=sin(nightRotation);
        vec2 nUV=skyUV(vec3(c*d.x-s*d.z,d.y,s*d.x+c*d.z));
        vec3 col=vec3(0.);
        if(weights.x>0.)col+=texture2D(morningMap,uv).rgb*weights.x;
        if(weights.y>0.)col+=texture2D(dayMap,uv).rgb*weights.y;
        if(weights.z>0.)col+=texture2D(duskMap,nUV).rgb*weights.z;
        if(weights.w>0.){
          vec3 night=texture2D(nightMap,nUV).rgb;
          float star=smoothstep(.20,.65,max(night.r,max(night.g,night.b)));
          float moonMask=smoothstep(.012,.035,distance(nUV,vec2(.5-52.5/360.,.5+14.4/180.)));
          float seed=fract(sin(dot(floor(nUV*vec2(2048.,1024.)),vec2(12.9898,78.233)))*43758.5453);
          night*=1.+star*moonMask*.10*sin(clock*.65+seed*6.2831853);
          col+=night*weights.w;
        }
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  });
  const geometry=new T.SphereGeometry(1,32,16);
  const mesh=new T.Mesh(geometry,material);
  mesh.name="continuous_island_sky";mesh.frustumCulled=false;mesh.renderOrder=-10000;
  mesh.raycast=()=>{};
  return {mesh,set(w:PhaseWeights,rotation:number){uniforms.weights.value.set(...w);uniforms.nightRotation.value=rotation;},
    tick(t:number){uniforms.clock.value=t;},dispose(){geometry.dispose();material.dispose();maps.forEach(m=>m.dispose());}};
}

/** One point batch: twenty-six sparse fireflies, no shadow/light sources. */
export function createNightFireflies(){
  const n=26;
  const pos=new Float32Array(n*3),colors=new Float32Array(n*3);
  const seeds=Array.from({length:n},(_,i)=>{
    const rand=(k:number)=>{const v=Math.sin((i+1)*91.73+k*27.19)*43758.5453;return v-Math.floor(v);};
    const zone=i%3;
    return {x:zone===0?-2.9+rand(1)*3.2:zone===1?-4.4+rand(1)*2.1:3.8+rand(1)*2.0,
      z:zone===0?-7+rand(2)*2.0:zone===1?-2.4+rand(2)*4.8:1.5+rand(2)*3.0,
      y:.28+rand(3)*1.55,p:rand(4)*Math.PI*2,s:.16+rand(5)*.22};
  });
  const g=new T.BufferGeometry();
  const positions=new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage);
  const tint=new T.BufferAttribute(colors,3).setUsage(T.DynamicDrawUsage);
  g.setAttribute("position",positions);g.setAttribute("color",tint);
  const size=32,data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const d=Math.hypot((x+.5-size/2)/(size/2),(y+.5-size/2)/(size/2));
    const a=Math.max(0,1-d),j=(y*size+x)*4;
    data[j]=255;data[j+1]=225;data[j+2]=157;data[j+3]=Math.round(255*Math.min(1,a*a*.55+Math.pow(a,12)*.9));
  }
  const tex=new T.DataTexture(data,size,size);tex.colorSpace=T.SRGBColorSpace;
  tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
  const m=new T.PointsMaterial({map:tex,size:.13,sizeAttenuation:true,vertexColors:true,
    transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});
  const mesh=new T.Points(g,m);mesh.name="midnight_fireflies";mesh.frustumCulled=false;
  mesh.visible=false;mesh.raycast=()=>{};mesh.renderOrder=17;
  let lastTick=-1;
  function tick(t:number,gain:number){
    mesh.visible=gain>.001;m.opacity=gain*.9;if(!mesh.visible)return;
    if(t===lastTick)return;
    lastTick=t;
    seeds.forEach((p,i)=>{
      positions.setXYZ(i,p.x+.18*Math.sin(t*p.s+p.p),p.y+.12*Math.sin(t*.33+p.p),p.z+.19*Math.cos(t*p.s+p.p));
      const k=.14+.86*Math.pow(.5+.5*Math.sin(t*.85+p.p),2);
      tint.setXYZ(i,k,k*.88,k*.62);
    });positions.needsUpdate=true;tint.needsUpdate=true;
  }
  return {mesh,tick,dispose(){g.dispose();m.dispose();tex.dispose();}};
}
