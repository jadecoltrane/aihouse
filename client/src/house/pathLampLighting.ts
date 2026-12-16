import * as T from "three";
import type {PaintBatch} from "./malibu";
import {WALK_LENGTH,sampleIslandWalk,nearIslandWalk} from "./islandWalk";

export type PathLampSite={x:number;z:number;y:number};
export const PATH_LAMP_SPACING=3.1;
export const PATH_LAMP_RADIUS=2.65;
const EXTENT=32,SIZE=256;

// A single list drives both the physical lanterns and their ground light.
// Positions come from the same closed path used by visitors.
export function ringLampSites(ground:(x:number,z:number)=>number,shore:(a:number)=>number,obstacles:ReadonlyArray<readonly [number,number]>=[]):PathLampSite[]{
  const sites:PathLampSite[]=[];
  const count=Math.ceil(WALK_LENGTH/PATH_LAMP_SPACING);
  for(let i=0;i<count;i++){
    const d=(i+.5)*WALK_LENGTH/count;
    // Move along the verge to avoid gate approaches or existing trees.
    for(const shift of [0,.45,-.45,.9,-.9]){
      const p=sampleIslandWalk(d+shift,.96);
      const x=p.x,z=p.z;
      if(nearIslandWalk(x,z,.78))continue;
      if(obstacles.some(([a,b])=>Math.hypot(x-a,z-b)<.65))continue;
      if(sites.some(q=>Math.hypot(x-q.x,z-q.z)<1.4))continue;
      if(Math.hypot(x,z)>shore(Math.atan2(z,x))*.96)continue;
      const y=ground(x,z);
      if(!Number.isFinite(y)||y<-.08)continue;
      sites.push({x,z,y:y+.81});break;
    }
  }
  return sites;
}
export function addRingPathLamps(land:PaintBatch,night:PaintBatch,ground:(x:number,z:number)=>number,shore:(a:number)=>number,sites:PathLampSite[],obstacles:ReadonlyArray<readonly [number,number]>=[]){
  for(const site of ringLampSites(ground,shore,obstacles)){
    sites.push(site);
    const {x,y,z}=site,p=(h:number):[number,number,number]=>[x,y+h,z];
    // Small bronze post, opaque cream lens and cap; no disk on pavement.
    land.tube(p(-.81),p(-.72),.085,.058,0xa38165,6);
    land.tube(p(-.74),p(-.13),.031,.023,0xa38165,6);
    land.tube(p(-.14),p(-.09),.044,.078,0xb08b65,6);
    land.tube(p(-.09),p(.09),.063,.078,0xf8ecd1,6);
    land.tube(p(.09),p(.17),.098,.022,0xb08b65,6);
    night.tube(p(-.082),p(.082),.066,.081,0xffdb98,6,true);
  }
}

// Smooth irradiance, not luminous floor meshes: a small static light map
// samples actual grass, paving and the lower part of nearby furnishings.
export function pathLampLevel(x:number,z:number,sites:readonly PathLampSite[]){
  let gain=0;
  for(const p of sites){
    const t=Math.max(0,1-((x-p.x)**2+(z-p.z)**2)/(PATH_LAMP_RADIUS**2));
    gain+=t*t;
  }
  return Math.min(1,gain);
}
export function installPathLampLighting(mat:T.MeshLambertMaterial,sites:readonly PathLampSite[]){
  const data=new Uint8Array(SIZE*SIZE*4);
  for(let j=0;j<SIZE;j++)for(let i=0;i<SIZE;i++){
    const x=((i+.5)/SIZE*2-1)*EXTENT,z=((j+.5)/SIZE*2-1)*EXTENT;
    const k=(j*SIZE+i)*4;
    data[k]=Math.round(255*pathLampLevel(x,z,sites));data[k+3]=255;
  }
  const tex=new T.DataTexture(data,SIZE,SIZE,T.RGBAFormat);
  tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
  const gain={value:0},previous=mat.onBeforeCompile,key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+"-path-lamp-wash-v1";
  mat.onBeforeCompile=(shader,renderer)=>{
    previous.call(mat,shader,renderer);
    shader.uniforms.pathLampMap={value:tex};shader.uniforms.pathLampGain=gain;
    shader.vertexShader=shader.vertexShader.replace("#include <common>","#include <common>\nvarying vec3 vPathLampPoint;")
      .replace("#include <begin_vertex>","#include <begin_vertex>\nvPathLampPoint=position;");
    shader.fragmentShader=shader.fragmentShader.replace("#include <common>","#include <common>\nvarying vec3 vPathLampPoint; uniform sampler2D pathLampMap; uniform float pathLampGain;")
      .replace("#include <opaque_fragment>",`
        vec2 pathUV=vPathLampPoint.xz/64.+.5;
        float onIsland=step(0.,pathUV.x)*step(pathUV.x,1.)*step(0.,pathUV.y)*step(pathUV.y,1.);
        float lampFalloff=texture2D(pathLampMap,pathUV).r*onIsland;
        float lowSurface=1.-smoothstep(.28,1.65,vPathLampPoint.y);
        outgoingLight+=diffuseColor.rgb*vec3(.32,.245,.17)*lampFalloff*lowSurface*pathLampGain;
        #include <opaque_fragment>`);
  };
  mat.addEventListener("dispose",()=>tex.dispose());
  return (value:number)=>{gain.value=value;};
}
