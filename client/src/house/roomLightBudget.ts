import * as T from "three";
import type { DayPhase } from "../houseConfig";
import { singlePhase, type PhaseWeights } from "./continuousEnvironment";
import { NORMAL_LAMP_POWER, MAIN_LAMP_EXTRA } from "./indoorLampFinish";

// Each room owns a diffuse pool. Sample just the local one per vertex on
// indoor materials, independent of pixel density, gloss and shadow passes.
export const ROOM_POINTS = [
  [[-2,2.3,-1.2],[-2.04,2.39,-1.60]],
  [[1.6,2.3,.7],[2.18,2.39,-.07]],
  [[1.8,2.3,-4],[1.8,2.34,-4]],
  [[-1.9,4.78,-1.1],[-1.83,4.91,-1.10]],
  [[2.2,4.78,.2],[2.35,4.89,.42]],
  [[1.875,6.85,-.1],[1.875,6.99,.04]],
] as const;

type Lamp={range:number;power:number;kind:"pendant"|"table";priority:number;main?:boolean};
type Fixture=Lamp&{point:[number,number,number]};
// Keep more of the authored lamps, particularly the bedside and desk
// sources that previously lost their illumination when only five survived.
export const ROOM_LAMP_SLOTS=7;
const SLOTS=ROOM_LAMP_SLOTS;
// Keep the centre of each pool bright and leave space between lamps.
export const NIGHT_ROOM_LIGHT={
  // 夜景规范 2026-12-21：均匀填充再降（.065→.04），光池肩部
  // 放宽（.52→.58）让灯下更亮、角落更安静，层次靠局部光池
  // 而不是整屋均匀照亮。annex（茶室/花房）填充同步小降。
  fill:.04,poolShoulder:.58,downwash:.74,ordinaryRange:2.35,mainRange:4.05,
  annexFill:.065,annexShoulder:.56,
} as const;
/** 各房间夜景明度比例（规范 §4，视觉明度参考）：客厅 100、
 * 厨房 85、钢琴 65、书桌 80、阁楼 55、庭院 25。按灯具所在
 * 区域缩放夜间光池功率；庭院走 gardenWash 的既有低增益。 */
export const NIGHT_ROOM_RATIO={living:1,kitchen:.85,piano:.65,desk:.80,attic:.55,courtyard:.25} as const;
function roomRatio(point:[number,number,number]){
  const [x,y,z]=point;
  if(y>=5.5)return NIGHT_ROOM_RATIO.attic;
  if(y>=2.95){
    if(x>1.2&&z<-1.2)return NIGHT_ROOM_RATIO.desk; // 书房书桌阅读灯
    if(x>0.6)return NIGHT_ROOM_RATIO.piano; // 钢琴区月光暖光交融
    return .75; // 工作室/衣帽间介于书桌与钢琴之间
  }
  if(x<-1.0&&z<0.4)return NIGHT_ROOM_RATIO.kitchen;
  if(x>0.4)return NIGHT_ROOM_RATIO.living;
  return .9; // 餐厅/茶室邻近客厅略收
}
const floorOf=(y:number)=>y>=5.5?2:y>=2.95?1:0;

// Capture fixture world coordinates before the furniture batches flatten
// their groups. Keep a bounded number of local sources per floor; no lights,
// shadow maps, or extra meshes. Positions remain stable in cutaway views.
export function captureRoomFixtures(root:T.Group){
  const floors:Fixture[][]=[[],[],[]];
  const world=new T.Vector3();
  root.updateMatrixWorld(true);
  root.traverse(o=>{
    const data=o.userData.roomLamp as (Lamp&{y:number})|undefined;
    const known=o.name==="interior_piano_floor_lamp"?{y:.82,range:1.65,power:.75,kind:"table" as const,priority:2}
      :o.name==="salon_warm_shaded_floor_lamp"?{y:.922,range:1.72,power:.75,kind:"table" as const,priority:2}
      :/^attic_bedside_lamp_[we]$/.test(o.name)?{y:.121,range:1.35,power:.72,kind:"table" as const,priority:2}:undefined;
    const lamp=data??known;
    if(!lamp)return;
    world.set(0,lamp.y,0);o.localToWorld(world);
    floors[floorOf(world.y)]!.push({...lamp,point:[world.x,world.y,world.z]});
  });
  // Reserve main fixtures, then favour spatial coverage over several adjacent
  // desk lamps. Quiet rooms still receive a low uniform reflected-light floor.
  root.userData.roomFixtures=floors.map(list=>{
    const remaining=[...list],selected:Fixture[]=[];
    while(remaining.length&&selected.length<SLOTS){
      const score=(f:Fixture)=>{
        const nearest=selected.length?Math.min(...selected.map(g=>Math.hypot(f.point[0]-g.point[0],f.point[2]-g.point[2]))):3;
        return (f.main?100:0)+f.priority+Math.min(4,nearest)*2.2;
      };
      remaining.sort((a,b)=>score(b)-score(a));selected.push(remaining.shift()!);
    }
    return selected;
  });
}

