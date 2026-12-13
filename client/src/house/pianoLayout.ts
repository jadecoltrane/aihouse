import { FLOOR_Y } from "./villaConfig";

const x=2.69, z=-1.74, angle=-Math.PI/2-.15, scale=1.22;
const transform=(u:number,v:number)=>({
  x:x+(Math.cos(angle)*u+Math.sin(angle)*v)*scale,
  z:z+(-Math.sin(angle)*u+Math.cos(angle)*v)*scale,
});
const bounds=(w:number,d:number,v:number,size=scale)=>{
  const u=w*size/scale/2,e=d*size/scale/2;
  const corners=[transform(-u,v-e),transform(-u,v+e),transform(u,v-e),transform(u,v+e)];
  return {
    x0:Math.min(...corners.map(p=>p.x)),x1:Math.max(...corners.map(p=>p.x)),
    z0:Math.min(...corners.map(p=>p.z)),z1:Math.max(...corners.map(p=>p.z)),
  };
};
const benchOffset=.475, seatLocal=.283, keyboardLocal={x:0,y:.458,z:.159};
const pedalLocal=[-.047,0,.047].map(x=>({x,y:.046,z:.221}));
const pianoTarget=(p:{x:number;y:number;z:number})=>({...transform(p.x,p.z),y:FLOOR_Y.f2+p.y*scale});
/** +local Z faces into the study aisle. Navigation, foot contact and model share this transform. */
export const PIANO_NOOK={
  x,z,angle,scale,keyboardLocal,pedalLocal,
  bodyBounds:bounds(.90,.830,-.159), // local Z (-.574,+.256) includes extended lyre pedals
  benchBounds:bounds(.501,.268,benchOffset,1),
  seatLocal,seatHeight:seatLocal,
  seat:{...transform(0,benchOffset),y:FLOOR_Y.f2+seatLocal},
  approach:{...transform(0,benchOffset+.26),y:FLOOR_Y.f2},
  facingDeg:(((-angle)*180/Math.PI)%360+360)%360,
  keyboard:pianoTarget(keyboardLocal),
  pedals:pedalLocal.map(pianoTarget),
  lamp:{x:3.235,z:-2.507,r:.091},
  rug:{...transform(0,.151),radius:.630*scale},
} as const;
