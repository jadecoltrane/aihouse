// ---- 极简 DOM 桩：materials.ts 只用到 document.createElement("canvas")
// ---- + 2d context 的 fillRect/arc/fill/stroke 等；几何检查不需要真贴图。
const ctxStub = () => ({
  fillStyle: "",
  strokeStyle: "",
  lineWidth: 1,
  fillRect() {},
  strokeRect() {},
  clearRect() {},
  beginPath() {},
  arc() {},
  ellipse() {},
  roundRect() {},
  rect() {},
  clip() {},
  setLineDash() {},
  fill() {},
  stroke() {},
  moveTo() {},
  lineTo() {},
  bezierCurveTo() {},
  quadraticCurveTo() {},
  closePath() {},
  save() {},
  restore() {},
  translate() {},
  scale() {},
  rotate() {},
  setTransform() {},
  createLinearGradient: () => ({ addColorStop() {} }),
  createRadialGradient: () => ({ addColorStop() {} }),
  drawImage() {},
  getImageData: () => ({ data: new Uint8ClampedArray(4) }),
  putImageData() {},
  measureText: () => ({ width: 0 }),
});
globalThis.document = {
  createElement: (tag) => {
    if (tag === "canvas") {
      return { width: 0, height: 0, getContext: () => ctxStub() };
    }
    return {};
  },
};
