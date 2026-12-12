// 用主导轴正投影后的真实交集面积判定，接边、接点为零；共顶点不能排除重面。
export function projectedOverlap(a, b, n) {
  const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
  const drop = ax >= ay && ax >= az ? 0 : ay >= az ? 1 : 2;
  const u = (drop + 1) % 3, v = (drop + 2) % 3;
  const project = p => [p.getComponent(u), p.getComponent(v)];
  let polygon = a.map(project);
  const clip = b.map(project);
  const side = (p, q, r) => (q[0]-p[0])*(r[1]-p[1]) - (q[1]-p[1])*(r[0]-p[0]);
  const sign = Math.sign(side(...clip));
  if (!sign) return 0;
  // Sutherland–Hodgman：依次裁掉 B 的三条边外的部分。
  for (let i = 0; i < 3; i++) {
    const p = clip[i], q = clip[(i+1)%3];
    const out = [];
    let prev = polygon.at(-1), d = sign * side(p, q, prev);
    for (const curr of polygon) {
      const e = sign * side(p, q, curr);
      if ((d < 0) !== (e < 0)) {
        const t = d / (d-e);
        out.push([prev[0]+t*(curr[0]-prev[0]), prev[1]+t*(curr[1]-prev[1])]);
      }
      if (e >= 0) out.push(curr);
      prev = curr;
      d = e;
    }
    if (out.length < 3) return 0;
    polygon = out;
  }
  let twice = 0;
  for (let i = 2; i < polygon.length; i++) {
    twice += side(polygon[0], polygon[i-1], polygon[i]);
  }
  return Math.abs(twice) / 2;
}

// 按包围盒而非质心入格，大墙和贴在墙角的小面也能配对。只在首个公共格产出一次。
export function* nearbyPairs(tris, separation) {
  const grid = new Map();
  const cell = 0.32;
  for (const a of tris) {
    const {min, max} = a.box;
    const x0 = Math.floor(min.x/cell), y0 = Math.floor(min.y/cell), z0 = Math.floor(min.z/cell);
    const x1 = Math.floor(max.x/cell), y1 = Math.floor(max.y/cell), z1 = Math.floor(max.z/cell);
    for (let x=x0; x<=x1; x++) for (let y=y0; y<=y1; y++) for (let z=z0; z<=z1; z++) {
      const key = x+','+y+','+z;
      let bucket = grid.get(key);
      if (!bucket) grid.set(key, bucket = []);
      for (const b of bucket) {
        const lo = b.box.min;
        if (x !== Math.max(x0, Math.floor(lo.x/cell)) ||
            y !== Math.max(y0, Math.floor(lo.y/cell)) ||
            z !== Math.max(z0, Math.floor(lo.z/cell))) continue;
        if (!a.box.intersectsBox(b.box) || b.n.dot(a.n) <= 0.99) continue;
        const dist = Math.abs(b.n.dot(a.c)-b.n.dot(b.c));
        if (dist < separation) yield [b, a, dist];
      }
      bucket.push(a);
    }
  }
}
