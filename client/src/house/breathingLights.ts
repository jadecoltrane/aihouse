import * as T from "three";

/** Record unindexed source spans before the existing static batches weld
 * vertices. Phase zero is reserved for fixtures that must stay unchanged.
 * Two code bands share the normalized lampPhase attribute: codes 1..127
 * are the gentle ~7 s breathing used by garden / village / rose-walk
 * lamps; codes 128..255 (markStrong) are the clearly visible ~3.6 s
 * twinkle Jade asked for on the palm fairy lights only (2026-12-14) —
 * wide swing, per-bead phase offsets, never fully off, never a strobe. */
export class BreathingLights {
  private spans: [number,number,number][]=[];
  constructor(private xyz:number[]){}
  private record(code:number,draw:()=>void){
    const start=this.xyz.length/3;
    draw();
    this.spans.push([start,this.xyz.length/3,code]);
  }
  mark(phase:number,draw:()=>void){
    this.record(1+Math.floor((phase-Math.floor(phase))*126),draw);
  }
  markStrong(phase:number,draw:()=>void){
    this.record(128+Math.floor((phase-Math.floor(phase))*127),draw);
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
    material.customProgramCacheKey=()=>key+"-coast-breath-v2";
    material.onBeforeCompile=(shader,renderer)=>{
      prior.call(material,shader,renderer);
      shader.uniforms.lampSeconds=clock;
      shader.vertexShader=shader.vertexShader
        .replace("#include <common>","#include <common>\nattribute float lampPhase; uniform float lampSeconds;")
        .replace("#include <color_vertex>",`#include <color_vertex>
          if (lampPhase>0.0) {
            float code=lampPhase*255.0;
            float gain;
            if (code>127.5) {
              // Strong band (palm fairy lights): ~3.6 s rounds, gain
              // swings 0.25..1.03 — an unmistakable soft twinkle.
              float phase=6.2831853*(code-128.0)/128.0;
              float wave=sin(lampSeconds*1.745+phase);
              gain=0.64+0.36*wave+0.03*sin(lampSeconds*0.83+phase*2.0);
            } else {
              float phase=6.2831853*lampPhase;
              // ~7 s cycles; the secondary wave gently varies each crest.
              float wave=sin(lampSeconds*0.89+phase);
              gain=0.855+0.213*wave+0.036*sin(lampSeconds*0.47+phase*2.0);
            }
            vColor.rgb *= (lampSeconds>0.0 ? gain : 0.88);
          }`);
    };
  }
}
