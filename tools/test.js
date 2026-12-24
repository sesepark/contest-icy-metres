const assert = require("assert");
const { walk, closeGaps, byBlock, clearHomes, metres } = require("../model.js");
const { randomHill } = require("./make-hill.js");

// a tiny street plan, small enough to solve on paper. street: [from, to, metres, slope, kind, heated]
function town(stop, streets, homes) {
  const count = 1 + Math.max(...streets.map(s => Math.max(s[0], s[1])));
  return { stops: [stop], nodes: Array(count).fill([0, 0]), homes: homes.map(node => ({ node })),
    pieces: streets.map(([u, v, m, slope, kind, hot], i) => ({ u, v, m, slope, kind: kind || "lane", hot: !!hot, block: i })) };
}
const hot = hill => new Set(hill.pieces.flatMap((p, i) => p.hot ? [i] : []));
let done = 0;
function test(name, check) { check(); done++; console.log("ok  " + name); }

test("a steep unheated lane is ice, a heated or flat one is not", () => {
  const t = town(0, [[0, 1, 40, 0.15], [1, 2, 50, 0.15, "lane", true], [2, 3, 60, 0.02]], [3]);
  assert.equal(walk(t, hot(t))[0].ice, 40);
});
test("each home goes to the bus stop that leaves it least ice", () => {
  const t = town(0, [[0, 1, 40, 0.15], [1, 2, 55, 0]], [1]);
  t.stops = [0, 2];
  assert.deepEqual([walk(t, new Set())[0].ice, walk(t, new Set())[0].len], [0, 55]);
});
test("a steep footpath is ice, and only a crew can clear it", () => {
  const t = town(0, [[0, 1, 30, 0.2, "path"]], [1]);
  assert.equal(walk(t, new Set())[0].ice, 30);
  assert.equal(closeGaps(t, new Set(), 100).steps.length, 0);
});
test("the main road is never ice, stairs always are", () => {
  const t = town(0, [[0, 1, 40, 0.15, "main"], [1, 2, 25, 0.01, "stairs"]], [2]);
  assert.equal(walk(t, hot(t))[0].ice, 25);
});
test("a longer dry way wins, up to 1.5 times the shortest", () => {
  const near = town(0, [[0, 1, 100, 0.15], [0, 2, 70, 0], [2, 1, 70, 0]], [1]);
  assert.deepEqual([walk(near, new Set())[0].ice, walk(near, new Set())[0].len], [0, 140]);
  const far = town(0, [[0, 1, 100, 0.15], [0, 2, 80, 0], [2, 1, 80, 0]], [1]);
  assert.deepEqual([walk(far, new Set())[0].ice, walk(far, new Set())[0].len], [100, 100]);
});
test("up to 10 icy metres counts as clear, 11 does not", () => {
  const t = town(0, [[0, 1, 10, 0.15], [0, 2, 11, 0.15]], [1, 2]);
  assert.deepEqual(walk(t, new Set()).map(w => w.clear), [true, false]);
});
test("the gap with the most homes per metre comes first", () => {
  // 3 homes behind 60 m (0.05 a metre), 2 homes behind 20 m (0.1 a metre)
  const t = town(0, [[0, 1, 60, 0.12], [0, 2, 20, 0.1]], [1, 1, 1, 2, 2]);
  assert.deepEqual(closeGaps(t, new Set(), 80).steps.map(s => [s.m, s.homes.length]), [[20, 2], [60, 3]]);
});
test("steepest first and busiest first pick what their names say", () => {
  const t = town(0, [[0, 1, 30, 0.1], [0, 2, 30, 0.2]], [1, 1, 1, 2]);
  assert.deepEqual([...byBlock(t, new Set(), 30, "steepest").heated], [1]);
  assert.deepEqual([...byBlock(t, new Set(), 30, "busiest").heated], [0]);
});
test("no plan spends more than its budget", () => {
  const h = randomHill(1);
  for (const budget of [0, 50, 137, 300, 600]) for (const plan of [closeGaps(h, hot(h), budget), byBlock(h, hot(h), budget, "busiest"), byBlock(h, hot(h), budget, "steepest")]) {
    const added = [...plan.heated].filter(i => !h.pieces[i].hot);
    assert.ok(metres(h, added) <= budget + 1e-6);
    assert.ok(Math.abs(metres(h, added) - plan.used) < 1e-6);
  }
});
test("heating never plans stairs, the hand crew does", () => {
  const t = town(0, [[0, 1, 25, 0.3, "stairs"]], [1]);
  assert.equal(closeGaps(t, new Set(), 100).steps.length, 0);
  assert.equal(closeGaps(t, new Set(), 100, { byHand: true }).steps[0].m, 25);
});
test("breaking a cable closes the way again and the hand list reopens it", () => {
  const t = town(0, [[0, 1, 50, 0.15, "lane", true], [1, 2, 30, 0]], [2, 2]);
  assert.equal(clearHomes(walk(t, hot(t))), 2);
  assert.equal(clearHomes(walk(t, new Set())), 0);
  assert.deepEqual(closeGaps(t, new Set(), 1000, { byHand: true, only: [0, 1] }).steps.map(s => [s.m, s.homes.length]), [[50, 2]]);
});
test("one gap at a time is not always the best plan", () => {
  // 3 homes behind 11 m go first, and what is left no longer reaches the 9 homes behind 50 m
  const t = town(0, [[0, 1, 11, 0.1], [0, 2, 50, 0.1]], [1, 1, 1, ...Array(9).fill(2)]);
  assert.deepEqual(closeGaps(t, new Set(), 50).steps.map(s => s.homes.length), [3]);
});
console.log(done + " checks passed");
