// The same metres under different rules: in Sangdo 4-dong and on 200 made-up hills
const { Worker, isMainThread, parentPort, workerData } = require("worker_threads");
const { STEEP, walk, metres, closeGaps, byBlock, clearHomes } = require("../model.js");
const { randomHill } = require("./make-hill.js");
const { sangdo } = require("./make-sangdo.js");
const HILLS = 200, WORKERS = 8;

const heatedNow = hill => new Set(hill.pieces.flatMap((p, i) => p.hot ? [i] : []));
function opened(hill, now, budget, steep) {
  const before = clearHomes(walk(hill, now, steep));
  const after = set => clearHomes(walk(hill, set, steep)) - before;
  return [after(closeGaps(hill, now, budget, { steep }).heated), after(byBlock(hill, now, budget, "busiest", steep).heated),
    after(byBlock(hill, now, budget, "steepest", steep).heated)];
}
const middle = list => list.slice().sort((a, b) => a - b)[Math.floor(list.length / 2)];
const share = list => Math.round(100 * list.filter(p => p.slope >= STEEP).reduce((s, p) => s + p.m, 0) / list.reduce((s, p) => s + p.m, 0)) + "%";

if (isMainThread) {
  const hill = sangdo(), today = heatedNow(hill), none = new Set(), used = metres(hill, [...today]);
  const clear = clearHomes(walk(hill, today)), without = clearHomes(walk(hill, none));
  console.log("Sangdo 4-dong:", hill.homes.length, "homes,", clear, "clear today,", without, "clear if nothing were heated");
  console.log("street metres at 1:12 or steeper:", share(hill.pieces.filter(p => p.kind === "lane")), "of all,", share(hill.pieces.filter(p => p.hot)), "of the heated ones");
  console.log("\nhomes opened: gaps first / busiest first / steepest first");
  console.log("  the " + Math.round(used) + " m already heated, placed again from nothing:", opened(hill, none, used).join(" / "), "| as built:", clear - without);
  for (const budget of [100, 300, 600]) console.log("  " + budget + " m more:", opened(hill, today, budget).join(" / "));
  for (const steep of [0.06, 0.1]) {
    const ways = walk(hill, today, steep);
    console.log("  ice from a slope of " + steep * 100 + "%: first door", Math.round(ways[hill.door].ice), "icy metres,", clearHomes(ways), "homes clear today");
    const first = closeGaps(hill, today, 300, { steep }).steps[0];
    console.log("  300 m more, ice from a slope of " + steep * 100 + "%:", opened(hill, today, 300, steep).join(" / "),
      "| first gap: " + hill.roads[hill.pieces[first.gap[0]].road] + ", " + Math.round(first.m) + " m");
  }
  const runs = [];
  let left = WORKERS;
  for (let k = 1; k <= WORKERS; k++) {
    const worker = new Worker(__filename, { workerData: k });
    worker.on("message", r => runs.push(r));
    worker.on("exit", () => {
      if (--left) return;
      const count = test => runs.filter(test).length;
      console.log("\n" + HILLS + " made-up hills, 300 m, middle value:", [0, 1, 2].map(n => middle(runs.map(r => r[n]))).join(" / "));
      console.log("  gaps first against busiest first: more on " + count(r => r[0] > r[1]) + ", same on " + count(r => r[0] === r[1]) + ", fewer on " + count(r => r[0] < r[1]));
    });
  }
} else {
  for (let seed = workerData; seed <= HILLS; seed += WORKERS) {
    const hill = randomHill(seed);
    parentPort.postMessage(opened(hill, heatedNow(hill), 300));
  }
}
