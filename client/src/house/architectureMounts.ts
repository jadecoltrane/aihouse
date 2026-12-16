import type { Group, Object3D } from "three";
import type { WallId } from "./villaConfig";

export type Facing = "n" | "s" | "e" | "w";
type Point = readonly [x: number, y: number, z: number];
type Frame = Readonly<{ id: string; position: Point; yaw: number }>;
export type WindowMount = Frame & Readonly<{ kind: "window-sill"; wall: WallId; span: number }>;
export type LightMount = Frame & Readonly<{ kind: "ceiling-light" | "wall-light" }>;
export type PlacementMount = Frame & Readonly<{ kind: "furniture-zone" | "garden-feature" }>;
export type ArchitectureMount = WindowMount | LightMount | PlacementMount;

const facingYaw: Readonly<Record<Facing, number>> = {
  n: Math.PI, e: Math.PI / 2, s: 0, w: -Math.PI / 2,
};

/** Published before render batching. Coordinates are local to the support group:
 * +Z is away from the wall and Y is up. A room kit supplies its own anchors;
 * asset factories do not need to know the building's world coordinates. */
export function windowMount(
  id: string, wall: WallId, position: Point, span: number, facing: Facing,
): WindowMount {
  return { id, kind: "window-sill", wall, position, yaw: facingYaw[facing], span };
}

const installed = new WeakMap<Object3D, Readonly<{id:string;ownerModule?:string}>>();
export function architectureAttachment(asset: Object3D) { return installed.get(asset); }

export function installAtMount<T extends Object3D>(support: Group, mount: ArchitectureMount, asset: T, ownerModule?:string): T {
  installed.set(asset,{id:mount.id,ownerModule});
  asset.position.set(...mount.position);
  asset.rotation.y = mount.yaw;
  support.add(asset);
  return asset;
}

/** Geometry reads the anchors; this policy belongs to the current villa's outfit. */
export function wantsWindowBox(mount: WindowMount): boolean {
  const { wall, id, position } = mount;
  return wall === "n2" || wall === "e2"
    || ((wall === "s2" || wall === "w2") && position[1] > .15 && id !== "w2f_s_hall");
}
