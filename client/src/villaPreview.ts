import type { Light, PerspectiveCamera, WebGLRenderer } from "three";

const controls = [
  ["sky", "天空亮度", 0.5, 1.4],
  ["sun", "主光", 0, 2],
  ["ambient", "环境光", 0, 2],
  ["zoom", "镜头倍率", 0.7, 1.5],
] as const;
type Preset = Record<(typeof controls)[number][0], number>;
const initial: Preset = { sky: 1, sun: 1, ambient: 1, zoom: 1 };

// Override only the main paint. Never write the orbit pose, clock or saved camera.
export function withPreview(p: Preset, camera: PerspectiveCamera, sun: Light,
  hemi: Light, sky: {value: number}, draw: () => void) {
  const zoom = camera.zoom, light = sun.intensity, ambient = hemi.intensity;
  const original = sky.value;
  try {
    sun.intensity *= p.sun;
    hemi.intensity *= p.ambient;
    sky.value *= p.sky;
    camera.zoom *= p.zoom;
    camera.updateProjectionMatrix();
    draw();
  } finally {
    sky.value = original;
    sun.intensity = light;
    hemi.intensity = ambient;
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
  }
}

export function mountPreview(renderer: WebGLRenderer, camera: PerspectiveCamera,
  sun: Light, hemi: Light, sky: {value: number}) {
  const panel = document.createElement("details");
  panel.open = true;
  panel.style.cssText = "position:fixed;right:12px;bottom:16px;z-index:9999;background:#231f32;color:white;padding:12px;border-radius:12px;font:14px/2 sans-serif;max-width:92vw";
  const summary = document.createElement("summary");
  summary.textContent = "小屋预览 · 仅本机";
  panel.append(summary);
  const values = {...initial};
  const resetters: (() => void)[] = [];
  for (const [key, label, min, max] of controls) {
    const row = document.createElement("label");
    row.style.display = "block";
    const slider = document.createElement("input");
    const output = document.createElement("output");
    slider.type = "range";
    slider.min = String(min);
    slider.max = String(max);
    slider.step = "0.01";
    slider.oninput = () => {
      values[key] = slider.valueAsNumber;
      output.value = values[key].toFixed(2);
    };
    const reset = () => {
      slider.value = String(initial[key]);
      slider.dispatchEvent(new Event("input"));
    };
    reset();
    resetters.push(reset);
    row.append(label, slider, output);
    panel.append(row);
  }
  const stats = document.createElement("div");
  const reset = document.createElement("button");
  reset.textContent = "恢复原值";
  reset.onclick = () => resetters.forEach(fn => fn());
  const save = document.createElement("button");
  save.textContent = "导出 JSON";
  save.style.marginLeft = "16px";
  save.onclick = () => {
    const link = document.createElement("a");
    link.download = "villa-preview.json";
    link.href = "data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(values, null, 2));
    link.click();
  };
  panel.append(stats, reset, save);
  document.body.append(panel);
  let start = performance.now(), count = 0;
  return {
    paint(draw: () => void) {
      withPreview(values, camera, sun, hemi, sky, draw);
      const now = performance.now();
      count++;
      if (now - start < 1000) return;
      const {render, memory} = renderer.info;
      stats.textContent = `主画面 ${Math.round(count * 1000 / (now - start))} FPS · ${render.calls} 次绘制 · ${render.triangles} 三角面 · ${memory.textures} 纹理`;
      start = now;
      count = 0;
    },
    dispose() { panel.remove(); },
  };
}
