/* Maths · Lesson 2 · Dot product & similarity.
 * Viz 1: two draggable arrows with live dot product, angle, cosine and b's shadow on a.
 * Viz 2: taste vectors (ratings) and a cosine / raw-dot similarity matrix. */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L) return;
  const $ = (id) => document.getElementById(id);
  const minus = (s) => String(s).replace(/-/g, "−");
  const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
  const norm = (a) => Math.sqrt(dot(a, a));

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
  function label(ctx, text, x, y, color, c, w) {
    ctx.font = `600 12px ${c.font}`;
    const tw = ctx.measureText(text).width;
    const lx = L.clamp(x, 4, w - tw - 8);
    ctx.fillStyle = L.alpha(c.surface, 0.85);
    ctx.fillRect(lx - 3, y - 9, tw + 6, 18);
    ctx.fillStyle = color; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText(text, lx, y);
  }

  /* ---------- Viz 1: two arrows ---------- */
  (function arrows() {
    const cv = $("dot-canvas");
    if (!cv) return;
    const unitIn = $("dot-unit"), shadowIn = $("dot-shadow"), ch = $("ch-dot");
    const START = { a: [3, 1], b: [1, 2] };
    let a = START.a.slice(), b = START.b.slice(), drag = null, hover = null, g = null;
    const R = 4;

    function geom(w, h) {
      const u = (h - 24) / (2 * R), ox = w / 2, oy = h / 2;
      const Rx = Math.floor((w / 2 - 8) / u);
      return { u, ox, oy, Rx, X: (x) => ox + x * u, Y: (y) => oy - y * u, inv: (px, py) => [(px - ox) / u, (oy - py) / u] };
    }

    function draw(ctx, w, h, c) {
      g = geom(w, h);
      const unit = unitIn && unitIn.checked;
      // grid
      ctx.lineWidth = 1;
      for (let i = -g.Rx; i <= g.Rx; i++) { ctx.strokeStyle = i === 0 ? c.muted : c.line; ctx.beginPath(); ctx.moveTo(g.X(i), 0); ctx.lineTo(g.X(i), h); ctx.stroke(); }
      for (let j = -R; j <= R; j++) { ctx.strokeStyle = j === 0 ? c.muted : c.line; ctx.beginPath(); ctx.moveTo(0, g.Y(j)); ctx.lineTo(w, g.Y(j)); ctx.stroke(); }
      const na = norm(a), nb = norm(b);
      const A = unit && na ? a.map((x) => x / na) : a;
      const B = unit && nb ? b.map((x) => x / nb) : b;
      if (unit) { // unit circle
        ctx.strokeStyle = L.alpha(c.accent, 0.6); ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.arc(g.ox, g.oy, g.u, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      }
      const d = dot(A, B), nA = norm(A);
      const tone = Math.abs(dot(a, b)) < 1e-9 ? c.muted : d > 0 ? c.good : c.bad;
      // shadow (projection of B on A's line)
      if (shadowIn && shadowIn.checked && nA > 0) {
        const t = d / (nA * nA), P = [A[0] * t, A[1] * t];
        // extend a's line faintly so a negative shadow is visible
        ctx.strokeStyle = L.alpha(c.c1, 0.25); ctx.lineWidth = 1.5;
        const far = 20 / nA;
        ctx.beginPath(); ctx.moveTo(g.X(-A[0] * far), g.Y(-A[1] * far)); ctx.lineTo(g.X(A[0] * far), g.Y(A[1] * far)); ctx.stroke();
        ctx.setLineDash([4, 4]); ctx.strokeStyle = c.muted; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(g.X(B[0]), g.Y(B[1])); ctx.lineTo(g.X(P[0]), g.Y(P[1])); ctx.stroke(); ctx.setLineDash([]);
        ctx.strokeStyle = L.alpha(tone, 0.55); ctx.lineWidth = 10; ctx.lineCap = "butt";
        ctx.beginPath(); ctx.moveTo(g.ox, g.oy); ctx.lineTo(g.X(P[0]), g.Y(P[1])); ctx.stroke();
      }
      // angle arc
      if (na > 0 && nb > 0) {
        const ta = Math.atan2(A[1], A[0]), tb = Math.atan2(B[1], B[0]);
        let diff = tb - ta;
        while (diff > Math.PI) diff -= 2 * Math.PI;
        while (diff < -Math.PI) diff += 2 * Math.PI;
        const r = Math.min(34, g.u * 0.8);
        ctx.strokeStyle = tone; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(g.ox, g.oy, r, -ta, -(ta + diff), diff > 0); ctx.stroke();
        const mid = ta + diff / 2, deg = Math.abs(diff) * 180 / Math.PI;
        ctx.fillStyle = tone; ctx.font = `600 12px ${c.font}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(`${deg.toFixed(0)}°`, g.ox + Math.cos(mid) * (r + 16), g.oy - Math.sin(mid) * (r + 16));
      }
      arrow(ctx, g.ox, g.oy, g.X(B[0]), g.Y(B[1]), c.c2, 3.5);
      arrow(ctx, g.ox, g.oy, g.X(A[0]), g.Y(A[1]), c.c1, 3.5);
      const fa = unit ? `a/|a|` : `a [${minus(a.join(", "))}]`;
      const fb = unit ? `b/|b|` : `b [${minus(b.join(", "))}]`;
      label(ctx, fa, g.X(A[0]) + 10, g.Y(A[1]) + (A[1] >= 0 ? -12 : 12), c.c1, c, w);
      label(ctx, fb, g.X(B[0]) + 10, g.Y(B[1]) + (B[1] >= 0 ? -12 : 12), c.c2, c, w);
      // handles at the real tips (dragging always edits the real vectors)
      [["a", a, c.c1], ["b", b, c.c2]].forEach(([name, v, col]) => {
        ctx.beginPath(); ctx.arc(g.X(v[0]), g.Y(v[1]), hover === name || drag === name ? 9 : 7, 0, Math.PI * 2);
        ctx.fillStyle = c.surface; ctx.fill(); ctx.lineWidth = unit ? 2 : 3; ctx.strokeStyle = unit ? L.alpha(col, 0.6) : col; ctx.stroke();
      });
    }
    const view = L.canvas(cv, draw);

    function update() {
      const d = dot(a, b), na = norm(a), nb = norm(b);
      const unit = unitIn && unitIn.checked;
      const p = (x) => (x < 0 ? `(−${-x})` : String(x));
      $("dot-sum").textContent = unit && na && nb ? minus(`${(d / na / nb).toFixed(2)} (unit arrows)`)
        : `${p(a[0])}×${p(b[0])} + ${p(a[1])}×${p(b[1])} = ${minus(d)}`;
      $("dot-la").textContent = na.toFixed(2);
      $("dot-lb").textContent = nb.toFixed(2);
      const say = $("dot-say");
      if (!na || !nb) {
        $("dot-ang").textContent = "–"; $("dot-cos").textContent = "–"; say.textContent = "a zero vector has no direction";
      } else {
        const cos = L.clamp(d / (na * nb), -1, 1);
        $("dot-ang").textContent = `${(Math.acos(cos) * 180 / Math.PI).toFixed(1)}°`;
        $("dot-cos").textContent = minus(cos.toFixed(2));
        say.textContent = d === 0 ? "right angle: unrelated" : cos > 0.9 ? "nearly the same direction" : cos > 0 ? "roughly agree" : cos < -0.9 ? "nearly opposite" : "disagree";
        say.parentElement.className = "stat " + (d === 0 ? "" : d > 0 ? "good" : "bad");
      }
      L.challenge(ch, d === 0 && na > 2 && nb > 2);
      view.redraw();
    }
    function hit(p) {
      if (!g) return null;
      const da = Math.hypot(g.X(a[0]) - p.x, g.Y(a[1]) - p.y), db = Math.hypot(g.X(b[0]) - p.x, g.Y(b[1]) - p.y);
      if (Math.min(da, db) > 22) return null;
      return da <= db ? "a" : "b";
    }
    function setFrom(name, p) {
      const [x, y] = g.inv(p.x, p.y);
      const v = name === "a" ? a : b;
      const nx = L.clamp(Math.round(x), -g.Rx, g.Rx), ny = L.clamp(Math.round(y), -R, R);
      if (nx !== v[0] || ny !== v[1]) { v[0] = nx; v[1] = ny; update(); }
    }
    L.pointer(cv, {
      down(p) { drag = hit(p); if (drag) setFrom(drag, p); },
      move(p, e, isDown) {
        if (isDown && drag) { setFrom(drag, p); return; }
        const hv = hit(p); cv.style.cursor = hv ? "grab" : "default";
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
      v[0] = L.clamp(v[0] + dir[0], -g.Rx, g.Rx); v[1] = L.clamp(v[1] + dir[1], -R, R);
      update();
    });
    [unitIn, shadowIn].forEach((el) => el && el.addEventListener("change", update));
    $("dot-reset").addEventListener("click", () => { a = START.a.slice(); b = START.b.slice(); update(); });
    update();
  })();

  /* ---------- Viz 2: taste vectors + similarity matrix ---------- */
  (function taste() {
    const heat = $("t-heat"), peopleT = $("t-people");
    if (!heat || !peopleT) return;
    const TOPICS = ["🏏 Cricket", "⚽ Football", "🎵 Music", "🍳 Cooking"];
    // Made-up ratings (0–5). Farhana = Rahim halved; Jamal rates everything 5.
    const PEOPLE = [
      { name: "Rahim", v: [4, 4, 2, 0] },
      { name: "Farhana", v: [2, 2, 1, 0] },
      { name: "Nusrat", v: [0, 2, 4, 4] },
      { name: "Tanvir", v: [5, 3, 0, 1] },
      { name: "Mitu", v: [1, 0, 5, 3] },
      { name: "Jamal", v: [5, 5, 5, 5] },
    ];
    const ins = [0, 1, 2, 3].map((i) => $("t-" + i));
    const modeIn = $("t-mode"), ch = $("ch-taste");

    peopleT.replaceChildren(
      L.h("thead", {}, L.h("tr", {}, L.h("th", {}, "Person"), TOPICS.map((t) => L.h("th", {}, t)))),
      L.h("tbody", {}, PEOPLE.map((p) => L.h("tr", {}, L.h("td", {}, p.name), p.v.map((x) => L.h("td", { class: "num" }, String(x)))))),
    );

    function update() {
      const you = ins.map((i) => +i.value);
      const all = [{ name: "You", v: you }].concat(PEOPLE);
      const mode = modeIn ? modeIn.value : "cos";
      const score = (p, q) => {
        if (mode === "dot") return dot(p.v, q.v);
        const n = norm(p.v) * norm(q.v);
        return n ? dot(p.v, q.v) / n : NaN;
      };
      const M = all.map((p) => all.map((q) => score(p, q)));
      let max = 0;
      M.forEach((r, i) => r.forEach((x, j) => { if (i !== j && isFinite(x)) max = Math.max(max, x); }));
      const scale = mode === "dot" ? max || 1 : 1;
      const cell = (x, i, j) => {
        const t = isFinite(x) ? L.clamp(x / scale, 0, 1) : 0;
        const txt = !isFinite(x) ? "–" : mode === "dot" ? String(Math.round(x)) : x.toFixed(2);
        return L.h("td", { class: i === 0 || j === 0 ? "me" : null, style: `background:color-mix(in srgb, var(--accent) ${Math.round(t * t * 85)}%, var(--surface-2))`, title: `${all[i].name} · ${all[j].name}` }, txt);
      };
      heat.replaceChildren(
        L.h("thead", {}, L.h("tr", {}, L.h("th", {}, ""), all.map((p) => L.h("th", { scope: "col" }, p.name)))),
        L.h("tbody", {}, M.map((r, i) => L.h("tr", {}, L.h("th", { scope: "row" }, all[i].name), r.map((x, j) => cell(x, i, j))))),
      );
      const yours = M[0].slice(1);
      let bi = -1;
      yours.forEach((x, i) => { if (isFinite(x) && (bi < 0 || x > yours[bi])) bi = i; });
      $("t-best").textContent = bi < 0 ? "– (rate something!)" : `${PEOPLE[bi].name} (${mode === "dot" ? Math.round(yours[bi]) : yours[bi].toFixed(2)})`;
      $("t-you").textContent = `[${you.join(", ")}]`;
      // challenge: cosine ≈ 1 with someone whose ratings differ from yours
      const solved = PEOPLE.some((p) => {
        const n = norm(p.v) * norm(you);
        return n && dot(p.v, you) / n > 0.9999 && p.v.some((x, i) => x !== you[i]);
      });
      L.challenge(ch, solved);
    }
    ins.forEach((i) => i && i.addEventListener("input", update));
    if (modeIn) modeIn.addEventListener("change", update);
    update();
  })();
})();
