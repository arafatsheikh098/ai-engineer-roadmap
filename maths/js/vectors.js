/* Maths · Lesson 1 · Vectors.
 * Viz 1: drag two arrows on a grid; see components, length, k·a and a + b tip to tail.
 * Viz 2: Chattogram flats as feature vectors; distance = length of the gap vector. */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L) return;
  const $ = (id) => document.getElementById(id);

  /* ---------- shared drawing helpers ---------- */
  function arrow(ctx, x0, y0, x1, y1, color, width) {
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
    if (len < 2) return;
    const ux = dx / len, uy = dy / len, head = Math.min(13, len * 0.45);
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width || 3; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - ux * head * 0.7, y1 - uy * head * 0.7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - ux * head - uy * head * 0.5, y1 - uy * head + ux * head * 0.5);
    ctx.lineTo(x1 - ux * head + uy * head * 0.5, y1 - uy * head - ux * head * 0.5);
    ctx.closePath(); ctx.fill();
  }
  /** Square grid: R units above and below the origin, as many as fit sideways. */
  function grid(w, h, R) {
    const u = (h - 24) / (2 * R);
    const ox = w / 2, oy = h / 2;
    const Rx = Math.floor((w / 2 - 8) / u);
    return { u, ox, oy, R, Rx, X: (x) => ox + x * u, Y: (y) => oy - y * u, inv: (px, py) => [(px - ox) / u, (oy - py) / u] };
  }
  function drawGrid(ctx, w, h, c, g) {
    ctx.lineWidth = 1;
    for (let i = -g.Rx; i <= g.Rx; i++) {
      ctx.strokeStyle = i === 0 ? c.muted : c.line;
      ctx.beginPath(); ctx.moveTo(g.X(i), 0); ctx.lineTo(g.X(i), h); ctx.stroke();
    }
    for (let j = -g.R; j <= g.R; j++) {
      ctx.strokeStyle = j === 0 ? c.muted : c.line;
      ctx.beginPath(); ctx.moveTo(0, g.Y(j)); ctx.lineTo(w, g.Y(j)); ctx.stroke();
    }
    ctx.fillStyle = c.muted; ctx.font = `10px ${c.font}`; ctx.textAlign = "center"; ctx.textBaseline = "top";
    for (let i = -g.Rx; i <= g.Rx; i++) if (i && i % 2 === 0) ctx.fillText(String(i), g.X(i), g.oy + 3);
    ctx.textAlign = "right"; ctx.textBaseline = "middle";
    for (let j = -g.R; j <= g.R; j++) if (j && j % 2 === 0) ctx.fillText(String(j), g.ox - 4, g.Y(j));
  }
  function label(ctx, text, x, y, color, c, w) {
    ctx.font = `600 12px ${c.font}`;
    const tw = ctx.measureText(text).width;
    const lx = L.clamp(x, 4, w - tw - 8);
    ctx.fillStyle = L.alpha(c.surface, 0.85);
    ctx.fillRect(lx - 3, y - 9, tw + 6, 18);
    ctx.fillStyle = color; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText(text, lx, y);
  }
  const fmt = (v) => (Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : v.toFixed(1)).replace("-", "−");
  const vstr = (v) => `[${v.map(fmt).join(", ")}]`;
  /** "√10 ≈ 3.16" or "5" for a perfect square. */
  function lenStr(v) {
    const s = v.reduce((t, x) => t + x * x, 0);
    const r = Math.sqrt(s);
    if (Math.abs(r - Math.round(r)) < 1e-9) return String(Math.round(r));
    if (Math.abs(s - Math.round(s)) < 1e-9) return `√${Math.round(s)} ≈ ${r.toFixed(2)}`;
    return r.toFixed(2);
  }

  /* ---------- Viz 1: arrows on a grid ---------- */
  (function arrows() {
    const cv = $("vec-canvas");
    if (!cv) return;
    const kIn = $("vec-k"), sumIn = $("vec-sum"), ch = $("ch-arrows");
    const START = { a: [3, 1], b: [1, 2] };
    let a = START.a.slice(), b = START.b.slice(), k = 1, drag = null, hover = null, g = null;

    function draw(ctx, w, h, c) {
      g = grid(w, h, 5);
      drawGrid(ctx, w, h, c, g);
      const O = [g.ox, g.oy];
      // component triangle under a
      ctx.fillStyle = L.alpha(c.c1, 0.1);
      ctx.beginPath(); ctx.moveTo(g.X(0), g.Y(0)); ctx.lineTo(g.X(a[0]), g.Y(0)); ctx.lineTo(g.X(a[0]), g.Y(a[1])); ctx.closePath(); ctx.fill();
      ctx.setLineDash([5, 4]); ctx.lineWidth = 2; ctx.strokeStyle = L.alpha(c.c1, 0.7);
      ctx.beginPath(); ctx.moveTo(g.X(0), g.Y(0)); ctx.lineTo(g.X(a[0]), g.Y(0)); ctx.lineTo(g.X(a[0]), g.Y(a[1])); ctx.stroke();
      ctx.setLineDash([]);
      if (a[0]) { ctx.fillStyle = c.c1; ctx.font = `11px ${c.font}`; ctx.textAlign = "center"; ctx.textBaseline = a[1] >= 0 ? "top" : "bottom";
        ctx.fillText(fmt(a[0]), g.X(a[0] / 2), g.Y(0) + (a[1] >= 0 ? 4 : -4)); }
      if (a[1]) { ctx.fillStyle = c.c1; ctx.font = `11px ${c.font}`; ctx.textAlign = a[0] >= 0 ? "left" : "right"; ctx.textBaseline = "middle";
        ctx.fillText(fmt(a[1]), g.X(a[0]) + (a[0] >= 0 ? 5 : -5), g.Y(a[1] / 2)); }

      // k·a
      if (k !== 1) {
        ctx.globalAlpha = 0.85;
        arrow(ctx, O[0], O[1], g.X(k * a[0]), g.Y(k * a[1]), c.c4, 7);
        ctx.globalAlpha = 1;
      }
      // tip-to-tail sum
      const s = [a[0] + b[0], a[1] + b[1]];
      if (sumIn && sumIn.checked) {
        ctx.setLineDash([6, 5]);
        arrow(ctx, g.X(a[0]), g.Y(a[1]), g.X(s[0]), g.Y(s[1]), L.alpha(c.c2, 0.6), 2.5);
        ctx.setLineDash([]);
        arrow(ctx, O[0], O[1], g.X(s[0]), g.Y(s[1]), c.c3, 3.5);
        label(ctx, `a + b ${vstr(s)}`, g.X(s[0]) + 10, g.Y(s[1]) - 12, c.c3, c, w);
      }
      arrow(ctx, O[0], O[1], g.X(b[0]), g.Y(b[1]), c.c2, 3.5);
      arrow(ctx, O[0], O[1], g.X(a[0]), g.Y(a[1]), c.c1, 3.5);
      if (k !== 1) label(ctx, `${fmt(k)}·a`, g.X(k * a[0]) + 10, g.Y(k * a[1]) + 12, c.c4, c, w);
      label(ctx, `a ${vstr(a)}`, g.X(a[0]) + 10, g.Y(a[1]) + (a[1] >= 0 ? -12 : 12), c.c1, c, w);
      label(ctx, `b ${vstr(b)}`, g.X(b[0]) + 10, g.Y(b[1]) + (b[1] >= 0 ? -12 : 12), c.c2, c, w);
      // handles
      [["a", a, c.c1], ["b", b, c.c2]].forEach(([name, v, col]) => {
        ctx.beginPath(); ctx.arc(g.X(v[0]), g.Y(v[1]), hover === name || drag === name ? 9 : 7, 0, Math.PI * 2);
        ctx.fillStyle = c.surface; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = col; ctx.stroke();
      });
    }
    const view = L.canvas(cv, draw);

    function update() {
      const s = [a[0] + b[0], a[1] + b[1]];
      $("vec-a").textContent = vstr(a);
      $("vec-la").textContent = lenStr(a);
      $("vec-b").textContent = vstr(b);
      $("vec-s").textContent = vstr(s);
      $("vec-ls").textContent = lenStr(s);
      $("vec-ka").textContent = vstr([k * a[0], k * a[1]]);
      L.challenge(ch, a[0] !== 0 && a[1] !== 0 && a[0] * a[0] + a[1] * a[1] === 25);
      view.redraw();
    }
    function hit(p) {
      if (!g) return null;
      const d = (v) => Math.hypot(g.X(v[0]) - p.x, g.Y(v[1]) - p.y);
      const da = d(a), db = d(b);
      if (Math.min(da, db) > 22) return null;
      return da <= db ? "a" : "b";
    }
    function setFromPointer(name, p) {
      const [x, y] = g.inv(p.x, p.y);
      const v = [L.clamp(Math.round(x), -g.Rx, g.Rx), L.clamp(Math.round(y), -g.R, g.R)];
      const tgt = name === "a" ? a : b;
      if (v[0] !== tgt[0] || v[1] !== tgt[1]) { tgt[0] = v[0]; tgt[1] = v[1]; update(); }
    }
    L.pointer(cv, {
      down(p) { drag = hit(p); if (drag) setFromPointer(drag, p); },
      move(p, e, isDown) {
        if (isDown && drag) { setFromPointer(drag, p); return; }
        const hv = hit(p);
        cv.style.cursor = hv ? "grab" : "default";
        if (hv !== hover) { hover = hv; view.redraw(); }
      },
      up() { drag = null; view.redraw(); },
      leave() { hover = null; view.redraw(); },
    });
    cv.addEventListener("keydown", (e) => {
      const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      if (!dir || !g) return;
      e.preventDefault();
      const v = e.shiftKey ? b : a;
      v[0] = L.clamp(v[0] + dir[0], -g.Rx, g.Rx); v[1] = L.clamp(v[1] + dir[1], -g.R, g.R);
      update();
    });
    if (kIn) kIn.addEventListener("input", () => { k = +kIn.value; update(); });
    if (sumIn) sumIn.addEventListener("change", update);
    $("vec-reset").addEventListener("click", () => {
      a = START.a.slice(); b = START.b.slice(); k = 1;
      if (kIn) { kIn.value = "1"; L.syncRange(kIn); }
      update();
    });
    update();
  })();

  /* ---------- Viz 2: flats as feature vectors ---------- */
  (function flats() {
    const cv = $("flat-canvas"), table = $("fl-table");
    if (!cv || !table) return;
    // [size in hundreds of sq ft, rooms, km to work, floor] — example flats, not real listings
    const FLATS = [
      { name: "A", v: [12, 3, 5, 3] },
      { name: "B", v: [10, 2, 3, 1] },
      { name: "C", v: [16, 4, 9, 6] },
      { name: "D", v: [10, 3, 12, 2] },
      { name: "E", v: [6, 1, 3, 4] },
    ];
    const ins = ["fl-size", "fl-rooms", "fl-km", "fl-floor"].map($);
    const four = $("fl-4d"), floorWrap = $("fl-floor-wrap"), ch = $("ch-flats");
    let best = null;

    const dims = () => (four && four.checked ? 4 : 3);
    const wish = () => ins.slice(0, dims()).map((i) => +i.value);

    function compute() {
      const w = wish(), n = dims();
      return FLATS.map((f) => {
        const gap = w.map((x, i) => x - f.v[i]);
        return { f, gap, sq: gap.reduce((s, x) => s + x * x, 0), d: Math.hypot(...gap), n };
      });
    }

    function draw(ctx, w, h, c) {
      const ax = L.axes(ctx, w, h, c, { x: [0, 20], y: [0, 16], ticks: 4, pad: { l: 40, r: 14, t: 38, b: 38 }, xLabel: "Size (× 100 sq ft)", yLabel: "km to work" });
      const rows = compute();
      const you = wish();
      // line to the closest flat
      if (best) {
        ctx.setLineDash([5, 4]); ctx.strokeStyle = c.good; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(ax.sx(you[0]), ax.sy(you[2])); ctx.lineTo(ax.sx(best.f.v[0]), ax.sy(best.f.v[2])); ctx.stroke();
        ctx.setLineDash([]);
      }
      rows.forEach((r) => {
        const X = ax.sx(r.f.v[0]), Y = ax.sy(r.f.v[2]);
        const isBest = best && r.f === best.f;
        ctx.beginPath(); ctx.arc(X, Y, 6 + r.f.v[1] * 1.5, 0, Math.PI * 2);
        ctx.fillStyle = L.alpha(isBest ? c.good : c.c1, 0.25); ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = isBest ? c.good : c.c1; ctx.stroke();
        ctx.fillStyle = c.ink; ctx.font = `700 12px ${c.font}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(r.f.name, X, Y);
      });
      // you: a star
      const X = ax.sx(you[0]), Y = ax.sy(you[2]);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 4.5 : 10, t = -Math.PI / 2 + (i * Math.PI) / 5;
        ctx.lineTo(X + r * Math.cos(t), Y + r * Math.sin(t));
      }
      ctx.closePath(); ctx.fillStyle = c.accent; ctx.fill(); ctx.strokeStyle = c.surface; ctx.lineWidth = 1.5; ctx.stroke();
    }
    const view = L.canvas(cv, draw);

    function update() {
      const n = dims();
      if (floorWrap) floorWrap.hidden = n < 4;
      const rows = compute();
      best = rows.reduce((m, r) => (r.d < m.d ? r : m), rows[0]);
      const head = ["Flat", n === 4 ? "Vector [size, rooms, km, floor]" : "Vector [size, rooms, km]", "Gap: you − flat", "Distance"];
      table.replaceChildren(
        L.h("thead", {}, L.h("tr", {}, head.map((t, i) => L.h("th", { class: i === 3 ? "num" : null }, t)))),
        L.h("tbody", {}, rows.map((r) => L.h("tr", { class: r === best ? "best" : null },
          L.h("td", {}, `Flat ${r.f.name}${r === best ? " ✓" : ""}`),
          L.h("td", { class: "vec" }, vstr(r.f.v.slice(0, n))),
          L.h("td", { class: "vec" }, vstr(r.gap)),
          L.h("td", { class: "num" }, `√${r.sq} = ${r.d.toFixed(2)}`),
        ))),
      );
      $("fl-you").textContent = vstr(wish());
      $("fl-best").textContent = `Flat ${best.f.name} (${best.d.toFixed(2)})`;
      L.challenge(ch, best.f.name === "C" && best.d < 1.5);
      view.redraw();
    }
    ins.forEach((i) => i && i.addEventListener("input", update));
    if (four) four.addEventListener("change", update);
    update();
  })();
})();