export function roomEmission(root?:T.Group){
  const authored=root?.userData.roomFixtures as Fixture[][]|undefined;
  const fallback:Fixture[][]=[[],[],[]];
  ROOM_POINTS.forEach((pair)=>{
    const [x,y,z]=pair[1];
    fallback[floorOf(y)]!.push({point:[x,y,z],range:2.9,power:1,kind:"pendant",priority:3});
  });
  const floors=authored??fallback;
  const fixtures=Array.from({length:3*SLOTS},(_,i)=>floors[Math.floor(i/SLOTS)]?.[i%SLOTS]);
  const centres=fixtures.map(f=>f?new T.Vector4(...f.point,1/(f.range*f.range)):new T.Vector4(0,0,0,0));
  const tints=fixtures.map(()=>new T.Color(0));
  const evening=[.035,.012,.58];
  const mainFlags=fixtures.map(f=>f?.main?1:0);
  // A gentle interior-only ambient floor, faded by the same continuous clock.
  const roomFill={value:0},annexFill={value:0},roomPoolNight={value:0};
  const tintPalette=[0xffd9a3,0xffe9c4,0xffdcb0].map(hex=>new T.Color(hex));
  // 夜景规范 §2：主灯奶油暖黄（约 2700–3200K 的 #ffd9a3 一带），
  // 台灯/床头灯蜜桃橙 #ffb37a；按灯具 kind 分色，不改角色材质。
  const mainTint=new T.Color(0xffd9a3),tableTint=new T.Color(0xffb37a);
  // Honey downstairs, pearl in the studio and soft rose in the attic.
  // Interpolate the night endpoint only; preserve all daytime colours.
  const floorTints=[0xffce91,0xffe7ca,0xffd4c3].map(hex=>new T.Color(hex));
  const scaledTints=floorTints.map(c=>c.clone());
  const sharedTint=new T.Color();
  function setMix(w:PhaseWeights,awake=1){
    roomFill.value=(w[2]*.105+w[3]*NIGHT_ROOM_LIGHT.fill)*awake;
    annexFill.value=(w[2]*.105+w[3]*NIGHT_ROOM_LIGHT.annexFill)*awake;
    roomPoolNight.value=w[3];
    sharedTint.setRGB(0,0,0);
    for(let j=0;j<3;j++){
      const c=tintPalette[j]!,k=w[j]!*evening[j]!;
      sharedTint.r+=c.r*k;sharedTint.g+=c.g*k;sharedTint.b+=c.b*k;
    }
    scaledTints.forEach((c,i)=>c.copy(floorTints[i]!).multiplyScalar(w[3]));
    fixtures.forEach((f,i)=>{
      const day=f?f.power*(f.main?1:.72):0;
      const night=f?(NORMAL_LAMP_POWER*.78+(f.main?MAIN_LAMP_EXTRA:0))*roomRatio(f.point):0;
      // Extend the actual reflected pool, not the bulb's visible brightness.
      if(f){
        const range=T.MathUtils.lerp(f.range,Math.max(f.range,f.main?NIGHT_ROOM_LIGHT.mainRange:NIGHT_ROOM_LIGHT.ordinaryRange),w[3]);
        centres[i]!.w=1/(range*range);
      }
      // 夜间按灯型着色（主灯奶油暖/台灯蜜桃橙），昼间保留楼层色。
      const nightTint=f?.kind==="table"?tableTint:mainTint;
      tints[i]!.copy(sharedTint)
        .add(scaledTints[Math.floor(i/SLOTS)]!.clone().lerp(nightTint.clone().multiplyScalar(w[3]),w[3]))
        .multiplyScalar(T.MathUtils.lerp(day,night,w[3])*awake);
    });
  }
  function setPhase(phase:DayPhase){setMix(singlePhase(phase));}
  setPhase("day");
  return {setPhase,setMix,uniforms:{roomCentre:{value:centres},roomTint:{value:tints},roomMain:{value:mainFlags},roomFill,annexFill,roomPoolNight}};
}

