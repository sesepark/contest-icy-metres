const INK = { navy: "#0C245E", ice: "#2855F3", heat: "#F2910A", line: "#AEBBD2" };
const FLAT = 0.74, LIFT = 0.67;
const ROOF = {
  plain: ["#FFFFFF", "#C9D2E5", "#D3DAEA", "#E3E8F3"],
  clear: ["#FADDA9", "#DDBF88", "#D9C39A", "#EAD6B0"],
  open: ["#F2910A", "#B96C00", "#B96C00", "#D67F06"],
  stuck: ["#8FA8FA", "#5F7DE8", "#5F7DE8", "#7791F0"],
  other: ["#F3F6FB", "#DCE3EF", "#E0E6F1", "#EAEEF6"],
  door: ["#2F4B90", "#0C245E", "#0C245E", "#1B3678"],
};
// step 4 is at night
const NIGHT = { "#E4EAF5": "#0A1A46", "#EDF1F9": "#0D2052", "#F6F8FC": "#11275F", "#AEBBD2": "#2B4482", "road": "#2C4687", "#FFFFFF": "#07133A", "#A9BDFB": "#4A68C8", "#8A9BC0": "#4F68A8", "#0C245E": "#FFFFFF", "#2855F3": "#E3EBFF", "#D5DFFD": "#2855F3",
  plain: ["#24407F", "#365599", "#152A60", "#1B346F"],
  clear: ["#F3D08C", "#B98F4A", "#8A6A38", "#B28A4C"],
  open: ["#F2910A", "#B96C00", "#9A5A00", "#C67405"],
  stuck: ["#6E92FF", "#3F61D0", "#2F4FB8", "#4668D8"],
  other: ["#182F69", "#24407F", "#0F2150", "#13285C"],
  door: ["#FFFFFF", "#FFFFFF", "#AEBBD2", "#D5DFFD"],
};

