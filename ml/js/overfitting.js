/* Lesson 4 · Overfitting.
 * (1) Tea-stall sales by hour: a least-squares polynomial of degree 1–15 (Chebyshev basis on
 *     x scaled to [-1, 1], solved with a smoothness-weighted ridge penalty), live train and
 *     validation RMSE, a U-curve chart over every degree, regularisation and "more data".
 * (2) 5-fold cross-validation on 20 days of sales, with an optional data-leak switch. */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L) return;
  const $ = (id) => document.getElementById(id);
  const setText = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  const setCls = (id, good, bad) => { const el = $(id); if (el) { el.classList.toggle("good", !!good); el.classList.toggle("bad", !!bad); } };

  // true pattern: morning rush (~8 am) + evening adda (~6:30 pm); u = (hour − 14) / 8
  const truth = (u) => { const h = 14 + 8 * u; return 12 + 40 * Math.exp(-(((h - 8) / 1.8) ** 2)) + 55 * Math.exp(-(((h - 18.5) / 2.2) ** 2)); };
  const gen = (r, n) => Array.from({ length: n }, () => { const u = r.range(-1, 1); return { u, y: truth(u) + r.normal() * 6 }; });
  function cheb(u, d) {
    const T = [1, u];
    for (let k = 2; k <= d; k++) T.push(2 * u * T[k - 1] - T[k - 2]);
    return T.slice(0, d + 1);
  }
  // least squares + penalty lam·n·k⁴ on coefficient k (punishes wiggly terms most).
  function fit(P, d, lam) {
    const m = d + 1, A = Array.from({ length: m }, () => new Float64Array(m + 1));
    P.forEach((p) => {
      const t = cheb(p.u, d);
      for (let i = 0; i < m; i++) { for (let j = 0; j < m; j++) A[i][j] += t[i] * t[j]; A[i][m] += t[i] * p.y; }
    });
    A[0][0] += 1e-9;
    for (let i = 1; i < m; i++) A[i][i] += 1e-8 + lam * P.length * i ** 4;
    for (let c = 0; c < m; c++) {
      let piv = c;
      for (let k = c + 1; k < m; k++) if (Math.abs(A[k][c]) > Math.abs(A[piv][c])) piv = k;
      [A[c], A[piv]] = [A[piv], A[c]];
      if (Math.abs(A[c][c]) < 1e-300) continue;
      for (let k = 0; k < m; k++) {
        if (k === c) continue;
        const f = A[k][c] / A[c][c];
        if (f) for (let j = c; j <= m; j++) A[k][j] -= f * A[c][j];
      }
    }
    return A.map((row, i) => (Math.abs(row[i]) < 1e-300 ? 0 : row[m] / row[i]));
  }
  const evalAt = (co, u) => { const t = cheb(u, co.length - 1); let s = 0; for (let i = 0; i < co.length; i++) s += co[i] * t[i]; return s; };
  const rmse = (co, P) => Math.sqrt(P.reduce((s, p) => s + (evalAt(co, p.u) - p.y) ** 2, 0) / P.length);
  const fmt = (v) => (v > 999 ? Math.round(v).toLocaleString("en-US") : v.toFixed(1));

  /* ================= (1) degree slider + U-curve ================= */
  (function degree() {
    const cv = $("of-canvas"), chart = $("of-chart");
    if (!cv) return;
    const degIn = $("of-degree"), lamIn = $("of-lam"), lamOut = $("of-lam-out"), ch = $("ch-of"), more = $("of-more");
    const MAXD = 15;
    const LAMS = [0, 1e-6, 3e-6, 1e-5, 3e-5, 1e-4, 3e-4, 1e-3, 1e-2];
    const LAM_NAMES = ["off", "tiny", "very light", "light", "medium", "firm", "strong", "very strong", "extreme"];
    const VAL = gen(L.rng(53), 60);
    let r, train, deg = 1, lamIdx = 0, fits = [], foundBottom = false;

    function refit() {
      fits = [];
      for (let d = 1; d <= MAXD; d++) {
        const co = fit(train, d, LAMS[lamIdx]);
        fits.push({ d, co, tr: rmse(co, train), va: rmse(co, VAL) });
      }
    }
    function resetData() { r = L.rng(3); train = gen(r, 12); refit(); }

    function drawMain(ctx, w, h, c) {
      const narrow = w < 460;
      const pad = narrow ? { l: 38, r: 10, t: 30, b: 40 } : { l: 48, r: 16, t: 30, b: 42 };
      const ax = L.axes(ctx, w, h, c, { x: [6, 22], y: [0, 120], pad, ticks: narrow ? 4 : 8, xLabel: "Hour of day (8 = 8 am, 18 = 6 pm)", yLabel: "Cups of tea sold" });
      const sx = (u) => ax.sx(14 + 8 * u), sy = ax.sy;
      VAL.forEach((p) => {
        ctx.beginPath(); ctx.arc(sx(p.u), sy(p.y), 3.5, 0, Math.PI * 2);
        ctx.strokeStyle = L.alpha(c.c2, 0.75); ctx.lineWidth = 1.5; ctx.stroke();
      });
      ctx.save();
      ctx.beginPath(); ctx.rect(pad.l, pad.t, w - pad.l - pad.r, h - pad.t - pad.b); ctx.clip();
      const co = fits[deg - 1].co;
      ctx.strokeStyle = c.c4; ctx.lineWidth = 3; ctx.beginPath();
      const N = Math.max(200, Math.round(w));
      for (let i = 0; i <= N; i++) {
        const u = -1 + (2 * i) / N, y = L.clamp(evalAt(co, u), -400, 520);
        if (i) ctx.lineTo(sx(u), sy(y)); else ctx.moveTo(sx(u), sy(y));
      }
      ctx.stroke();
      ctx.restore();
      train.forEach((p) => {
        ctx.beginPath(); ctx.arc(sx(p.u), sy(p.y), narrow ? 4.5 : 5.5, 0, Math.PI * 2);
        ctx.fillStyle = c.c1; ctx.fill(); ctx.strokeStyle = c.surface; ctx.lineWidth = 1.5; ctx.stroke();
      });
      ctx.font = `600 12px ${c.font}`; ctx.textBaseline = "middle";
      ctx.textAlign = "left"; ctx.fillStyle = c.c1; ctx.fillText("● train", pad.l + 4, 15);
      ctx.fillStyle = c.c2; ctx.fillText("○ validation", pad.l + 60, 15);
      ctx.fillStyle = c.c4; ctx.textAlign = "right"; ctx.fillText(`degree ${deg} curve`, w - pad.r, 15);
    }

    function drawChart(ctx, w, h, c) {
      const narrow = w < 460;
      const pad = narrow ? { l: 38, r: 10, t: 26, b: 36 } : { l: 48, r: 16, t: 26, b: 38 };
      const lg = (v) => Math.log10(L.clamp(v, 1, 3000));
      const ax = L.axes(ctx, w, h, c, { x: [1, 15], y: [0, 3.5], pad, ticks: 7, xLabel: "Polynomial degree (flexibility →)", yLabel: "Error (log)", fmt: () => "" });
      const { sx, sy } = ax;
      ctx.fillStyle = c.muted; ctx.font = `11px ${c.font}`;
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      for (let d = 1; d <= 15; d += 2) ctx.fillText(String(d), sx(d), h - pad.b + 6);
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      [1, 10, 100, 1000].forEach((v) => ctx.fillText(String(v), pad.l - 6, sy(Math.log10(v))));
      const best = fits.reduce((a, b) => (b.va < a.va ? b : a));
      ctx.fillStyle = L.alpha(c.good, 0.12);
      ctx.fillRect(sx(Math.max(1, best.d - 0.5)), pad.t, sx(Math.min(15, best.d + 0.5)) - sx(Math.max(1, best.d - 0.5)), h - pad.t - pad.b);
      ctx.strokeStyle = c.ink2; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(sx(deg), pad.t); ctx.lineTo(sx(deg), h - pad.b); ctx.stroke(); ctx.setLineDash([]);
      [["tr", c.c1], ["va", c.c2]].forEach(([k, col]) => {
        ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.beginPath();
        fits.forEach((f, i) => { const X = sx(f.d), Y = sy(lg(f[k])); if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
        ctx.stroke();
        fits.forEach((f) => { ctx.beginPath(); ctx.arc(sx(f.d), sy(lg(f[k])), f.d === deg ? 6 : 3, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); });
      });
      ctx.font = `600 12px ${c.font}`; ctx.textBaseline = "middle"; ctx.textAlign = "left";
      ctx.fillStyle = c.c1; ctx.fillText("train error", pad.l + 6, 12);
      ctx.fillStyle = c.c2; ctx.fillText("validation error", pad.l + 86, 12);
      ctx.fillStyle = c.good; ctx.textAlign = "right"; ctx.fillText("▮ best validation", w - pad.r, 12);
    }

    resetData();
    const mainView = L.canvas(cv, drawMain);
    const chartView = chart ? L.canvas(chart, drawChart) : null;

    function update() {
      deg = degIn ? +degIn.value : 1;
      const cur = fits[deg - 1], best = fits.reduce((a, b) => (b.va < a.va ? b : a));
      setText("of-n", String(train.length));
      setText("of-train", fmt(cur.tr) + " cups");
      setText("of-val", fmt(cur.va) + " cups");
      let verdict = "good fit 👍", cls = "good";
      if (cur.tr > 12 || (cur.va > 1.3 * best.va && deg < best.d)) { verdict = "underfitting 😴"; cls = "bad"; }
      else if (cur.va > 1.3 * best.va) { verdict = "overfitting 🤯"; cls = "bad"; }
      setText("of-verdict", verdict);
      setCls("of-verdict-stat", cls === "good", cls === "bad");
      setCls("of-val-stat", cur.va < 9.5, cur.va > 2 * best.va);
      if (lamIdx === 0 && train.length === 12 && deg === best.d) foundBottom = true;
      L.challenge(ch, foundBottom && deg >= 12 && cur.va < 9.5);
      mainView.redraw(); if (chartView) chartView.redraw();
    }

    if (degIn) degIn.addEventListener("input", update);
    if (lamIn) lamIn.addEventListener("input", () => {
      lamIdx = +lamIn.value;
      if (lamOut) lamOut.textContent = LAM_NAMES[lamIdx];
      refit(); update();
    });
    if (more) more.addEventListener("click", () => {
      if (train.length >= 60) return;
      train.push(...gen(r, 8));
      refit(); update();
      more.disabled = train.length >= 60;
    });
    const rs = $("of-reset");
    if (rs) rs.addEventListener("click", () => {
      resetData();
      if (more) more.disabled = false;
      update();
    });
    update();
  })();

  /* ================= (2) k-fold cross-validation ================= */
  (function crossVal() {
    const wrap = $("cv-rows");
    if (!wrap) return;
    const degSel = $("cv-deg"), leakBox = $("cv-leak"), ch = $("ch-cv"), summary = $("cv-summary");
    const DAYS = gen(L.rng(11), 20);
    const K = 5;
    const ORDER = DAYS.map((_, i) => i).sort((a, b) => (a % K) - (b % K) || a - b); // show folds as blocks
    const NAMES = { 1: "straight line (degree 1)", 4: "gentle curve (degree 4)", 12: "very wiggly (degree 12)" };
    const results = {}; // key "deg|leak" -> array of 5 scores (or null)
    const keyOf = () => `${degSel ? degSel.value : 4}|${leakBox && leakBox.checked ? 1 : 0}`;
    const cur = () => (results[keyOf()] = results[keyOf()] || Array(K).fill(null));

    const rows = [];
    for (let k = 0; k < K; k++) {
      const cells = L.h("span", { class: "cv-cells", "aria-hidden": "true" });
      ORDER.forEach(() => cells.append(L.h("i")));
      const score = L.h("span", { class: "score" }, "–");
      const row = L.h("div", { class: "cv-row pending" }, L.h("span", { class: "lab" }, `Fold ${k + 1}`), cells, score);
      rows.push({ row, cells, score });
      wrap.append(row);
    }

    function runFold(k) {
      const deg = degSel ? +degSel.value : 4, leak = leakBox && leakBox.checked;
      const V = DAYS.filter((_, i) => i % K === k);
      const T = leak ? DAYS : DAYS.filter((_, i) => i % K !== k);
      cur()[k] = rmse(fit(T, deg, 1e-7), V);
    }

    function render() {
      const res = cur(), leak = leakBox && leakBox.checked;
      const next = res.findIndex((v) => v == null);
      rows.forEach((R, k) => {
        [...R.cells.children].forEach((cell, p) => {
          const isVal = ORDER[p] % K === k;
          cell.className = isVal ? (leak ? "leak" : "v") : "";
        });
        R.row.classList.toggle("pending", res[k] == null);
        R.row.classList.toggle("now", k === next);
        R.score.textContent = res[k] == null ? "–" : fmt(res[k]);
        R.score.classList.toggle("bad", res[k] != null && res[k] > 30);
      });
      const done = res.every((v) => v != null);
      if (done) {
        const mean = res.reduce((a, b) => a + b, 0) / K;
        const sd = Math.sqrt(res.reduce((a, b) => a + (b - mean) ** 2, 0) / K);
        setText("cv-avg", `${fmt(mean)} ± ${fmt(sd)} cups`);
      } else setText("cv-avg", `${res.filter((v) => v != null).length} of 5 folds run`);
      // summary of every finished (no-leak) model
      if (summary) {
        summary.innerHTML = "";
        const finished = [1, 4, 12].map((d) => ({ d, r: results[`${d}|0`] })).filter((o) => o.r && o.r.every((v) => v != null))
          .map((o) => ({ d: o.d, m: o.r.reduce((a, b) => a + b, 0) / K }));
        const best = finished.length ? finished.reduce((a, b) => (b.m < a.m ? b : a)) : null;
        finished.forEach((o) => summary.append(L.h("span", { class: "stat" + (finished.length > 1 && o === best ? " best" : "") }, `${NAMES[o.d]}: `, L.h("b", {}, `${fmt(o.m)} cups`))));
        const leaked = [1, 4, 12].filter((d) => { const r = results[`${d}|1`]; return r && r.every((v) => v != null); });
        leaked.forEach((d) => { const r = results[`${d}|1`]; summary.append(L.h("span", { class: "stat bad" }, `🙈 leaked degree ${d}: `, L.h("b", {}, `${fmt(r.reduce((a, b) => a + b, 0) / K)} cups`))); });
        if (!finished.length && !leaked.length) summary.append(L.h("span", { class: "stat" }, "Finished models will be compared here"));
        L.challenge(ch, finished.length === 3);
      }
      const nb = $("cv-next");
      if (nb) nb.disabled = done;
    }

    const on = (id, fn) => { const el = $(id); if (el) el.addEventListener("click", fn); };
    on("cv-next", () => { const k = cur().findIndex((v) => v == null); if (k >= 0) runFold(k); render(); });
    on("cv-all", () => { for (let k = 0; k < K; k++) if (cur()[k] == null) runFold(k); render(); });
    on("cv-clear", () => { results[keyOf()] = Array(K).fill(null); render(); });
    if (degSel) degSel.addEventListener("change", render);
    if (leakBox) leakBox.addEventListener("change", render);
    render();
  })();
})();
