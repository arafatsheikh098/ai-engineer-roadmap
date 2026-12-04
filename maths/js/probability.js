/* Maths · Lesson 4 · Probability.
 * Viz 1: coin / dice simulator; observed shares vs exact distribution, running average vs expected value.
 * Viz 2: Bayes with 1,000 payments (fraud checker) drawn as a dot grid.
 * Viz 3: softmax with temperature: logit sliders → probability bars. */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L) return;
  const $ = (id) => document.getElementById(id);

  /* ---------- Viz 1: dice simulator ---------- */
  (function dice() {
    const hc = $("dice-hist"), rc = $("dice-run");
    if (!hc || !rc) return;
    const modeIn = $("dice-mode"), ch = $("ch-dice");
    // exact distribution of a sum of k dice by repeated convolution
    function diceDist(k) {
      let d = [1];                                    // P(sum = 0) = 1
      for (let i = 0; i < k; i++) {
        const nd = new Array(d.length + 6).fill(0);
        d.forEach((p, s) => { for (let f = 1; f <= 6; f++) nd[s + f] += p / 6; });
        d = nd;
      }
      const lo = k, out = [];
      for (let s = lo; s < d.length; s++) out.push({ v: s, p: d[s] });
      return out;
    }
    const MODES = {
      coin: { name: "coin", outcomes: [{ v: 0, p: 0.5, lab: "T" }, { v: 1, p: 0.5, lab: "H" }], roll: () => (Math.random() < 0.5 ? 0 : 1) },
      d1: { name: "one die", outcomes: diceDist(1), roll: () => 1 + Math.floor(Math.random() * 6) },
      d2: { name: "two dice", outcomes: diceDist(2), roll: () => 2 + Math.floor(Math.random() * 6) + Math.floor(Math.random() * 6) },
      d10: { name: "ten dice", outcomes: diceDist(10), roll: () => { let s = 0; for (let i = 0; i < 10; i++) s += 1 + Math.floor(Math.random() * 6); return s; } },
    };
    let mode, counts, n, sum, last, hist;      // hist = running mean after each roll (kept up to MAX)
    const MAX = 200000;

    function reset() {
      mode = MODES[modeIn ? modeIn.value : "d1"];
      counts = new Map(mode.outcomes.map((o) => [o.v, 0]));
      n = 0; sum = 0; last = null; hist = [];
      update();
    }
    const ev = () => mode.outcomes.reduce((s, o) => s + o.v * o.p, 0);

    function roll(k) {
      k = Math.min(k, MAX - n);
      for (let i = 0; i < k; i++) {
        const v = mode.roll();
        counts.set(v, counts.get(v) + 1);
        n++; sum += v; last = v;
        hist.push(sum / n);
      }
      update();
    }

    const histView = L.canvas(hc, (ctx, w, h, c) => {
      if (!mode) return;
      const os = mode.outcomes;
      const pmax = Math.max(...os.map((o) => o.p));
      const obsMax = n ? Math.max(...os.map((o) => counts.get(o.v) / n)) : 0;
      const raw = Math.min(1, Math.max(pmax * 1.4, obsMax * 1.08));
      const stepT = [0.01, 0.02, 0.05, 0.1, 0.2, 0.25].find((st) => raw / st <= 5) || 0.25;
      const top = Math.ceil(raw / stepT - 1e-9) * stepT;
      const pad = { l: 40, r: 10, t: 14, b: 30 };
      const sy = L.scale([0, top], [h - pad.b, pad.t]);
      ctx.strokeStyle = c.line; ctx.fillStyle = c.muted; ctx.font = `10px ${c.font}`; ctx.textAlign = "right"; ctx.textBaseline = "middle";
      for (let v = 0; v <= top + 1e-9; v += stepT) {
        const Y = sy(v);
        ctx.beginPath(); ctx.moveTo(pad.l, Y); ctx.lineTo(w - pad.r, Y); ctx.stroke();
        ctx.fillText(`${Math.round(v * 100)}%`, pad.l - 4, Y);
      }
      const bw = (w - pad.l - pad.r) / os.length;
      os.forEach((o, i) => {
        const x = pad.l + i * bw, share = n ? counts.get(o.v) / n : 0;
        ctx.fillStyle = L.alpha(c.accent, 0.75);
        ctx.fillRect(x + bw * 0.12, sy(share), bw * 0.76, sy(0) - sy(share));
        ctx.strokeStyle = c.ink; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x + bw * 0.04, sy(o.p)); ctx.lineTo(x + bw * 0.96, sy(o.p)); ctx.stroke();
        const every = os.length > 20 ? 5 : 1;
        if (o.v % every === 0 || os.length <= 20) {
          ctx.fillStyle = c.muted; ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.font = `10px ${c.font}`;
          ctx.fillText(o.lab || String(o.v), x + bw / 2, h - pad.b + 5);
        }
      });
      ctx.fillStyle = c.ink2; ctx.font = `11px ${c.font}`; ctx.textAlign = "right"; ctx.textBaseline = "top";
      ctx.fillText("bar = observed · dark line = true chance", w - pad.r, 2);
    });

    const runView = L.canvas(rc, (ctx, w, h, c) => {
      if (!mode) return;
      const os = mode.outcomes, E = ev();
      const lo = os[0].v, hi = os[os.length - 1].v;
      let N = 10;
      while (N < n) N = String(N)[0] === "1" ? N * 5 : N * 2;   // 10, 50, 100, 500, 1000 …
      const ax = L.axes(ctx, w, h, c, { x: [0, N], y: [lo, hi], ticks: 5, pad: { l: 40, r: 12, t: 12, b: 30 }, fmtX: (v) => String(Math.round(v)), fmtY: (v) => (+v.toFixed(1)).toString() });
      ctx.setLineDash([6, 4]); ctx.strokeStyle = c.good; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(ax.sx(0), ax.sy(E)); ctx.lineTo(w - 12, ax.sy(E)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = c.good; ctx.font = `600 11px ${c.font}`; ctx.textAlign = "right"; ctx.textBaseline = "bottom";
      ctx.fillText(`expected ${+E.toFixed(2)}`, w - 14, ax.sy(E) - 3);
      if (!hist.length) return;
      ctx.strokeStyle = c.c1; ctx.lineWidth = 2; ctx.beginPath();
      const stepN = Math.max(1, Math.floor(hist.length / 600));
      for (let i = 0; i < hist.length; i += stepN) {
        const X = ax.sx(i + 1), Y = ax.sy(hist[i]);
        i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
      }
      ctx.lineTo(ax.sx(hist.length), ax.sy(hist[hist.length - 1]));
      ctx.stroke();
    });

    function update() {
      const E = ev(), mean = n ? sum / n : null;
      $("dice-n").textContent = n.toLocaleString("en");
      $("dice-last").textContent = last == null ? "–" : mode === MODES.coin ? (last ? "heads" : "tails") : String(last);
      $("dice-mean").textContent = mean == null ? "–" : mean.toFixed(3);
      $("dice-ev").textContent = String(+E.toFixed(2));
      if (mode === MODES.d1 && n >= 1000 && Math.abs(mean - 3.5) < 0.05) L.challenge(ch, true);
      histView.redraw(); runView.redraw();
    }
    document.querySelectorAll("#viz-dice [data-roll]").forEach((b) => b.addEventListener("click", () => roll(+b.dataset.roll)));
    $("dice-reset").addEventListener("click", reset);
    if (modeIn) modeIn.addEventListener("change", reset);
    reset();
    roll(20);    // start with a few rolls so the charts aren't empty
  })();

  /* ---------- Viz 2: Bayes grid ---------- */
  (function bayes() {
    const cv = $("bayes-canvas");
    if (!cv) return;
    const base = $("by-base"), sens = $("by-sens"), fpr = $("by-fpr"), ch = $("ch-bayes");
    let K = null;
    function counts() {
      const p = +base.value / 100, s = +sens.value / 100, f = +fpr.value / 100;
      const F = Math.round(1000 * p), TP = Math.round(F * s), FN = F - TP;
      const FP = Math.round((1000 - F) * f), TN = 1000 - F - FP;
      const exact = (s * p) / (s * p + f * (1 - p) || 1);
      return { F, TP, FN, FP, TN, exact, p, s, f };
    }
    const view = L.canvas(cv, (ctx, w, h, c) => {
      if (!K) return;
      const want = w < 520 ? "460px" : "";
      if (cv.style.height !== want) cv.style.height = want;   // phones: 25 columns × 40 rows needs a taller canvas
      const cols = w < 520 ? 25 : 50, rows = 1000 / cols;
      const cell = Math.min((w - 16) / cols, (h - 16) / rows);
      const x0 = (w - cell * cols) / 2, y0 = (h - cell * rows) / 2, r = cell * 0.36;
      for (let i = 0; i < 1000; i++) {
        const X = x0 + (i % cols + 0.5) * cell, Y = y0 + (Math.floor(i / cols) + 0.5) * cell;
        ctx.beginPath(); ctx.arc(X, Y, r, 0, Math.PI * 2);
        if (i < K.TP) { ctx.fillStyle = c.bad; ctx.fill(); }
        else if (i < K.F) { ctx.beginPath(); ctx.arc(X, Y, r * 0.75, 0, Math.PI * 2); ctx.lineWidth = Math.max(1.2, r * 0.45); ctx.strokeStyle = c.bad; ctx.stroke(); }
        else if (i < K.F + K.FP) { ctx.fillStyle = c.c5; ctx.fill(); }
        else { ctx.fillStyle = c.line; ctx.fill(); }
      }
    });
    function update() {
      K = counts();
      const flagged = K.TP + K.FP;
      $("by-f").textContent = String(K.F);
      $("by-flag").textContent = String(flagged);
      $("by-tp").textContent = `${K.TP} of ${flagged}`;
      $("by-post").textContent = `${(K.exact * 100).toFixed(1)}%`;
      const st = $("by-post-stat");
      st.classList.toggle("good", K.exact > 0.5); st.classList.toggle("bad", K.exact <= 0.5);
      L.challenge(ch, K.exact > 0.5);
      view.redraw();
    }
    [base, sens, fpr].forEach((el) => el.addEventListener("input", update));
    update();
  })();

  /* ---------- Viz 3: softmax ---------- */
  (function softmax() {
    const box = $("sm-rows");
    if (!box) return;
    const WORDS = [{ w: "tea", z: 3 }, { w: "coffee", z: 2 }, { w: "water", z: 1 }, { w: "rain", z: -1 }];
    const tIn = $("sm-temp"), ch = $("ch-softmax");
    const rows = WORDS.map((d, i) => {
      const input = L.h("input", { type: "range", min: "-3", max: "6", step: "0.5", value: String(d.z), "aria-label": `Score for ${d.w}` });
      const z = L.h("span", { class: "z" }, "");
      const bar = L.h("i", {});
      const p = L.h("span", { class: "p" }, "");
      box.append(L.h("div", { class: "sm-row" },
        L.h("span", { class: "w" }, `“${d.w}”`, z),
        input, L.h("div", { class: "bar", role: "presentation" }, bar), p));
      input.addEventListener("input", update);
      return { input, z, bar, p, i };
    });
    function update() {
      const T = +tIn.value;
      const zs = rows.map((r) => +r.input.value);
      const m = Math.max(...zs.map((z) => z / T));
      const e = zs.map((z) => Math.exp(z / T - m));
      const tot = e.reduce((s, x) => s + x, 0);
      const ps = e.map((x) => x / tot);
      rows.forEach((r, i) => {
        r.z.textContent = `score ${zs[i].toFixed(1).replace("-", "−")}`;
        r.bar.style.width = `${(ps[i] * 100).toFixed(1)}%`;
        r.p.textContent = `${(ps[i] * 100).toFixed(1)}%`;
      });
      const top = ps.indexOf(Math.max(...ps));
      $("sm-sum").textContent = `${(ps.reduce((s, x) => s + x, 0) * 100).toFixed(1)}%`;
      $("sm-top").textContent = `“${WORDS[top].w}” ${(ps[top] * 100).toFixed(1)}%`;
      const untouched = zs.every((z, i) => z === WORDS[i].z);
      L.challenge(ch, untouched && ps[0] > 0.9);
    }
    tIn.addEventListener("input", update);
    $("sm-reset").addEventListener("click", () => {
      rows.forEach((r, i) => { r.input.value = String(WORDS[i].z); });
      tIn.value = "1"; L.syncRange(tIn);
      update();
    });
    update();
  })();
})();
