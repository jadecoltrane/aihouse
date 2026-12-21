import {bindExteriorWhiteCeiling} from "./exteriorWhite";
import * as T from "three";
import { FLOOR_Y, LAYOUT } from "./villaConfig";
import type { DayPhase } from "../houseConfig";
import {singlePhase,type PhaseWeights} from "./continuousEnvironment";

import { roomEmission, poolFragment } from "./roomLightBudget";

// Soft cove spill is attached to the wallpaper after wall transforms. It
// follows the attic pitch and recedes with the cut rather than floating as
// a light strip when a room opens. No new lamps, draw passes or glow sprites.
// 室内洗光采用微暖奶油白，花园和门廊的色温保持原样。
const silk=new T.Color(0xfff0df);
// Isolated low-saturation entrance light in Three.js linear working space.
const entryTint=new T.Color(0xfff2e4);
const warmerSilk=new T.Color(0xffe8d0);
const wallWash=`
  float wallTop = vRoomP.y < 2.96 ? 2.87 : 5.42;
  if (vRoomP.y > 5.54 && vRoomP.x > 0.075)
    wallTop = 7.84 - abs(vRoomP.x-1.875);
  float gap = abs(wallTop-vRoomP.y);
  float cove = 1.0-smoothstep(0.0, .64, gap);
  float spill = .43 + .08*cove*cove;
`;
// Two very broad pools tucked under the ground-floor pendants. dot products
// keep the falloff cheap, even on large floor triangles. Omit the projecting
// terrace and other outdoor surfaces by selecting the interior finishes only.
const floorWash=`
  vec2 diningDelta = vRoomP.xz - vec2(-.39,-.21);
  vec2 salonDelta = vRoomP.xz - vec2(2.85,-1.02);
  float dining = max(0.,1.-.29*dot(diningDelta,diningDelta));
  float salon = max(0.,1.-.28*dot(salonDelta,salonDelta));
  float pool = vRoomP.y<.6 ? .16*dining*dining+.16*salon*salon : 0.;
  vec2 liftDelta = vRoomP.xz - vec2(.90,-1.35);
  float landing = max(0.,1.-.36*dot(liftDelta,liftDelta));
  float base = .49;
  float spill = vRoomP.w > .8 ? base + pool + .08*landing*landing : (vRoomP.w < -.8 ? .50 : .42);
`;
// Only upward-facing furnishings take the full downwash. The side falloff
// keeps the legs and undersides readable without flattening their forms.
const fabricWash=`
  float upward=max(0.,vRoomP.w);
  float indoor=1.-step(2.825,vRoomP.z);
  if(vRoomP.y>=3. && vRoomP.x < -1.2 && vRoomP.z>.4) indoor=0.;
  vRoomP.w=indoor*(.42+.095*upward);
`;
// Light the four existing vertical shaft posts as diffusers. The opaque
// corner rails follow their storey; glass, openings and moving parts stay clear.
const el=LAYOUT.elevator;
const shaftWash=`
  vec2 corner=min(abs(vRoomP.xz-vec2(${el.x0},${el.z0})),abs(vRoomP.xz-vec2(${el.x1},${el.z1})));
  float strip=1.-smoothstep(.021,.024,length(corner));
  // Broad cabin/shaft fill plus a slightly brighter corner-rail accent.
  // Reuses the same bedtime-gated gain as the rest of the interior.
  vRoomP.w=.24+.12*strip;
`;
// Vertex falloff only on the conservatory arc, pergola and front steps.
// Do not lift the entire garden, sea or sky with a global exposure change.
const {cx,cz}=LAYOUT.sunroom;
const gardenWash=`
  vec2 p=vRoomP.xz;
  float arc=(1.-smoothstep(${cx},-.75,p.x))*smoothstep(.21,${cz},p.y)
    *(1.-smoothstep(2.53,3.1,length(p-vec2(${cx},${cz}))));
  float trellis=(1.-smoothstep(.77,1.,abs(p.x+4.39)))*(1.-smoothstep(1.69,1.95,abs(p.y+1.25)));
  // The new stair treads span 2.56 units. Both outer ends must receive
  // the wash: the long triangles have no intermediate vertices.
  float porch=(1.-smoothstep(1.30,1.82,abs(p.x-.55)))*(1.-smoothstep(.87,1.6,abs(p.y-3.72)));
  float stone=1.-smoothstep(1.01,1.13,length(p-vec2(${LAYOUT.fountain.cx},${LAYOUT.fountain.cz})));
  // The conservatory already receives the same lamp pools as other rooms.
  // Keep only a small extra reflected garland wash, not a second room fill.
  vRoomP.w=.06*arc+.16*trellis+(.38+.18*max(0.,vRoomP.w))*porch+.12*stone;
`;
// Reuse the wall's existing slot so the glow leaves with the portico.
// Shade the flutes by orientation; soften the falloff from the pendant
// onto the pediment rather than painting the whole frontage yellow.
// The west kitchen side door gets the same treatment from its own wall
// lamp (shell.ts): a tighter pool around the shade, gated to the west
// wall's slot so the wash leaves with that wall and never reaches the
// 2F wall or the sunroom arc beside it.
const entryWash=(slot:number,sideSlot?:number)=>`
  float entryGlow=0.;
  ${slot>=0?`if(villaWallSlot==${slot}.0){
    vec3 entryP=vRoomP.xyz-vec3(.55,2.56,3.55);
    float mask=1.-smoothstep(.70,1.82,abs(entryP.x));
    mask*=smoothstep(2.855,2.99,vRoomP.z);
    float towardsLamp=max(0.,dot(objectNormal,normalize(-entryP+vec3(0.,.025,0.))));
    float pool=1.-smoothstep(.18,2.32,length(entryP*vec3(.79,.70,.86)));
    entryGlow=mask*.55*(.15+(.26+.14*towardsLamp)*pool);
  }`:""}
  ${sideSlot!==undefined?`if(villaWallSlot==${sideSlot}.0){
    vec3 sideP=vRoomP.xyz-vec3(-3.74,2.49,-.5);
    float mask=1.-smoothstep(.62,1.05,abs(sideP.z));
    mask*=1.-smoothstep(2.62,2.94,vRoomP.y);
    float towardsLamp=max(0.,dot(objectNormal,normalize(-sideP)));
    float pool=1.-smoothstep(.15,1.70,length(sideP*vec3(.80,.75,.80)));
    entryGlow=mask*.55*(.20+(.24+.11*towardsLamp)*pool);
  }`:""}
  vRoomP.w=entryGlow;
`;
// Restrict neutral reflected light to the inside of window/door frames.
// Exterior faces, shutters and the open terrace retain their own lighting.
const interiorFrameMask=`
  vec3 ip=vRoomP.xyz;
  vec3 wn=inverseTransformDirection(normal,viewMatrix);
  float roomMask=step(-3.64,ip.x)*step(ip.x,3.64)*step(-2.94,ip.z)*step(ip.z,2.94);
  if(ip.y>=2.95 && ip.x<-1.19 && ip.z>.42)roomMask=0.;
  if(abs(ip.x)>3.50 && wn.x*sign(ip.x)>.25)roomMask=0.;
  if(abs(ip.z)>2.79 && wn.z*sign(ip.z)>.25)roomMask=0.;
  if(ip.y>=2.95 && abs(ip.z-.4)<.10 && ip.x<-1.19 && wn.z>.25)roomMask=0.;
  if(ip.y>=2.95 && abs(ip.x+1.2)<.12 && ip.z>.4 && wn.x<-.25)roomMask=0.;
`;
const neutralFrameFill=`
  vec3 softPaint=diffuseColor.rgb*vec3(.205,.195,.184);
  float paintLuma=dot(outgoingLight,vec3(.2126,.7152,.0722));
  float paintBase=max(dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)),.001);
  vec3 neutralPaint=diffuseColor.rgb*(paintLuma/paintBase);
  vec3 corrected=max(mix(outgoingLight,neutralPaint,.60),softPaint);
  outgoingLight=mix(outgoingLight,corrected,roomNightMix*mix(.32,1.,roomAwake)*roomMask);
`;
// The conservatory takes the full indoor lamp pools like any room, but
// unlike the other rooms it is seen from outside through its glass arc,
// so at night it read as a glowing slab against the facade while the
// rooms behind solid walls stayed hidden (Jade 2026-12-16). Scale only
// that arc's indoor finishes down toward the exterior night level; the
// lamp itself, daylight and the neighbouring dining floor are untouched.
// The white arc frame (mullions, arches, cornice) batches with the
// courtyard, not the indoor finishes, so it kept the full lamp glow and
// stayed brighter than everything around it (Jade 2026-12-16); the mask
// therefore reaches out to the frame ring and the garden pass carries
// the same scale.
export const CONSERVATORY_NIGHT_SCALE=.62;
const conservatoryNight=`
  float conservatory=(1.-smoothstep(-1.15,-.85,vRoomP.x))
    *smoothstep(.15,.45,vRoomP.z)
    *(1.-smoothstep(2.52,2.66,length(vRoomP.xz-vec2(${cx},${cz}))))
    *step(vRoomP.y,2.95);
  outgoingLight*=mix(1.,${CONSERVATORY_NIGHT_SCALE},conservatory*roomFullNight*roomAwake);`;
