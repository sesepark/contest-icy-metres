const $ = s => document.querySelector(s);
const BUS = '<svg viewBox="0 0 24 24"><path d="M4 6 2 7"/><path d="M10 6h4"/><path d="m22 7-2-1"/><rect width="16" height="16" x="4" y="3" rx="2"/><path d="M4 11h16"/><path d="M8 15h.01"/><path d="M16 15h.01"/><path d="M6 19v2"/><path d="M18 21v-2"/></svg>';
const HOUSE = '<svg viewBox="0 0 24 24"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
const RULES = { gaps: "Gaps first", busiest: "Busiest first", steepest: "Steepest first", own: "My own" };

const map = makeMap($("#map"), HILL);
const pieces = HILL.pieces;
const today = new Set(pieces.flatMap((p, i) => p.hot ? [i] : []));
const before = walk(HILL, today);
const whole = m => Math.round(m).toLocaleString("en");
const short = i => HILL.roads[pieces[i].road].replace("Yangnyeong-ro ", "");
const homesWord = n => n === 1 ? "1 home" : n + " homes";

let step = 1, door = HILL.door, gap = 0, rule = "gaps", budget = 300, own = new Set(), cable = null, timer;
const plans = {};

function plan(name, m) {
  if (name === "own") return finish({ heated: new Set([...today, ...own]), used: metres(HILL, [...own]), steps: [] });
  const key = name + m;
  return plans[key] = plans[key] || finish(name === "gaps" ? fromFile(m) : byBlock(HILL, today, m, name));
}
// tools/make-sangdo.js has worked out the gap plans, because they take a few seconds each
function fromFile(m) {
  const steps = HILL.plans[m] || [], gaps = steps.flatMap(s => s.gap);
  return { steps, heated: new Set([...today, ...gaps]), used: metres(HILL, gaps) };
}
function finish(p) {
  p.after = walk(HILL, p.heated);
  p.added = [...p.heated].filter(i => !today.has(i));
  p.opened = p.after.flatMap((w, i) => w.clear && !before[i].clear ? [i] : []);
  return p;
}
const firstGaps = plan("gaps", 300).steps.slice(0, 5);

function say(a, big, b) {
  $("#before").textContent = a;
  $("#big").textContent = big;
  $("#after").textContent = b;
}
function mark(cls, p, html, click) {
  const e = document.createElement(click ? "button" : "div");
  e.className = cls;
  e.style.left = p[0] + "px";
  e.style.top = p[1] + "px";
  e.innerHTML = html || "";
  if (click) e.onclick = click;
  $("#marks").append(e);
  return e;
}
function sign(p, icon) {
  mark("pole", p);
  mark("sign", p, icon);
}

// a list of pieces as street stretches with map positions, for the tables and files
const position = p => (37.497 + p[1] / 110990).toFixed(5) + "," + (126.943 + p[0] / 88340).toFixed(5);
function stretches(list) {
  return map.lines(list).map(l => ({ street: HILL.roads[pieces[l.i].road], from: position(l.pts[0]), to: position(l.pts[l.pts.length - 1]), m: l.m }));
}
const longest = list => short(map.lines(list).sort((a, b) => b.m - a.m)[0].i);

function doorStep() {
  const w = before[door], stairs = w.path.filter(i => byCrew(pieces[i]) && icy(pieces[i], today, i));
  const s = map.draw({ heated: today, faint: true, door, path: w.path, icy: i => icy(pieces[i], today, i) });
  sign(map.on(HILL.nodes[arrive(HILL, door, w.path)]), BUS);
  sign(map.roof(HILL.homes[door]), HOUSE);
  s.ice.filter(i => i.m >= 15).forEach(i => mark("tag ice" + (i.falls ? " over" : ""), i.at, whole(i.m) + " m of ice"));
  if (s.hot.length) mark("tag heat", s.hot[s.hot.length - 1], "<i></i>already heated");
  say("This door is", whole(w.ice) + " icy metres", "from the bus.");
  $("#story").textContent = stairs.length && !w.clear
    ? "Heating cannot clear this way: " + whole(metres(HILL, stairs)) + " metres of it are stairs or footpath. A crew has to clear them by hand."
    : w.clear ? "This home already has a clear way down, " + whole(w.len) + " metres long."
    : door === HILL.door ? "Soon-ja (a fictional resident) pulls a shopping cart to the bus. The city has heated " + whole(metres(HILL, w.path.filter(i => today.has(i)))) + " metres of her way. Ice is left before and after it."
    : "The way is " + whole(w.len) + " metres long. Any ice left on it can stop a cart.";
}

