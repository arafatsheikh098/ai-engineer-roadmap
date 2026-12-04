/* Lesson 5 · Metrics.
 * (1) bKash-style fraud scores with a draggable threshold, a confusion matrix drawn as one dot
 *     per transaction, live accuracy / precision / recall / F1, and a "lazy model" for the
 *     imbalance trap. (2) ROC curve linked to the same threshold (Detailed mode).
 * (3) Regression metrics: drag a test ride's real fare and watch MAE, RMSE and R² react. */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L) return;
  const $ = (id) => document.getElementById(id);
  const setText = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  const setCls = (id, good, bad) => { const el = $(id); if (el) { el.classList.toggle("good", !!good); el.classList.toggle("bad", !!bad); } };
  const pct = (v) => (v == null || !isFinite(v) ? "–" : (v * 100).toFixed(1).replace(".0", "") + "%");

  /* ================= (1) + (2) classification metrics ================= */
  (function classify() {
    const scoresCv = $("mt-scores"), matrixCv = $("mt-matrix"), rocCv = $("mt-roc");
    if (!scoresCv || !matrixCv) return;
    const tIn = $("mt-t"), dataSel = $("mt-data"), ch = $("ch-mt"), chRoc = $("ch-roc");

    // illustrative scores = sigmoid(class mean + noise); "practice" overlaps more
    function gen(seed, n, nf, mu0, mu1, sd) {
      const r = L.rng(seed), jr = L.rng(seed + 7), D = [];
      for (let i = 0; i < n; i++) { const f = i < nf; D.push({ f, s: L.sigmoid((f ? mu1 : mu0) + r.normal() * sd), j: jr() }); }
      return D;
    }
    const SETS = { practice: gen(51, 200, 20, -1.5, 1.0, 1.2), real: gen(1, 1000, 10, -2.4, 1.2, 1.1) };
    function aucOf(D) {
      const P = D.filter((d) => d.f), N = D.filter((d) => !d.f);
      let c = 0;
      P.forEach((p) => N.forEach((n) => { c += p.s > n.s ? 1 : p.s === n.s ? 0.5 : 0; }));
      return c / (P.length * N.length);
    }
    const AUC = { practice: aucOf(SETS.practice), real: aucOf(SETS.real) };
    let key = "practice", t = 0.5;
    const data = () => SETS[key];
    function counts(th) {
      let tp = 0, fp = 0, fn = 0, tn = 0;
      data().forEach((d) => { const fl = d.s >= th; if (d.f) fl ? tp++ : fn++; else fl ? fp++ : tn++; });
      return { tp, fp, fn, tn };
    }

    let sGeom = null;
    function drawScores(ctx, w, h, c) {
      const pad = { l: 14, r: 14, t: 28, b: 34 };
      const sx = (s) => pad.l + s * (w - pad.l - pad.r);
      sx.invert = (X) => (X - pad.l) / (w - pad.l - pad.r);
      sGeom = { sx };
      const mid = pad.t + (h - pad.t - pad.b) * 0.36;
      const bands = { fraud: [pad.t + 4, mid - 6], honest: [mid + 6, h - pad.b - 4] };
      ctx.fillStyle = L.alpha(c.bad, c.dark ? 0.12 : 0.08);
      ctx.fillRect(sx(t), pad.t, w - pad.r - sx(t), h - pad.t - pad.b);
      ctx.strokeStyle = c.line; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(pad.l, mid); ctx.lineTo(w - pad.r, mid); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(pad.l, h - pad.b); ctx.lineTo(w - pad.r, h - pad.b); ctx.stroke();
      ctx.fillStyle = c.muted; ctx.font = `11px ${c.font}`; ctx.textBaseline = "top";
      [0, 0.25, 0.5, 0.75, 1].forEach((v) => { ctx.textAlign = v === 0 ? "left" : v === 1 ? "right" : "center"; ctx.fillText(String(v), sx(v), h - pad.b + 5); });
      ctx.fillStyle = c.ink2; ctx.textAlign = "center"; ctx.font = `12px ${c.font}`; ctx.textBaseline = "bottom";
      ctx.fillText("model's fraud score →", w / 2, h - 2);
      ctx.font = `700 11px ${c.font}`; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillStyle = c.c2; ctx.fillText("FRAUD", pad.l + 2, pad.t + 4);
      ctx.fillStyle = c.c1; ctx.fillText("HONEST", pad.l + 2, mid + 8);
      const big = key === "practice";
      data().forEach((d) => {
        const [y0, y1] = d.f ? bands.fraud : bands.honest;
        const X = sx(d.s), Y = y0 + d.j * (y1 - y0), flagged = d.s >= t;
        ctx.beginPath(); ctx.arc(X, Y, d.f ? 5 : big ? 3.2 : 2.1, 0, Math.PI * 2);
        ctx.fillStyle = L.alpha(d.f ? c.c2 : c.c1, flagged ? 1 : 0.4); ctx.fill();
        if (d.f) { ctx.strokeStyle = flagged ? c.ink : c.surface; ctx.lineWidth = 1.2; ctx.stroke(); }
      });
      const X = sx(t);
      ctx.strokeStyle = c.ink; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(X, pad.t - 4); ctx.lineTo(X, h - pad.b); ctx.stroke();
      ctx.fillStyle = c.ink;
      ctx.beginPath(); ctx.moveTo(X - 7, pad.t - 13); ctx.lineTo(X + 7, pad.t - 13); ctx.lineTo(X, pad.t - 4); ctx.closePath(); ctx.fill();
      ctx.font = `600 11px ${c.font}`; ctx.textBaseline = "middle";
      const right = X > w - 100;
      ctx.textAlign = right ? "right" : "left";
      ctx.fillText(t > 0.995 ? "flag nothing" : "blocked →", X + (right ? -10 : 10), pad.t - 11);
    }
    const scoresView = L.canvas(scoresCv, drawScores);

    function drawMatrix(ctx, w, h, c) {
      const q = counts(t), n = data().length;
      const head = 18, gap = 6, padL = 4, padT = 20;
      const cw = (w - padL * 2 - gap) / 2, chh = (h - padT - 18 - gap) / 2;
      const cells = [
        { r: 0, k: 0, n: q.tp, fraud: true, ok: true, label: "✓ Caught fraud (TP)" },
        { r: 0, k: 1, n: q.fn, fraud: true, ok: false, label: "✗ Missed fraud (FN)" },
        { r: 1, k: 0, n: q.fp, fraud: false, ok: false, label: "✗ False alarm (FP)" },
        { r: 1, k: 1, n: q.tn, fraud: false, ok: true, label: "✓ Let honest through (TN)" },
      ];
      const negs = data().filter((d) => !d.f).length;
      const areaW = cw - 12, areaH = chh - head - 10;
      let pitch = Math.floor(Math.sqrt((areaW * areaH) / Math.max(1, negs)) * 10) / 10;
      while (pitch > 2 && Math.floor(areaW / pitch) * Math.floor(areaH / pitch) < negs) pitch -= 0.1;
      pitch = L.clamp(pitch, 2, 12);
      ctx.font = `600 11px ${c.font}`; ctx.fillStyle = c.muted; ctx.textBaseline = "middle"; ctx.textAlign = "center";
      ctx.fillText("model blocked", padL + cw / 2, 9); ctx.fillText("model let through", padL + cw + gap + cw / 2, 9);
      cells.forEach((cell) => {
        const x0 = padL + cell.k * (cw + gap), y0 = padT + cell.r * (chh + gap);
        ctx.fillStyle = L.alpha(cell.ok ? c.good : c.bad, c.dark ? 0.14 : 0.09);
        ctx.strokeStyle = L.alpha(cell.ok ? c.good : c.bad, 0.6); ctx.lineWidth = 1.2;
        ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x0, y0, cw, chh, 8); else ctx.rect(x0, y0, cw, chh); ctx.fill(); ctx.stroke();
        ctx.fillStyle = c.ink; ctx.font = `600 ${cw < 170 ? 10 : 11}px ${c.font}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
        ctx.fillText(cw < 200 ? cell.label.replace(/ \(.*\)/, "") : cell.label, x0 + 7, y0 + 11);
        ctx.textAlign = "right"; ctx.font = `700 12px ${c.mono}`;
        ctx.fillText(`${cell.n}`, x0 + cw - 7, y0 + 11);
        const cols = Math.max(1, Math.floor(areaW / pitch)), rad = Math.max(0.9, pitch * 0.38);
        ctx.fillStyle = cell.fraud ? c.c2 : c.c1;
        for (let i = 0; i < cell.n; i++) {
          const X = x0 + 6 + (i % cols) * pitch + pitch / 2, Y = y0 + head + 4 + Math.floor(i / cols) * pitch + pitch / 2;
          if (Y > y0 + chh - 2) break;
          ctx.beginPath(); ctx.arc(X, Y, rad, 0, Math.PI * 2); ctx.fill();
        }
      });
      ctx.font = `600 10px ${c.font}`; ctx.fillStyle = c.muted; ctx.textAlign = "right"; ctx.textBaseline = "bottom";
      ctx.fillText(`${n} transactions · top row = really fraud, bottom row = really honest`, w - 4, h - 1);
    }
    const matrixView = L.canvas(matrixCv, drawMatrix);

    const TS = Array.from({ length: 101 }, (_, i) => i / 100);
    let rocGeom = null;
    function rocPoint(th) { const q = counts(th); return { fpr: q.fp / Math.max(1, q.fp + q.tn), tpr: q.tp / Math.max(1, q.tp + q.fn) }; }
    function drawRoc(ctx, w, h, c) {
      const narrow = w < 460;
      const side = Math.min(w - (narrow ? 50 : 70), h - 82);
      const pad = { l: (w - side) / 2 + 10, r: (w - side) / 2 - 10, t: 40, b: h - 40 - side };
      const ax = L.axes(ctx, w, h, c, { x: [0, 1], y: [0, 1], pad, ticks: 4, xLabel: "Honest blocked (FPR)", yLabel: "Fraud caught (TPR)" });
      rocGeom = ax;
      const { sx, sy } = ax;
      ctx.setLineDash([5, 5]); ctx.strokeStyle = c.muted; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(sx(0), sy(0)); ctx.lineTo(sx(1), sy(1)); ctx.stroke(); ctx.setLineDash([]);
      const D = data().slice().sort((a, b) => b.s - a.s);
      const P = D.filter((d) => d.f).length, N = D.length - P;
      const trace = () => { let tp = 0, fp = 0; ctx.moveTo(sx(0), sy(0)); D.forEach((d) => { if (d.f) tp++; else fp++; ctx.lineTo(sx(fp / N), sy(tp / P)); }); };
      ctx.beginPath(); trace(); ctx.lineTo(sx(1), sy(0)); ctx.closePath();
      ctx.fillStyle = L.alpha(c.c4, 0.12); ctx.fill();
      ctx.beginPath(); trace(); ctx.strokeStyle = c.c4; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.strokeStyle = L.alpha(c.good, 0.8); ctx.setLineDash([3, 3]); ctx.lineWidth = 1.2;
      ctx.strokeRect(sx(0), sy(1), sx(0.1) - sx(0), sy(0.9) - sy(1)); ctx.setLineDash([]);
      const p = rocPoint(t);
      ctx.beginPath(); ctx.arc(sx(p.fpr), sy(p.tpr), 8, 0, Math.PI * 2);
      ctx.fillStyle = c.c2; ctx.fill(); ctx.strokeStyle = c.surface; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.font = `600 12px ${c.font}`; ctx.fillStyle = c.c4; ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(`AUC = ${AUC[key].toFixed(3)}`, sx(0.45), sy(0.25));
      ctx.fillStyle = c.muted; ctx.font = `11px ${c.font}`;
      ctx.fillText("coin flip", sx(0.62), sy(0.55));
    }
    const rocView = rocCv ? L.canvas(rocCv, drawRoc) : null;

    function setT(v) { t = L.clamp(Math.round(v * 100) / 100, 0, 1); if (tIn) { tIn.value = String(t); L.syncRange(tIn); } update(); }
    function update() {
      const q = counts(t), n = data().length;
      const acc = (q.tp + q.tn) / n;
      const prec = q.tp + q.fp ? q.tp / (q.tp + q.fp) : null;
      const rec = q.tp / Math.max(1, q.tp + q.fn);
      const f1 = prec && rec ? (2 * prec * rec) / (prec + rec) : 0;
      setText("mt-acc", pct(acc));
      setText("mt-prec", prec == null ? "– (nothing blocked)" : pct(prec));
      setText("mt-rec", pct(rec));
      setText("mt-f1", f1.toFixed(2));
      setCls("mt-prec-stat", prec != null && prec >= 0.5, prec != null && prec < 0.25);
      setCls("mt-rec-stat", rec >= 0.8, rec < 0.5);
      const p = rocPoint(t);
      setText("mt-tpr", pct(p.tpr)); setText("mt-fpr", pct(p.fpr)); setText("mt-auc", AUC[key].toFixed(3));
      L.challenge(ch, key === "real" && rec >= 0.8 && prec != null && prec >= 0.5);
      L.challenge(chRoc, p.tpr >= 0.9 && p.fpr <= 0.1);
      scoresView.redraw(); matrixView.redraw(); if (rocView) rocView.redraw();
    }
    L.pointer(scoresCv, {
      down(p) { if (sGeom) setT(sGeom.sx.invert(p.x)); },
      move(p, e, isDown) { scoresCv.style.cursor = "ew-resize"; if (isDown && sGeom) setT(sGeom.sx.invert(p.x)); },
    });
    if (rocCv) {
      const pick = (p) => {
        if (!rocGeom) return;
        const fx = rocGeom.sx.invert(p.x), fy = rocGeom.sy.invert(p.y);
        let best = t, bd = Infinity;
        TS.forEach((th) => { const q = rocPoint(th), d = (q.fpr - fx) ** 2 + (q.tpr - fy) ** 2; if (d < bd - 1e-12) { bd = d; best = th; } });
        setT(best);
      };
      L.pointer(rocCv, { down: pick, move(p, e, isDown) { if (isDown) pick(p); } });
    }
    if (tIn) tIn.addEventListener("input", () => { t = +tIn.value; update(); });
    if (dataSel) dataSel.addEventListener("change", () => { key = dataSel.value; update(); });
    const lazy = $("mt-lazy"), rs = $("mt-reset");
    if (lazy) lazy.addEventListener("click", () => setT(1));
    if (rs) rs.addEventListener("click", () => setT(0.5));
    update();
  })();

  /* ================= (3) regression metrics ================= */
  (function regress() {
    const cv = $("rm-canvas");
    if (!cv) return;
    const baseBox = $("rm-base"), ch = $("ch-rm");
    const KM = [0.8, 1.2, 1.8, 2.2, 2.7, 3.1, 3.6, 4.4];
    const ACT0 = [38, 40, 57, 60, 76, 78, 94, 103];
    let act = ACT0.slice(), drag = -1, geom = null;
    const model = (km) => 19.7 * km + 18.9;   // the fare line from the Regression lesson
    const mean = () => act.reduce((a, b) => a + b, 0) / act.length;
    const pred = (i) => (baseBox && baseBox.checked ? mean() : model(KM[i]));

    function stats() {
      const e = act.map((y, i) => pred(i) - y), m = mean();
      const mae = e.reduce((a, b) => a + Math.abs(b), 0) / e.length;
      const sse = e.reduce((a, b) => a + b * b, 0);
      const sst = act.reduce((a, y) => a + (y - m) ** 2, 0);
      return { mae, rmse: Math.sqrt(sse / e.length), r2: 1 - sse / sst };
    }

    function draw(ctx, w, h, c) {
      const narrow = w < 460;
      const pad = narrow ? { l: 40, r: 10, t: 28, b: 42 } : { l: 50, r: 16, t: 28, b: 44 };
      const ax = L.axes(ctx, w, h, c, { x: [0, 5], y: [0, 200], pad, ticks: 5, xLabel: "Distance (km)", yLabel: "Fare (৳)" });
      geom = ax;
      const { sx, sy } = ax;
      ctx.save();
      ctx.beginPath(); ctx.rect(pad.l, pad.t, w - pad.l - pad.r, h - pad.t - pad.b); ctx.clip();
      ctx.strokeStyle = c.c1; ctx.lineWidth = 3; ctx.beginPath();
      if (baseBox && baseBox.checked) { ctx.moveTo(sx(0), sy(mean())); ctx.lineTo(sx(5), sy(mean())); }
      else { ctx.moveTo(sx(0), sy(model(0))); ctx.lineTo(sx(5), sy(model(5))); }
      ctx.stroke();
      act.forEach((y, i) => {
        const X = sx(KM[i]), Y = sy(y), Yp = sy(pred(i)), big = Math.abs(y - pred(i)) > 25;
        ctx.strokeStyle = big ? c.bad : c.c2; ctx.lineWidth = big ? 3 : 2;
        ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X, Yp); ctx.stroke();
      });
      act.forEach((y, i) => {
        ctx.beginPath(); ctx.arc(sx(KM[i]), sy(y), i === drag ? 9 : 7, 0, Math.PI * 2);
        ctx.fillStyle = c.ink; ctx.fill(); ctx.strokeStyle = c.surface; ctx.lineWidth = 2; ctx.stroke();
      });
      ctx.restore();
      ctx.font = `600 12px ${c.font}`; ctx.textBaseline = "middle"; ctx.textAlign = "left";
      ctx.fillStyle = c.c1;
      ctx.fillText(baseBox && baseBox.checked ? `━ always guess the average (৳${mean().toFixed(0)})` : "━ model: fare = 19.7 × km + 18.9", pad.l + 4, 14);
      if (!narrow) { ctx.fillStyle = c.ink2; ctx.textAlign = "right"; ctx.fillText("● real fare of a test ride", w - pad.r, 14); }
    }
    const view = L.canvas(cv, draw);

    function update() {
      const s = stats();
      setText("rm-mae", "৳" + s.mae.toFixed(1));
      setText("rm-rmse", "৳" + s.rmse.toFixed(1));
      setText("rm-ratio", (s.rmse / Math.max(1e-9, s.mae)).toFixed(2) + "×");
      setText("rm-r2", s.r2.toFixed(3));
      setCls("rm-r2-stat", s.r2 >= 0.9, s.r2 < 0.5);
      setCls("rm-ratio-stat", s.rmse >= 2 * s.mae, false);
      L.challenge(ch, !(baseBox && baseBox.checked) && s.rmse >= 2 * s.mae);
      view.redraw();
    }
    const hit = (p) => {
      if (!geom) return -1;
      let bi = -1, bd = 22 * 22;
      act.forEach((y, i) => { const d = (geom.sx(KM[i]) - p.x) ** 2 + (geom.sy(y) - p.y) ** 2; if (d < bd) { bd = d; bi = i; } });
      return bi;
    };
    L.pointer(cv, {
      down(p) { drag = hit(p); view.redraw(); },
      move(p, e, isDown) {
        if (isDown && drag >= 0) { act[drag] = Math.round(L.clamp(geom.sy.invert(p.y), 5, 195)); update(); return; }
        cv.style.cursor = hit(p) >= 0 ? "ns-resize" : "default";
      },
      up() { drag = -1; view.redraw(); },
    });
    if (baseBox) baseBox.addEventListener("change", update);
    const out = $("rm-outlier");
    if (out) out.addEventListener("click", () => { act = ACT0.slice(); act[5] = 175; update(); });
    const rs = $("rm-reset");
    if (rs) rs.addEventListener("click", () => { act = ACT0.slice(); update(); });
    update();
  })();
})();
