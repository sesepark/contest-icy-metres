const fs = require("fs"), path = require("path");
const read = name => JSON.parse(fs.readFileSync(path.join(__dirname, name)));
const map = read("sangdo-map.json"), g = read("sangdo-heights.json");

const flat = ([lat, lon]) => [(lon - 126.943) * 88340, (lat - 37.497) * 110990];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const AREA = { x: [-300, 410], y: [-330, 320] };
const inside = p => p[0] > AREA.x[0] && p[0] < AREA.x[1] && p[1] > AREA.y[0] && p[1] < AREA.y[1];

const near = p => p[0] > AREA.x[0] - 150 && p[0] < AREA.x[1] + 150 && p[1] > AREA.y[0] - 150 && p[1] < AREA.y[1] + 150;

// Seoul's list gives these four by house number. The points are where those numbers fall on the street
const HEATED = [
  { list: "Yangnyeong-ro 28-gil 25 to 30-gil 19-4", metres: 130, way: [[183, 159], [180, 165], [195, 196], [213, 235], [234, 279]] },
  { list: "Yangnyeong-ro 28-gil 35 to 22ba-gil 74", metres: 165, way: [[225, 139], [236, 136], [243, 125], [266, 125], [298, 125], [333, 126], [367, 128]] },
  { list: "Yangnyeong-ro 26na-gil 23 to 63", metres: 210, way: [[187, 32], [185, 18], [229, -2], [258, -15], [286, -29], [288, -35], [308, -69], [308, -73], [305, -85], [305, -88], [310, -95], [314, -99], [331, -107]] },
  { list: "Yangnyeong-ro 25ma-gil 28 to 45", metres: 90, way: [[-184, 157], [-228, 205], [-232, 211]] },
];

// the height grid averaged over 30 m, because the source is about that coarse
const soft = g.z.map((row, j) => row.map((_, i) => {
  let sum = 0, n = 0;
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (g.z[j + b] && g.z[j + b][i + a] !== undefined) { sum += g.z[j + b][i + a]; n++; }
  return sum / n;
}));
function height(x, y) {
  const u = Math.max(0, Math.min(129.99, (x - g.x0) / g.step)), v = Math.max(0, Math.min(129.99, (y - g.y0) / g.step));
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
  return (soft[j][i] * (1 - a) + soft[j][i + 1] * a) * (1 - b) + (soft[j + 1][i] * (1 - a) + soft[j + 1][i + 1] * a) * b;
}

const PART = { 가: "ga", 나: "na", 다: "da", 라: "ra", 마: "ma", 바: "ba", 사: "sa" };
const ROAD = { 양녕로: "Yangnyeong-ro", 성대로: "Seongdae-ro", 상도로: "Sangdo-ro", 장승배기로: "Jangseungbaegi-ro" };
function english(name) {
  const m = name.match(/^(.+로)(?:(\d+)([가-사]?)길)?$/);
  if (!m || !ROAD[m[1]]) return "Lane without a name";
  return ROAD[m[1]] + (m[2] ? " " + m[2] + (PART[m[3]] || "") + "-gil" : "");
}

function fromLine(p, a, b) {
  const l = dist(a, b) ** 2 || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l));
  return dist(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
}
const onWay = (p, way) => way.slice(1).some((b, i) => fromLine(p, way[i], b) < 2.5);