function gapStep() {
  const g = firstGaps[gap], behind = new Set(g.homes);
  map.draw({ heated: today, ice: pieces.flatMap((p, i) => icy(p, today, i) ? [i] : []), gaps: firstGaps.flatMap(f => f.gap),
    roof: i => behind.has(i) ? "stuck" : before[i].clear ? "clear" : "plain" });
  firstGaps.forEach((f, i) => mark("number" + (i === gap ? " now" : ""), map.middle(f.gap), i + 1, () => { gap = i; render(); }).setAttribute("aria-label", "Gap " + (i + 1)));
  say("Gap " + (gap + 1) + " is", whole(g.m) + " metres", "with " + homesWord(g.homes.length) + " behind it.");
  $("#gaps").innerHTML = "";
  firstGaps.forEach((f, i) => {
    const b = document.createElement("button");
    b.innerHTML = "<span>" + longest(f.gap) + "</span><span>" + whole(f.m) + " m</span><span>" + homesWord(f.homes.length) + "</span>";
    b.setAttribute("aria-pressed", i === gap);
    b.onclick = () => { gap = i; render(); };
    const li = document.createElement("li");
    li.append(b);
    $("#gaps").append(li);
  });
}

function spendStep(t = 1) {
  const p = plan(rule, budget), rank = {};
  p.opened.slice().sort((a, b) => p.after[a].len - p.after[b].len).forEach((h, k) => rank[h] = (k + 1) / p.opened.length);
  map.draw({ heated: today, ice: pieces.flatMap((q, i) => icy(q, p.heated, i) ? [i] : []), added: p.added, door,
    roof: i => rank[i] ? (rank[i] <= t ? "open" : "plain") : before[i].clear ? "clear" : "plain" });
  $("#marks").innerHTML = "";
  sign(map.roof(HILL.homes[door]), HOUSE);
  const spent = rule === "own" ? whole(p.used) : budget;
  say(spent + " metres gives", homesWord(Math.round(p.opened.length * t)), "a clear way to the bus.");
  $("#cost").textContent = "About " + whole(p.used * WON_PER_METRE / 1e6) + " million won. " + (door === HILL.door ? "Soon-ja's door" : "Your door")
    + " goes from " + whole(before[door].ice) + " icy metres to " + whole(p.after[door].ice) + ".";
  if (rule === "own" && !own.size) $("#cost").textContent = "Tap a pale blue street to heat it. Tap again to undo. Can you beat Gaps first?";
}
function rules() {
  const most = Math.max(1, ...Object.keys(RULES).map(r => plan(r, budget).opened.length));
  $("#rules").innerHTML = "";
  for (const r in RULES) {
    const n = plan(r, budget).opened.length, b = document.createElement("button");
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", r === rule);
    b.innerHTML = "<span>" + RULES[r] + "</span><i><u style='width:" + 100 * n / most + "%'></u></i><span>" + (r === "own" && !own.size ? "try it" : n) + "</span>";
    b.onclick = () => { rule = r; play(); };
    $("#rules").append(b);
  }
}

