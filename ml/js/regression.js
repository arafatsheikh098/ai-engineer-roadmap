/* Lesson 2 · Regression.
 * (1) Rickshaw fare vs distance: draggable rides, slope/intercept sliders, squared errors
 *     drawn as real squares, and a linked "error map" over (slope, intercept) where
 *     gradient descent walks downhill step by step.
 * (2) More than one feature: toggle distance / waiting time / rain / a useless feature,
 *     fit by least squares on 10 training rides and score on 6 validation rides. */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L) return;
  const $ = (id) => document.getElementById(id);
  const setText = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  const setCls = (id, good, bad) => { const el = $(id); if (el) { el.classList.toggle("good", !!good); el.classList.toggle("bad", !!bad); } };

  /* ================= (1) line + error map + gradient descent ================= */
  (function lineFit() {
    const cv = $("rg-canvas"), mapCv = $("rg-map");
    if (!cv || !mapCv) return;
    const START = [[0.5, 30], [1, 40], [1.5, 45], [2, 60], [3, 75], [4, 100]];
    const X_RANGE = [0, 5], Y_RANGE = [0, 125], W_RANGE = [0, 40], B_RANGE = [0, 60];
    const W0 = 10, B0 = 40;
    const wIn = $("rg-w"), bIn = $("rg-b"), lrSel = $("rg-lr"), runBtn = $("rg-run"), ch = $("ch-rg");
    let pts = START.map(([x, y]) => ({ x, y }));
    let w = W0, b = B0, drag = -1, hover = -1, geom = null, mapGeom = null;
    let path = [], timer = 0, steps = 0, state = "ready";
    let doneByHand = false, sawBlowUp = false;

    const mse = (W, B) => pts.reduce((s, p) => s + (W * p.x + B - p.y) ** 2, 0) / pts.length;
    function best() {
      const n = pts.length;
      const mx = pts.reduce((s, p) => s + p.x, 0) / n, my = pts.reduce((s, p) => s + p.y, 0) / n;
      let sxy = 0, sxx = 0;
      pts.forEach((p) => { sxy += (p.x - mx) * (p.y - my); sxx += (p.x - mx) ** 2; });
      const W = sxx > 1e-9 ? sxy / sxx : 0;
      return { w: W, b: my - W * mx };
    }
    function grad(W, B) {
      let gw = 0, gb = 0;
      pts.forEach((p) => { const e = W * p.x + B - p.y; gw += e * p.x; gb += e; });
      return [(2 * gw) / pts.length, (2 * gb) / pts.length];
    }
    const fmtBig = (v) => (!isFinite(v) || Math.abs(v) > 1e6 ? "huge" : v.toFixed(2));

    /* ---- left: rides and the line ---- */
    function draw(ctx, wd, ht, c) {
      const narrow = wd < 400;
      const pad = narrow ? { l: 40, r: 10, t: 28, b: 40 } : { l: 50, r: 14, t: 28, b: 44 };
      const ax = L.axes(ctx, wd, ht, c, { x: X_RANGE, y: Y_RANGE, pad, ticks: 5, xLabel: "Distance (km)", yLabel: "Fare (৳)" });
      geom = ax;
      const { sx, sy } = ax;
      ctx.save();
      ctx.beginPath(); ctx.rect(pad.l, pad.t, wd - pad.l - pad.r, ht - pad.t - pad.b); ctx.clip();
      pts.forEach((p, i) => {
        const X = sx(p.x), Y = sy(p.y), Yh = sy(w * p.x + b), side = Math.abs(Y - Yh);
        if (side > 0.5 && side < 400) {
          const right = X + side < wd - pad.r, left = right ? X : X - side;
          ctx.fillStyle = L.alpha(c.c2, i === hover || i === drag ? 0.3 : 0.15);
          ctx.strokeStyle = L.alpha(c.c2, 0.75); ctx.lineWidth = 1;
          ctx.fillRect(left, Math.min(Y, Yh), side, side);
          ctx.strokeRect(left, Math.min(Y, Yh), side, side);
        }
        ctx.strokeStyle = c.c2; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X, Yh); ctx.stroke();
      });
      ctx.strokeStyle = c.c1; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(sx(X_RANGE[0]), sy(b + w * X_RANGE[0])); ctx.lineTo(sx(X_RANGE[1]), sy(b + w * X_RANGE[1])); ctx.stroke();
      pts.forEach((p, i) => {
        ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), i === hover || i === drag ? 9 : 7, 0, Math.PI * 2);
        ctx.fillStyle = c.ink; ctx.fill(); ctx.strokeStyle = c.surface; ctx.lineWidth = 2; ctx.stroke();
      });
      ctx.restore();
      ctx.font = `600 12px ${c.font}`; ctx.fillStyle = c.c1; ctx.textAlign = "left"; ctx.textBaseline = "middle";
      const eq = Math.abs(w) < 1e4 && Math.abs(b) < 1e4 ? `fare = ${w.toFixed(1)} × km + ${b.toFixed(1)}` : "fare = (blown up)";
      ctx.fillText(eq, pad.l + 4, 14);
    }

    /* ---- right: the error map over (w, b) ---- */
    function drawMap(ctx, wd, ht, c) {
      const narrow = wd < 400;
      const pad = narrow ? { l: 40, r: 10, t: 28, b: 40 } : { l: 46, r: 14, t: 28, b: 44 };
      const x0 = pad.l, y0 = pad.t, x1 = wd - pad.r, y1 = ht - pad.b;
      const sx = L.scale(W_RANGE, [x0, x1]), sy = L.scale(B_RANGE, [y1, y0]);
      mapGeom = { sx, sy, pad, x0, y0, x1, y1 };
      const bst = best(), mmin = mse(bst.w, bst.b);
      // heat map: darker = lower error (log scale)
      const cell = 6, top = Math.log(mmin + 4000), bot = Math.log(mmin + 1);
      for (let px = x0; px < x1; px += cell) {
        for (let py = y0; py < y1; py += cell) {
          const m = mse(sx.invert(px + cell / 2), sy.invert(py + cell / 2));
          const t = L.clamp((Math.log(m + 1) - bot) / (top - bot), 0, 1);
          ctx.fillStyle = L.alpha(c.c4, 0.04 + 0.5 * (1 - t) ** 1.6);
          ctx.fillRect(px, py, cell, cell);
        }
      }
      L.axes(ctx, wd, ht, c, { x: W_RANGE, y: B_RANGE, pad, ticks: 4, xLabel: "Slope w (৳ per km)", yLabel: "Intercept b (৳)" });
      ctx.save();
      ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
      // lowest point
      const BX = sx(bst.w), BY = sy(bst.b);
      ctx.strokeStyle = c.good; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(BX - 6, BY - 6); ctx.lineTo(BX + 6, BY + 6); ctx.moveTo(BX + 6, BY - 6); ctx.lineTo(BX - 6, BY + 6); ctx.stroke();
      // descent path
      if (path.length > 1) {
        ctx.strokeStyle = c.c2; ctx.lineWidth = 1.8; ctx.beginPath();
        path.forEach((p, i) => { const X = sx(L.clamp(p.w, -500, 500)), Y = sy(L.clamp(p.b, -500, 500)); if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
        ctx.stroke();
        ctx.fillStyle = c.c2;
        path.forEach((p) => { ctx.beginPath(); ctx.arc(sx(p.w), sy(p.b), 2.2, 0, 7); ctx.fill(); });
      }
      // you are here
      ctx.beginPath(); ctx.arc(sx(w), sy(b), 8, 0, Math.PI * 2);
      ctx.fillStyle = c.c1; ctx.fill(); ctx.strokeStyle = c.surface; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.restore();
      ctx.font = `600 12px ${c.font}`; ctx.textBaseline = "middle"; ctx.textAlign = "left";
      ctx.fillStyle = c.good; ctx.fillText("✕ lowest error", x0 + 4, 14);
      ctx.fillStyle = c.c1; ctx.textAlign = "right"; ctx.fillText("● your line", x1, 14);
      if (state === "blew up") {
        const msg = "💥 Blew up: learning rate too big";
        ctx.font = `700 ${narrow ? 13 : 14}px ${c.font}`; ctx.textAlign = "center";
        const tw = ctx.measureText(msg).width + 16;
        ctx.fillStyle = L.alpha(c.surface, 0.92); ctx.fillRect((x0 + x1) / 2 - tw / 2, (y0 + y1) / 2 - 14, tw, 28);
        ctx.fillStyle = c.bad; ctx.fillText(msg, (x0 + x1) / 2, (y0 + y1) / 2);
      }
    }

    const view = L.canvas(cv, draw);
    const mapView = L.canvas(mapCv, drawMap);

    function syncSliders() {
      if (wIn) { wIn.value = String(L.clamp(w, W_RANGE[0], W_RANGE[1])); L.syncRange(wIn); }
      if (bIn) { bIn.value = String(L.clamp(b, B_RANGE[0], B_RANGE[1])); L.syncRange(bIn); }
    }

    function update(byHand) {
      const m = mse(w, b), bst = best(), mmin = mse(bst.w, bst.b);
      setText("rg-mse", fmtBig(m));
      setText("rg-min", mmin.toFixed(2));
      setText("rg-steps", String(steps));
      setText("rg-status", state);
      setText("rg-pred", Math.abs(w) < 1e4 && Math.abs(b) < 1e4 ? "৳" + (w * 2.5 + b).toFixed(0) : "–");
      const ok = m <= 1.25 * mmin + 1e-9;
      setCls("rg-mse-stat", ok, m > 4 * mmin + 20);
      setCls("rg-status-stat", state === "reached the bottom", state === "blew up");
      if (byHand && ok) doneByHand = true;
      L.challenge(ch, doneByHand && sawBlowUp);
      view.redraw(); mapView.redraw();
    }

    function stop() { clearInterval(timer); timer = 0; if (runBtn) runBtn.textContent = "▶ Gradient descent"; }
    function step() {
      if (state === "blew up" || state === "reached the bottom") return false;
      const lr = lrSel ? +lrSel.value : 0.05;
      if (!path.length) path.push({ w, b });
      const [gw, gb] = grad(w, b);
      w -= lr * gw; b -= lr * gb; steps++;
      path.push({ w, b });
      if (path.length > 500) path.shift();
      const bst = best(), m = mse(w, b);
      if (!isFinite(m) || m > 1e5) { state = "blew up"; sawBlowUp = true; }
      else if (m <= 1.01 * mse(bst.w, bst.b)) state = "reached the bottom";
      else state = "walking downhill";
      syncSliders(); update(false);
      return state === "walking downhill" && steps < 1500;
    }
    function resetPath() { stop(); path = []; steps = 0; state = "ready"; }

    function hit(p) {
      if (!geom) return -1;
      let bi = -1, bd = 20 * 20;
      pts.forEach((q, i) => { const d = (geom.sx(q.x) - p.x) ** 2 + (geom.sy(q.y) - p.y) ** 2; if (d < bd) { bd = d; bi = i; } });
      return bi;
    }
    const toData = (p) => ({ x: L.clamp(geom.sx.invert(p.x), 0.1, 4.9), y: L.clamp(geom.sy.invert(p.y), 2, 123) });
    L.pointer(cv, {
      down(p) {
        if (!geom) return;
        drag = hit(p);
        if (drag < 0) {
          const inside = p.x > geom.pad.l && p.y > geom.pad.t && p.x < view.w - geom.pad.r && p.y < view.h - geom.pad.b;
          if (inside && pts.length < 14) { pts.push(toData(p)); drag = pts.length - 1; resetPath(); update(false); }
        }
      },
      move(p, e, isDown) {
        if (isDown && drag >= 0) { Object.assign(pts[drag], toData(p)); resetPath(); update(false); return; }
        const hv = hit(p);
        cv.style.cursor = hv >= 0 ? "grab" : "crosshair";
        if (hv !== hover) { hover = hv; view.redraw(); }
      },
      up() { drag = -1; view.redraw(); },
      leave() { hover = -1; view.redraw(); },
    });
    // tap or drag on the error map to jump the line there
    const fromMap = (p) => {
      if (!mapGeom) return;
      resetPath();
      w = Math.round(L.clamp(mapGeom.sx.invert(p.x), W_RANGE[0], W_RANGE[1]) * 2) / 2;
      b = Math.round(L.clamp(mapGeom.sy.invert(p.y), B_RANGE[0], B_RANGE[1]));
      syncSliders(); update(true);
    };
    L.pointer(mapCv, { down: fromMap, move(p, e, isDown) { mapCv.style.cursor = "crosshair"; if (isDown) fromMap(p); } });

    if (wIn) wIn.addEventListener("input", () => { resetPath(); w = +wIn.value; update(true); });
    if (bIn) bIn.addEventListener("input", () => { resetPath(); b = +bIn.value; update(true); });
    if (lrSel) lrSel.addEventListener("change", () => { if (state === "blew up" || state === "reached the bottom") { stop(); state = "ready"; update(false); } });
    const on = (id, fn) => { const el = $(id); if (el) el.addEventListener("click", fn); };
    on("rg-run", () => {
      if (timer) { stop(); return; }
      if (state === "blew up" || state === "reached the bottom") { w = W0; b = B0; resetPath(); }
      if (L.reducedMotion()) { while (step()); return; }
      if (runBtn) runBtn.textContent = "⏸ Pause";
      timer = setInterval(() => { if (!step()) stop(); }, 45);
    });
    on("rg-step", () => {
      stop();
      if (state === "blew up" || state === "reached the bottom") { w = W0; b = B0; resetPath(); }
      step();
    });
    on("rg-reset", () => {
      resetPath();
      pts = START.map(([x, y]) => ({ x, y })); w = W0; b = B0; syncSliders(); update(false);
    });

    syncSliders();
    update(false);
  })();

  /* ================= (2) several features ================= */
  (function multi() {
    const cv = $("mf-canvas");
    if (!cv) return;
    const ch = $("ch-mf");
    // 16 rides (illustrative). The first 10 are for training, the last 6 for validation.
    const RIDES = [
      [1.5, 0, 0, 8, 39], [1, 4, 0, 6, 40], [4, 4, 1, 7, 113], [1.5, 5, 0, 6, 58], [4.5, 9, 0, 7, 111],
      [2.5, 9, 1, 2, 104], [0.5, 4, 0, 7, 27], [1, 3, 0, 7, 39], [1, 8, 1, 5, 78], [3.5, 3, 0, 4, 85],
      [1, 3, 0, 2, 40], [3, 7, 1, 5, 108], [2, 7, 0, 0, 68], [4.5, 8, 1, 8, 136], [3.5, 1, 0, 7, 74], [1, 8, 0, 7, 47],
    ].map(([km, wait, rain, digit, fare], i) => ({ km, wait, rain, digit, fare, val: i >= 10 }));
    const FEATS = [
      { key: "km", name: "distance", unit: "per km" },
      { key: "wait", name: "waiting", unit: "per min" },
      { key: "rain", name: "rain", unit: "if raining" },
      { key: "digit", name: "plate digit", unit: "per digit" },
    ];
    const boxes = FEATS.map((f) => $("mf-" + f.key));
    let model = null;

    // least squares via the normal equations (tiny system, Gauss–Jordan with pivoting)
    function solve(rows, ys) {
      const m = rows[0].length, A = Array.from({ length: m }, () => new Float64Array(m + 1));
      rows.forEach((r, k) => { for (let i = 0; i < m; i++) { for (let j = 0; j < m; j++) A[i][j] += r[i] * r[j]; A[i][m] += r[i] * ys[k]; } });
      for (let i = 0; i < m; i++) A[i][i] += 1e-9;
      for (let col = 0; col < m; col++) {
        let piv = col;
        for (let k = col + 1; k < m; k++) if (Math.abs(A[k][col]) > Math.abs(A[piv][col])) piv = k;
        [A[col], A[piv]] = [A[piv], A[col]];
        for (let k = 0; k < m; k++) {
          if (k === col || !A[col][col]) continue;
          const f = A[k][col] / A[col][col];
          for (let j = col; j <= m; j++) A[k][j] -= f * A[col][j];
        }
      }
      return A.map((row, i) => (row[i] ? row[m] / row[i] : 0));
    }

    function fit() {
      const on = FEATS.filter((_, i) => boxes[i] && boxes[i].checked);
      const X = (r) => [1, ...on.map((f) => r[f.key])];
      const tr = RIDES.filter((r) => !r.val);
      const co = solve(tr.map(X), tr.map((r) => r.fare));
      const pred = (r) => X(r).reduce((s, v, i) => s + v * co[i], 0);
      const rmse = (S) => Math.sqrt(S.reduce((s, r) => s + (pred(r) - r.fare) ** 2, 0) / S.length);
      model = { on, co, pred, tr: rmse(tr), va: rmse(RIDES.filter((r) => r.val)) };
    }

    function draw(ctx, w, h, c) {
      const narrow = w < 460;
      const pad = narrow ? { l: 44, r: 12, t: 28, b: 42 } : { l: 54, r: 18, t: 28, b: 44 };
      const R = [0, 150];
      const ax = L.axes(ctx, w, h, c, { x: R, y: R, pad, ticks: 5, xLabel: "Real fare (৳)", yLabel: "Predicted fare (৳)" });
      const { sx, sy } = ax;
      ctx.save();
      ctx.beginPath(); ctx.rect(pad.l, pad.t, w - pad.l - pad.r, h - pad.t - pad.b); ctx.clip();
      ctx.setLineDash([6, 5]); ctx.strokeStyle = c.muted; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(sx(0), sy(0)); ctx.lineTo(sx(150), sy(150)); ctx.stroke(); ctx.setLineDash([]);
      RIDES.forEach((r) => {
        const X = sx(r.fare), Yp = sy(model.pred(r)), Y0 = sy(r.fare);
        ctx.strokeStyle = L.alpha(r.val ? c.c2 : c.c1, 0.6); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(X, Y0); ctx.lineTo(X, Yp); ctx.stroke();
      });
      RIDES.forEach((r) => {
        const X = sx(r.fare), Y = sy(model.pred(r));
        ctx.beginPath(); ctx.arc(X, Y, 6.5, 0, Math.PI * 2);
        if (r.val) { ctx.fillStyle = c.surface; ctx.fill(); ctx.strokeStyle = c.c2; ctx.lineWidth = 3; ctx.stroke(); }
        else { ctx.fillStyle = c.c1; ctx.fill(); ctx.strokeStyle = c.surface; ctx.lineWidth = 1.5; ctx.stroke(); }
      });
      ctx.restore();
      ctx.font = `12px ${c.font}`; ctx.fillStyle = c.muted; ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.save(); ctx.translate(sx(4), sy(4) - 10); ctx.rotate(-Math.atan2(sy(0) - sy(150), sx(150) - sx(0)));
      ctx.fillText("perfect guess", 0, 0); ctx.restore();
      ctx.font = `600 12px ${c.font}`; ctx.textAlign = "left";
      ctx.fillStyle = c.c1; ctx.fillText("● train ride", pad.l + 4, 14);
      ctx.fillStyle = c.c2; ctx.fillText("○ validation ride", pad.l + 92, 14);
    }
    fit();
    const view = L.canvas(cv, draw);

    function update() {
      fit();
      const parts = [`fare = <span class="w">${model.co[0].toFixed(1)}</span>`];
      model.on.forEach((f, i) => {
        const v = model.co[i + 1];
        parts.push(`${v < 0 ? "−" : "+"} <span class="w">${Math.abs(v).toFixed(1)}</span> × ${f.name}`);
      });
      const eq = $("mf-eq");
      if (eq) eq.innerHTML = parts.join(" ");
      setText("mf-train", "৳" + model.tr.toFixed(1));
      setText("mf-val", "৳" + model.va.toFixed(1));
      setText("mf-n", String(model.on.length));
      setCls("mf-val-stat", model.va < 3, model.va > 10);
      setCls("mf-train-stat", false, false);
      L.challenge(ch, model.va < 3);
      view.redraw();
    }
    boxes.forEach((bx) => bx && bx.addEventListener("change", update));
    update();
  })();
})();
