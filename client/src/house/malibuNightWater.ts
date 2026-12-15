import * as T from "three";
import type { DayPhase } from "../houseConfig";
import {singlePhase,weighted,type PhaseWeights} from "./continuousEnvironment";
import type { PaintBatch } from "./malibu";
import type { BreathingLights } from "./breathingLights";

/** Night tint is confined to the tide-height vertices of the shared ocean/pool
 * draw. The pool and bright shallow ribbons retain their normal phase scale.
 * No mirror camera, render target, blend pass, or per-frame upload. */
export function installNightWater(material:T.MeshBasicMaterial){
  const phase={value:0},weather={value:0},rain={value:0};
  const solar={value:new T.Vector3(0,1,0)},lunar={value:new T.Vector3(0,-1,0)},clock={value:0};
  material.customProgramCacheKey=()=>"malibu-night-water-celestial-v5";
  material.onBeforeCompile=shader=>{
    shader.uniforms.malibuNightWater=phase;shader.uniforms.bayWeather=weather;shader.uniforms.bayRain=rain;
    shader.uniforms.baySolar=solar;shader.uniforms.bayLunar=lunar;shader.uniforms.baySkyClock=clock;
    shader.vertexShader=shader.vertexShader
      .replace("#include <common>","#include <common>\nvarying float vMalibuSea; varying vec3 vBaySeaPoint;")
      .replace("#include <begin_vertex>","#include <begin_vertex>\nvMalibuSea = 1.0 - smoothstep(-0.137, -0.120, position.y); vBaySeaPoint=(modelMatrix*vec4(position,1.0)).xyz;");
    shader.fragmentShader=shader.fragmentShader
      .replace("#include <common>","#include <common>\nvarying float vMalibuSea; varying vec3 vBaySeaPoint; uniform float malibuNightWater,baySkyClock,bayWeather,bayRain; uniform vec3 baySolar,bayLunar;")
      .replace("#include <opaque_fragment>",`
        float level=clamp(dot(outgoingLight,vec3(0.21,0.72,0.07))*9.0,0.0,1.0);
        vec3 nightSea=mix(vec3(0.006,0.018,0.052),vec3(0.022,0.065,0.116),level);
        outgoingLight=mix(outgoingLight,nightSea,vMalibuSea*malibuNightWater);
        if(vMalibuSea>.01){
          vec3 ray=normalize(vBaySeaPoint-cameraPosition);
          vec3 reflected=reflect(ray,vec3(0.,1.,0.));
          vec2 p=vBaySeaPoint.xz;
          // Soft shore breaks travel towards the sand. Exact authored radial shoreline.
          float angle=atan(p.y,p.x);
          float shoreR=21.1+3.9*cos(angle-.21)+2.3*cos(2.*angle+.55)+1.18*sin(3.*angle+.25)+.64*cos(5.*angle);
          float shoreD=length(p)-shoreR;
          float band=fract(shoreD*.72+baySkyClock*.18);
          float foam=(1.-smoothstep(.065,.20,abs(band-.48)))*smoothstep(-.6,.15,shoreD)*(1.-smoothstep(.85,2.2,shoreD));
          foam*=smoothstep(-.65,.25,sin(angle*17.+baySkyClock*.35)+.4*sin(angle*31.));
          outgoingLight=mix(outgoingLight,mix(vec3(.82,.96,.92),vec3(.12,.20,.29),malibuNightWater),foam*mix(.48,.16,malibuNightWater));
          // Continuous world-space waves on every tide-height triangle.
          // Fine ripples anti-alias away with their pixel footprint; broad
          // swells remain visible farther out, even outside a celestial glint.
          float footprint=max(length(dFdx(p)),length(dFdy(p)));
          float detail=1.-smoothstep(.16,1.35,footprint);
          float broadDetail=1.-smoothstep(.85,5.5,footprint);
          float clock=baySkyClock;
          float swell=sin(p.x*.31+p.y*.47+clock*.32+.62*sin(p.x*.13-p.y*.19));
          float crossSwell=sin(p.x*-.54+p.y*.24-clock*.27+.45*sin(p.y*.20));
          float waves=.57*sin(p.x*.91+p.y*.37+clock*.38)+.43*sin(p.y*1.33-p.x*.29-clock*.29);
          float broad=(.63*swell+.37*crossSwell)*broadDetail;
          float fine=waves*detail;
          float continuousRipple=.68*broad+.32*fine;
          // Balanced bright/dark water variation, with no radial patch mask
          // and no requirement that the sun or moon be reflected here.
          float strength=mix(.095,.145,malibuNightWater)*(1.-bayWeather*.20);
          outgoingLight*=1.+strength*continuousRipple;
          outgoingLight+=mix(vec3(.006,.011,.014),vec3(.004,.009,.015),malibuNightWater)
            *(.5+.5*broad)*broadDetail;
          float ripples=mix(.48,.38+.29*smoothstep(-.7,.8,waves),detail);
          vec3 bent=normalize(reflected+vec3(.012*waves,.019*waves,.010*waves)*detail);
          // Broad, restrained celestial reflections no longer read as one
          // abrupt bright rectangle of texture surrounded by flat water.
          float sol=pow(max(dot(bent,baySolar),0.),56.)*smoothstep(-.02,.08,baySolar.y);
          float lun=pow(max(dot(bent,bayLunar),0.),36.)*smoothstep(-.015,.09,bayLunar.y);
          outgoingLight+=vMalibuSea*ripples*(sol*mix(vec3(.24,.20,.13),vec3(.29,.17,.15),1.-smoothstep(.01,.19,baySolar.y))+lun*vec3(.020,.033,.052))*(1.-bayWeather*.90);
          outgoingLight=mix(outgoingLight,outgoingLight*vec3(.84,.91,1.),bayWeather*.35*vMalibuSea);
          if(bayRain>.005){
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
    setBodies(sun:T.Vector3,moon:T.Vector3){solar.value.copy(sun);lunar.value.copy(moon);},
    setWeather(cloud:number,wet:number){weather.value=cloud;rain.value=wet;},
    tick(t:number){clock.value=t;}};
}

type Point=[number,number,number];
const SEA_EDGE=new T.Color(0x29436d);
/** Moonlight glitter edges feather into the deep night sea, not grey. */
const MOON_EDGE=new T.Color(0x11263f);
const MOON_GLINTS=[0xe9eef7,0xf6e3b0,0xdfe9f5,0xf2d492].map(c=>new T.Color(c));

/** 远海银金色月光碎钻反光带（主人 2026-12-14 夜晚升级定）：一带碎光
 * 从南岸外海向远海铺开，越远越疏越长；全部画进既有夜晚合批，逐颗
 * 挂呼吸相位随波明暗闪烁——零新批次、零光源、零逐帧更新。月亮在
 * 天上（夜空画布＋繁星），这带碎光只是它落在水面的倒影。 */
export function addMoonlightGlints(
  night:PaintBatch,breath:BreathingLights,shore:(angle:number)=>number,waterY:number,
){
  let n=0;
  for(let row=0;row<7;row++){
    for(let k=0;k<7;k++){
      const jitter=Math.sin(row*12.9+k*7.7)*.5+Math.sin(row*3.1+k*17.3)*.5;
      const angle=Math.PI/2+(k-3)*.055+jitter*.02;
      const edge=shore(angle);
      const r=edge+5.5+row*4.6+Math.abs(jitter)*1.7;
      const dirX=Math.cos(angle),dirZ=Math.sin(angle);
      const x=dirX*r,z=dirZ*r,y=waterY+.0052;
      const w=.34+row*.17+Math.abs(jitter)*.12,d=.045+.008*(k%3);
      const pt=(along:number,across:number):Point=>[x-dirZ*along+dirX*across,y,z+dirX*along+dirZ*across];
      const bright=MOON_GLINTS[(row+k)%MOON_GLINTS.length]!.clone()
        .lerp(MOON_EDGE,.18+.30*(row/7));
      const vertices=[pt(-w,0),pt(-w*.36,-d),pt(w*.38,-d*.69),pt(w,0),pt(w*.33,d),pt(-w*.48,d*.66)];
      breath.mark(row*.37+k*.173,()=>{
        for(let v=0;v<vertices.length;v++)
          night.tri(pt(0,0),vertices[v]!,vertices[(v+1)%vertices.length]!,bright,MOON_EDGE,MOON_EDGE);
      });
      n++;
    }
  }
  return n;
}
const AMBER=[0xebbe9a,0xfad7a2,0xca8c85,0xffca9f].map(c=>new T.Color(c));

/** Broken glints line up from the inner bay toward existing amber shore
 * lights. Opaque, feathered vertex colour rather than a glowing flat stripe. */
export function addShoreLightReflections(
  night:PaintBatch,shore:(angle:number)=>number,waterY:number,anchors:readonly (readonly [number,number])[],
){
  const countBefore=night.p.length/3;
  for(const [i,[anchorX,anchorZ]] of anchors.entries()){
    const dir=Math.atan2(anchorZ,anchorX),radius=Math.hypot(anchorX,anchorZ);
    const dirX=Math.cos(dir),dirZ=Math.sin(dir),edge=shore(dir);
    if(radius<edge+4)continue;
    for(let j=0;j<8;j++){
      const gap=1.18+j*1.10+(i%3)*.16+.31*Math.sin(i*2+j*3.1);
      const r=radius-gap;
      if(r<edge+1.75)continue;
      const lateral=Math.sin(j*2.7+i)*(.14+j*.037);
      const x=dirX*r-dirZ*lateral,z=dirZ*r+dirX*lateral;
      const y=waterY+.0051, w=.20+.039*j+.055*(i%3),d=.055+.006*(j%4);
      const pt=(along:number,across:number):Point=>[x-dirZ*along+dirX*across,y,z+dirX*along+dirZ*across];
      const bright=SEA_EDGE.clone().lerp(AMBER[i%AMBER.length]!,.17+.21*(1-j/8)+.08*Math.cos(j*3+i));
      const vertices=[pt(-w,0),pt(-w*.36,-d),pt(w*.38,-d*.69),pt(w,0),pt(w*.33,d),pt(-w*.48,d*.66)];
      for(let v=0;v<vertices.length;v++)
        night.tri(pt(0,0),vertices[v]!,vertices[(v+1)%vertices.length]!,bright,SEA_EDGE,SEA_EDGE);
    }
  }
  return (night.p.length/3-countBefore)/3;
}