function makeMap(canvas, hill) {
  const ctx = canvas.getContext("2d"), g = hill.grid, ground = document.createElement("canvas");
  const TURN = hill.turn * Math.PI / 180, houses = [...hill.homes, ...hill.others];
  const levels = hill.pieces.map(p => height(...p.a)), low = Math.floor(Math.min(...levels) / 3) * 3, top = Math.max(...levels) + 3;
  const depth = p => p[0] * Math.sin(TURN) + p[1] * Math.cos(TURN);
  const order = houses.map((h, i) => i).sort((a, b) => depth(houses[b].at) - depth(houses[a].at));
  let view, ratio;
  const C = c => view.night ? NIGHT[c] || c : c === "road" ? "#FFFFFF" : c;

  function height(x, y) {
    const u = Math.max(0, Math.min(g.nx - 1.001, (x - g.x0) / g.step));
    const v = Math.max(0, Math.min(g.ny - 1.001, (y - g.y0) / g.step));
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, z = g.z;
    return (z[j][i] * (1 - a) + z[j][i + 1] * a) * (1 - b) + (z[j + 1][i] * (1 - a) + z[j + 1][i + 1] * a) * b;
  }
  function at(x, y, z) {
    return [view.x + (x * Math.cos(TURN) - y * Math.sin(TURN)) * view.k,
      view.y - (x * Math.sin(TURN) + y * Math.cos(TURN)) * FLAT * view.k - z * LIFT * view.k];
  }
  const on = p => at(p[0], p[1], height(p[0], p[1]) + 0.6);
  function shape(c, points) {
    points.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]));
  }

  // the hill as sheets of card, 3 m each
  function drawGround() {
    const c = ground.getContext("2d");
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.fillStyle = C("#E4EAF5");
    c.fillRect(0, 0, view.w, view.h);
    function sheet(level, drop) {
      c.beginPath();
      const flat = (u, v) => at(g.x0 + u * g.step, g.y0 + v * g.step, level + 1.5 - drop);
      for (let j = 0; j < g.ny - 1; j++) {
        let from = -1;     // cells fully above the level are drawn as one strip
        for (let i = 0; i < g.nx; i++) {
          const cell = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
          const above = i < g.nx - 1 ? cell.filter(a => g.z[a[1]][a[0]] >= level).length : 0;
          if (above === 4) { if (from < 0) from = i; continue; }
          if (from >= 0) { shape(c, [flat(from, j), flat(i, j), flat(i, j + 1), flat(from, j + 1)]); c.closePath(); from = -1; }
          if (!above) continue;
          const cut = [];
          cell.forEach((a, n) => {
            const b = cell[(n + 1) % 4], za = g.z[a[1]][a[0]], zb = g.z[b[1]][b[0]];
            if (za >= level) cut.push(a);
            if ((za >= level) !== (zb >= level)) {
              const t = (level - za) / (zb - za);
              cut.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
            }
          });
          shape(c, cut.map(q => flat(q[0], q[1])));
          c.closePath();
        }
      }
      c.fill();
      c.lineWidth = 0.6; c.strokeStyle = c.fillStyle; c.stroke();
    }
    for (let level = low; level < top; level += 3) {
      c.fillStyle = C(INK.line); sheet(level, 2);
      c.fillStyle = C(level < low + 18 ? "#E4EAF5" : level < low + 36 ? "#EDF1F9" : "#F6F8FC"); sheet(level, 0);
    }
  }

  // the view that puts these ground points inside a box on the screen
  function fit(points, [left, up, right, down], most) {
    view = { x: 0, y: 0, k: 1 };
    const p = points.map(on), x = p.map(q => q[0]), y = p.map(q => q[1]);
    const x0 = Math.min(...x), x1 = Math.max(...x), y0 = Math.min(...y), y1 = Math.max(...y);
    const k = Math.min(most, (right - left) / (x1 - x0), (down - up) / (y1 - y0));
    return { k, x: (left + right - k * (x0 + x1)) / 2, y: (up + down - k * (y0 + y1)) / 2 };
  }
  function look(v) {
    view = v;
    ratio = window.devicePixelRatio || 1;
    for (const c of [canvas, ground]) { c.width = Math.round(v.w * ratio); c.height = Math.round(v.h * ratio); }
    canvas.style.width = v.w + "px";
    canvas.style.height = v.h + "px";
    drawGround();
  }

  function band(p, w, color) {
    const dx = (p.b[0] - p.a[0]) / p.m * w / 2, dy = (p.b[1] - p.a[1]) / p.m * w / 2, r = w / 2 * view.k;
    ctx.fillStyle = ctx.strokeStyle = C(color);
    ctx.lineWidth = 1;
    ctx.beginPath();
    shape(ctx, [[p.a[0] - dy, p.a[1] + dx], [p.b[0] - dy, p.b[1] + dx], [p.b[0] + dy, p.b[1] - dx], [p.a[0] + dy, p.a[1] - dx]].map(on));
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    for (const q of [on(p.a), on(p.b)]) ctx.ellipse(q[0], q[1], r, r * FLAT, 0, 0, 7);
    ctx.fill();
  }
  function stroke(points, width, color, dash) {
    ctx.lineWidth = width; ctx.strokeStyle = C(color); ctx.setLineDash(dash || []);
    ctx.beginPath(); shape(ctx, points); ctx.stroke(); ctx.setLineDash([]);
  }
  const iceLine = (pts, W) => { stroke(pts, W + 5, "#FFFFFF"); stroke(pts, W, "#D5DFFD"); stroke(pts, W, INK.ice, [W * 0.95, W * 0.32]); };
  const heatLine = (pts, W) => { stroke(pts, W + 9, INK.navy); stroke(pts, W, INK.heat); };

  // neighbouring pieces joined into lines
  function lines(list) {
    const out = [];
    [...list].sort((a, b) => a - b).forEach(i => {
      const p = hill.pieces[i], last = out[out.length - 1];
      if (last && last.i === i - 1 && last.v === p.u) { last.pts.push(p.b); last.i = i; last.v = p.v; last.m += p.m; }
      else out.push({ pts: [p.a, p.b], i, v: p.v, m: p.m });
    });
    return out;
  }

  /* s.heated  pieces drawn as heated       s.faint  draw them pale
     s.ice     other icy pieces, thin       s.gaps   icy pieces drawn thick
     s.added   newly heated, edged          s.roof   home number -> key of ROOF
     s.path    route from the door, s.icy(i) */
  function draw(s) {
    const W = view.line;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(ground, 0, 0);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineCap = "butt"; ctx.lineJoin = "round";
    hill.pieces.forEach(p => band(p, p.w + 1.6, INK.line));
    hill.pieces.forEach(p => band(p, p.w, "road"));
    const steps = hill.pieces.filter(p => p.kind === "stairs");
    lines(steps.map(p => hill.pieces.indexOf(p))).forEach(l => stroke(l.pts.map(on), 3 * view.k, "#8A9BC0", [1.5 * view.k, 1.5 * view.k]));
    const route = new Set(s.path || []);
    for (const i of s.ice || []) if (hill.pieces[i].kind !== "stairs") band(hill.pieces[i], hill.pieces[i].w * 0.5, "#A9BDFB");
    for (const i of s.heated) if (!route.has(i)) band(hill.pieces[i], hill.pieces[i].w * (s.faint ? 0.45 : 0.75), s.faint ? "#F8D7A8" : INK.heat);

    const seen = new Set([...route, ...(s.gaps || []), ...(s.added || []), ...(s.faint ? [] : s.heated)]);
    const way = [...seen].map(i => ({ p: on(hill.pieces[i].a), d: depth(hill.pieces[i].a) }));
    const hides = (h, tall) => {
      const c = at(h.at[0], h.at[1], h.z + tall), d = depth(h.at);
      return way.some(q => d < q.d && Math.abs(q.p[0] - c[0]) < (h.w / 2 + 4) * view.k && c[1] - q.p[1] < 7 * view.k && q.p[1] - c[1] < (tall * LIFT + 3) * view.k);
    };
    order.forEach(n => {
      const h = houses[n], isDoor = n === s.door;
      const name = isDoor ? "door" : n >= hill.homes.length ? "other" : s.roof ? s.roof(n) : "plain", paint = (view.night ? NIGHT : ROOF)[name];
      const tall = isDoor ? 11 : hides(h, h.h) ? 2 : h.h;
      const low = h.box.map(p => at(p[0], p[1], height(p[0], p[1]) - 0.5));
      const up = h.box.map(p => at(p[0], p[1], h.z + tall));
      ctx.lineWidth = 1;
      up.forEach((a, i) => {
        const j = (i + 1) % up.length, b = up[j];
        if (b[0] <= a[0]) return;
        ctx.fillStyle = b[1] < a[1] ? paint[2] : paint[3];
        ctx.beginPath(); shape(ctx, [a, b, low[j], low[i]]); ctx.closePath(); ctx.fill();
      });
      ctx.fillStyle = paint[0]; ctx.strokeStyle = paint[1];
      ctx.beginPath(); shape(ctx, up); ctx.closePath(); ctx.fill(); ctx.stroke();
    });

    for (const n of hill.stops) {
      const p = on(hill.nodes[n]);
      if (p[0] < view.text) continue;
      ctx.beginPath(); ctx.ellipse(p[0], p[1], W * 0.55, W * 0.55, 0, 0, 7);
      ctx.fillStyle = C(INK.navy); ctx.strokeStyle = C("#FFFFFF"); ctx.lineWidth = W * 0.3;
      ctx.stroke(); ctx.fill();
    }
    lines(s.gaps || []).forEach(l => iceLine(l.pts.map(on), W * 0.8));
    lines(s.added || []).forEach(l => heatLine(l.pts.map(on), W * 0.8));
    return s.path ? drawRoute(s, W) : {};
  }

  function drawRoute(s, W) {
    const runs = [];
    let node = hill.homes[s.door].node;
    s.path.forEach(i => {
      const p = hill.pieces[i], ahead = p.u === node, last = runs[runs.length - 1];
      const kind = s.icy(i) ? "ice" : s.heated.has(i) ? "hot" : "flat";
      const b = ahead ? p.b : p.a;
      if (last && last.kind === kind) { last.pts.push(b); last.m += p.m; }
      else runs.push({ kind, pts: [ahead ? p.a : p.b, b], m: p.m });
      node = ahead ? p.v : p.u;
    });
    const line = r => r.pts.map(on);
    stroke(runs.flatMap(line), W + 5, "#FFFFFF");
    runs.forEach(r => {
      const pts = line(r);
      if (r.kind === "hot") stroke(pts, W, INK.heat);
      if (r.kind === "flat") stroke(pts, W * 0.3, INK.navy);
      if (r.kind === "ice") { stroke(pts, W, "#D5DFFD"); stroke(pts, W, INK.ice, [W * 0.95, W * 0.32]); }
    });
    // does the run go down to the right on the screen? then its label sits above it, otherwise beside it
    const falls = r => { const a = on(r.pts[0]), b = on(r.pts[r.pts.length - 1]); return (b[0] - a[0]) * (b[1] - a[1]) > 0; };
    const mid = r => on(r.pts[Math.floor(r.pts.length / 2)]);
    return { ice: runs.filter(r => r.kind === "ice").map(r => ({ m: r.m, at: mid(r), falls: falls(r) })), hot: runs.filter(r => r.kind === "hot").map(mid) };
  }

  return { look, fit, draw, on, lines, roof: h => at(h.at[0], h.at[1], h.z + 11), middle: list => {
    const l = lines(list).sort((a, b) => b.m - a.m)[0];
    return on(l.pts[Math.floor(l.pts.length / 2)]);
  } };
}