const basinWash=`
  vec2 waterDelta=vRoomP.xz-vec2(${LAYOUT.fountain.cx},${LAYOUT.fountain.cz});
  float shallow=smoothstep(.02,.77,dot(waterDelta,waterDelta));
  outgoingLight += roomBounceGain*vec3(.026,.058,.085)*(1.-.53*shallow);
  outgoingLight *= mix(1.,.78,roomNightMix)*mix(1.,.67,roomNightMix*(1.-roomAwake));
`;
// Apply after the garden and room lighting passes, in world coordinates
// shared by the desktop and mobile merged meshes. Only existing stone
// surfaces are affected; no overlay geometry, lamp, or extra draw pass.
// Use one pearl limestone hue in both night states. The bedtime
// transition scales luminance only; it must never paint the stone brown.
export const NIGHT_STONE_FINISH={
  // Neutral-to-cool pearl in the display-linear working space. No
  // yellow component is introduced as brightness falls.
  tint:[.975,.99,1],
  base:{rest:.085,awake:.105},
  tread:{rest:.105,awake:.165},
  balcony:{rest:.09,awake:.135},
} as const;
const stoneTintGLSL=`vec3(${NIGHT_STONE_FINISH.tint.map(v=>v.toFixed(3)).join(",")})`;
const balconyStoneFinish=`
  vec3 stoneP=vRoomP.xyz;
  float stoneNight=roomFullNight;
    // The small southeast balcony deck, its rim and underside. Also
    // soften the southwest terrace's stone fascia, not its floral tiles.
    bool smallDeck=stoneP.z>=2.895&&length(stoneP.xz-vec2(2.35,2.9))<=.84
      &&stoneP.y>=2.84&&stoneP.y<=3.032;
    bool terraceRim=stoneP.x<-1.19&&stoneP.z>.49
      &&length(stoneP.xz-vec2(-1.2,.5))>=2.34
      &&length(stoneP.xz-vec2(-1.2,.5))<=2.44
      &&stoneP.y>=2.85&&stoneP.y<2.993;
    if(smallDeck||terraceRim){
      float deckLum=dot(outgoingLight,vec3(.2126,.7152,.0722));
      float deckFloor=mix(${NIGHT_STONE_FINISH.balcony.rest},${NIGHT_STONE_FINISH.balcony.awake},roomAwake);
      vec3 deckIvory=${stoneTintGLSL}*max(deckLum,deckFloor);
      outgoingLight=mix(outgoingLight,deckIvory,.88*stoneNight);
    }
`;


