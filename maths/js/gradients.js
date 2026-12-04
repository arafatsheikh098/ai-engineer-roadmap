/* Maths · Lesson 5 · Gradients.
 * Viz 1: drag a point along a curve; tangent line, slope, nudge test, one-step-downhill.
 * Viz 2: contour map of a narrow bowl; click to start, step with a learning rate, loss chart (log scale). */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L) return;
  const $ = (id) => document.getElementById(id);
  const sgn = (v, d) => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace("-", "−");

  function arrow(ctx, x0, y0, x1, y1, color, width) {
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
    if (len < 2) return;
    const ux = dx / len, uy = dy / len, head = Math.min(11, len * 0.45);
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width || 3; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - ux * head * 0.7, y1 - uy * head * 0.7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - ux * head - uy * head * 0.5, y1 - uy * head + ux * head * 0.5);
    ctx.lineTo(x1 - ux * head + uy * head * 0.5, y1 - uy * head - ux * head * 0.5);
    ctx.closePath(); ctx.fill();
  }

  /* ---------- Viz 1: slope at a point ---------- */
  (function slope() {
    const cv = $("slope-canvas");
    if (!cv) return;
    const ch = $("ch-slope");
    // f'(x) = x(x + 2)(x − 1.5): zero at −2 (valley), 0 (hilltop), 1.5 (shallower valley)
    const f = (x) => x ** 4 / 4 + x ** 3 / 6 - 1.5 * x * x + 4;
    const df = (x) => x ** 3 + 0.5 * x * x - 3 * x;
    const d2f = (x) => 3 * x * x + x - 3;
    const XR = [-3, 3], YR = [0, 12];
    let x = 1, drag = false, ax = null, anim = 0;

    function draw(ctx, w, h, c) {
      ax = L.axes(ctx, w, h, c, { x: XR, y: YR, ticks: 6, pad: { l: 40, r: 14, t: 42, b: 38 }, xLabel: "x (a weight)", yLabel: "f(x) (the loss)", fmtX: (v) => (+v.toFixed(1)).toString() });
      const { sx, sy } = ax;
      ctx.save();
      ctx.beginPath(); ctx.rect(ax.pad.l, ax.pad.t, w - ax.pad.l - ax.pad.r, h - ax.pad.t - ax.pad.b); ctx.clip();
      // the curve
      ctx.strokeStyle = c.ink; ctx.lineWidth = 2.5; ctx.beginPath();
      for (let i = 0; i <= 240; i++) { const X = XR[0] + ((XR[1] - XR[0]) * i) / 240; i ? ctx.lineTo(sx(X), sy(f(X))) : ctx.moveTo(sx(X), sy(f(X))); }
      ctx.stroke();
      const y = f(x), m = df(x);
      const tone = Math.abs(m) < 0.15 ? c.good : c.c2;
      // tangent line
      ctx.strokeStyle = tone; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sx(x - 1.2), sy(y - 1.2 * m)); ctx.lineTo(sx(x + 1.2), sy(y + 1.2 * m)); ctx.stroke();
      // rise/run triangle: run 0.5
      const run = 0.5;
      ctx.setLineDash([4, 3]); ctx.strokeStyle = c.c4; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(sx(x), sy(y)); ctx.lineTo(sx(x + run), sy(y)); ctx.lineTo(sx(x + run), sy(y + run * m)); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = c.c4; ctx.font = `11px ${c.font}`; ctx.textAlign = "center"; ctx.textBaseline = m > 0 ? "top" : "bottom";
      ctx.fillText("run 0.5", sx(x + run / 2), sy(y) + (m > 0 ? 4 : -4));
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(`rise ${sgn(run * m, 2)}`, sx(x + run) + 4, sy(y + (run * m) / 2));
      ctx.restore();
      // downhill arrow under the point
      if (Math.abs(m) >= 0.15) {
        const dir = m > 0 ? -1 : 1, Y0 = h - ax.pad.b - 12;
        arrow(ctx, sx(x), Y0, sx(x) + dir * 46, Y0, c.good, 2.5);
        ctx.fillStyle = c.good; ctx.font = `600 11px ${c.font}`; ctx.textAlign = dir < 0 ? "right" : "left"; ctx.textBaseline = "bottom";
        ctx.fillText("downhill", sx(x) + dir * 50, Y0 - 3);
      }
      // the point
      ctx.beginPath(); ctx.arc(sx(x), sy(y), drag ? 10 : 8, 0, Math.PI * 2);
      ctx.fillStyle = c.accent; ctx.fill(); ctx.strokeStyle = c.surface; ctx.lineWidth = 2; ctx.stroke();
    }
    const view = L.canvas(cv, draw);

    function update() {
      const m = df(x);
      $("sl-x").textContent = sgn(x, 2);
      $("sl-f").textContent = sgn(f(x), 3);
      $("sl-slope").textContent = sgn(m, 2);
      const dfh = (f(x + 0.01) - f(x)) / 0.01;
      $("sl-nudge").textContent = `x + 0.01 → f changes ${sgn(f(x + 0.01) - f(x), 4)} (÷ 0.01 = ${sgn(dfh, 2)})`;
      const flat = Math.abs(m) < 0.15;
      $("sl-say").textContent = flat ? (d2f(x) < 0 ? "flat: a hilltop!" : "flat: a valley bottom") : m > 0 ? "going uphill → (move left)" : "going downhill → (move right)";
      $("sl-slope-stat").className = "stat" + (flat ? " good" : "");
      L.challenge(ch, flat && d2f(x) < 0);
      view.redraw();
    }
    const setX = (v) => { x = L.clamp(v, -2.95, 2.65); update(); };
    L.pointer(cv, {
      down(p) { if (!ax) return; cancelAnimationFrame(anim); drag = true; setX(ax.sx.invert(p.x)); },
      move(p, e, isDown) { if (isDown && drag) setX(ax.sx.invert(p.x)); },
      up() { drag = false; view.redraw(); },
    });
    cv.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); setX(x + (e.key === "ArrowLeft" ? -0.01 : 0.01) * (e.shiftKey ? 10 : 1)); }
    });
    $("sl-left").addEventListener("click", () => setX(x - 0.05));
    $("sl-right").addEventListener("click", () => setX(x + 0.05));
    $("sl-down").addEventListener("click", () => {
      const target = L.clamp(x - 0.1 * df(x), -2.95, 2.65), from = x;
      cancelAnimationFrame(anim);
      if (L.reducedMotion()) { setX(target); return; }
      const t0 = performance.now();
      const stepA = (now) => { const t = Math.min(1, (now - t0) / 300); setX(L.lerp(from, target, t)); if (t < 1) anim = requestAnimationFrame(stepA); };
      anim = requestAnimationFrame(stepA);
    });
    update();
  })();

  /* ---------- Viz 2: gradient descent on a loss map ---------- */
  (function descent() {
    const mapC = $("gd-map"), lossC = $("gd-loss");
    if (!mapC || !lossC) return;
    const lrIn = $("gd-lr"), ch = $("ch-descent");
    const Lf = (w) => (w[0] - 1) ** 2 + 5 * (w[1] - 0.5) ** 2;
    const G = (w) => [2 * (w[0] - 1), 10 * (w[1] - 0.5)];
    const START = [-2.2, 2.2];
    const VIEW = { cx: 0.4, cy: 0.5, hw: 3.4, hh: 2.4 };   // centre and half-sizes in weight units
    let path = [START.slice()], fromDefault = true, geo = null, timer = 0, diverged = false;

    function frame(w, h) {
      const u = Math.min(w / (2 * VIEW.hw), h / (2 * VIEW.hh));
      const ox = w / 2 - VIEW.cx * u, oy = h / 2 + VIEW.cy * u;
      return { u, X: (a) => ox + a * u, Y: (b) => oy - b * u, inv: (px, py) => [(px - ox) / u, (oy - py) / u] };
    }
    const mapView = L.canvas(mapC, (ctx, w, h, c) => {
      geo = frame(w, h);
      const { u, X, Y } = geo;
      // filled contour bands (largest first), then contour lines
      const LEVELS = [32, 16, 8, 4, 2, 1, 0.5, 0.2, 0.05];
      LEVELS.forEach((k, i) => {
        ctx.beginPath(); ctx.ellipse(X(1), Y(0.5), Math.sqrt(k) * u, Math.sqrt(k / 5) * u, 0, 0, Math.PI * 2);
        ctx.fillStyle = L.alpha(c.c1, 0.05 + i * 0.03); ctx.fill();
        ctx.strokeStyle = L.alpha(c.c1, 0.45); ctx.lineWidth = 1; ctx.stroke();
      });
      // axes through 0
      ctx.strokeStyle = c.line; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(X(0), 0); ctx.lineTo(X(0), h); ctx.moveTo(0, Y(0)); ctx.lineTo(w, Y(0)); ctx.stroke();
      ctx.fillStyle = c.muted; ctx.font = `11px ${c.font}`; ctx.textAlign = "right"; ctx.textBaseline = "top";
      ctx.fillText("w₁ →", w - 6, Y(0) + 3);
      ctx.textAlign = "left"; ctx.fillText("↑ w₂", X(0) + 4, 4);
      // the minimum
      ctx.fillStyle = c.good; ctx.beginPath(); ctx.arc(X(1), Y(0.5), 5, 0, Math.PI * 2); ctx.fill();
      // path
      ctx.strokeStyle = c.ink; ctx.lineWidth = 2; ctx.beginPath();
      path.forEach((p, i) => (i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1]))));
      ctx.stroke();
      path.forEach((p, i) => {
        ctx.beginPath(); ctx.arc(X(p[0]), Y(p[1]), i === 0 ? 6 : 3.5, 0, Math.PI * 2);
        ctx.fillStyle = i === 0 ? c.accent : c.ink; ctx.fill();
      });
      // gradient (uphill) and next step (downhill) at the current point
      const cur = path[path.length - 1];
      if (!diverged && Lf(cur) > 1e-6) {
        const g = G(cur), gl = Math.hypot(g[0], g[1]);
        const s = Math.min(1, 70 / (gl * u));            // draw the gradient at most 70px long
        arrow(ctx, X(cur[0]), Y(cur[1]), X(cur[0] + g[0] * s), Y(cur[1] + g[1] * s), c.c2, 2.5);
        const lr = +lrIn.value;
        ctx.setLineDash([4, 3]);
        arrow(ctx, X(cur[0]), Y(cur[1]), X(cur[0] - lr * g[0]), Y(cur[1] - lr * g[1]), c.good, 2.5);
        ctx.setLineDash([]);
      }
      if (diverged) {
        ctx.fillStyle = c.bad; ctx.font = `700 14px ${c.font}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("Diverged! The steps blew up.", w / 2, 18);
      }
    });

    const lossView = L.canvas(lossC, (ctx, w, h, c) => {
      const n = Math.max(10, path.length - 1);
      const pad = { l: 44, r: 12, t: 12, b: 32 };
      const sx = L.scale([0, n], [pad.l, w - pad.r]);
      const sy = L.scale([-4, 3], [h - pad.b, pad.t]);   // log10 loss
      ctx.strokeStyle = c.line; ctx.fillStyle = c.muted; ctx.font = `10px ${c.font}`; ctx.lineWidth = 1;
      for (let e = -4; e <= 3; e++) {
        ctx.beginPath(); ctx.moveTo(pad.l, sy(e)); ctx.lineTo(w - pad.r, sy(e)); ctx.stroke();
        ctx.textAlign = "right"; ctx.textBaseline = "middle";
        ctx.fillText(e >= 0 ? String(10 ** e) : `0.${"0".repeat(-e - 1)}1`, pad.l - 4, sy(e));
      }
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      const tickStep = n <= 10 ? 2 : n <= 30 ? 5 : n <= 100 ? 20 : 50;
      for (let t = 0; t <= n; t += tickStep) ctx.fillText(String(t), sx(t), h - pad.b + 5);
      ctx.fillStyle = c.ink2; ctx.font = `11px ${c.font}`; ctx.textBaseline = "bottom"; ctx.fillText("step", (pad.l + w - pad.r) / 2, h - 2);
      // target line 0.02
      ctx.setLineDash([5, 4]); ctx.strokeStyle = c.good; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(pad.l, sy(Math.log10(0.02))); ctx.lineTo(w - pad.r, sy(Math.log10(0.02))); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = c.good; ctx.font = `600 10px ${c.font}`; ctx.textAlign = "right"; ctx.textBaseline = "bottom";
      ctx.fillText("challenge: 0.02", w - pad.r - 2, sy(Math.log10(0.02)) - 2);
      // the curve
      ctx.save(); ctx.beginPath(); ctx.rect(pad.l, pad.t, w - pad.l - pad.r, h - pad.t - pad.b); ctx.clip();
      ctx.strokeStyle = c.accent; ctx.lineWidth = 2.5; ctx.beginPath();
      path.forEach((p, i) => { const v = Math.log10(Math.max(1e-6, Lf(p))); i ? ctx.lineTo(sx(i), sy(v)) : ctx.moveTo(sx(i), sy(v)); });
      ctx.stroke();
      ctx.restore();
      path.forEach((p, i) => { const v = Math.log10(Math.max(1e-6, Lf(p))); if (v > 3.2) return; ctx.beginPath(); ctx.arc(sx(i), sy(v), 3, 0, Math.PI * 2); ctx.fillStyle = c.accent; ctx.fill(); });
    });

    function update() {
      const cur = path[path.length - 1], l = Lf(cur), g = G(cur), steps = path.length - 1;
      $("gd-n").textContent = String(steps);
      $("gd-w").textContent = diverged ? "far away!" : `[${sgn(cur[0], 2)}, ${sgn(cur[1], 2)}]`;
      $("gd-g").textContent = diverged ? "huge" : `[${sgn(g[0], 2)}, ${sgn(g[1], 2)}]`;
      $("gd-l").textContent = diverged ? "exploded" : l < 0.001 ? l.toExponential(1) : l.toFixed(4);
      const st = $("gd-loss-stat");
      st.classList.toggle("good", !diverged && l < 0.02); st.classList.toggle("bad", diverged);
      $("gd-step").disabled = diverged; $("gd-run").disabled = diverged;
      L.challenge(ch, fromDefault && !diverged && l < 0.02 && steps <= 10);
      mapView.redraw(); lossView.redraw();
    }
    function step() {
      if (diverged) return;
      const cur = path[path.length - 1], g = G(cur), lr = +lrIn.value;
      const nx = [cur[0] - lr * g[0], cur[1] - lr * g[1]];
      path.push(nx);
      if (!isFinite(Lf(nx)) || Lf(nx) > 1e4) diverged = true;
      update();
    }
    function stop() { clearInterval(timer); timer = 0; }
    function reset(start, isDefault) {
      stop(); path = [start]; fromDefault = isDefault; diverged = false; update();
    }
    $("gd-step").addEventListener("click", () => { stop(); step(); });
    $("gd-run").addEventListener("click", () => {
      stop();
      if (L.reducedMotion()) { for (let i = 0; i < 10; i++) step(); return; }
      let k = 0;
      timer = setInterval(() => { step(); if (++k >= 10 || diverged) stop(); }, 120);
    });
    $("gd-reset").addEventListener("click", () => reset(START.slice(), true));
    lrIn.addEventListener("input", () => mapView.redraw());
    L.pointer(mapC, {
      down(p) { if (!geo) return; const w = geo.inv(p.x, p.y); reset([+w[0].toFixed(2), +w[1].toFixed(2)], false); },
    });
    update();
  })();
})();
