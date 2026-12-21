import assert from "node:assert/strict";
import { DirectionalLight, HemisphereLight, PerspectiveCamera } from "three";
import { withPreview } from "../client/src/villaPreview.ts";

const camera = new PerspectiveCamera(), sun = new DirectionalLight(), hemi = new HemisphereLight();
const sky = {value: 1};
const matrix = camera.projectionMatrix.clone();
for (const fail of [false, true]) {
  const paint = () => withPreview({sky: .5, zoom: 1.2, ambient: .8, sun: 0}, camera, sun, hemi, sky, () => {
    assert.equal(camera.zoom, 1.2);
    assert.equal(sun.intensity, 0);
    assert.equal(hemi.intensity, .8);
    assert.equal(sky.value, .5);
    if (fail) throw Error("paint failure");
  });
  if (fail) assert.throws(paint, /paint failure/);
  else paint();
  assert(camera.projectionMatrix.equals(matrix));
  assert.equal(sky.value, 1);
  assert.deepEqual([camera.zoom, sun.intensity, hemi.intensity], [1, 1, 1]);
}
console.log("Preview restoration OK");
