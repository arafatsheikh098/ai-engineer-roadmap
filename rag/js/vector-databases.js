/* Lesson 4 · Vector databases. 400 points in 2D stand in for chunk vectors. Three real search
 * methods run on them: brute force (compare with everything), IVF (k-means cells, probe the
 * nearest few) and an HNSW-style graph (a sparse top layer + a neighbour graph, greedy/beam walk).
 * Viz 1 shows one search; viz 2 sweeps the knob over 60 random queries to plot recall vs work. */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L) return;

  /* ---------- data: clustered points, ~25% tagged Bangla ---------- */
  const N = 400, rand = L.rng(11);
  const centres = Array.from({ length: 9 }, () => [0.1 + 0.8 * rand(), 0.1 + 0.8 * rand()]);
  const P = [];
  for (let i = 0; i < N; i++) {
    let x, y;
    if (rand() < 0.8) { const c = centres[Math.floor(rand() * centres.length)]; x = c[0] + rand.normal() * 0.06; y = c[1] + rand.normal() * 0.06; }
    else { x = rand(); y = rand(); }
    P.push({ x: L.clamp(x, 0.01, 0.99), y: L.clamp(y, 0.01, 0.99), bn: rand() < 0.25 });
  }
  const d2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

  /* ---------- IVF: k-means into C cells ---------- */
  const C = 16;
  const IVF = (() => {
    const r = L.rng(5);
    let cent = Array.from({ length: C }, () => { const p = P[Math.floor(r() * N)]; return { x: p.x, y: p.y }; });
    let assign = new Array(N).fill(0);
    for (let it = 0; it < 12; it++) {
      assign = P.map((p) => { let b = 0, bd = Infinity; cent.forEach((c, j) => { const d = d2(p, c); if (d < bd) { bd = d; b = j; } }); return b; });
      cent = cent.map((c, j) => { const m = P.filter((_, i) => assign[i] === j); return m.length ? { x: m.reduce((s, p) => s + p.x, 0) / m.length, y: m.reduce((s, p) => s + p.y, 0) / m.length } : c; });
    }
    const lists = cent.map((_, j) => P.map((_, i) => i).filter((i) => assign[i] === j));
    return { cent, assign, lists };
  })();

  /* ---------- HNSW-style graph ---------- */
  const M = 5;
  const GRAPH = (() => {
    const near = (i, pool, m) => pool.filter((j) => j !== i).map((j) => [j, d2(P[i], P[j])]).sort((a, b) => a[1] - b[1]).slice(0, m).map((x) => x[0]);
    const all = P.map((_, i) => i);
    const nb = P.map((_, i) => new Set(near(i, all, M)));
    nb.forEach((s, i) => s.forEach((j) => nb[j].add(i)));               // make links two-way
    const r = L.rng(23);
    const top = all.filter(() => r() < 0.06);
    const topNb = new Map(top.map((i) => [i, near(i, top, 4)]));
    topNb.forEach((list, i) => list.forEach((j) => { if (!topNb.get(j).includes(i)) topNb.get(j).push(i); }));
    return { nb: nb.map((s) => Array.from(s)), top, topNb, entry: top[0] };
  })();

  function accept(i, filter) { return !filter || P[i].bn; }

  function bruteForce(q, filter) {
    let best = -1, bd = Infinity, comps = 0;
    P.forEach((p, i) => { if (!accept(i, filter)) return; comps++; const d = d2(p, q); if (d < bd) { bd = d; best = i; } });
    return { best, comps, scanned: P.map((_, i) => accept(i, filter)) };
  }
  function ivf(q, nprobe, filter) {
    const order = IVF.cent.map((c, j) => [j, d2(c, q)]).sort((a, b) => a[1] - b[1]).slice(0, nprobe).map((x) => x[0]);
    let best = -1, bd = Infinity, comps = C;
    const scanned = new Array(N).fill(false);
    order.forEach((j) => IVF.lists[j].forEach((i) => { if (!accept(i, filter)) return; scanned[i] = true; comps++; const d = d2(P[i], q); if (d < bd) { bd = d; best = i; } }));
    return { best, comps, probed: order, scanned };
  }
  function hnsw(q, ef, filter) {
    let comps = 0;
    const dist = (i) => { comps++; return d2(P[i], q); };
    // 1) greedy walk on the sparse top layer
    let cur = GRAPH.entry, cd = dist(cur);
    const path = [cur];
    for (let moved = true; moved;) {
      moved = false;
      GRAPH.topNb.get(cur).forEach((j) => { const d = dist(j); if (d < cd) { cd = d; cur = j; moved = true; } });
      if (moved) path.push(cur);
    }
    // 2) beam search (width ef) on the full neighbour graph
    const visited = new Set([cur]);
    let cand = [{ i: cur, d: cd }], res = [{ i: cur, d: cd }];
    const steps = [];
    while (cand.length) {
      cand.sort((a, b) => a.d - b.d);
      const c = cand.shift();
      if (res.length >= ef && c.d > res[res.length - 1].d) break;
      GRAPH.nb[c.i].forEach((j) => {
        if (visited.has(j)) return;
        visited.add(j);
        const d = dist(j);
        steps.push([c.i, j]);
        if (res.length < ef || d < res[res.length - 1].d) {
          cand.push({ i: j, d });
          res.push({ i: j, d }); res.sort((a, b) => a.d - b.d);
          if (res.length > ef) res.pop();
        }
      });
    }
    let best = -1, bd = Infinity;
    visited.forEach((i) => { if (accept(i, filter)) { const d = d2(P[i], q); if (d < bd) { bd = d; best = i; } } });
    const scanned = new Array(N).fill(false); visited.forEach((i) => { scanned[i] = true; });
    return { best, comps, path, visited, steps, scanned };
  }
  function search(method, q, knob, filter) {
    return method === "ivf" ? ivf(q, knob, filter) : method === "hnsw" ? hnsw(q, knob, filter) : bruteForce(q, filter);
  }

  // fixed test queries for the recall/speed curve
  const TESTQ = (() => { const r = L.rng(99); return Array.from({ length: 60 }, () => ({ x: r(), y: r() })); })();
  function sweep(method, knob, filter) {
    let hit = 0, comps = 0;
    TESTQ.forEach((q) => { const t = bruteForce(q, filter).best, r = search(method, q, knob, filter); comps += r.comps; if (r.best === t) hit++; });
    return { recall: hit / TESTQ.length, work: comps / TESTQ.length / (filter ? P.filter((p) => p.bn).length : N) };
  }
  window.RAGVDB = { P, IVF, GRAPH, search, sweep, bruteForce };

  /* ===================== DOM ===================== */
  if (typeof document === "undefined" || !document.getElementById) return;
  const $ = (id) => document.getElementById(id);
  const cv = $("vd-canvas");
  const knobIn = $("vd-knob");
  if (!cv || !knobIn) return;
  const S = { method: "hnsw", q: { x: 0.62, y: 0.38 }, filter: false, knob: { ivf: 1, hnsw: 1 }, missed: null, touched: false };
  let geom = null, last = null;

  const view = L.canvas(cv, (ctx, w, h, c) => {
    const pad = 14, X = (x) => pad + x * (w - 2 * pad), Y = (y) => pad + y * (h - 2 * pad);
    geom = { X, Y, pad, w, h };
    const r = last = search(S.method, S.q, S.knob[S.method] || 1, S.filter);
    const truth = bruteForce(S.q, S.filter).best;
    // IVF: centroids and probed cells
    if (S.method === "ivf") {
      ctx.lineWidth = 1;
      IVF.cent.forEach((ce, j) => {
        const probed = r.probed.includes(j);
        ctx.fillStyle = probed ? c.c4 : L.alpha(c.muted, 0.6);
        ctx.fillRect(X(ce.x) - 4, Y(ce.y) - 4, 8, 8);
        if (probed) { ctx.strokeStyle = L.alpha(c.c4, 0.5); ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(X(S.q.x), Y(S.q.y)); ctx.lineTo(X(ce.x), Y(ce.y)); ctx.stroke(); ctx.setLineDash([]); }
      });
    }
    // HNSW: faint graph, then the search path
    if (S.method === "hnsw") {
      ctx.strokeStyle = L.alpha(c.line, 0.9); ctx.lineWidth = 1;
      ctx.beginPath();
      GRAPH.nb.forEach((list, i) => list.forEach((j) => { if (j > i) { ctx.moveTo(X(P[i].x), Y(P[i].y)); ctx.lineTo(X(P[j].x), Y(P[j].y)); } }));
      ctx.stroke();
      ctx.strokeStyle = L.alpha(c.c4, 0.55); ctx.lineWidth = 1.5;
      ctx.beginPath(); r.steps.forEach(([a, b]) => { ctx.moveTo(X(P[a].x), Y(P[a].y)); ctx.lineTo(X(P[b].x), Y(P[b].y)); }); ctx.stroke();
      ctx.strokeStyle = c.c4; ctx.lineWidth = 3; ctx.beginPath();
      r.path.forEach((i, n) => (n ? ctx.lineTo(X(P[i].x), Y(P[i].y)) : ctx.moveTo(X(P[i].x), Y(P[i].y)))); ctx.stroke();
      GRAPH.top.forEach((i) => { ctx.strokeStyle = c.c4; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(X(P[i].x), Y(P[i].y), 6, 0, Math.PI * 2); ctx.stroke(); });
    }
    // points
    P.forEach((p, i) => {
      const ok = accept(i, S.filter), sc = r.scanned[i];
      const col = sc ? c.accent : c.muted;
      ctx.globalAlpha = ok ? (sc ? 0.95 : 0.45) : 0.15;
      ctx.fillStyle = col;
      const x = X(p.x), y = Y(p.y), s = sc ? 3.6 : 2.8;
      ctx.beginPath();
      if (p.bn) { ctx.moveTo(x, y - s - 0.8); ctx.lineTo(x + s + 0.8, y); ctx.lineTo(x, y + s + 0.8); ctx.lineTo(x - s - 0.8, y); ctx.closePath(); }
      else ctx.arc(x, y, s, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    // truth vs found
    const ring = (i, col, rad, dash) => { if (i < 0) return; ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.setLineDash(dash ? [4, 3] : []); ctx.beginPath(); ctx.arc(X(P[i].x), Y(P[i].y), rad, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); };
    ring(truth, c.good, 12, false);
    if (r.best !== truth) ring(r.best, c.bad, 9, true);
    // query
    const qx = X(S.q.x), qy = Y(S.q.y);
    ctx.fillStyle = c.c5; ctx.strokeStyle = c.ink; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let k = 0; k < 10; k++) { const rr = k % 2 ? 5 : 12, t = -Math.PI / 2 + (k * Math.PI) / 5; ctx.lineTo(qx + rr * Math.cos(t), qy + rr * Math.sin(t)); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  });

  function knobRange() {
    const lab = $("vd-knob-label");
    if (S.method === "ivf") { knobIn.min = 1; knobIn.max = C; if (lab) lab.textContent = "Cells to search (nprobe)"; }
    else if (S.method === "hnsw") { knobIn.min = 1; knobIn.max = 32; if (lab) lab.textContent = "Search width (ef)"; }
    knobIn.disabled = S.method === "brute";
    if (S.method === "brute" && lab) lab.textContent = "No knob: brute force checks everything";
    knobIn.value = S.knob[S.method] || 1;
    L.syncRange(knobIn);
  }

  function update() {
    view.paintNow();
    const r = last, truth = bruteForce(S.q, S.filter);
    const set = (id, s) => { const el = $(id); if (el) el.textContent = s; };
    const pool = S.filter ? P.filter((p) => p.bn).length : N;
    set("vd-comps", `${r.comps} (${Math.round((100 * r.comps) / pool)}% of brute force)`);
    const found = r.best === truth.best;
    set("vd-found", r.best < 0 ? "nothing found" : found ? "yes ✓" : "no, a near miss");
    const fs = $("vd-found-stat"); if (fs) { fs.classList.toggle("good", found); fs.classList.toggle("bad", !found); }
    set("vd-dist", r.best < 0 ? "–" : (Math.sqrt(d2(P[r.best], S.q)) / Math.max(1e-9, Math.sqrt(d2(P[truth.best], S.q)))).toFixed(2) + "×");
    // challenge: catch an ANN miss, then raise the knob at the same spot until it's found
    if (S.method !== "brute") {
      const key = `${S.method}|${S.q.x.toFixed(4)}|${S.q.y.toFixed(4)}|${S.filter}`;
      if (!found) S.missed = { key, knob: S.knob[S.method] };
      else if (S.missed && S.missed.key === key && S.knob[S.method] > S.missed.knob) L.challenge($("ch-vd"), true);
    }
    if (chart) chart.redraw();
  }

  document.querySelectorAll("#vd-method button").forEach((b) => b.addEventListener("click", () => {
    S.method = b.dataset.m; S.touched = true;
    document.querySelectorAll("#vd-method button").forEach((x) => x.setAttribute("aria-pressed", x === b ? "true" : "false"));
    knobRange(); update();
  }));
  knobIn.addEventListener("input", () => { S.knob[S.method] = +knobIn.value; S.touched = true; update(); });
  const filt = $("vd-filter");
  if (filt) filt.addEventListener("change", () => { S.filter = filt.checked; S.touched = true; update(); });
  const move = (p) => { if (!geom) return; S.q = { x: L.clamp((p.x - geom.pad) / (geom.w - 2 * geom.pad), 0, 1), y: L.clamp((p.y - geom.pad) / (geom.h - 2 * geom.pad), 0, 1) }; S.touched = true; update(); };
  L.pointer(cv, { down: move, move(p, e, down) { if (down) move(p); } });
  cv.tabIndex = 0;
  cv.addEventListener("keydown", (e) => {
    const k = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key];
    if (!k) return;
    e.preventDefault();
    S.q = { x: L.clamp(S.q.x + k[0], 0, 1), y: L.clamp(S.q.y + k[1], 0, 1) }; S.touched = true; update();
  });
  const rnd = $("vd-random"), rr = L.rng(321);
  if (rnd) rnd.addEventListener("click", () => { S.q = { x: rr(), y: rr() }; S.touched = true; update(); });

  /* ---------- viz 2: recall vs work ---------- */
  const cv2 = $("vd-curve");
  let curveKey = "", curves = null;
  function getCurves() {
    const key = String(S.filter);
    if (key !== curveKey) {
      curveKey = key;
      curves = {
        ivf: Array.from({ length: C }, (_, i) => ({ k: i + 1, ...sweep("ivf", i + 1, S.filter) })),
        hnsw: Array.from({ length: 32 }, (_, i) => ({ k: i + 1, ...sweep("hnsw", i + 1, S.filter) })),
      };
    }
    return curves;
  }
  const chart = cv2 ? L.canvas(cv2, (ctx, w, h, c) => {
    const cu = getCurves();
    const ax = L.axes(ctx, w, h, c, { x: [0, 1], y: [0.6, 1], pad: { l: 50, r: 16, t: 30, b: 42 }, ticks: 4, xLabel: "work: distance checks as a share of brute force", yLabel: "recall@1", fmt: (v) => Math.round(v * 100) + "%" });
    [["ivf", c.c1, "IVF"], ["hnsw", c.c4, "HNSW-style graph"]].forEach(([m, col, name], li) => {
      ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.beginPath();
      cu[m].forEach((d, i) => { const X = ax.sx(Math.min(1, d.work)), Y = ax.sy(Math.max(0.6, d.recall)); if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
      ctx.stroke();
      cu[m].forEach((d) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(ax.sx(Math.min(1, d.work)), ax.sy(Math.max(0.6, d.recall)), 2.5, 0, Math.PI * 2); ctx.fill(); });
      ctx.font = `600 12px ${c.font}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
      const lx = 56 + li * 90; ctx.fillStyle = col; ctx.fillRect(lx, 12, 14, 3); ctx.fillStyle = c.ink2; ctx.fillText(name, lx + 18, 13);
    });
    // brute force point
    ctx.fillStyle = c.ink; ctx.beginPath(); ctx.arc(ax.sx(1), ax.sy(1), 5, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = "right"; ctx.fillStyle = c.ink2; ctx.fillText("brute force", ax.sx(1) - 8, ax.sy(1) + 14);
    // target zone
    ctx.fillStyle = L.alpha(c.good, 0.12); ctx.fillRect(ax.sx(0), ax.sy(1), ax.sx(0.2) - ax.sx(0), ax.sy(0.95) - ax.sy(1));
    ctx.strokeStyle = L.alpha(c.good, 0.6); ctx.lineWidth = 1; ctx.strokeRect(ax.sx(0), ax.sy(1), ax.sx(0.2) - ax.sx(0), ax.sy(0.95) - ax.sy(1));
    // current setting
    const set = (id, s) => { const el = $(id); if (el) el.textContent = s; };
    if (S.method === "brute") { set("vd2-rec", "100%"); set("vd2-work", "100%"); return; }
    const d = cu[S.method][(S.knob[S.method] || 1) - 1];
    ctx.strokeStyle = c.c5; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(ax.sx(Math.min(1, d.work)), ax.sy(Math.max(0.6, d.recall)), 8, 0, Math.PI * 2); ctx.stroke();
    set("vd2-rec", `${Math.round(d.recall * 100)}%`); set("vd2-work", `${Math.round(d.work * 100)}%`);
    if (S.touched) L.challenge($("ch-curve"), !S.filter && d.recall >= 0.95 && d.work <= 0.2);
  }) : null;

  knobRange();
  update();
})();