function cableStep() {
  const p = plan(rule, budget);
  // a cable is one stretch on the city's list, one new gap, or one block of the other rules
  const groups = {};
  p.heated.forEach(i => {
    const step = p.steps ? p.steps.findIndex(s => s.gap.includes(i)) : -1;
    const key = pieces[i].hot ? "list" + pieces[i].hot : step >= 0 ? "gap" + step : "block" + pieces[i].block;
    (groups[key] = groups[key] || []).push(i);
  });
  const cables = Object.values(groups);
  const without = list => new Set([...p.heated].filter(i => !list.includes(i)));
  const lose = list => walk(HILL, without(list)).flatMap((w, h) => p.after[h].clear && !w.clear ? [h] : []);
  const off = cables.find(c => c.includes(cable)) || cables.map(c => [c, lose(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const heated = without(off), now = walk(HILL, heated), lost = lose(off);
  const moved = now.filter((w, h) => w.clear && p.after[h].clear && w.path.join() !== p.after[h].path.join()).length;
  const crew = closeGaps(HILL, heated, 1e9, { byHand: true, only: lost }).steps, gone = new Set(lost);
  map.draw({ heated, ice: pieces.flatMap((q, i) => icy(q, heated, i) ? [i] : []), gaps: [...off, ...crew.flatMap(c => c.gap)],
    roof: i => gone.has(i) ? "stuck" : now[i].clear ? "clear" : "plain" });
  const at = map.middle(off);
  mark("tag off left", [at[0] - 26, at[1] - 14], "no power");
  crew.slice(0, 5).forEach((c, i) => mark("number now", map.middle(c.gap), i + 1));
  say("This cable fails.", homesWord(lost.length), lost.length === 1 ? "is cut off again." : "are cut off again.");
  $("#broken").textContent = longest(off) + ", " + whole(metres(HILL, off)) + " metres. "
    + (moved ? homesWord(moved) + (moved === 1 ? " still finds" : " still find") + " a clear way round. " : "")
    + (crew.length ? "Clear by hand first:" : "Nobody needs a crew.");
  $("#crew").innerHTML = crew.slice(0, 5).map(c => "<li><span>" + longest(c.gap) + "</span><span>" + whole(c.m) + " m</span><span>" + homesWord(c.homes.length) + "</span></li>").join("");
  $("#crewlist").onclick = () => save("crew-list.csv", ["order,street,from_lat,from_lon,to_lat,to_lon,metres,homes_reopened",
    ...crew.flatMap((c, i) => stretches(c.gap).map((s, k) => [i + 1, s.street, s.from, s.to, Math.round(s.m), k ? "" : c.homes.length].join()))]);
  $("#crewlist").hidden = !crew.length;
  $("#map").onclick = e => tapStreet(e, i => { if (p.heated.has(i)) { cable = i; render(); } });
}

function workRows() {
  const p = plan(rule, budget);
  if (rule === "gaps") return p.steps.flatMap((s, i) => stretches(s.gap).map((x, k) => [k ? "" : i + 1, x, k ? "" : s.homes.length]));
  return stretches(p.added).map((x, i) => [i + 1, x, ""]);
}
function workTable() {
  const p = plan(rule, budget), total = whole(p.used * WON_PER_METRE / 1e6);
  $("#workhead").textContent = "The work list: " + whole(p.used) + " metres, " + homesWord(p.opened.length) + ", about " + total + " million won";
  $("#worktable").innerHTML = "<thead><tr><th>Order</th><th>Street</th><th>Starts at</th><th>Metres</th><th>Million won</th><th>Homes opened</th></tr></thead><tbody>"
    + workRows().map(([n, x, h]) => "<tr><td>" + n + "</td><td>" + x.street + "</td><td><a href='https://www.openstreetmap.org/?mlat=" + x.from.replace(",", "&mlon=") + "#map=19/" + x.from.replace(",", "/") + "'>" + x.from.replace(",", ", ") + "</a></td><td>" + whole(x.m) + "</td><td>"
      + whole(x.m * WON_PER_METRE / 1e6) + "</td><td>" + h + "</td></tr>").join("") + "</tbody>";
}
function save(name, rows) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([rows.join("\n") + "\n"], { type: "text/csv" }));
  a.download = name;
  a.click();
}

function tapStreet(e, act) {
  const box = $("#map").getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
  let best = 24, hit = -1;
  pieces.forEach((p, i) => {
    const a = map.on(p.a), b = map.on(p.b), d = Math.hypot((a[0] + b[0]) / 2 - x, (a[1] + b[1]) / 2 - y);
    if (d < best) { best = d; hit = i; }
  });
  if (hit >= 0) act(hit);
}
function tapHome(e) {
  const box = $("#map").getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
  let best = 26;
  HILL.homes.forEach((h, i) => {
    const p = map.roof(h), d = Math.hypot(p[0] - x, p[1] - y);
    if (d < best) { best = d; door = i; }
  });
  render();
}
function tapOwn(i) {
  if (rule !== "own" || pieces[i].kind !== "lane" || pieces[i].hot || pieces[i].slope < STEEP) return;
  const block = pieces.flatMap((p, k) => p.block === pieces[i].block && !p.hot && p.slope >= STEEP ? [k] : []);
  if (own.has(i)) block.forEach(k => own.delete(k));
  else if (metres(HILL, [...own, ...block]) <= 600) block.forEach(k => own.add(k));
  play();
}

// step 1 looks at one way to the bus, the others at the whole neighbourhood
function frame() {
  const hero = $("#hero"), w = hero.clientWidth, phone = w < 760, h = phone ? Math.round(w * 0.95) : hero.clientHeight;
  const way = before[door].path.flatMap(i => [pieces[i].a, pieces[i].b]);
  const v = step === 1 ? map.fit([HILL.homes[door].at, ...way], phone ? [50, 90, w - 50, h - 30] : [w * 0.47, 150, w - 110, h - 70], phone ? 1.4 : 2.6)
    : map.fit(HILL.homes.map(a => a.at), phone ? [14, 20, w - 14, h - 14] : [w * 0.32, 50, w - 40, h - 30], 3);
  map.look({ w, h, ...v, night: step === 4, text: phone ? 0 : 480, line: phone ? (step === 1 ? 9 : 5) : (step === 1 ? 16 : 12) * Math.min(w / 1440, h / 784) });
}
function render() {
  document.body.className = step === 4 ? "night" : "";
  frame();
  $("#marks").innerHTML = "";
  $("#map").onclick = step === 1 ? tapHome : step === 3 ? e => tapStreet(e, tapOwn) : null;
  document.querySelectorAll("[data-for]").forEach(e => e.hidden = e.dataset.for != step);
  document.querySelectorAll("nav button").forEach(b => b.dataset.step == step ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current"));
  $("#roofs").innerHTML = step === 1 ? "" : "<span class='key'><i class='roof clear'></i>clear way</span><span class='key'><i class='roof'></i>no clear way</span>"
    + (step === 3 ? "<span class='key'><i class='roof open'></i>newly opened</span><span class='key'><i class='new'></i>new heating</span>" : "<span class='key'><i class='roof stuck'></i>" + (step === 2 ? "home behind this gap" : "home cut off") + "</span>");
  if (step === 3) rules();
  [doorStep, gapStep, spendStep, cableStep][step - 1]();
  workTable();
}
// the one moving moment: homes light up when their way opens
function play() {
  cancelAnimationFrame(timer);
  render();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const start = performance.now();
  const tick = now => {
    const t = Math.min(1, Math.max(0, (now - start) / 800));
    spendStep(t);
    if (t < 1) timer = requestAnimationFrame(tick);
  };
  timer = requestAnimationFrame(tick);
}
function go(n) {
  cancelAnimationFrame(timer);
  step = Number(n);
  step === 3 ? play() : render();
}

document.querySelectorAll("[data-step]").forEach(b => b.onclick = () => { go(b.dataset.step); scrollTo({ top: 0 }); });
$("#another").onclick = () => {
  const stuck = before.flatMap((w, i) => w.clear ? [] : [i]);
  door = stuck[(stuck.findIndex(i => i > door) + 37) % stuck.length];
  render();
};
$("#metres").oninput = e => { budget = Number(e.target.value); if (rule === "own") rule = "gaps"; cancelAnimationFrame(timer); render(); };
$("#worklist").onclick = () => save("work-list.csv", ["order,street,from_lat,from_lon,to_lat,to_lon,metres,million_won,homes_opened",
  ...workRows().map(([n, x, h]) => [n, x.street, x.from, x.to, Math.round(x.m), Math.round(x.m * WON_PER_METRE / 1e6), h].join())]);
addEventListener("resize", render);

$("#bars").innerHTML = SEOUL.bins.map((n, i) => "<div class='" + (i < 2 ? "short" : "") + "'><b>" + n + "</b><i style='height:" + 200 * n / Math.max(...SEOUL.bins) + "px'></i><span>"
  + (i === 10 ? "500+" : (i + 1) * 50) + "</span></div>").join("") + "<p>Length of the stretch, up to … metres</p>";
$("#here").innerHTML = "<th>300 metres more, from today</th><td></td>" + ["gaps", "busiest", "steepest"].map(r => "<td>" + plan(r, 300).opened.length + "</td>").join("");

document.fonts.ready.then(() => go(location.hash.slice(1) || 1));
