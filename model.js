const STEEP = 1 / 12;      // 1:12, the ramp limit
const DETOUR = 1.5;        // nobody walks more than 1.5 times the shortest way
const CLEAR = 10;          // up to 10 icy metres still counts as a clear way
const WON_PER_METRE = 882000000 / 825;

function icy(p, heated, i, steep = STEEP) {
  if (p.kind === "stairs") return true;
  return p.kind !== "main" && p.slope >= steep && !heated.has(i);
}
const byCrew = p => p.kind === "stairs" || p.kind === "path";   // nobody heats these

// Dijkstra from every bus stop at once
function search(hill, cost) {
  if (!hill.links) {
    hill.links = hill.nodes.map(() => []);
    hill.pieces.forEach((p, i) => { hill.links[p.u].push([p.v, i]); hill.links[p.v].push([p.u, i]); });
  }
  const best = hill.nodes.map(() => Infinity), back = [], order = [], heap = [];
  function push(item) {
    let k = heap.length;
    while (k) {
      const up = (k - 1) >> 1;
      if (heap[up][0] <= item[0]) break;
      heap[k] = heap[up];
      k = up;
    }
    heap[k] = item;
  }
  function pop() {
    const top = heap[0], item = heap.pop();
    let k = 0;
    while (heap.length) {
      let c = 2 * k + 1;
      if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
      if (c >= heap.length || heap[c][0] >= item[0]) { heap[k] = item; break; }
      heap[k] = heap[c];
      k = c;
    }
    return top;
  }
  hill.stops.forEach(n => { best[n] = 0; push([0, n]); });
  while (heap.length) {
    const [d, n] = pop();
    if (d > best[n]) continue;
    order.push(n);
    for (const [to, i] of hill.links[n]) {
      if (d + cost[i] >= best[to]) continue;
      best[to] = d + cost[i];
      back[to] = [n, i];
      push([best[to], to]);
    }
  }
  return { best, back, order };
}

function follow(hill, back, node) {
  const path = [];
  while (back[node]) {
    const [next, i] = back[node];
    path.push(i);
    node = next;
  }
  return path;
}

// the bus stop at the end of a way
function arrive(hill, home, path) {
  let node = hill.homes[home].node;
  path.forEach(i => node = hill.pieces[i].u === node ? hill.pieces[i].v : hill.pieces[i].u);
  return node;
}

const metres = (hill, list) => list.reduce((s, i) => s + hill.pieces[i].m, 0);

// For every home: the way to the stop with the fewest icy metres, if it is not too long
function walk(hill, heated, steep = STEEP, onlyClear = false) {
  if (!hill.shortest) hill.shortest = search(hill, hill.pieces.map(p => p.m));
  const ice = hill.pieces.map((p, i) => icy(p, heated, i, steep) ? p.m : 0);
  const tries = [], found = {};
  function attempt(weight) {
    const t = search(hill, hill.pieces.map((p, i) => ice[i] + weight * p.m));
    t.len = []; t.ice = [];
    for (const n of t.order) {
      const [next, i] = t.back[n] || [];
      t.len[n] = next === undefined ? 0 : t.len[next] + hill.pieces[i].m;
      t.ice[n] = next === undefined ? 0 : t.ice[next] + ice[i];
    }
    return t;
  }
  return hill.homes.map(({ node }) => {
    if (found[node]) return found[node];
    const limit = DETOUR * hill.shortest.best[node] + 0.01;
    for (const [k, weight] of [0.001, 0.1, 0.5, 2, 1e6].entries()) {
      const t = tries[k] = tries[k] || attempt(weight);
      if (t.len[node] > limit) continue;
      const clear = t.ice[node] <= CLEAR;
      return found[node] = onlyClear ? { clear } : { path: follow(hill, t.back, node), len: t.len[node], ice: t.ice[node], clear };
    }
  });
}

// Close the gap that opens the most homes per metre, then look again
function closeGaps(hill, start, budget, opt = {}) {
  const heated = new Set(start), steps = [], known = opt.known || {};
  let left = budget, now = walk(hill, heated, opt.steep);
  while (true) {
    const seen = new Set();
    let pick = null;
    now.forEach((w, h) => {
      if (w.clear || (opt.only && !opt.only.includes(h))) return;
      const gap = w.path.filter(i => icy(hill.pieces[i], heated, i, opt.steep));
      if (!opt.byHand && gap.some(i => byCrew(hill.pieces[i]))) return;
      const m = metres(hill, gap), key = gap.slice().sort().join();
      if (m > left || seen.has(key)) return;
      seen.add(key);
      const id = [...heated].join() + "/" + key;
      if (!known[id]) {
        const then = walk(hill, new Set([...heated, ...gap]), opt.steep, true);
        known[id] = now.flatMap((a, k) => !a.clear && (then[k].clear || k === h) ? [k] : []);
      }
      const homes = known[id];
      if (!pick || homes.length / m > pick.homes.length / pick.m) pick = { gap, m, homes };
    });
    if (!pick) return { heated, steps, used: budget - left };
    pick.gap.forEach(i => heated.add(i));
    left -= pick.m;
    steps.push(pick);
    now = walk(hill, heated, opt.steep);
    if (opt.byHand) pick.homes.forEach(k => now[k] = { ...now[k], clear: true });
  }
}

// Two simpler rules to compare with. Both take whole blocks, the top of the list first
// steepest: by slope. busiest: by how many homes have to cross the block today
function byBlock(hill, start, budget, rule, steep = STEEP) {
  const heated = new Set(start), blocks = {}, users = hill.pieces.map(() => 0);
  walk(hill, heated, steep).forEach(w => w.path.forEach(i => users[i]++));
  hill.pieces.forEach((p, i) => {
    if (p.kind === "lane" && icy(p, heated, i, steep)) (blocks[p.block] = blocks[p.block] || []).push(i);
  });
  const score = list => list.reduce((s, i) => s + (rule === "busiest" ? users[i] : hill.pieces[i].slope) * hill.pieces[i].m, 0) / metres(hill, list);
  let left = budget;
  Object.values(blocks).sort((a, b) => score(b) - score(a)).forEach(list => list.forEach(i => {
    if (hill.pieces[i].m > left) return;
    heated.add(i);
    left -= hill.pieces[i].m;
  }));
  return { heated, used: budget - left };
}

const clearHomes = list => list.filter(w => w.clear).length;

if (typeof module !== "undefined")
  module.exports = { STEEP, CLEAR, icy, walk, metres, closeGaps, byBlock, clearHomes, search, follow };
