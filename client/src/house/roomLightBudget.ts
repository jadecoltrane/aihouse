import * as T from "three";
import type {DayPhase} from "../houseConfig";
import {villaRoomLight} from "./sunlitSky";
import {PHASES,singlePhase,type PhaseWeights} from "./continuousEnvironment";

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

export function roomEmission(){
  const centres=ROOM_POINTS.map(()=>new T.Vector4());
  const tints=ROOM_POINTS.map(()=>new T.Color());
  const endpoints=PHASES.map(phase=>ROOM_POINTS.map((pair,i)=>{
    const {range,color,intensity}=villaRoomLight(phase,i);
    const [x,y,z]=pair[phase==="night"?1:0];
    return {centre:new T.Vector4(x,y,z,1/(range*range)),tint:new T.Color(color).multiplyScalar(intensity*.095)};
  }));
  function setMix(w:PhaseWeights){
    ROOM_POINTS.forEach((_,i)=>{
      const centre=centres[i]!,tint=tints[i]!;
      centre.set(0,0,0,0);tint.setRGB(0,0,0);
      for(let j=0;j<4;j++){
        const p=endpoints[j]![i]!,k=w[j]!;
        centre.addScaledVector(p.centre,k);
        tint.r+=p.tint.r*k;tint.g+=p.tint.g*k;tint.b+=p.tint.b*k;
      }
    });
  }
  function setPhase(phase:DayPhase){setMix(singlePhase(phase));}
  setPhase("day");
  return {setPhase,setMix,uniforms:{roomCentre:{value:centres},roomTint:{value:tints}}};
}

export const poolVertex=`
  uniform vec4 roomCentre[6];
  uniform vec3 roomTint[6];
  varying vec3 vRoomGlow;
  vec3 localGlow(vec3 p) {
    int zone = p.y >= 5.5 ? 5 : p.y >= 2.95 ? (p.x < 0. ? 3 : 4)
      : (p.z < -2.9 ? 2 : (p.x < -.65 ? 0 : 1));
    vec4 centre = roomCentre[zone];
    vec3 delta = centre.xyz-p;
    float weight = max(0.,1.-dot(delta,delta)*centre.w);
    return roomTint[zone]*weight*weight;
  }
`;
