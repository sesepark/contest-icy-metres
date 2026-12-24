function dice(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function curve(p, i, t) {
  const a = p[Math.max(i - 1, 0)], b = p[i], c = p[i + 1], d = p[Math.min(i + 2, p.length - 1)];
  return [0, 1].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t
    + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3));
}

// roads: { name, kind, w, pts }, heated: [road, from point, to point]
function build(roads, heated, height, stopAt, random) {
  const nodes = [], pieces = [], find = {};
  const node = p => {
    const key = p.map(v => v.toFixed(2)).join();
    if (!(key in find)) { find[key] = nodes.length; nodes.push(p); }
    return find[key];
  };
  roads.forEach((road, r) => {
    let along = 0;
    for (let i = 0; i < road.pts.length - 1; i++) {
      const n = Math.max(1, Math.round(dist(road.pts[i], road.pts[i + 1]) / 10));
      const line = [road.pts[i]];
      for (let k = 1; k < n; k++) line.push(curve(road.pts, i, k / n));
      line.push(road.pts[i + 1]);
      const hot = heated.some(h => h[0] === r && h[1] <= i && i < h[2]);
      for (let k = 0; k < n; k++) {
        const a = line[k], b = line[k + 1], m = dist(a, b);
        pieces.push({ a, b, u: node(a), v: node(b), m, w: road.w, kind: road.kind, road: r, hot,
          slope: Math.abs(height(...a) - height(...b)) / m, from: along, to: along + m });
        along += m;
      }
    }
  });
  // a block runs from one junction to the next
  const count = nodes.map(() => 0);
  pieces.forEach(p => { count[p.u]++; count[p.v]++; });
  let block = 0;
  pieces.forEach((p, i) => {
    const last = pieces[i - 1];
    if (!last || last.road !== p.road || count[p.u] !== 2 || last.hot !== p.hot) block++;
    p.block = block;
  });

  const homes = [];
  for (const row of [0, 1]) for (const p of pieces) {
    if (p.kind === "stairs") continue;
    const turn = Math.atan2(p.b[1] - p.a[1], p.b[0] - p.a[0]);
    for (const side of [-1, 1]) {
      const w = 9 + 5 * random(), d = 8 + 3 * random(), t = random();
      const off = p.w / 2 + 2 + d / 2 + row * 14;
      const x = p.a[0] + t * (p.b[0] - p.a[0]) - side * off * Math.sin(turn);
      const y = p.a[1] + t * (p.b[1] - p.a[1]) + side * off * Math.cos(turn);
      const near = q => {
        const s = Math.max(0, Math.min(1, ((x - q.a[0]) * (q.b[0] - q.a[0]) + (y - q.a[1]) * (q.b[1] - q.a[1])) / q.m ** 2));
        return Math.hypot(x - q.a[0] - s * (q.b[0] - q.a[0]), y - q.a[1] - s * (q.b[1] - q.a[1])) - q.w / 2;
      };
      if (pieces.some(q => near(q) < d / 2 + 1)) continue;
      if (homes.some(h => dist([x, y], h.at) < (w + h.w) / 2 + 1.5)) continue;
      const c = Math.cos(turn), s = Math.sin(turn);
      const box = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([a, b]) => [x + a / 2 * c - b / 2 * s, y + a / 2 * s + b / 2 * c]);
      homes.push({ at: [x, y], w, box, h: [6, 6, 9, 9, 12][Math.floor(random() * 5)], z: height(x, y), node: t < 0.5 ? node(p.a) : node(p.b) });
    }
  }
  const stop = nodes.reduce((m, n, i) => dist(n, stopAt) < dist(nodes[m], stopAt) ? i : m, 0);
  return { nodes, pieces, homes, stops: [stop] };
}

// a made-up hill: a bent street grid, a random slope, heating on about a third of the steep blocks
function randomHill(seed) {
  const random = dice(seed), between = (a, b) => a + (b - a) * random();
  const tops = [0, 1].map(() => ({ x: between(0, 500), y: between(250, 500), h: between(20, 60), r: between(150, 300) }));
  const height = (x, y) => tops.reduce((s, t) => s + t.h * Math.exp(-((x - t.x) ** 2 + (y - t.y) ** 2) / t.r ** 2), 0);
  const p = [];
  for (let j = 0; j < 6; j++) p.push(Array.from({ length: 7 }, (_, i) => [i * 85 + between(-25, 25), j ? j * 80 + between(-20, 20) : 0]));
  const roads = [], heated = [];
  const add = (a, b, main) => {
    const slope = Math.abs(height(...a) - height(...b)) / dist(a, b);
    const mid = [0, 1].map(k => (a[k] + b[k]) / 2 + (main ? 0 : between(-6, 6)));
    const kind = main ? "main" : slope > 0.2 && random() < 0.4 ? "stairs" : "lane";
    roads.push({ kind, w: main ? 14 : 6, pts: [a, mid, b] });
    if (kind === "lane" && slope >= 1 / 12 && random() < 0.35) heated.push([roads.length - 1, random() < 0.5 ? 0 : 1, random() < 0.5 ? 1 : 2]);
  };
  for (let j = 0; j < 6; j++) for (let i = 0; i < 7; i++) {
    if (i < 6 && (!j || random() < 0.7)) add(p[j][i], p[j][i + 1], !j);
    if (j < 5 && random() < 0.7) add(p[j][i], p[j + 1][i], false);
  }
  const hill = build(roads, heated, height, p[0][Math.floor(random() * 7)], random);
  const { search } = require("../model.js");
  const reach = search(hill, hill.pieces.map(q => q.m)).best;
  hill.homes = hill.homes.filter(h => reach[h.node] < Infinity);
  return hill;
}

module.exports = { randomHill };
