import { Group } from "three";
import type { WalkXZ } from "./villaWalkRoute";

// Surveyed crossing between two supported, furniture-free staging points.
export const TEA_DOOR = {
  wall: "wall_1f_n_e",
  inside: "tea_door_inside",
  teaSide: "tea_door_tea_side",
  a: [2, -2.19],
  b: [2, -3.38],
  hingeZ: -2.84,
  hingeOffset: .47,
  span: .45,
} as const;
export const RESIDENT_DOOR_LEAF = "resident_tea_door_leaf";
const travel = Math.PI / 2;
const rate = 1 / .55;
const clearance = .32;
const linger = .45;

export function addResidentDoorLeaf(parent: Group, side: number) {
  const pivot = new Group();
  pivot.position.set(2 + side * TEA_DOOR.hingeOffset, 0, TEA_DOOR.hingeZ);
  pivot.userData.residentDoorSide = side;
  pivot.name = RESIDENT_DOOR_LEAF;
  parent.add(pivot); // nested under the existing cutaway group; do not bake the pivots into the static wall batch
  return pivot;
}

export function bindResidentDoors(groups: Record<string, Group | undefined>) {
  const leaves: Group[] = [];
  groups[TEA_DOOR.wall]?.traverse(node => {
    if (node instanceof Group && node.name === RESIDENT_DOOR_LEAF) leaves.push(node);
  });
  const enabled = leaves.length === 2;
  let amount = 0, hold = 0, owner: string | null = null;

  function inSweep(p: WalkXZ) {
    // Distance to each leaf's quarter-disc swept into the salon. A waiting
    // resident at either authored staging point fits outside both sweeps.
    for (const leaf of leaves) {
      const inward = (leaf.position.x - p.x) * leaf.userData.residentDoorSide;
      const forward = p.z - TEA_DOOR.hingeZ;
      const x = Math.max(0, inward), z = Math.max(0, forward);
      const r = Math.hypot(x, z), t = r > TEA_DOOR.span ? TEA_DOOR.span / r : 1;
      if (Math.hypot(inward-x*t, forward-z*t) < clearance) return true;
    }
    return false;
  }
  function inPassage(p: WalkXZ) {
    return Math.abs(p.x - 2) < clearance &&
      p.z > TEA_DOOR.b[1] - clearance && p.z < TEA_DOOR.a[1] + clearance;
  }
  return {
    enabled,
    owns(actor: string) { return owner === actor; },
    request(actor: string, others: readonly WalkXZ[]) {
      if (!enabled || (owner !== null && owner !== actor)) return false;
      if (owner === null && others.some(p => inSweep(p) || inPassage(p))) return false;
      owner = actor;
      return amount === 1;
    },
    release(actor: string) {
      if (owner === actor) { owner = null; hold = linger; }
    },
    tick(dt: number, occupants: readonly WalkXZ[]) {
      if (!enabled || (amount === 0 && owner === null)) return;
      hold = Math.max(0, hold-dt);
      // A bystander who enters during closure causes the doors to reopen.
      const open = owner !== null || hold > 0 || occupants.some(inSweep);
      const next = open ? Math.min(1,amount + dt*rate) : Math.max(0,amount - dt*rate);
      if (next === amount) return;
      amount = next;
      const eased = amount*amount*(3-2*amount);
      for (const leaf of leaves) leaf.rotation.y = leaf.userData.residentDoorSide * travel * eased;
    },
  };
}
