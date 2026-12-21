import * as T from "three";
import { FLOOR_Y, LAYOUT, WALL_T, VILLA_COLORS } from "./villaConfig";
import type { DayPhase } from "../houseConfig";

/** Shared paint and post-tone-map limit for passive exterior white trim.
 * This is a ceiling, not a brightness target: details already below it stay as authored. */
export const EXTERIOR_WHITE = {
  baseColor:VILLA_COLORS.windowWhite, nightColor:0xfff5eb,
  // Night fill .175→.12 (2026-12-21): trim was glowing flat against
  // the facade; moonlight + warm windows carry contrast now. The
  // post-tonemap ceiling stays as the guard rail.
  fill:{morning:.08,day:.08,dusk:.125,night:.12}, nightCeiling:.255,
} as const;
export const exteriorWhitePaintTag = {villaPaintFamily:"exterior-white"} as const;
export function exteriorWhiteFill(phase:DayPhase) {
  return {color:phase==="night"?EXTERIOR_WHITE.nightColor:EXTERIOR_WHITE.baseColor,intensity:EXTERIOR_WHITE.fill[phase]};
}
type Gate="wall"|"roof"|"outdoor";
const f=(n:number)=>n.toFixed(4);
const {main,tea,sunroom}=LAYOUT;
const wallMask=(r:typeof main|typeof tea)=>`
  ((p.x<${f(r.x0-WALL_T*.20)} || (p.x<${f(r.x0+WALL_T*.40)}&&n.x<-.25))
    || (p.x>${f(r.x1+WALL_T*.20)} || (p.x>${f(r.x1-WALL_T*.40)}&&n.x>.25))
    || (p.z<${f(r.z0-WALL_T*.20)} || (p.z<${f(r.z0+WALL_T*.40)}&&n.z<-.25))
    || (p.z>${f(r.z1+WALL_T*.20)} || (p.z>${f(r.z1-WALL_T*.40)}&&n.z>.25)))`;
const arc=`(p.y<${f(FLOOR_Y.f2)} && p.x<=${f(sunroom.cx+.06)} && p.z>=${f(sunroom.cz+.07)}
  && abs(distance(p.xz,vec2(${f(sunroom.cx)},${f(sunroom.cz)}))-${f(sunroom.rGlass)})<.15)`;
const terrace=`(p.y>=${f(FLOOR_Y.f2-.24)}&&p.x<=${f(sunroom.cx+.08)}&&p.z>${f(sunroom.cz-.10)})`;
const facade=`((p.z<${f(main.z0)}&&p.x>=${f(tea.x0-.10)}&&p.y<${f(FLOOR_Y.f2+.04)})?${wallMask(tea)}:${wallMask(main)})`;
const zones:Record<Gate,string>={wall:`${facade}||${arc}||${terrace}`,roof:"true",outdoor:`${facade}||${arc}||${terrace}`};
function classify(object:T.Mesh):Gate|undefined {
  if(object.name==="wall_batch")return "wall";
  for(let p:T.Object3D|null=object;p;p=p.parent){
    if(/^part_[123]f_int$|^furn_[123]f$|^elevator_/.test(p.name))return;
    if(/^roof_(main|tea)/.test(p.name))return "roof";
    if(/^wall_[123]f_/.test(p.name))return "wall";
    if(/^(?:courtyard|slab_2f|entry_portico|sunroom_daily_glazing)$/.test(p.name))return "outdoor";
  }
  return;
}

/** Keeps shared batched materials separate from their indoor uses. Actual
 * emitters, glazing, metal and stone use their existing independent controls. */
export function bindExteriorWhiteCeiling(root:T.Group,night:{value:number}) {
  const variants=new Map<T.MeshStandardMaterial,Map<Gate,T.MeshStandardMaterial>>();
  root.traverse(o=>{
    if(!(o instanceof T.Mesh)||!(o.material instanceof T.MeshStandardMaterial))return;
    const source=o.material;
    // 墙批/下沉克隆的 transparent 是淡出用，仍是实体白漆墙面；
    // 真玻璃（未标记）仍排除。
    if((source.transparent&&!source.userData.villaWallBatch&&!source.userData.villaSinkFade)||source.userData.villaPaintFamily!=="exterior-white")return;
    const gate=classify(o);
    if(!gate)return;
    let group=variants.get(source);
    if(!group){group=new Map();variants.set(source,group);}
    let material=group.get(gate);
    if(!material){
      material=source.clone();
      const variant=material;
      variant.userData.exteriorWhiteGate=gate;
      variant.customProgramCacheKey=()=>source.customProgramCacheKey()+"-shared-exterior-white-v1-"+gate;
      variant.onBeforeRender=(...args)=>{
        source.onBeforeRender(...args);
        variant.color.copy(source.color);
        variant.emissive.copy(source.emissive);
        variant.emissiveIntensity=source.emissiveIntensity;
        variant.opacity=source.opacity; // 下沉淡出克隆的 opacity 动画要跟上
      };
      variant.onBeforeCompile=(shader,renderer)=>{
        source.onBeforeCompile(shader,renderer);
        shader.uniforms.exteriorWhiteNight=night;
        shader.vertexShader="varying vec3 exteriorWhiteP;\n"+shader.vertexShader.replace(
          "#include <project_vertex>",`#include <project_vertex>
          exteriorWhiteP=(modelMatrix*vec4(transformed,1.)).xyz;`);
        shader.fragmentShader="varying vec3 exteriorWhiteP;\nuniform float exteriorWhiteNight;\n"+shader.fragmentShader.replace(
          "#include <tonemapping_fragment>",`#include <tonemapping_fragment>
            vec3 p=exteriorWhiteP;
            vec3 n=inverseTransformDirection(normal,viewMatrix);
            if(${zones[gate]}){
              float exteriorWhiteLuma=dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722));
              gl_FragColor.rgb*=mix(1.,min(1.,${f(EXTERIOR_WHITE.nightCeiling)}/max(exteriorWhiteLuma,.0001)),exteriorWhiteNight);
            }`);
      };
      group.set(gate,material);
    }
    o.material=material;
  });
}
