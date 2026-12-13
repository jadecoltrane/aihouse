import * as T from "three";
import type { createCollection } from "./collectionPieces";
import { easedSlab } from "./diningDesign";
import { ATTIC_WINDOW_NOOK as nook } from "./atticWindowNookLayout";

type Palette=ReturnType<typeof createCollection>;
function cyl(g:T.Group,mat:T.Material,r1:number,r2:number,h:number,y:number,segments=12){
  const o=new T.Mesh(new T.CylinderGeometry(r1,r2,h,segments),mat);
  o.position.y=y;g.add(o);return o;
}
function shaft(g:T.Group,mat:T.Material,a:T.Vector3,b:T.Vector3,r1:number,r2=r1,segments=8){
  const delta=b.clone().sub(a),o=cyl(g,mat,r1,r2,delta.length(),0,segments);
  o.position.copy(a).lerp(b,.5);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
  return o;
}
const at=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);

export function buildAtticWindowNook(p:Palette){
  const cream=new T.MeshStandardMaterial({color:0xfff4e6,roughness:.58});
  const brass=new T.MeshStandardMaterial({color:0xd6b27f,metalness:.19,roughness:.48});
  const lens=new T.MeshStandardMaterial({color:0x416a76,metalness:.18,roughness:.24});
  for(const m of [cream,brass,lens])p.register(m);
  const a=nook.bench;
  const bench=new T.Group();bench.name="attic_window_bench";bench.position.set(a.x,0,a.z);
  const spindle=new T.LatheGeometry([
    new T.Vector2(.020,0),new T.Vector2(.019,.021),new T.Vector2(.013,.044),new T.Vector2(.015,.111),
    new T.Vector2(.021,.159),new T.Vector2(.029,.177),new T.Vector2(.029,.224),
  ],9);
  for(const x of [-.355,.355])for(const z of [-.103,.103]){
    const leg=new T.Mesh(spindle,cream);leg.position.set(x,0,z);bench.add(leg);
    cyl(bench,brass,.019,.020,.011,.0055,9).position.set(x,.0055,z);
  }
  bench.add(easedSlab(a.w,a.d,.057,.059,.006,cream,0,.249,0));
  bench.add(easedSlab(.816,.281,.011,.060,.003,brass,0,.197,0));
  const cushion=easedSlab(.811,.279,.049,.073,.008,p.linen,0,a.height,0);
  cushion.name="attic_window_bench_cream_seat";bench.add(cushion);

  // Boudoir window seat with two tied silk bolsters below the oculus.
  for(const sign of [-1,1]){
    const x=sign*.351,y=a.height+.042;
    const bolster=cyl(bench,p.rose,.054,.054,.241,y,16);
    bolster.rotation.x=Math.PI/2;bolster.position.x=x;
    for(const end of [-1,1]){
      const band=cyl(bench,p.brass,.055,.055,.010,y,16);
      band.rotation.x=Math.PI/2;band.position.set(x,y,end*.095);
      const button=new T.Mesh(new T.SphereGeometry(.015,8,4),cream);
      button.position.set(x,y,end*.119);bench.add(button);
    }
  }
  const t=nook.telescope;
  const scope=new T.Group();scope.name="attic_vintage_telescope";scope.position.set(t.x,0,t.z);
  const pivot=at(0,t.pivotY,0),hub=at(0,.651,0);
  for(let i=0;i<3;i++){
    const theta=.48+i*2*Math.PI/3,x=Math.cos(theta)*.148,z=Math.sin(theta)*.165;
    const foot=at(x,.014,z), brace=at(x*.51,.327,z*.51);
    shaft(scope,cream,foot,hub,.020,.012);
    shaft(scope,brass,at(x,.003,z),at(x,.054,z),.016,.018);
    shaft(scope,brass,brace,at(0,.342,0),.0055,.0055,6);
  }
  cyl(scope,brass,.048,.039,.039,.655);
  cyl(scope,cream,.032,.028,.074,.705);
  const optics=new T.Group();optics.name="attic_telescope_optics";optics.position.copy(pivot);scope.add(optics);
  optics.quaternion.setFromUnitVectors(at(0,1,0),at(t.pupil.x,t.pupil.y,t.pupil.z).sub(at(t.x,t.pivotY,t.z)).normalize());
  // The optical axis is local +Y; a short brass draw tube sits behind the pivot.
  cyl(optics,cream,.039,.032,.237,.027,16);
  cyl(optics,brass,.035,.035,.013,-.083,16);
  cyl(optics,brass,.041,.041,.012,.128,16);
  cyl(optics,cream,.047,.044,.074,.170,16);
  cyl(optics,brass,.047,.047,.009,.2075,16);
  cyl(optics,lens,.042,.042,.005,.2125,16).name="attic_telescope_objective";
  cyl(optics,brass,.020,.018,.093,-.128,12);
  cyl(optics,cream,.022,.020,.030,-.185,12);
  cyl(optics,lens,.015,.015,.004,-.202,12);
  shaft(optics,cream,at(.024,.048,.005),at(.049,.048,.005),.010);
  shaft(optics,cream,at(.024,-.032,.005),at(.049,-.032,.005),.010);
  shaft(optics,brass,at(.050,-.065,.005),at(.050,.094,.005),.013,.011);
  const xAxis=at(1,0,0).applyQuaternion(optics.quaternion);
  shaft(scope,brass,pivot.clone().addScaledVector(xAxis,-.070),pivot.clone().addScaledVector(xAxis,.070),.013);
  for(const sign of [-1,1]){
    const u=pivot.clone().addScaledVector(xAxis,sign*.058);
    shaft(scope,brass,at(sign*.022,.733,0),u,.011,.008);
  }
  shaft(scope,brass,pivot.clone().addScaledVector(xAxis,.06),at(.094,.636,-.086),.006,.008);
  shaft(scope,cream,at(.094,.636,-.086),at(.1,.619,-.099),.011,.011);
  return {bench,scope};
}
