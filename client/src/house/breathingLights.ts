import * as T from "three";

/** Record unindexed source spans before the existing static batches weld
 * vertices. Phase zero is reserved for fixtures that must stay unchanged. */
export class BreathingLights {
  private spans: [number,number,number][]=[];
  constructor(private xyz:number[]){}
  mark(phase:number,draw:()=>void){
    const start=this.xyz.length/3;
    draw();
    this.spans.push([start,this.xyz.length/3,1+Math.floor((phase-Math.floor(phase))*255)]);
  }
  install(geometry:T.BufferGeometry,material:T.MeshBasicMaterial,clock:{value:number}){
    const tags=new Uint8Array(geometry.getAttribute("position").count);
    // mergeVertices preserves primitive order in the resulting index.
    for(const [a,b,code] of this.spans){
      for(let i=a;i<b;i++)tags[geometry.index?.getX(i)??i]=code;
    }
    geometry.setAttribute("lampPhase",new T.BufferAttribute(tags,1,true));
    // Shared paint-time clock is zero in reduced motion: hold a fixed soft glow.
    const prior=material.onBeforeCompile,key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+"-coast-breath-v1";
    material.onBeforeCompile=(shader,renderer)=>{
      prior.call(material,shader,renderer);
      shader.uniforms.lampSeconds=clock;
      shader.vertexShader=shader.vertexShader
        .replace("#include <common>","#include <common>\nattribute float lampPhase; uniform float lampSeconds;")
        .replace("#include <color_vertex>",`#include <color_vertex>
          if (lampPhase>0.0) {
            float phase=6.2831853*lampPhase;
            // ~7 s cycles; the secondary wave gently varies each crest.
            float wave=sin(lampSeconds*0.89+phase);
            float gain=0.855+0.213*wave+0.036*sin(lampSeconds*0.47+phase*2.0);
            vColor.rgb *= (lampSeconds>0.0 ? gain : 0.88);
          }`);
    };
  }
}
