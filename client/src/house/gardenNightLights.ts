import { BreathingLights } from "./breathingLights";
import * as T from "three";
import { LAYOUT } from "./villaConfig";
import type { GroupMap } from "./shell";
import type { DayPhase } from "../houseConfig";

type Pt=[number,number,number];
const tau=2*Math.PI;
const gold=0xd39b56, honey=0xffbf66, milk=0xffe3a2;

/** A single night-only vertex-colour pass. The faint parts lie on the
 * receiving surfaces; no point lights, sprites, shadows or camera copies. */
export function installGardenLights(root:T.Group,groups:GroupMap) {
  const positions:number[]=[],rgba:number[]=[],colour=new T.Color();
  const breath=new BreathingLights(positions);
  function v(p:Pt,tint:number,alpha=1){
    colour.setHex(tint);
    positions.push(...p);rgba.push(colour.r,colour.g,colour.b,alpha);
  }
  function geo(g:T.BufferGeometry,tint:number){
    const pos=g.getAttribute("position");
    for(let i=0;i<(g.index?.count??pos.count);i++){
      const j=g.index?.getX(i)??i;
      v([pos.getX(j),pos.getY(j),pos.getZ(j)],tint);
    }
    g.dispose();
  }
  function lantern(x:number,y:number,z:number,top:number,base:number,h:number,tint:number){
    geo(new T.CylinderGeometry(top,base,h,6,1,true).translate(x,y,z),tint);
  }
  function pool([x,y,z]:Pt,rx:number,ry:number,power:number,wall=false){
    const ring=(i:number,u:number):Pt=>{
      const a=i*tau/12,dx=rx*Math.cos(a)*u,d=ry*Math.sin(a)*u;
      return wall?[x+dx,y+d,z]:[x+dx,y,z-d];
    };
    for(let i=0;i<12;i++){
      const A=ring(i,.43),B=ring(i+1,.43),C=ring(i+1,1),D=ring(i,1);
      v([x,y,z],milk,power);v(A,honey,power*.43);v(B,honey,power*.43);
      v(A,honey,power*.43);v(D,honey,0);v(C,honey,0);
      v(A,honey,power*.43);v(C,honey,0);v(B,honey,power*.43);
    }
  }
  // The top garland is the only light decoration on the greenhouse frame.
  // Its ends sit against the cream cornice; the short swags clear the glass.
  const {cx,cz,rGlass}=LAYOUT.sunroom;
  const arc=(u:number,y:number,r:number):Pt=>{
    const a=Math.PI/2+u*Math.PI/8;
    return [cx+r*Math.cos(a),y,cz+r*Math.sin(a)];
  };
  const bead=(pt:Pt,r:number,tint:number)=>geo(new T.OctahedronGeometry(r*1.1,0).translate(...pt),tint);
  const cord=(u:number)=>arc(u,2.794-.067*Math.abs(Math.sin(Math.PI*u)),rGlass+.016);
  for(let i=0;i<=24;i++){
    const a=cord(i/6);
    if(i){
      const b=cord((i-1)/6),p=new T.Vector3(...a),q=new T.Vector3(...b);
      const dir=new T.Vector3().subVectors(q,p);
      const chain=new T.CylinderGeometry(.005,.005,dir.length(),3,1,true);
      chain.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()));
      geo(chain.translate(...p.lerp(q,.5).toArray()),gold);
    }
    bead([a[0],a[1]-.019,a[2]],i%6?.026:.035,i%3?milk:0xffcc84);
  }

  // Six low spun-brass path lamps beside (not through) the planting.
  // Keep the gate centre and the paved approach entirely free of hardware.
  function stake(x:number,z:number,base:number){
    const h=.32,phase=x*.162+z*.087;
    // Spread the four lawn lamps softly over the grass, retaining the
    // narrower pools beside the outer fence. Same triangles and draw.
    const lawn=base===.025;
    breath.mark(phase,()=>pool([x,base+.006,z],lawn?.83:.46,lawn?.72:.43,lawn?.38:.41));
    lantern(x,base+h/2,z,.014,.024,h,0x906b48);
    lantern(x,base+h-.019,z,.056,.027,.037,gold);
    breath.mark(phase,()=>lantern(x,base+h+.045,z,.046,.042,.092,milk));
    lantern(x,base+h+.115,z,0,.071,.050,0xd7a263);
  }
  for(const [x,z] of [[-5.35,6.47],[4.50,6.38],[-2.40,6.30],[2.43,4.18]] as const)stake(x,z,.025);
  const outside=positions.length/3;
  stake(-.61,7.86,.016);
  stake(1.70,7.86,.016);
  const terrace=positions.length/3;

  // A small champagne wall lantern on the solid pier to the right of the
  // arched door. Keep the door opening, railing and terrace floor clear.
  const x=3.156,y=4.376,z=2.975;
  pool([x,y,z+.012],.221,.486,.56,true);
  const lampZ=z+.120;
  geo(new T.BoxGeometry(.064,.21,.147).translate(x,y,z+.066),gold);
  lantern(x,y-.138,lampZ,.097,.041,.067,gold);
  lantern(x,y,lampZ,.093,.074,.217,milk);
  lantern(x,y+.147,lampZ,.015,.120,.079,gold);
  bead([x,y+.197,lampZ],.023,0xffdd9a);
  const count=positions.length/3;
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute("color",new T.Float32BufferAttribute(rgba,4));
  const material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,toneMapped:false});
  const mesh=new T.Mesh(geometry,material);
  const clock=groups.exterior_neighborhood?.getObjectByName("malibu_night_accents")?.userData.bayFireClock;
  if(clock)breath.install(geometry,material,clock);
  mesh.name="night_garden_and_conservatory";mesh.renderOrder=13;
  mesh.userData.skipVillaPicking=true;mesh.visible=false;
  root.add(mesh);
  // Fence lights stay with the neighborhood. Courtyard and wall-dependent
  // sections bookend them, so cutaways need only change a single drawRange.
  const sync=()=>{
    const start=groups.courtyard?.visible?0:outside;
    const wall=groups.wall_2f_s;
    const end=wall?.visible&&wall.scale.y>=1&&groups.slab_2f?.visible?count:terrace;
    geometry.setDrawRange(start,end-start);
  };
  return {sync,setPhase(phase:DayPhase){mesh.visible=phase==="night";}};
}
