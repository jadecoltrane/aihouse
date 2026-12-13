import { FLOOR_Y } from "./villaConfig";

const x=2.80, z=-1.74, angle=-Math.PI/2-.15;
const transform=(u:number,v:number)=>({
  x:x+Math.cos(angle)*u+Math.sin(angle)*v,
  z:z-Math.sin(angle)*u+Math.cos(angle)*v,
});
const bounds=(w:number,d:number,v:number)=>{
  const corners=[transform(-w/2,v-d/2),transform(-w/2,v+d/2),transform(w/2,v-d/2),transform(w/2,v+d/2)];
  return {
    x0:Math.min(...corners.map(p=>p.x)),x1:Math.max(...corners.map(p=>p.x)),
    z0:Math.min(...corners.map(p=>p.z)),z1:Math.max(...corners.map(p=>p.z)),
  };
};
const seatHeight=.283, benchOffset=.475;
/** +local Z faces into the study aisle; navigation and render share the exact transform. */
export const PIANO_NOOK={
  x,z,angle,
  bodyBounds:bounds(.90,.785,-.1815), // Z (-.574,+.211) encloses case, keys and pedals
  benchBounds:bounds(.501,.268,benchOffset),
  seatHeight,
  seat:{...transform(0,benchOffset),y:FLOOR_Y.f2+seatHeight},
  approach:{...transform(0,benchOffset+.31),y:FLOOR_Y.f2},
  facingDeg:(((-angle)*180/Math.PI)%360+360)%360,
  keyboard:{...transform(0,.159),y:FLOOR_Y.f2+.458,height:.458},
  lamp:{x:3.258,z:-2.39,r:.091},
  rug:{...transform(0,.151),radius:.630},
} as const;