// Work in linear colour before tone mapping. Reuse the floor atlas and
// world-space normal so neither outlines nor extra floor meshes are needed.
function cutawayFinish(pass:string) {
  if(pass==="floors")return `
    if(abs(vRoomP.w)<.2){
      float top=vRoomP.y>${(FLOOR_Y.f2+.1).toFixed(2)}?${FLOOR_Y.f3.toFixed(2)}:
        (vRoomP.y>${(FLOOR_Y.f1+.1).toFixed(2)}?${FLOOR_Y.f2.toFixed(2)}:${FLOOR_Y.f1.toFixed(2)});
      float lip=1.-smoothstep(.060,.112,top-vRoomP.y);
      vec3 ivory=mix(vec3(.80,.68,.56),vec3(.35,.26,.20),roomNightMix);
      vec3 edge=mix(ivory*vec3(.44,.38,.35),ivory,lip);
      outgoingLight=mix(outgoingLight,edge,.83*cutawayMix*mix(1.,roomAwake,roomFullNight));
    }else if(vRoomP.w<-.8){
      outgoingLight*=1.-.30*cutawayMix;
    }else{
      outgoingLight+=cutawayMix*(1.-roomNightMix)*.045*diffuseColor.rgb;
    }`;
  if(pass==="paper")return `
    float ledgeShade=1.-smoothstep(.0,.34,gap);
    outgoingLight*=1.-.21*ledgeShade*cutawayMix;
    outgoingLight+=.038*cutawayMix*(1.-roomNightMix)*(1.-ledgeShade)*diffuseColor.rgb;`;
  if(pass==="lift")return `
    vec3 porcelain=mix(vec3(.61,.56,.53),vec3(.27,.22,.20),roomNightMix);
    outgoingLight=mix(outgoingLight,porcelain,.50*cutawayMix*mix(1.,roomAwake,roomFullNight));`;
  if(pass==="furniture")return `
    outgoingLight+=.058*cutawayMix*(1.-roomNightMix)*diffuseColor.rgb;`;
  if(pass==="garden"||pass==="gardenStone"||pass==="basin")return quietGarden;
  return "";
}

