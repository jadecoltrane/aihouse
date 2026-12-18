import * as THREE from "three";

/**
 * Intern unmodified primitives within one furniture build. Size stays baked
 * into the geometry (not scaled at the mesh), so positions, normals, UVs and
 * authored dimensions match the original constructors exactly.
 *
 * Treat returned geometry as read-only. Rotate/scale each Mesh, or clone its
 * geometry before deforming it. Do not share the pool across villa lifetimes.
 */
export function createFurniturePrimitives() {
  const cache = new Map<string, THREE.BufferGeometry>();
  function geometry<T extends THREE.BufferGeometry>(key: string, create: () => T): T {
    const existing = cache.get(key);
    if (existing) return existing as T;
    const g = create();
    cache.set(key, g);
    return g;
  }
  function box(w: number, h: number, d: number, mat: THREE.Material,
    x = 0, y = 0, z = 0, shadow = true) {
    const mesh = new THREE.Mesh(geometry(`box:${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x,y,z);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    return mesh;
  }
  function cyl(rTop: number, rBottom: number, h: number, mat: THREE.Material,
    x = 0, y = 0, z = 0, seg = 12) {
    const mesh = new THREE.Mesh(geometry(`cyl:${rTop},${rBottom},${h},${seg}`,
      () => new THREE.CylinderGeometry(rTop, rBottom, h, seg)), mat);
    mesh.position.set(x,y,z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
  const sphere = (radius: number, width: number, height: number) => geometry(
    `sphere:${radius},${width},${height}`, () => new THREE.SphereGeometry(radius, width, height));
  const torus = (radius: number, tube: number, radial: number, segments: number) => geometry(
    `torus:${radius},${tube},${radial},${segments}`, () => new THREE.TorusGeometry(radius, tube, radial, segments));
  return {box,cyl,sphere,torus};
}
