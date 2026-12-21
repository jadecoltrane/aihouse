import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import { buildVilla } from "../client/src/house/index.ts";
import { createMirrorReflection } from "../client/src/house/mirrorReflection.ts";

// The 1F dressing mirror glass must survive static batching as its own
// mesh, and its planar reflection must stay gated: no render in the far
// layer, none while the mirror faces away, throttled while active.
for (const mobile of [true, false]) {
  const v = buildVilla({ mobile, lowCostGlass: mobile, manualViewAnimation: true });
  const glass = v.group.getObjectByName("dressing_mirror_glass");
  assert(glass instanceof T.Mesh, "mirror glass survives batching unmerged");
  const scene = new T.Scene();
  scene.add(v.group);
  const mirror = createMirrorReflection(glass, mobile);
  let renders = 0;
  const renderer = {
    shadowMap: { autoUpdate: true },
    autoClear: true,
    getRenderTarget: () => null,
    setRenderTarget: () => {},
    state: { buffers: { depth: { setMask: () => {} } } },
    render: () => { renders++; },
  };
  const camera = new T.PerspectiveCamera(44, 0.6, 0.1, 200);
  glass.updateWorldMatrix(true, false);
  const pos = new T.Vector3().setFromMatrixPosition(glass.matrixWorld);
  const normal = new T.Vector3(0, 0, 1)
    .applyMatrix4(new T.Matrix4().extractRotation(glass.matrixWorld)).normalize();
  camera.position.copy(pos).addScaledVector(normal, 3).y += 0.4;
  camera.lookAt(pos);
  camera.updateMatrixWorld();

  mirror.update(renderer, scene, camera, 1000, false);
  assert.equal(renders, 0, "far layer never renders the reflection");
  mirror.update(renderer, scene, camera, 1000, true);
  assert.equal(renders, 1, "active facing mirror renders once");
  assert(glass.visible, "glass restored after the reflection pass");
  mirror.update(renderer, scene, camera, 1010, true);
  assert.equal(renders, 1, "reflection is throttled between updates");
  mirror.update(renderer, scene, camera, 1200, true);
  assert.equal(renders, 2, "reflection refreshes after the interval");

  camera.position.copy(pos).addScaledVector(normal, -3).y += 0.4;
  camera.lookAt(pos);
  camera.updateMatrixWorld();
  mirror.update(renderer, scene, camera, 2000, true);
  assert.equal(renders, 2, "mirror facing away renders nothing");

  mirror.dispose();
  v.dispose();
}
console.log("Mirror reflection: glass unbatched, gated to mid/near facing views, throttled.");