// Evaluate only the bounded sources on the current floor. Per-fragment
// falloff gives actual pools even across a large wall or floor triangle.
export const poolFragment=`
  uniform vec4 roomCentre[${3*SLOTS}];
  uniform vec3 roomTint[${3*SLOTS}];
  uniform float roomMain[${3*SLOTS}];
  uniform float roomFill,annexFill,roomPoolNight;
  vec3 localLampGlow(vec3 p,vec3 n){
    // No local illumination on the lawn or exposed terrace.
    bool mainHouse=abs(p.x)<3.59 && abs(p.z)<2.89;
    bool conservatory=p.y>=.40 && p.y<2.90 && p.x<-.95 && p.z>.38 && length(p.xz-vec2(-1.2,.5))<2.42;
    bool teaRoom=p.x>-.1 && p.x<3.7 && p.z<-2.8 && p.z>-5.7 && p.y<2.95;
    if(!mainHouse&&!teaRoom&&!conservatory)return vec3(0.);
    if(p.y>=3. && p.y<5.5 && p.x<-1.2 && p.z>.4)return vec3(0.);
    // All three storeys share the same restrained night response.
    // Keep the detached tea room and glass conservatory on their own authored look.
    bool houseInterior=mainHouse&&!conservatory&&!teaRoom;
    float indoorNight=houseInterior?roomPoolNight:0.;
    int start=p.y>=5.5?${2*SLOTS}:(p.y>=2.95?${SLOTS}:0);
    vec3 glow=vec3(0.);
    for(int k=0;k<${SLOTS};k++){
      int i=start+k;
      vec4 centre=roomCentre[i];
      vec3 delta=centre.xyz-p;
      float d2=dot(delta,delta);
      float edge=max(0.,1.-d2*centre.w);
      float facing=max(0.,dot(n,delta)*inversesqrt(max(.001,d2)));
      // Ordinary sources contribute a genuine diffuse pool; main lamps
      // retain their extra power and broader reach on top of that baseline.
      float main=roomMain[i];
      float attenuation=mix(mix(.36,.32,main),mix(.40,.30,main),roomPoolNight);
      float falloff=edge*edge/(1.+attenuation*d2);
      float reflected=mix(mix(.28,.40,main),mix(.22,.30,main),roomPoolNight);
      float direct=mix(mix(.58,.84,main),mix(.92,1.07,main),roomPoolNight);
      glow+=roomTint[i]*falloff*(reflected+direct*facing);
      // Broad, soft downward lobe on the actual floor/table surface.
      // Evaluated on existing geometry, so rugs and chairs retain depth.
      float down= smoothstep(.08,.42,delta.y)*max(0.,n.y);
      float horizontal=dot(delta.xz,delta.xz);
      float pool=1.-smoothstep(.12,mix(4.60,mix(1.85,3.20,main),roomPoolNight),horizontal);
      glow+=roomTint[i]*mix(mix(.095,.25,main),mix(.18,.40,main),roomPoolNight)*down*pool*mix(1.,${NIGHT_ROOM_LIGHT.downwash},indoorNight);
    }
    // Compress overlapping lamp pools before adding the uniform room fill.
    // The bulbs remain emissive, but several nearby fixtures cannot bleach a room.
    float peak=max(glow.r,max(glow.g,glow.b));
    float poolShoulder=houseInterior?${NIGHT_ROOM_LIGHT.poolShoulder}:${NIGHT_ROOM_LIGHT.annexShoulder};
    glow*=mix(1.,1./(1.+peak/poolShoulder),roomPoolNight);
    // Keep even the quiet rooms readable without flattening the main lamps.
    float storey=mix(p.y>=5.5?.85:(p.y>=2.95?.95:1.),1.,roomPoolNight);
    glow+=mix(vec3(1.,.935,.875),vec3(1.,.885,.74),roomPoolNight)*(houseInterior?roomFill:annexFill)*storey*(.95+.05*max(0.,n.y));
    return min(glow,vec3(1.30));
  }
`;
