import * as THREE from "three";

type Vec3 = [number, number, number];
type Quat = [number, number, number, number];
type PropFrame = { position: Vec3; quaternion_xyzw: Quat };
export type SalonDiningProp = {
  clip: string;
  duration_seconds: number;
  times: number[];
  frames: PropFrame[];
  geometry: {positions: Vec3[]; triangles: [number, number, number][]; rgb: Vec3}[];
};

export function makeSalonProp(spec: SalonDiningProp, chairLocalPropParent: THREE.Object3D) {
  if (spec.times.length !== spec.frames.length || !spec.times.length || !(spec.duration_seconds > 0)) {
    throw new Error("Invalid salon prop track");
  }
  const prop = new THREE.Group();
  prop.name = spec.clip + "Prop";
  for (const part of spec.geometry) {
    const meshGeometry = new THREE.BufferGeometry();
    meshGeometry.setAttribute("position", new THREE.Float32BufferAttribute(part.positions.flat(), 3));
    meshGeometry.setIndex(part.triangles.flat());
    meshGeometry.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color().setRGB(...part.rgb.map(c => c / 255) as Vec3, THREE.SRGBColorSpace),
      roughness: .52, metalness: .08, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(meshGeometry, material);
    mesh.castShadow=false;mesh.receiveShadow=true;
    prop.add(mesh);
  }
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  function setTime(seconds: number) {
    const t = THREE.MathUtils.clamp(seconds / spec.duration_seconds, 0, 1);
    let hi = spec.times.findIndex(x => x >= t);
    if (hi < 0) hi = spec.times.length - 1;
    const lo = Math.max(hi - 1, 0);
    const span = (spec.times[hi] ?? 0) - (spec.times[lo] ?? 0);
    const a = span > 0 ? (t - spec.times[lo]!) / span : 0;
    const first = spec.frames[lo]!, second = spec.frames[hi]!;
    prop.position.fromArray(first.position).lerp(p.fromArray(second.position), a);
    prop.quaternion.fromArray(first.quaternion_xyzw).slerp(q.fromArray(second.quaternion_xyzw), a);
  }
  chairLocalPropParent.add(prop); setTime(0);
  function dispose() {
    prop.removeFromParent();
    prop.traverse(node => {
      if (node instanceof THREE.Mesh) { node.geometry.dispose(); for (const mat of (Array.isArray(node.material) ? node.material : [node.material])) mat.dispose(); }
    });
  }
  return {prop, setTime, dispose};
}