function sangdo() {
  const nodes = [], ids = {}, pieces = [], roads = [];
  const node = (key, p) => { if (!(key in ids)) { ids[key] = nodes.length; nodes.push(p); } return ids[key]; };
  const used = {};
  map.streets.forEach(s => s.nodes.forEach(n => used[n] = (used[n] || 0) + 1));
  let block = 0;
  for (const s of map.streets) {
    if (s.tunnel || !s.pts.some(p => near(flat(p))) || /motorway|trunk|cycleway/.test(s.kind)) continue;
    const kind = /primary|secondary|tertiary/.test(s.kind) ? "main" : s.kind === "steps" ? "stairs" : /footway|path/.test(s.kind) ? "path" : "lane";
    const name = kind === "stairs" ? "Stairs" : kind === "path" ? "Footpath" : english(s.name);
    if (!roads.includes(name)) roads.push(name);
    const line = s.pts.map(flat);
    block++;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], l = dist(a, b), n = Math.max(1, Math.round(l / 10));
      if (i > 1 && used[s.nodes[i - 1]] > 1) block++;
      for (let k = 0; k < n; k++) {
        const p = t => [a[0] + (b[0] - a[0]) * t / n, a[1] + (b[1] - a[1]) * t / n];
        const from = p(k), to = p(k + 1), mid = p(k + 0.5), ux = (b[0] - a[0]) / l * 20, uy = (b[1] - a[1]) / l * 20;
        const u = node(k ? s.id + "/" + i + "/" + k : s.nodes[i - 1], from), v = node(k + 1 < n ? s.id + "/" + i + "/" + (k + 1) : s.nodes[i], to);
        const hot = kind === "lane" ? HEATED.findIndex(h => onWay(from, h.way) && onWay(mid, h.way) && onWay(to, h.way)) : -1;   // which stretch, if any
        pieces.push({ a: from, b: to, u, v, m: l / n, w: { main: 13, lane: 5.5, path: 2, stairs: 3 }[kind], kind, road: roads.indexOf(name), block, hot: hot + 1,
          slope: Math.abs(height(mid[0] + ux, mid[1] + uy) - height(mid[0] - ux, mid[1] - uy)) / 40 });
      }
    }
  }

  const stops = [...new Set(map.stops.map(s => {
    const p = flat(s.at);
    return nodes.reduce((m, n, i) => dist(n, p) < dist(nodes[m], p) ? i : m, 0);
  }))];
  const { search } = require("../model.js");
  const reach = search({ nodes, pieces, stops }, pieces.map(p => p.m)).best;

  const homes = [], others = [];
  for (const b of map.buildings) {
    const box = b.pts.map(flat);
    if (box.reduce((s, p, i) => { const q = box[(i + 1) % box.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) < 0) box.reverse();
    const at = [0, 1].map(k => box.reduce((s, p) => s + p[k], 0) / box.length);
    const w = Math.max(...box.map(p => p[0])) - Math.min(...box.map(p => p[0]));
    const home = /house|apartments|residential|terrace|dormitory/.test(b.kind) && inside(at);
    const e = { at, w, box, z: height(...at), h: b.levels ? Math.min(30, b.levels * 3) : b.kind === "apartments" ? 15 : 8 };
    if (home) {
      let best = null;
      pieces.forEach(p => { if (p.kind === "main" || p.kind === "stairs" || reach[p.u] === Infinity) return; const d = fromLine(at, p.a, p.b); if (!best || d < best.d) best = { d, p }; });
      e.node = dist(best.p.a, at) < dist(best.p.b, at) ? best.p.u : best.p.v;
    }
    (home ? homes : others).push(e);
  }
  const door = homes.reduce((m, h, i) => dist(h.at, [267, -140]) < dist(homes[m].at, [267, -140]) ? i : m, 0);
  return { nodes, pieces, roads, stops, homes, others, door, turn: 75, grid: { x0: g.x0, y0: g.y0, step: g.step, nx: 131, ny: 131, z: soft } };
}

module.exports = { sangdo, HEATED };

if (require.main === module) {
  const { closeGaps } = require("../model.js");
  const hill = sangdo(), today = new Set(hill.pieces.flatMap((p, i) => p.hot ? [i] : []));
  // the plan for every stop of the slider, so that the page does not have to wait for it
  const known = {};
  hill.plans = {};
  for (let m = 50; m <= 600; m += 50) hill.plans[m] = closeGaps(hill, today, m, { known }).steps;
  delete hill.links; delete hill.shortest;
  const text = JSON.stringify(hill, (k, v) => typeof v === "number" ? Math.round(v * 1000) / 1000 : v);
  fs.writeFileSync(path.join(__dirname, "../sangdo.js"), "const HILL = " + text + ";\n");
}
