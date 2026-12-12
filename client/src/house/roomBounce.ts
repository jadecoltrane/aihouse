import * as T from "three";
import type { DayPhase } from "../houseConfig";

/** Two positions per existing point: leave the daytime/dusk lighting untouched.
 * At night, shift the ground pools closer to the counter and the salon. */
export const ROOM_POINTS = [
  [[-2,2.3,-1.2],[-2.04,2.39,-1.60]],
  [[1.6,2.3,.7],[2.18,2.39,-.07]],
  [[1.8,2.3,-4],[1.8,2.34,-4]],
  [[-1.9,4.78,-1.1],[-1.83,4.91,-1.10]],
  [[2.2,4.78,.2],[2.35,4.89,.42]],
  [[1.875,6.85,-.1],[1.875,6.99,.04]],
] as const;

// Soft cove spill is attached to the wallpaper after wall transforms. It
// follows the attic pitch and recedes with the cut rather than floating as
// a light strip when a room opens. No new lamps, draw passes or glow sprites.
const wallWash=`
  float wallTop = vRoomP.y < 2.96 ? 2.87 : 5.42;
  if (vRoomP.y > 5.54 && vRoomP.x > 0.075)
    wallTop = 7.84 - abs(vRoomP.x-1.875);
  float gap = abs(wallTop-vRoomP.y);
  float cove = 1.0-smoothstep(0.0, .64, gap);
  float spill = .069 + .25*cove*cove;
`;
// Two very broad pools tucked under the ground-floor pendants. dot products
// keep the falloff cheap, even on large floor triangles. Omit the projecting
// terrace and other outdoor surfaces by selecting the interior finishes only.
const floorWash=`
  vec2 diningDelta = vRoomP.xz - vec2(-.39,-.21);
  vec2 salonDelta = vRoomP.xz - vec2(2.85,-1.02);
  float dining = max(0.,1.-.29*dot(diningDelta,diningDelta));
  float salon = max(0.,1.-.28*dot(salonDelta,salonDelta));
  float pool = vRoomP.y<.6 ? .21*dining*dining+.20*salon*salon : 0.;
  float spill = vRoomP.w > .8 ? .149 + pool : (vRoomP.w < -.8 ? .058 : 0.);
`;
// Only upward-facing furnishings take the full downwash. The side falloff
// keeps the legs and undersides readable without flattening their forms.
const fabricWash=`
  float spill = vRoomP.w;
`;
export function bindRoomBounce(root:T.Group){
  const gain={value:0};
  let lace:T.MeshStandardMaterial|undefined;
  const dressed=new Set<T.Material>();
  const local=new Map<T.MeshStandardMaterial,T.MeshStandardMaterial>();
  root.traverse(o=>{
    if(!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial) || o.material.transparent)return;
    let mat:T.MeshStandardMaterial=o.material;
    if(mat.name==="salon_lace_glow"){lace=mat;return;}
    const paper=mat.map?.name==="villa_indoor_wallpaper";
    const slab=mat.name==="villa_partitioned_ground_floors"||mat.name==="villa_greige_wide_oak";
    if(!paper&&!slab){
      if(!/^furn_[123]f$/.test(o.parent?.name??"")||mat.emissive.getHex()!==0||mat.metalness>.1)return;
      // The shared opaque colour bucket is also used outside. Give furniture
      // its own shader variant; do not alter courtyard or roof materials.
      let variant=local.get(mat);
      if(!variant){
        variant=mat.clone();
        variant.onBeforeCompile=mat.onBeforeCompile;
        variant.customProgramCacheKey=mat.customProgramCacheKey.bind(mat);
        local.set(mat,variant);
      }
      o.material=mat=variant;
    }
    if(dressed.has(mat))return;
    dressed.add(mat);
    const previous=mat.onBeforeCompile;
    const key=mat.customProgramCacheKey();
    const pass=paper?"paper":slab?"floors":"furniture";
    mat.customProgramCacheKey=()=>key+"-room-bounce-v1-"+pass;
    mat.onBeforeCompile=(shader,renderer)=>{
      previous.call(mat,shader,renderer);
      shader.uniforms.roomBounceGain=gain;
      shader.vertexShader="varying vec4 vRoomP;\n"+shader.vertexShader.replace(
        "#include <project_vertex>",`#include <project_vertex>
          vRoomP=vec4((modelMatrix*vec4(transformed,1.)).xyz,objectNormal.y);
          ${paper||slab?"":`
            float upward=max(0.,vRoomP.w);
            float indoor=1.-step(2.825,vRoomP.z);
            if(vRoomP.y>=3. && vRoomP.x < -1.2 && vRoomP.z>.4) indoor=0.;
            vec2 d=vRoomP.xz-vec2(2.83,-1.10);
            float lounge=max(0.,1.-.21*dot(d,d));
            float kitchen=smoothstep(1.1,2.3,-vRoomP.z)*(1.-smoothstep(-.7,-.45,vRoomP.x));
            float ground=vRoomP.y<2.9 ? .16*lounge+.16*kitchen : 0.;
            vRoomP.w=indoor*(.083+.091*upward+ground*(.50+.50*upward));
          `}`);
      shader.fragmentShader="varying vec4 vRoomP;\nuniform float roomBounceGain;\n"+shader.fragmentShader.replace(
        "#include <opaque_fragment>",`
          ${paper?wallWash:slab?floorWash:fabricWash}
          outgoingLight += roomBounceGain * spill * diffuseColor.rgb * vec3(1.,.726,.457);
          #include <opaque_fragment>`);
    };
  });
  const originalShade=lace?.emissiveIntensity;
  return (phase:DayPhase)=>{
    gain.value=phase==="night"?1:0;
    if(lace && originalShade!==undefined)lace.emissiveIntensity=phase==="night" ? .79 : originalShade;
  };
}
