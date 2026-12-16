import * as THREE from "three";
import { cyl, type Materials } from "./materials";

/** Local top of the brass rod is the fixture origin. The support (roof)
 * supplies the height and the floor group supplies cutaway/batch behavior. */
export function createTeaPendant(m:Materials):THREE.Group {
  const fixture = new THREE.Group();
  fixture.name = "tea_ceiling_fixture";
  fixture.userData.roomLamp={y:-.70,range:3.05,power:1.12,kind:"pendant",priority:3};
  fixture.add(
    cyl(.012,.012,.50,m.gold,0,-.25,0,6),
    cyl(.07,.07,.16,m.lampWarm,0,-.58,0,6),
  );
  const bead = new THREE.Mesh(new THREE.SphereGeometry(.045,8,6),m.gold);
  bead.position.y = -.455;
  const finial = new THREE.Mesh(new THREE.SphereGeometry(.03,6,4),m.gold);
  finial.position.y = -.68;
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(.55,.55),m.halo);
  halo.position.y = -.58;
  halo.rotation.y = Math.PI;
  halo.renderOrder = 9;
  halo.receiveShadow = false;
  fixture.add(bead,finial,halo);
  for(const part of fixture.children) part.castShadow=false;
  return fixture;
}