const quietGarden=`
  float gardenLuma=dot(outgoingLight,vec3(.2126,.7152,.0722));
  outgoingLight=mix(outgoingLight,vec3(gardenLuma),.20*cutawayMix)*(1.-.15*cutawayMix);`;

// Only front palm leaves can fade. A fixed screen pattern avoids
// time-dependent noise and keeps the coast in its opaque depth pass.
const fadeFronds=`
  if(vFrondCover>0. && cutawayMix>0.){
    float coverage=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    if(coverage<cutawayMix*vFrondCover*.84)discard;
  }
`;
const frondCover=`
  vFrondCover=0.;
  if(palmFrond>.5){
    vec3 leaf=(modelMatrix*vec4(transformed,1.)).xyz;
    vec2 axis=cameraPosition.xz/max(length(cameraPosition.xz),.001);
    float depth=dot(leaf.xz,axis);
    float side=abs(dot(leaf.xz,vec2(-axis.y,axis.x)));
    vFrondCover=smoothstep(4.5,6.5,depth)*(1.-smoothstep(3.4,5.,side));
  }
`;

export function bindRoomBounce(root:T.Group){
  const cutaway=root.userData.cutawayMix??{value:0};
  // Chain the existing sea, pool, haze and bedtime effects. Both external
  // batches already have a single material and remain single draws.
  const softened=new Set<T.Material>();
  root.traverse(o=>{
    if(!(o instanceof T.Mesh)||Array.isArray(o.material))return;
    const coast=o.name==="malibu_coastal_static_batch"||o.name==="malibu_sea_and_pool_batch";
    const palms=coast&&o.geometry.hasAttribute("palmFrond");
    const lens=o.renderOrder===12&&o.material.transparent&&o.parent?.name.startsWith("elevator_");
    if(!coast&&!lens)return;
    const m=o.material as T.Material;
    if(softened.has(m))return;
    softened.add(m);
    const previous=m.onBeforeCompile,key=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>key+(palms?"-cutaway-palms":coast?"-quiet-coast":"-clear-lift");
    m.onBeforeCompile=(shader,renderer)=>{
      previous.call(m,shader,renderer);
      shader.uniforms.cutawayMix=cutaway;
      if(palms){
        shader.vertexShader="attribute float palmFrond; varying float vFrondCover;\n"+shader.vertexShader.replace(
          "#include <project_vertex>",frondCover+"\n#include <project_vertex>");
        shader.fragmentShader="varying float vFrondCover;\n"+shader.fragmentShader.replace(
          "#include <clipping_planes_fragment>","#include <clipping_planes_fragment>\n"+fadeFronds);
      }
      shader.fragmentShader="uniform float cutawayMix;\n"+shader.fragmentShader.replace(
        "#include <opaque_fragment>",(coast?quietGarden:"diffuseColor.a*=1.-.78*cutawayMix;")+"\n#include <opaque_fragment>");
    };
  });
  const emission=roomEmission(root);
  const gain={value:0},nightMix={value:0},awakeMix={value:1},fullNight={value:0};
  let lace:T.MeshStandardMaterial|undefined;
  const dressed=new Set<T.Material>();
  const variants={
    furniture:new Map<T.MeshStandardMaterial,T.MeshStandardMaterial>(),
    lift:new Map<T.MeshStandardMaterial,T.MeshStandardMaterial>(),
    garden:new Map<T.MeshStandardMaterial,T.MeshStandardMaterial>(),
    partition:new Map<T.MeshStandardMaterial,T.MeshStandardMaterial>(),
    gardenStone:new Map<T.MeshStandardMaterial,T.MeshStandardMaterial>(),
    balcony:new Map<T.MeshStandardMaterial,T.MeshStandardMaterial>(),
  };
  const hasAncestor=(o:T.Object3D,re:RegExp)=>{
    for(let p=o.parent;p;p=p.parent) if(re.test(p.name)) return true;
    return false;
  };
  root.traverse(o=>{
    if(!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial) || o.material.transparent)return;
    let mat:T.MeshStandardMaterial=o.material;
    if(mat.userData.indoorLampReference||mat.name==="garden_arbour_matte")return;
    if(mat.name==="salon_lace_glow"){lace=mat;return;}
    // The plinth and all stair/landing pieces are identified by their
    // authored material. Skip spatial garden washes entirely: a whole
    // stone face gets one warm neutral finish regardless of position.
    if(mat.name==="villa_exterior_stone_base"||mat.name==="villa_exterior_stone_tread"){
      if(dressed.has(mat))return;
      dressed.add(mat);
      const tread=mat.name==="villa_exterior_stone_tread";
      const finish=tread?NIGHT_STONE_FINISH.tread:NIGHT_STONE_FINISH.base;
      const previous=mat.onBeforeCompile;
      const key=mat.customProgramCacheKey();
      mat.customProgramCacheKey=()=>key+"-uniform-exterior-stone-v3-"+(tread?"tread":"base");
      mat.onBeforeCompile=(shader,renderer)=>{
        previous.call(mat,shader,renderer);
        shader.uniforms.roomFullNight=fullNight;
        shader.uniforms.roomAwake=awakeMix;
        shader.fragmentShader="uniform float roomFullNight,roomAwake;\n"+shader.fragmentShader.replace(
          "#include <tonemapping_fragment>",`
          #include <tonemapping_fragment>
          // Match the neutral pearl finish AFTER tone mapping, before
          // display encoding. Neither warm light nor low-end tone
          // compression can introduce a new yellow/brown sleep finish.
          float stoneBrightness=mix(${finish.rest},${finish.awake},roomAwake);
          vec3 stoneUniformFinish=${stoneTintGLSL}*stoneBrightness;
          gl_FragColor.rgb=mix(gl_FragColor.rgb,stoneUniformFinish,roomFullNight);`);
      };
      return;
    }
    const paper=mat.userData.interiorWallFinish===true || mat.map?.name==="villa_indoor_wallpaper";
    const slab=mat.name.startsWith("villa_floor_finish_")||mat.name==="villa_partitioned_ground_floors"||mat.name==="villa_greige_wide_oak"||mat.name==="villa_greige_oak_with_attic_bath";
    const moulding=mat.name==="villa_ceiling_moulding";
    const roofCeiling=mat.name==="villa_roof_inner"||moulding;
    const parent=o.parent?.userData.hideInOpenView?"courtyard":o.parent?.name??"";
    // A single unbaked windowTrim mesh can remain in either batch. Keep
    // the mouldings and landing lit along with the vertex-colour parts.
    const trim=mat.emissive.getHex()===0xfff7ed || mat.emissive.getHex()===0xfffdf8 || mat.emissive.getHex()===0xfffdf9 || mat.emissive.getHex()===0xffebd0;
    const liftIvory=mat.emissive.getHex()===0xfff2dc || mat.emissive.getHex()===0xfff0d8;
    const liftPart=hasAncestor(o,/^(elevator_shaft|elevator_f[123]|paris_lift_car)$/);
    const entryRanges=o.name==="wall_batch" && (mat.vertexColors||trim) && mat.metalness<.1
      ? o.userData.wallRanges : undefined;
    const entrySlot:number|undefined=entryRanges
      ?.find((r:{name:string})=>r.name==="wall_1f_s_cutdecor")?.slot;
    const sideSlot:number|undefined=entryRanges
      ?.find((r:{name:string})=>r.name==="wall_1f_w_cutdecor")?.slot;
    const partition=hasAncestor(o,/^part_[123]f_int$/);
    const frameCandidate=!mat.map && mat.metalness<=.35
      && !(mat.emissive.getHex()!==0 && mat.emissiveIntensity>.22);
    const wallFrame=o.name==="wall_batch" && frameCandidate;
    const matteStone=!mat.map&&mat.metalness<=.10&&frameCandidate;
    const gardenEligible=mat.metalness<=.1&&(mat.emissive.getHex()===0||mat.vertexColors||trim);
    const pass=entrySlot!==undefined||sideSlot!==undefined?"entry"
      :mat.name==="manor_fountain_water"?"basin"
      :paper?"paper"
      :slab?"floors"
      :roofCeiling?"ceiling"
      :partition&&frameCandidate?"partition"
      :wallFrame?"frame"
      :liftPart?"lift"
      :parent==="courtyard"?(gardenEligible?"garden":matteStone?"gardenStone":null)
      :parent==="slab_2f"&&matteStone?"balcony"
      :hasAncestor(o,/^furn_[123]f$/)?"furniture"
      :null;
    if(!pass)return;
    if(pass==="garden"||pass==="lift"||pass==="furniture"||pass==="partition"||pass==="gardenStone"||pass==="balcony"){
      const isGlowingLamp = mat.emissive.getHex()!==0 && mat.emissiveIntensity>0.22;
      if(pass==="furniture"||pass==="partition"){
        if(mat.metalness>0.55 || isGlowingLamp)return;
      } else if(pass==="lift"){
        if(mat.metalness>0.35 || (mat.emissive.getHex()!==0 && !liftIvory && mat.emissiveIntensity>.15))return;
      } else if(pass==="garden"){
        if(!gardenEligible)return;
      } else if(!matteStone)return;
      // Batches share materials across the house and town. Keep each mask
      // local and let phase changes still reach the original trim material.
      const local=variants[pass];
      let variant=local.get(mat);
      if(!variant){
        variant=mat.clone();
        const source=mat,copy=variant;
        copy.onBeforeRender=()=>{copy.color.copy(source.color);copy.emissive.copy(source.emissive);copy.emissiveIntensity=source.emissiveIntensity;};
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
    const vertex=entrySlot!==undefined||sideSlot!==undefined?entryWash(entrySlot??-1,sideSlot):pass==="lift"?shaftWash:pass==="garden"?gardenWash:pass==="furniture"?fabricWash:pass==="ceiling"?"vRoomP.w=.28;":pass==="frame"||pass==="partition"||pass==="balcony"||pass==="gardenStone"?"vRoomP.w=0.;":"";
    const indoor=paper||slab||roofCeiling||pass==="furniture";
    const balanceFrames=wallFrame||pass==="partition";
    const balanceInterior=indoor||pass==="lift";
    // The wash code differs per batch (which wall slots its ranges hold),
    // so the slots ride in the cache key: batches with different code
    // must never share a compiled program.
    mat.customProgramCacheKey=()=>key+"-fixture-pools-v25-"+pass+(moulding?"-relief":"")
      +(entrySlot!==undefined?`-e${entrySlot}`:"")+(sideSlot!==undefined?`-w${sideSlot}`:"");
    mat.onBeforeCompile=(shader,renderer)=>{
      previous.call(mat,shader,renderer);
      shader.uniforms.roomBounceGain=gain;
      shader.uniforms.roomNightMix=nightMix;shader.uniforms.roomAwake=awakeMix;shader.uniforms.roomFullNight=fullNight;
      shader.vertexShader="varying vec4 vRoomP;\n"+shader.vertexShader.replace(
        "#include <project_vertex>",`#include <project_vertex>
          vRoomP=vec4((modelMatrix*vec4(transformed,1.)).xyz,normalize(mat3(modelMatrix)*objectNormal).y);
          ${vertex}`);
      shader.fragmentShader="varying vec4 vRoomP;\nuniform float roomBounceGain,roomNightMix,roomAwake,roomFullNight;\n"+shader.fragmentShader.replace(
        "#include <opaque_fragment>",`
          ${pass==="basin"?basinWash:`
            ${paper?wallWash:slab?floorWash:"float spill = vRoomP.w;"}
            ${slab?"if(vRoomP.w < -.8) outgoingLight += mix(.12,.050,roomNightMix)*mix(1.,roomAwake,roomNightMix)*vec3(1.,.96,.91); else if(abs(vRoomP.w)<.2) outgoingLight += mix(.08,.040,roomNightMix)*mix(1.,roomAwake,roomNightMix)*diffuseColor.rgb;":""}
            outgoingLight += roomBounceGain * spill * ${indoor ? "mix(mix(.45,.27,roomNightMix),.38,roomFullNight)" : "1.0"} * diffuseColor.rgb * ${pass==="entry"
              ? `vec3(1.,${entryTint.g.toFixed(4)},${entryTint.b.toFixed(4)})` // #fff2e4 in linear colour space
              : pass==="garden" ? "vec3(1.,.76,.54)" : indoor ? `mix(vec3(1.,${silk.g.toFixed(4)},${silk.b.toFixed(4)}),vec3(1.,${warmerSilk.g.toFixed(4)},${warmerSilk.b.toFixed(4)}),roomFullNight)` : `vec3(1.,${silk.g.toFixed(4)},${silk.b.toFixed(4)})`};`}
          // The elevator has its own broad diffuse floor, rather than
          // competing with the five lamp slots on each storey. Opaque
          // panels and rails only; transparent glazing never enters this pass.
          ${pass==="lift"?`
            vec3 cabinFill=diffuseColor.rgb*vec3(.255,.245,.231);
            outgoingLight=mix(outgoingLight,max(outgoingLight,cabinFill),roomBounceGain);
          `:""}
          // Bedtime plaster is soft rose-taupe, not an illuminated white
          // panel. Relief has its own value so the trim stays legible.
          ${slab||roofCeiling?`
            float plasterRest=roomNightMix*(1.-roomAwake);
            float plasterOn=roomBounceGain;
            vec3 plasterWarm=vec3(1.,.965,.925)*${moulding?".185":".16"};
            vec3 plasterMoon=${moulding?"vec3(.115,.093,.088)":"vec3(.076,.060,.058)"};
            ${slab?`
              if(vRoomP.w<-.8){
                outgoingLight=mix(outgoingLight,max(outgoingLight,plasterWarm),plasterOn);
                outgoingLight=mix(outgoingLight,plasterMoon,.68*plasterRest);
              } else if(abs(vRoomP.w)<.2){
                outgoingLight=mix(outgoingLight,max(outgoingLight,plasterWarm*.72),plasterOn);
                outgoingLight=mix(outgoingLight,plasterMoon*.82,.42*plasterRest);
              }`
            :`float reliefShade=.83+.17*abs(inverseTransformDirection(normal,viewMatrix).y);
              outgoingLight=mix(outgoingLight,max(outgoingLight,plasterWarm*reliefShade),plasterOn);
              outgoingLight=mix(outgoingLight,plasterMoon*reliefShade,.68*plasterRest);`}
          `:""}
          ${balanceFrames?`${pass==="partition"?"float roomMask=1.;":interiorFrameMask}
            ${neutralFrameFill}`:""}
          ${balanceInterior?`
            // A gentle luminance shoulder retains coloured furniture and
            // lamp pools without making the entire room look like daylight.
            float roomLum=dot(outgoingLight,vec3(.2126,.7152,.0722));
            float shoulder=1./(1.+max(0.,roomLum-.26)*.38);
            outgoingLight*=mix(1.,shoulder,roomNightMix*roomAwake);
            // Keep vertical slab edges neutral rather than purple-black.
            ${slab?`if(abs(vRoomP.w)<.2){
              outgoingLight=mix(outgoingLight,max(outgoingLight,diffuseColor.rgb*vec3(.15,.145,.14)),roomNightMix*.8);
            }`:""}
          `:""}
          #include <opaque_fragment>`);
      if(slab){
        // Identical solid cream underside on every floor atlas, including the
        // cropped attic bath atlas. Walking surfaces retain all their textures.
        shader.fragmentShader=shader.fragmentShader.replace("#include <map_fragment>",`#include <map_fragment>
          if(vRoomP.w<-.8) diffuseColor.rgb=mix(vec3(1.,.9387,.8796),vec3(.77,.65,.63),roomNightMix*(1.-roomAwake));
          else if(abs(vRoomP.w)<.2) diffuseColor.rgb=vec3(.9131,.8388,.7758);`);
      }
      if(indoor||pass==="garden"||balanceFrames){
        Object.assign(shader.uniforms,emission.uniforms);
        // Frames and opaque partitions used to receive only a fixed tint,
        // so they stayed dark even next to a lit lamp. The existing inward
        // face mask keeps this extra light off the exterior facade.
        const mask=pass==="garden"?"(vRoomP.x<-.95 && vRoomP.z>.38 && vRoomP.y>=.40 && vRoomP.y<2.90 && length(vRoomP.xz-vec2(-1.2,.5))<2.42)":balanceFrames?"roomMask>.5":"true";
        shader.fragmentShader=poolFragment+shader.fragmentShader.replace("#include <opaque_fragment>",
          "if("+mask+") outgoingLight+=localLampGlow(vRoomP.xyz,inverseTransformDirection(normal,viewMatrix))*diffuseColor.rgb;\n"
          +(indoor||pass==="partition"||pass==="garden"?conservatoryNight+"\n":"")+" #include <opaque_fragment>");
      }
      if(slab){
        // The rear tea-room floor must not look like an outdoor luminous slab.
        // Limit only the upward-facing finish in its actual footprint, after
        // the indoor lamp pools. Other rooms keep their authored brightness.
        shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",`
          float rearFloor=step(.25,vRoomP.x)*step(vRoomP.x,3.60)*step(-5.70,vRoomP.z)*step(vRoomP.z,-2.90)
            *step(.3,vRoomP.y)*step(vRoomP.y,.62)*smoothstep(.70,.95,vRoomP.w);
          float rearLum=dot(outgoingLight,vec3(.2126,.7152,.0722));
          outgoingLight*=mix(1.,min(.78,.20/max(rearLum,.001)),rearFloor*roomFullNight*roomAwake);
          #include <opaque_fragment>`);
      }
      const finish=cutawayFinish(pass);
      if(finish){
        shader.uniforms.cutawayMix=cutaway;
        shader.fragmentShader="uniform float cutawayMix;\n"+shader.fragmentShader.replace(
          "#include <opaque_fragment>",finish+"\n#include <opaque_fragment>");
      }
      if(pass==="balcony"){
        shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",
          balconyStoneFinish+"\n #include <opaque_fragment>");
      }
    };
  });
  bindExteriorWhiteCeiling(root,fullNight);
  const originalShade=lace?.emissiveIntensity;
  return (phase:DayPhase|PhaseWeights,awake=1)=>{
    const w=typeof phase==="string"?singlePhase(phase):phase;
    emission.setMix(w,awake);
    nightMix.value=w[3]+w[2]*.55;
    fullNight.value=w[3];
    awakeMix.value=awake;
    gain.value=nightMix.value*awake;
    if(lace && originalShade!==undefined)lace.emissiveIntensity=T.MathUtils.lerp(originalShade,.15,w[3])*awake;
  };
}
