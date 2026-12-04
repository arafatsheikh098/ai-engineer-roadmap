/* Lesson 3 · Classification.
 * (1) Admission test: logistic regression on hours studied + mock test score, trained live
 *     by gradient descent, with probability shading, a threshold slider and a probe student.
 * (2) Mangoes that are good to eat sit in a band of softness: compare logistic regression,
 *     k-nearest neighbours and a decision tree on training vs validation accuracy. */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L) return;
  const $ = (id) => document.getElementById(id);
  const sig = L.sigmoid;
  const setText = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  const setCls = (id, good, bad) => { const el = $(id); if (el) { el.classList.toggle("good", !!good); el.classList.toggle("bad", !!bad); } };
  const pct = (v) => Math.round(v * 100) + "%";

  /* ================= (1) logistic regression + threshold ================= */
  (function logistic() {
    const cv = $("cl-canvas");
    if (!cv) return;
    const tIn = $("cl-t"), trainBtn = $("cl-train"), ch = $("ch-cl");
    // 40 illustrative students: u = hours/10, v = mock score/100, y = 1 passed
    const D = [];
    (function make() {
      const r = L.rng(16);
      for (let i = 0; i < 40; i++) {
        const h = r.range(0.5, 9.5), m = r.range(15, 95);
        const z = 0.9 * (h - 5) + 0.09 * (m - 55);
        D.push({ u: h / 10, v: m / 100, y: r() < sig(z * 1.3) ? 1 : 0 });
      }
    })();
    const START = { a: 2, b: -6, c: 1 };
    let P = { ...START }, t = 0.5, epochs = 0, anim = 0, geom = null, probe = { u: 0.6, v: 0.7 };

    const prob = (u, v) => sig(P.a * u + P.b * v + P.c);
    function stats() {
      let tp = 0, fp = 0, fn = 0, tn = 0, ll = 0;
      D.forEach((d) => {
        const p = prob(d.u, d.v), yes = p >= t;
        ll -= Math.log(Math.min(1 - 1e-12, Math.max(1e-12, d.y ? p : 1 - p)));
        if (d.y) yes ? tp++ : fn++; else yes ? fp++ : tn++;
      });
      return { tp, fp, fn, tn, ll: ll / D.length, acc: (tp + tn) / D.length, pos: tp + fn };
    }
    function gdSteps(n) {
      for (let s = 0; s < n; s++) {
        let ga = 0, gb = 0, gc = 0;
        D.forEach((d) => { const e = prob(d.u, d.v) - d.y; ga += e * d.u; gb += e * d.v; gc += e; });
        P.a -= (3 * ga) / D.length; P.b -= (3 * gb) / D.length; P.c -= (3 * gc) / D.length;
      }
      epochs += n;
    }

    function draw(ctx, w, h, c) {
      const narrow = w < 460;
      const pad = narrow ? { l: 42, r: 10, t: 28, b: 42 } : { l: 52, r: 16, t: 28, b: 44 };
      const x0 = pad.l, y0 = pad.t, x1 = w - pad.r, y1 = h - pad.b;
      const sx = L.scale([0, 10], [x0, x1]), sy = L.scale([0, 100], [y1, y0]);
      geom = { sx, sy, x0, y0, x1, y1 };
      // probability shading
      const cell = 7;
      for (let px = x0; px < x1; px += cell) {
        for (let py = y0; py < y1; py += cell) {
          const p = prob(sx.invert(px + cell / 2) / 10, sy.invert(py + cell / 2) / 100);
          const yes = p >= t, strength = yes ? (p - t) / (1 - t || 1) : (t - p) / (t || 1);
          ctx.fillStyle = L.alpha(yes ? c.c3 : c.c2, 0.05 + 0.22 * Math.min(1, strength));
          ctx.fillRect(px, py, cell, cell);
        }
      }
      L.axes(ctx, w, h, c, { x: [0, 10], y: [0, 100], pad, ticks: 5, xLabel: "Hours studied per day", yLabel: "Mock test score" });
      ctx.save();
      ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
      // boundary where p = threshold:  a·u + b·v + c = logit(t)
      const lg = Math.log(t / (1 - t));
      const line = (k, col, width, dash) => {
        ctx.strokeStyle = col; ctx.lineWidth = width; ctx.setLineDash(dash);
        ctx.beginPath();
        if (Math.abs(P.b) > 1e-6) {
          const vAt = (u) => (k - P.c - P.a * u) / P.b;
          ctx.moveTo(sx(0), sy(100 * vAt(0))); ctx.lineTo(sx(10), sy(100 * vAt(1)));
        } else if (Math.abs(P.a) > 1e-6) {
          const u = (k - P.c) / P.a; ctx.moveTo(sx(10 * u), y0); ctx.lineTo(sx(10 * u), y1);
        }
        ctx.stroke(); ctx.setLineDash([]);
      };
      if (Math.abs(t - 0.5) > 0.005) line(0, L.alpha(c.ink, 0.45), 1.5, [5, 5]);
      line(lg, c.ink, 2.5, []);
      // students
      D.forEach((d) => {
        const X = sx(d.u * 10), Y = sy(d.v * 100), yes = prob(d.u, d.v) >= t, wrong = yes !== !!d.y;
        ctx.beginPath(); ctx.arc(X, Y, narrow ? 5.5 : 6.5, 0, Math.PI * 2);
        ctx.fillStyle = d.y ? c.c3 : c.c2; ctx.fill();
        ctx.strokeStyle = wrong ? c.ink : c.surface; ctx.lineWidth = wrong ? 2.5 : 1.5; ctx.stroke();
      });
      // probe student
      const PX = sx(probe.u * 10), PY = sy(probe.v * 100), pp = prob(probe.u, probe.v);
      ctx.fillStyle = c.c5; ctx.strokeStyle = c.ink; ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 ? 5 : 11, an = -Math.PI / 2 + (i * Math.PI) / 5;
        ctx.lineTo(PX + rr * Math.cos(an), PY + rr * Math.sin(an));
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      const txt = `${pct(pp)} pass`;
      ctx.font = `700 12px ${c.font}`;
      const tw = ctx.measureText(txt).width + 12, bx = L.clamp(PX + 14, x0 + 2, x1 - tw - 2), by = L.clamp(PY - 11, y0 + 2, y1 - 24);
      ctx.fillStyle = L.alpha(c.surface, 0.92); ctx.fillRect(bx, by, tw, 22);
      ctx.fillStyle = c.ink; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(txt, bx + 6, by + 11);
      ctx.restore();
      ctx.font = `600 12px ${c.font}`; ctx.textBaseline = "middle"; ctx.textAlign = "left";
      ctx.fillStyle = c.c3; ctx.fillText("● passed", x0 + 4, 14);
      ctx.fillStyle = c.c2; ctx.fillText("● failed", x0 + 74, 14);
      ctx.fillStyle = c.ink2; ctx.textAlign = "right";
      ctx.fillText(narrow ? "━ boundary" : `━ boundary at p = ${t.toFixed(2)}`, x1, 14);
    }
    const view = L.canvas(cv, draw);

    function update() {
      const s = stats();
      setText("cl-epochs", String(epochs));
      setText("cl-ll", s.ll.toFixed(3));
      setText("cl-acc", pct(s.acc));
      setText("cl-fp", String(s.fp));
      setText("cl-tp", `${s.tp} of ${s.pos}`);
      setText("cl-probe", `${(probe.u * 10).toFixed(1)} h, ${Math.round(probe.v * 100)} marks → ${pct(prob(probe.u, probe.v))}`);
      setCls("cl-ll-stat", s.ll < 0.35, s.ll > 0.7);
      setCls("cl-fp-stat", s.fp === 0, s.fp > 4);
      setCls("cl-tp-stat", s.tp * 2 >= s.pos, s.tp * 4 < s.pos);
      L.challenge(ch, s.ll < 0.4 && s.fp === 0 && s.tp * 2 >= s.pos);
      view.redraw();
    }
    function stopTrain() { cancelAnimationFrame(anim); anim = 0; if (trainBtn) trainBtn.textContent = "▶ Train (gradient descent)"; }
    function train() {
      if (anim) { stopTrain(); return; }
      if (L.reducedMotion()) { gdSteps(3000); update(); return; }
      if (trainBtn) trainBtn.textContent = "⏸ Pause";
      let frames = 0;
      const run = () => {
        gdSteps(epochs < 300 ? 10 : 60); update();
        if (++frames < 70) anim = requestAnimationFrame(run); else stopTrain();
      };
      anim = requestAnimationFrame(run);
    }
    const place = (p) => {
      if (!geom || p.x < geom.x0 || p.x > geom.x1 || p.y < geom.y0 || p.y > geom.y1) return;
      probe = { u: geom.sx.invert(p.x) / 10, v: geom.sy.invert(p.y) / 100 };
      update();
    };
    L.pointer(cv, { down: place, move(p, e, isDown) { cv.style.cursor = "crosshair"; if (isDown) place(p); } });
    if (trainBtn) trainBtn.addEventListener("click", train);
    const rs = $("cl-reset");
    if (rs) rs.addEventListener("click", () => { stopTrain(); P = { ...START }; epochs = 0; update(); });
    if (tIn) tIn.addEventListener("input", () => { t = +tIn.value; update(); });
    update();
  })();

  /* ================= (2) three kinds of classifier ================= */
  (function compare() {
    const cv = $("cm-canvas");
    if (!cv) return;
    const modelSel = $("cm-model"), kIn = $("cm-k"), dIn = $("cm-depth"), ch = $("ch-cm");
    // x = days since picking (0–10), y = softness (0–10). Good to eat = a band of softness.
    const D = [];
    (function make() {
      const r = L.rng(3);
      for (let i = 0; i < 90; i++) {
        const x = r.range(0.3, 9.7), y = r.range(0.3, 9.7);
        const lo = 2.6 + 0.15 * x, hi = 6.4 + 0.15 * x;
        let good = y > lo && y < hi;
        if (r() < 0.06) good = !good;   // a few odd mangoes
        D.push({ x, y, c: good ? 1 : 0, val: i >= 60 });
      }
    })();
    const TR = D.filter((d) => !d.val), VA = D.filter((d) => d.val);

    function fitLogistic() {
      let a = 0, b = 0, c0 = 0;
      for (let s = 0; s < 4000; s++) {
        let ga = 0, gb = 0, gc = 0;
        TR.forEach((d) => { const e = sig((a * d.x) / 10 + (b * d.y) / 10 + c0) - d.c; ga += (e * d.x) / 10; gb += (e * d.y) / 10; gc += e; });
        a -= (2 * ga) / TR.length; b -= (2 * gb) / TR.length; c0 -= (2 * gc) / TR.length;
      }
      return (x, y) => (sig((a * x) / 10 + (b * y) / 10 + c0) >= 0.5 ? 1 : 0);
    }
    const LOGI = fitLogistic();
    function fitKnn(k) {
      return (x, y) => {
        const near = TR.map((d) => ({ d: (d.x - x) ** 2 + (d.y - y) ** 2, c: d.c })).sort((p, q) => p.d - q.d).slice(0, k);
        return near.filter((q) => q.c).length * 2 > k ? 1 : 0;
      };
    }
    const gini = (S) => { if (!S.length) return 0; const p = S.filter((d) => d.c).length / S.length; return 2 * p * (1 - p); };
    function fitTree(depth) {
      const splits = [];
      function build(S, dpt, box) {
        const p = S.filter((q) => q.c).length / S.length;
        const leaf = { leaf: true, c: p >= 0.5 ? 1 : 0 };
        if (dpt === 0 || S.length < 4 || p === 0 || p === 1) return leaf;
        let best = null;
        for (const f of ["x", "y"]) {
          const vals = [...new Set(S.map((q) => q[f]))].sort((a, b) => a - b);
          for (let i = 1; i < vals.length; i++) {
            const th = (vals[i - 1] + vals[i]) / 2;
            const Lf = S.filter((q) => q[f] < th), Rt = S.filter((q) => q[f] >= th);
            const g = (Lf.length * gini(Lf) + Rt.length * gini(Rt)) / S.length;
            if (!best || g < best.g - 1e-12) best = { g, f, th, Lf, Rt };
          }
        }
        if (!best || best.g >= gini(S) - 1e-9) return leaf;
        splits.push({ f: best.f, th: best.th, box: { ...box } });
        const lb = { ...box }, rb = { ...box };
        if (best.f === "x") { lb.x1 = best.th; rb.x0 = best.th; } else { lb.y1 = best.th; rb.y0 = best.th; }
        return { f: best.f, th: best.th, l: build(best.Lf, dpt - 1, lb), r: build(best.Rt, dpt - 1, rb) };
      }
      const root = build(TR, depth, { x0: 0, x1: 10, y0: 0, y1: 10 });
      const f = (x, y) => { let n = root; while (!n.leaf) n = (n.f === "x" ? x : y) < n.th ? n.l : n.r; return n.c; };
      f.splits = splits;
      return f;
    }

    let model = LOGI, kind = "logistic";
    const acc = (S) => S.filter((d) => model(d.x, d.y) === d.c).length / S.length;

    function draw(ctx, w, h, c) {
      const narrow = w < 460;
      const pad = narrow ? { l: 40, r: 10, t: 28, b: 42 } : { l: 50, r: 16, t: 28, b: 44 };
      const x0 = pad.l, y0 = pad.t, x1 = w - pad.r, y1 = h - pad.b;
      const sx = L.scale([0, 10], [x0, x1]), sy = L.scale([0, 10], [y1, y0]);
      const cell = 6;
      for (let px = x0; px < x1; px += cell) {
        for (let py = y0; py < y1; py += cell) {
          const yes = model(sx.invert(px + cell / 2), sy.invert(py + cell / 2));
          ctx.fillStyle = L.alpha(yes ? c.c3 : c.c2, c.dark ? 0.2 : 0.14);
          ctx.fillRect(px, py, cell, cell);
        }
      }
      L.axes(ctx, w, h, c, { x: [0, 10], y: [0, 10], pad, ticks: 5, xLabel: "Days since picking", yLabel: "Softness (hard → soft)" });
      ctx.save();
      ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
      if (kind === "tree" && model.splits) {
        ctx.strokeStyle = L.alpha(c.ink, 0.7); ctx.lineWidth = 1.5;
        model.splits.forEach((s) => {
          ctx.beginPath();
          if (s.f === "x") { ctx.moveTo(sx(s.th), sy(s.box.y0)); ctx.lineTo(sx(s.th), sy(s.box.y1)); }
          else { ctx.moveTo(sx(s.box.x0), sy(s.th)); ctx.lineTo(sx(s.box.x1), sy(s.th)); }
          ctx.stroke();
        });
      }
      D.forEach((d) => {
        const X = sx(d.x), Y = sy(d.y), col = d.c ? c.c3 : c.c2;
        ctx.beginPath(); ctx.arc(X, Y, narrow ? 4.5 : 5.5, 0, Math.PI * 2);
        if (d.val) { ctx.fillStyle = c.surface; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.stroke(); }
        else { ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = c.surface; ctx.lineWidth = 1.2; ctx.stroke(); }
      });
      ctx.restore();
      ctx.font = `600 12px ${c.font}`; ctx.textBaseline = "middle"; ctx.textAlign = "left";
      ctx.fillStyle = c.c3; ctx.fillText("● good to eat", x0 + 4, 14);
      ctx.fillStyle = c.c2; ctx.fillText("● not (unripe or overripe)", x0 + 98, 14);
      if (!narrow) { ctx.fillStyle = c.ink2; ctx.textAlign = "right"; ctx.fillText("filled = train · hollow = validation", x1, 14); }
    }
    const view = L.canvas(cv, draw);

    function update() {
      kind = modelSel ? modelSel.value : "logistic";
      const k = kIn ? +kIn.value : 5, dep = dIn ? +dIn.value : 3;
      if (kIn) kIn.disabled = kind !== "knn";
      if (dIn) dIn.disabled = kind !== "tree";
      model = kind === "knn" ? fitKnn(k) : kind === "tree" ? fitTree(dep) : LOGI;
      const a1 = acc(TR), a2 = acc(VA);
      setText("cm-train", pct(a1));
      setText("cm-val", pct(a2));
      setText("cm-gap", (a1 - a2 >= 0 ? "+" : "") + Math.round((a1 - a2) * 100) + " points");
      setCls("cm-val-stat", a2 >= 0.9, a2 < 0.7);
      setCls("cm-gap-stat", false, a1 - a2 >= 0.08);
      L.challenge(ch, a2 >= 0.9);
      view.redraw();
    }
    [modelSel, kIn, dIn].forEach((el) => el && el.addEventListener("input", update));
    if (modelSel) modelSel.addEventListener("change", update);
    update();
  })();
})();
