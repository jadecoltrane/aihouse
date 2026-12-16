import * as THREE from "three";
import { box, type Materials } from "./materials";
import { frontRightBelt } from "./facadeAccents";
import { westStoneBelt } from "./facadeJoints";
import { roofLace } from "./roofLace";

/** Waist trim follows the slab group, never the world origin. */
export function addSlabMouldings(g:THREE.Group,m:Materials) {
  // Painted cream-ivory curved cornice moulding along the southwest terrace underside & rim
  for (const [cy, cr] of [[0.008, 0.018], [0.112, 0.013]] as const) {
    const corniceGeo = new THREE.TorusGeometry(2.406, cr, 8, 32, Math.PI / 2);
    corniceGeo.rotateX(Math.PI / 2);
    corniceGeo.rotateY(-Math.PI / 2);
    const cornice = new THREE.Mesh(corniceGeo, m.windowTrim);
    cornice.position.set(-1.2, cy, 0.5);
    cornice.castShadow = false;
    cornice.receiveShadow = true;
    g.add(cornice);
  }
  // A single mitred cream moulding on the approved front and east faces.
  g.add(frontRightBelt(m));
  g.add(box(3.67, 0.15, 0.14, m.windowTrim, -1.835, 0.095, -3.035, false));
  // 背面腰线补齐东半段，与西半段同高同厚，整圈拉通（原先只到 x=0 为止）
  g.add(box(3.67, 0.15, 0.14, m.windowTrim, 1.835, 0.095, -3.035, false));
  g.add(westStoneBelt(m));
}

/** Keep both rakes with their cut-dependent gable, not the roof slab. */
// Batched beads and soft planes reuse existing phase-driven emissive and halo materials.
export function facadeFairyLine(g: THREE.Group,m: Materials,a:[number,number,number],b:[number,number,number],yaw:number){
  const n=Math.max(2,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])/.13)+1);
  const beads=new THREE.InstancedMesh(new THREE.SphereGeometry(.022,6,4),m.lampWarm,n);
  const halos=new THREE.InstancedMesh(new THREE.PlaneGeometry(.17,.17),m.halo,n);
  const matrix=new THREE.Matrix4(), q=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),yaw);
  const scale=new THREE.Vector3(1,1,1);
  for(let i=0;i<n;i++){
    const t=i/(n-1), p=new THREE.Vector3(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t);
    beads.setMatrixAt(i,matrix.makeTranslation(p.x,p.y,p.z));
    p.x+=Math.sin(yaw)*.027; p.z+=Math.cos(yaw)*.027;
    halos.setMatrixAt(i,matrix.compose(p,q,scale));
  }
  beads.castShadow=false;beads.receiveShadow=false;halos.castShadow=false;halos.receiveShadow=false;
  beads.name="facade_fairy_beads";halos.name="facade_fairy_halos";halos.renderOrder=13;
  beads.userData.skipVillaPicking=true;halos.userData.skipVillaPicking=true;g.add(beads,halos);
}
// A single source of truth for the continuous second-floor cornice.
// The front and rear own the square corner; the east strip ends at their
// inner faces. Every bulb sits directly beneath its own supporting trim.
export const UPPER_CORNICE={
  bottom:2.365,top:2.435,
  front:{x0:-1.2,x1:3.795,z0:2.971,z1:3.095},
  east:{x0:3.671,x1:3.795,z0:-2.971,z1:2.971},
  north:{x0:-3.675,x1:3.795,z0:-3.060,z1:-2.971},
} as const;
export function upperCornice(g:THREE.Group,m:Materials,side:"front"|"east"|"north",lights=true){
  const {bottom,top}=UPPER_CORNICE;
  const {x0,x1,z0,z1}=UPPER_CORNICE[side];
  // One elevation at every corner. The shallower rear projection keeps
  // the low west roof clear without introducing a step at the east return.
  const beam=box(x1-x0,top-bottom,z1-z0,m.windowTrim,(x0+x1)/2,(top+bottom)/2,(z0+z1)/2,false);
  beam.name="upper_cornice_"+side;g.add(beam);
  if(!lights)return;
  const y=bottom-.015;
  if(side==="east"){
    facadeFairyLine(g,m,[x1-.027,y,z0+.025],[x1-.027,y,z1-.025],Math.PI/2);
  }else{
    const z=side==="front"?z1-.027:z0+.027;
    facadeFairyLine(g,m,[x0+.035,y,z],[x1-.035,y,z],side==="front"?0:Math.PI);
  }
}

export function gableLace(g: THREE.Group, m: Materials, z: number,lights=true): void {
  const left:[number,number,number]=[.15,.742,z];
  const peak:[number,number,number]=[1.875,2.468,z];
  const right:[number,number,number]=[3.6,.742,z];
  roofLace(g,m,left,peak,false,.066);
  roofLace(g,m,peak,right,false,.066);
  if(!lights)return;
  const out=z+Math.sign(z)*.040,yaw=z>0?0:Math.PI;
  // Mount along the face of the actual lace rather than in front of it.
  facadeFairyLine(g,m,[.18,.710,out],[1.84,2.369,out],yaw);
  facadeFairyLine(g,m,[1.91,2.369,out],[3.57,.710,out],yaw);
}

