import * as THREE from "three";
import {cyl,type Materials} from "./materials";
import {easedSlab} from "./diningDesign";
import {malibuShore} from "./malibu";
import {coastalGroundHeight} from "./coastalLife";

export function eastCoastBenchSite(){
  const heading=-.18,r=malibuShore(heading)*.88;
  const x=r*Math.cos(heading),z=r*Math.sin(heading),yaw=Math.atan2(x,z);
  // Anchor the four feet to the same sloped beach as the other furnishings.
  const y=Math.min(...[-.36,.36].flatMap(u=>[-.12,.12].map(v=>
    coastalGroundHeight(x+u*Math.cos(yaw)+v*Math.sin(yaw),z-u*Math.sin(yaw)+v*Math.cos(yaw),malibuShore))));
  return {x,y,z,yaw};
}
export function buildEastCoastBench(m:Materials){
  const site=eastCoastBenchSite();
      const fb = new THREE.Group();
      fb.name = "fountain_french_bench";
      fb.position.set(site.x,site.y,site.z);
      fb.rotation.y=site.yaw;
      fb.userData.hideWithWall=true; // retain the movable group during static batching
      fb.add(easedSlab(0.84, 0.34, 0.04, 0.05, 0.004, m.windowTrim, 0, 0.34, 0));
      fb.add(easedSlab(0.76, 0.28, 0.032, 0.04, 0.004, m.mintLeaf, 0, 0.376, 0.01));
      for (const sx of [-0.36, 0.36]) {
        for (const sz of [-0.12, 0.12]) fb.add(cyl(0.015, 0.013, 0.32, m.windowTrim, sx, 0.16, sz, 6));
        fb.add(cyl(0.014, 0.014, 0.56, m.windowTrim, sx, 0.28, -0.14, 6));
      }
      const arc = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.36, 0.54, -0.14),
        new THREE.Vector3(0, 0.65, -0.14),
        new THREE.Vector3(0.36, 0.54, -0.14),
      ]);
      fb.add(new THREE.Mesh(new THREE.TubeGeometry(arc, 14, 0.014, 6, false), m.windowTrim));
      for (const bx of [-0.18, 0, 0.18]) fb.add(cyl(0.008, 0.008, 0.24, m.windowTrim, bx, 0.46, -0.14, 6));

  return fb;
}
