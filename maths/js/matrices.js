/* Maths · Lesson 3 · Matrices.
 * Viz 1: four sliders set a 2×2 matrix that transforms a grid and a letter F live (with a ghost target).
 * Viz 2: a step-by-step row × column highlighter for matrix × vector and matrix × matrix. */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L) return;
  const $ = (id) => document.getElementById(id);
  const fmt = (v) => {
    const r = Math.round(v * 100) / 100;
    return (Object.is(r, -0) ? "0" : String(r)).replace("-", "−");
  };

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

  /* ---------- Viz 1: 2×2 transformation ---------- */
  (function transform() {
    const cv = $("mx-canvas");
    if (!cv) return;
    const ins = ["mx-a", "mx-b", "mx-c", "mx-d"].map($);
    const ch = $("ch-transform");
    const TARGET = [1, -1, 1, 1];               // [[a, b], [c, d]]: [1,0] → [1,1], [0,1] → [−1,1]
    // a letter F (not symmetric, so mirrors and turns are easy to see)
    const F = [[0, 0], [0, 2], [1.2, 2], [1.2, 1.6], [0.4, 1.6], [0.4, 1.2], [1, 1.2], [1, 0.8], [0.4, 0.8], [0.4, 0]];
    let m = ins.map((i) => +i.value), anim = 0;
    const R = 3;

    const ap = (M, p) => [M[0] * p[0] + M[1] * p[1], M[2] * p[0] + M[3] * p[1]];

    function draw(ctx, w, h, c) {
      const u = (h - 20) / (2 * R), ox = w / 2, oy = h / 2;
      const Rx = Math.ceil(w / 2 / u) + 1;
      const X = (p) => ox + p[0] * u, Y = (p) => oy - p[1] * u;
      // before-grid
      ctx.lineWidth = 1;
      for (let i = -Rx; i <= Rx; i++) { ctx.strokeStyle = i === 0 ? c.muted : c.line; ctx.beginPath(); ctx.moveTo(ox + i * u, 0); ctx.lineTo(ox + i * u, h); ctx.stroke(); }
      for (let j = -R - 1; j <= R + 1; j++) { ctx.strokeStyle = j === 0 ? c.muted : c.line; ctx.beginPath(); ctx.moveTo(0, oy - j * u); ctx.lineTo(w, oy - j * u); ctx.stroke(); }
      // after-grid
      const N = Math.max(Rx, R) + 6;
      ctx.strokeStyle = L.alpha(c.accent, 0.4); ctx.lineWidth = 1.2;
      for (let i = -N; i <= N; i++) {
        let p = ap(m, [i, -N]), q = ap(m, [i, N]);
        ctx.beginPath(); ctx.moveTo(X(p), Y(p)); ctx.lineTo(X(q), Y(q)); ctx.stroke();
        p = ap(m, [-N, i]); q = ap(m, [N, i]);
        ctx.beginPath(); ctx.moveTo(X(p), Y(p)); ctx.lineTo(X(q), Y(q)); ctx.stroke();
      }
      // original F (faint outline)
      const poly = (pts, fill, stroke, dash) => {
        ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(X(p), Y(p)) : ctx.moveTo(X(p), Y(p)))); ctx.closePath();
        if (fill) { ctx.fillStyle = fill; ctx.fill(); }
        if (stroke) { ctx.setLineDash(dash || []); ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]); }
      };
      poly(F, null, L.alpha(c.muted, 0.6), [3, 3]);
      // ghost target
      poly(F.map((p) => ap(TARGET, p)), null, L.alpha(c.ink, 0.45), [6, 5]);
      ctx.setLineDash([6, 5]);
      arrow(ctx, ox, oy, X([TARGET[0], TARGET[2]]), Y([TARGET[0], TARGET[2]]), L.alpha(c.c1, 0.45), 2);
      arrow(ctx, ox, oy, X([TARGET[1], TARGET[3]]), Y([TARGET[1], TARGET[3]]), L.alpha(c.c2, 0.45), 2);
      ctx.setLineDash([]);
      // transformed F
      poly(F.map((p) => ap(m, p)), L.alpha(c.c5, 0.55), c.c5);
      // basis arrows
      const iH = [m[0], m[2]], jH = [m[1], m[3]];
      arrow(ctx, ox, oy, X(jH), Y(jH), c.c2, 4);
      arrow(ctx, ox, oy, X(iH), Y(iH), c.c1, 4);
      ctx.font = `600 12px ${c.font}`; ctx.textBaseline = "middle"; ctx.textAlign = "left";
      ctx.fillStyle = c.c1; ctx.fillText(`[${fmt(iH[0])}, ${fmt(iH[1])}]`, L.clamp(X(iH) + 8, 4, w - 60), L.clamp(Y(iH) + 12, 10, h - 10));
      ctx.textAlign = "right"; ctx.fillStyle = c.c2; ctx.fillText(`[${fmt(jH[0])}, ${fmt(jH[1])}]`, L.clamp(X(jH) - 8, 60, w - 4), L.clamp(Y(jH) - 10, 10, h - 10));
      ctx.fillStyle = c.muted; ctx.font = `11px ${c.font}`; ctx.textAlign = "right"; ctx.textBaseline = "bottom";
      ctx.fillText("dashed = target ghost", w - 10, h - 8);
    }
    const view = L.canvas(cv, draw);

    function update() {
      const show = $("mx-show");
      if (show) show.replaceChildren(
        L.h("span", { class: "ci" }, fmt(m[0])), L.h("span", { class: "cj" }, fmt(m[1])),
        L.h("span", { class: "ci" }, fmt(m[2])), L.h("span", { class: "cj" }, fmt(m[3])),
      );
      const det = m[0] * m[3] - m[1] * m[2];
      $("mx-det").textContent = fmt(det) + (Math.abs(det) < 1e-9 ? " (squashed flat!)" : det < 0 ? " (mirrored)" : "");
      $("mx-i").textContent = `[${fmt(m[0])}, ${fmt(m[2])}]`;
      $("mx-j").textContent = `[${fmt(m[1])}, ${fmt(m[3])}]`;
      const p = ap(m, [1, 1]);
      $("mx-p").textContent = `[${fmt(p[0])}, ${fmt(p[1])}]`;
      L.challenge(ch, m.every((v, i) => Math.abs(v - TARGET[i]) < 0.051));
      view.redraw();
    }
    function setSliders() { ins.forEach((el, i) => { el.value = String(Math.round(m[i] * 10) / 10); L.syncRange(el); }); }
    ins.forEach((el, i) => el.addEventListener("input", () => { cancelAnimationFrame(anim); m[i] = +el.value; update(); }));
    document.querySelectorAll("#mx-presets [data-m]").forEach((btn) => btn.addEventListener("click", () => {
      const to = btn.dataset.m.split(",").map(Number), from = m.slice();
      cancelAnimationFrame(anim);
      if (L.reducedMotion()) { m = to; setSliders(); update(); return; }
      const t0 = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - t0) / 700), e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        m = from.map((v, i) => L.lerp(v, to[i], e));
        if (t >= 1) m = to.slice();
        setSliders(); update();
        if (t < 1) anim = requestAnimationFrame(step);
      };
      anim = requestAnimationFrame(step);
    }));
    update();
  })();

  /* ---------- Viz 2: row × column stepper ---------- */
  (function stepper() {
    const row = $("mm-row");
    if (!row) return;
    const modeIn = $("mm-mode"), sumEl = $("mm-sum"), guessIn = $("mm-guess"), verdict = $("mm-verdict"), ch = $("ch-mult");
    const DEFAULTS = {
      mv: { A: [[1, 0, -1], [2, 1, 0]], B: [[3], [1], [2]], an: "W", bn: "x", cn: "Wx" },
      mm: { A: [[1, 2, 3], [4, 5, 6]], B: [[7, 8], [9, 10], [11, 12]], an: "A", bn: "B", cn: "AB" },
    };
    let mode = "mv", A, B, C, step = 0, seed = 7;

    function load(fresh) {
      const d = DEFAULTS[mode];
      if (fresh) {
        const r = L.rng(seed++);
        const ri = () => Math.floor(r() * 9) - 3;       // −3 … 5
        A = d.A.map((rw) => rw.map(ri));
        B = d.B.map((rw) => rw.map(ri));
      } else { A = d.A.map((r) => r.slice()); B = d.B.map((r) => r.slice()); }
      C = A.map((ar) => B[0].map((_, j) => ar.reduce((s, x, k) => s + x * B[k][j], 0)));
      step = 0;
      if (guessIn) guessIn.value = "";
      if (verdict) verdict.textContent = "";
      render();
    }
    const total = () => C.length * C[0].length;
    const cellAt = (n) => [Math.floor(n / C[0].length), n % C[0].length];   // n-th answer cell, row by row
    const n = (x) => (x < 0 ? `(−${-x})` : String(x));
    const neg = (x) => String(x).replace("-", "−");

    function mat(M, name, cls) {
      const g = L.h("div", { class: "mm-mat", style: `grid-template-columns:repeat(${M[0].length}, auto)`, role: "group", "aria-label": name });
      M.forEach((rw, i) => rw.forEach((x, j) => g.append(L.h("div", { class: "cell " + (cls(i, j) || "") }, x == null ? "?" : neg(x)))));
      return L.h("div", {}, g, L.h("div", { class: "mm-label" }, `${name} (${M.length}×${M[0].length})`));
    }
    function render() {
      const d = DEFAULTS[mode];
      const cur = step > 0 && step <= total() ? cellAt(step - 1) : null;
      const shown = (i, j) => i * C[0].length + j < step;
      const Cview = C.map((r, i) => r.map((x, j) => (shown(i, j) ? x : null)));
      row.replaceChildren(
        mat(A, d.an, (i) => (cur && cur[0] === i ? "row-hl" : "")),
        L.h("span", { class: "mm-op" }, "×"),
        mat(B, d.bn, (i, j) => (cur && cur[1] === j ? "col-hl" : "")),
        L.h("span", { class: "mm-op" }, "="),
        mat(Cview, d.cn, (i, j) => (cur && cur[0] === i && cur[1] === j ? "out-hl" : shown(i, j) ? "" : "hidden")),
      );
      if (cur) {
        const [i, j] = cur;
        const terms = A[i].map((x, k) => `<span class="r">${n(x)}</span>×<span class="c">${n(B[k][j])}</span>`).join(" + ");
        sumEl.innerHTML = `Row ${i + 1} · column ${j + 1}: ${terms} = <span class="o">${neg(C[i][j])}</span>`;
      } else if (step === 0) {
        sumEl.textContent = "Press “Next cell” to fill in the first answer.";
      } else {
        sumEl.textContent = "Done! Every answer cell is one row · one column.";
      }
      $("mm-shape").textContent = `(${A.length}×${A[0].length}) × (${B.length}×${B[0].length}) → (${C.length}×${C[0].length})`;
      $("mm-back").disabled = step === 0;
      $("mm-next").disabled = step > total();
    }
    $("mm-next").addEventListener("click", () => { step = Math.min(step + 1, total() + 1); render(); });
    $("mm-back").addEventListener("click", () => { step = Math.max(step - 1, 0); render(); });
    $("mm-all").addEventListener("click", () => { step = total() + 1; render(); });
    $("mm-new").addEventListener("click", () => load(true));
    if (modeIn) modeIn.addEventListener("change", () => { mode = modeIn.value; load(false); });
    function check() {
      if (!guessIn || guessIn.value.trim() === "") return;
      const last = C[C.length - 1][C[0].length - 1];
      const revealed = step >= total();
      const ok = +guessIn.value === last;
      verdict.textContent = ok ? (revealed ? "✓ right (but it was already showing)" : "✓ spot on!") : "✗ not quite: dot its row with its column";
      verdict.style.color = ok ? "var(--good)" : "var(--bad)";
      if (ok && !revealed) L.challenge(ch, true);
    }
    $("mm-check").addEventListener("click", check);
    if (guessIn) guessIn.addEventListener("keydown", (e) => { if (e.key === "Enter") check(); });
    load(false);
  })();
})();
