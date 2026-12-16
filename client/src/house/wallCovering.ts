import type { ColorRepresentation, Texture } from "three";
import { canvasTexture } from "./canvasTexture";

export type WallCovering = "villa" | "plain" | {
  color?: ColorRepresentation;
  /** Provide a fresh texture per villa; its lifetime is owned by that villa. */
  createTexture?: () => Texture;
};

/** 柔和法式奶油肌理暗纹壁纸（暖奶油底＋极淡燕麦暗条＋微缩干枯玫瑰小碎花，消除眩晕竖条纹）。 */
export function wallpaperTexture(rx = 2, ry = 2) {
  return canvasTexture(256, (g, s) => {
    g.fillStyle = "#fbf4ea";
    g.fillRect(0, 0, s, s);
    // 极柔和低对比暗纹（不抢家具层次）
    const stripes = 8, sw = s / stripes;
    for (let i = 0; i < stripes; i++) {
      if (i % 2 === 0) {
        g.fillStyle = "rgba(222,196,184,0.09)";
        g.fillRect(i * sw, 0, sw, s);
      }
      g.fillStyle = "rgba(255,252,246,0.18)";
      g.fillRect(i * sw, 0, 1.5, s);
    }
    // 细腻法式淡粉玫瑰＋鼠尾草小叶点缀
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const cx = (c + (r % 2 ? 0.5 : 0)) * (s / 4) + 16;
        const cy = r * (s / 4) + 24;
        g.fillStyle = "rgba(214,162,175,0.16)";
        g.beginPath(); g.arc(cx, cy, 3.6, 0, Math.PI * 2); g.fill();
        g.fillStyle = "rgba(164,182,150,0.14)";
        g.beginPath(); g.arc(cx - 4.5, cy + 3.5, 2.2, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(cx + 4.5, cy + 3.5, 2.2, 0, Math.PI * 2); g.fill();
      }
    }
  }, rx, ry);
}

export function createWallCovering(covering: WallCovering) {
  if (covering === "plain") return { map: null, color: 0xfbf4ea };
  if (covering === "villa") {
    const map = wallpaperTexture();
    map.name = "villa_indoor_wallpaper";
    return { map, color: 0xffffff };
  }
  return { map: covering.createTexture?.() ?? null, color: covering.color ?? 0xffffff };
}
