import * as T from "three";
import type { DayPhase } from "../houseConfig";
import { SOUTH_BALCONY } from "./balcony";
import { FLOOR_Y, LAYOUT } from "./villaConfig";

// Keep a subdued reflected room glow, with no orphaned pools from removed sconces.
const wash=`
  if (terraceNight > 0. && vVeranda.y >= 2.999 && vVeranda.y < 5.5) {
    vec3 p = vVeranda.xyz;
    float plaster = smoothstep(-3.72,-3.56,p.x)*(1.-smoothstep(-1.36,-1.14,p.x))
      *(1.-smoothstep(.045,.125,abs(p.z-.475)));
    float door = (1.-smoothstep(.06,.14,abs(p.x+1.2)))*smoothstep(.43,.59,p.z)
      *(1.-smoothstep(2.58,2.94,p.z));
    float gain = plaster*.015+door*.04;
    outgoingLight += terraceNight * gain * diffuseColor.rgb * vec3(1.,.94,.86);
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
    outgoingLight = mix(outgoingLight,vec3(.72,.59,.46),terraceNight*(.20+.08*pool));
    diffuseColor.a += terraceNight*(.045+.035*arch+.025*pool-.025*lantern);
  }`;

const trim=`
  vec3 p = (modelMatrix*vec4(transformed,1.)).xyz;
  float balcony = step(2.999,p.y)*step(p.y,4.18)*step(.399,p.z)*step(p.z,2.98)*step(-3.66,p.x)*step(p.x,-1.19);
  float skylight = step(5.42,p.y)*step(p.y,6.28)*step(-1.65,p.x)*step(p.x,.10)*step(-1.16,p.z)*step(p.z,2.96);
  float dormer = step(.08,p.x)*step(p.x,.54)*step(6.56,p.y)*step(p.y,7.71)*step(abs(p.z+1.975),.72);
  vec2 readingOffset = p.xz-vec2(.17,1.45);
  float reading = step(2.999,p.y)*step(p.y,4.55)*max(0.,1.-.49*dot(readingOffset,readingOffset));
  vVeranda = vec3(.035*balcony+.09*skylight+.09*dormer+.075*reading);
`;

// Local fill is evaluated after tone mapping, in display-linear RGB.
// The decks are outdoors, so their floor sits just above the exterior
// stone treads (0.165 awake) and well below the lit rooms behind glass;
// lifting them to interior brightness made both terraces glow against
// the night facade (Jade 2026-12-16). No new light or shadow pass.
export const PLATFORM_NIGHT_FILL={base:.16,albedo:.20} as const;
const terrace=LAYOUT.sunroom;
const platformCoordinates=`
  vec4 platformLocal=vec4(transformed,1.);
  #ifdef USE_INSTANCING
    platformLocal=instanceMatrix*platformLocal;
  #endif
  vPlatform=(modelMatrix*platformLocal).xyz;
`;
const bothPlatforms=`
  vec3 platformP=vPlatform;
  bool westDeck=platformP.x<${terrace.cx+.006} && platformP.z>${terrace.cz-.012}
    && distance(platformP.xz,vec2(${terrace.cx},${terrace.cz}))<${terrace.rGlass+.065};
  bool southDeck=platformP.z>=${SOUTH_BALCONY.z-.012}
    && distance(platformP.xz,vec2(${SOUTH_BALCONY.x},${SOUTH_BALCONY.z}))<${SOUTH_BALCONY.guardRadius+.05};
  float platformMask=(westDeck||southDeck) && platformP.y>${FLOOR_Y.f2-.16}
    && platformP.y<${FLOOR_Y.f2+1.03} ? 1. : 0.;
`;
const warmPlatformFill=(mask:string)=>`
  if (terraceNight > 0.) {
    ${mask}
    vec3 platformWeights=vec3(.2126,.7152,.0722);
    float surfaceLuma=dot(diffuseColor.rgb,platformWeights);
    float currentLuma=dot(gl_FragColor.rgb,platformWeights);
    float platformTarget=${PLATFORM_NIGHT_FILL.base}+${PLATFORM_NIGHT_FILL.albedo}*surfaceLuma;
    // A neutral bounce blended with the actual surface colour, not flat white.
    vec3 surfaceTint=mix(vec3(1.,.972,.946),
      diffuseColor.rgb/max(.20,surfaceLuma),.60);
    float fillLuma=max(0.,platformTarget-currentLuma);
    gl_FragColor.rgb=mix(gl_FragColor.rgb,
      min(vec3(1.),gl_FragColor.rgb+surfaceTint*fillLuma),terraceNight*platformMask);
  }`;

/** Bind once, after bindRoomBounce. Night only. */
export function bindTerraceGlow(root:T.Object3D){
  const night={value:0};
  const variants=new Map<T.Material,Map<string,T.Material>>();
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
    const deck=group==="slab_2f" && source instanceof T.MeshStandardMaterial &&
      !source.map && !source.transparent && source.metalness<=.10;
    const patioFurniture=group==="furn_2f" && detail && !source.transparent;
    if(!(wall||glass||tile||detail||deck))return;
    const mode=wall?"lantern":glass?"pane":tile?"tile":"detail";
    const localizedPlatform=deck||patioFurniture;
    const variantKey=localizedPlatform?mode+"-platform":mode;
    // The wall batch is already local. Others share their source with unrelated
    // floors; limit shader work to the selected meshes, retaining phase changes.
    let materialModes=variants.get(source);
    if(!materialModes){materialModes=new Map();variants.set(source,materialModes);}
    const cached=materialModes.get(variantKey);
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
    materialModes.set(variantKey,mat);
    const key=source.customProgramCacheKey(), prior=source.onBeforeCompile;
    const vertex=wall||glass?"vVeranda=(modelMatrix*vec4(transformed,1.)).xyz;":tile?"vVeranda=vec3(.045);":trim;
    const fragment=wall?wash:glass?panes:tile?
      "":
      "outgoingLight += terraceNight * vVeranda.x * diffuseColor.rgb * vec3(1.,.81,.58);";
    mat.customProgramCacheKey=()=>key+"|terrace-night-"+mode+"-v5-"+variantKey;
    mat.onBeforeCompile=(shader,renderer)=>{
      prior.call(source,shader,renderer);
      shader.uniforms.terraceNight=night;
      shader.vertexShader="varying vec3 vVeranda;\n"+shader.vertexShader.replace("#include <project_vertex>",
        "#include <project_vertex>\n{"+vertex+"}\n");
      shader.fragmentShader="varying vec3 vVeranda;\nuniform float terraceNight;\n"+shader.fragmentShader.replace(
        "#include <opaque_fragment>",fragment+"\n#include <opaque_fragment>");
      if(localizedPlatform){
        shader.vertexShader="varying vec3 vPlatform;\n"+shader.vertexShader.replace(
          "#include <project_vertex>","#include <project_vertex>\n"+platformCoordinates);
        shader.fragmentShader="varying vec3 vPlatform;\n"+shader.fragmentShader;
      }
      if(tile||localizedPlatform){
        shader.fragmentShader=shader.fragmentShader.replace(
          "#include <tonemapping_fragment>",
          "#include <tonemapping_fragment>\n"+warmPlatformFill(tile?"float platformMask=1.;":bothPlatforms));
      }
    };
  });
  return (phase:DayPhase|number)=>{night.value=typeof phase==="number"?phase:phase==="night"?1:0;};
}
