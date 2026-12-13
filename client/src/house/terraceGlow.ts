import * as T from "three";
import type { DayPhase } from "../houseConfig";

// Keep both pools centred on the existing lanterns, not at the corners of the
// large wall triangles. This is the only surface that needs per-pixel falloff.
const wash=`
  if (terraceNight > 0. && vVeranda.y >= 2.999 && vVeranda.y < 5.5) {
    vec3 p = vVeranda.xyz;
    float plaster = smoothstep(-3.72,-3.56,p.x)*(1.-smoothstep(-1.36,-1.14,p.x))
      *(1.-smoothstep(.045,.125,abs(p.z-.475)));
    float door = (1.-smoothstep(.06,.14,abs(p.x+1.2)))*smoothstep(.43,.59,p.z)
      *(1.-smoothstep(2.58,2.94,p.z));
    vec2 d = vec2(abs(p.x+2.4)-1.1,(p.y-4.52)*.58);
    float pool = 1.-smoothstep(.12,1.56,length(d));
    float gain = plaster*(.085+.21*pool)+door*.165;
    outgoingLight += gain * diffuseColor.rgb * vec3(1.,.604,.195);
  }`;

// Roof panes and their muntins are already on the single roof_main batch.
// No transparent glow planes: keep the room visible behind the actual glass.
const panes=`
  if (terraceNight > 0.) {
    float arch = step(6.60,vVeranda.y);
    float lantern = step(.5,vVeranda.z);
    vec2 d = mix(vec2(vVeranda.x+.86,vVeranda.z+.43),
                 vec2(vVeranda.z+1.975,vVeranda.y-6.97)*1.6,arch);
    float pool = max(0.,1.-1.3*dot(d,d));
    outgoingLight = mix(outgoingLight,vec3(1.35,.78,.33),.70+.22*pool);
    diffuseColor.a += .21+.15*arch+.065*pool-.09*lantern;
  }`;

const trim=`
  vec3 p = (modelMatrix*vec4(transformed,1.)).xyz;
  float balcony = step(2.999,p.y)*step(p.y,4.18)*step(.399,p.z)*step(p.z,2.98)*step(-3.66,p.x)*step(p.x,-1.19);
  float skylight = step(5.42,p.y)*step(p.y,6.28)*step(-1.65,p.x)*step(p.x,.10)*step(-1.16,p.z)*step(p.z,2.96);
  float dormer = step(.08,p.x)*step(p.x,.54)*step(6.56,p.y)*step(p.y,7.71)*step(abs(p.z+1.975),.72);
  vec2 readingOffset = p.xz-vec2(.17,1.45);
  float reading = step(2.999,p.y)*step(p.y,4.55)*max(0.,1.-.49*dot(readingOffset,readingOffset));
  vVeranda = vec3(.26*balcony+.17*skylight+.18*dormer+.155*reading);
`;

/** Bind once, after bindRoomBounce and before bindRoomLightBudget. Night only. */
export function bindTerraceGlow(root:T.Object3D){
  const night={value:0};
  const variants=new Map<T.Material,T.Material>();
  root.traverse(o=>{
    if(!(o instanceof T.Mesh))return;
    const source=o.material;
    if(!(source instanceof T.MeshStandardMaterial || source instanceof T.MeshBasicMaterial))return;
    const group=o.parent?.name;
    const wall=o.name==="wall_batch" && source.vertexColors &&
      o.userData.wallRanges?.some((r:{name:string})=>r.name.startsWith("wall_2f_s"));
    const glass=group==="roof_main" && source.transparent && o.renderOrder===10;
    const tile=source.map?.name==="balcony_cream_rosettes";
    const detail=(group==="roof_main"||group==="slab_2f"||group==="furn_2f") && source.vertexColors && !source.map;
    if(!(wall||glass||tile||detail))return;
    // The wall batch is already local. Others share their source with unrelated
    // floors; limit shader work to the selected meshes, retaining phase changes.
    const cached=variants.get(source);
    if(cached){o.material=cached;return;}
    const mat=wall||tile?source:source.clone();
    if(mat!==source){
      mat.color=source.color;
      if(mat instanceof T.MeshStandardMaterial && source instanceof T.MeshStandardMaterial){
        mat.emissive=source.emissive;
        mat.onBeforeRender=()=>{mat.emissiveIntensity=source.emissiveIntensity;};
      }
    }
    o.material=mat;
    variants.set(source,mat);
    const key=source.customProgramCacheKey(), prior=source.onBeforeCompile;
    const mode=wall?"lantern":glass?"pane":tile?"tile":"detail";
    const vertex=wall||glass?"vVeranda=(modelMatrix*vec4(transformed,1.)).xyz;":tile?"vVeranda=vec3(.31);":trim;
    const fragment=wall?wash:glass?panes:
      "outgoingLight += terraceNight * vVeranda.x * diffuseColor.rgb * vec3(1.,.81,.58);";
    mat.customProgramCacheKey=()=>key+"|terrace-night-"+mode;
    mat.onBeforeCompile=(shader,renderer)=>{
      prior.call(source,shader,renderer);
      shader.uniforms.terraceNight=night;
      shader.vertexShader="varying vec3 vVeranda;\n"+shader.vertexShader.replace("#include <project_vertex>",
        "#include <project_vertex>\n{"+vertex+"}\n");
      shader.fragmentShader="varying vec3 vVeranda;\nuniform float terraceNight;\n"+shader.fragmentShader.replace(
        "#include <opaque_fragment>",fragment+"\n#include <opaque_fragment>");
    };
  });
  return (phase:DayPhase)=>{night.value=phase==="night"?1:0;};
}
