/* Lesson: Backpropagation. (1) step-through computational graph for a rickshaw-fare guess
   (forward values, backward gradients by the chain rule, a gradient-descent update),
   (2) a vanishing / exploding gradient bar chart on a log scale. */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L) return;
  const get = (id) => document.getElementById(id);

  function rgbOf(col) {
    col = (col || "").trim();
    let m = /^#([0-9a-f]{3,8})$/i.exec(col);
    if (m) {
      let s = m[1];
      if (s.length < 6) s = s.split("").map((ch) => ch + ch).join("");
      const n = parseInt(s.slice(0, 6), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    m = /rgba?\(([^)]+)\)/i.exec(col);
    if (m) { const p = m[1].split(/[\s,/]+/).map(Number); return [p[0], p[1], p[2]]; }
    return null;
  }
  const fade = (col, a) => { const p = rgbOf(col); return p ? `rgba(${p[0]},${p[1]},${p[2]},${a})` : L.alpha(col, a); };
  function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
  // short, readable numbers: 20.6, -60, 0.0012
  function num(v) {
    if (!isFinite(v)) return "∞";
    const a = Math.abs(v);
    let s;
    if (a !== 0 && (a < 0.01 || a >= 1e5)) s = v.toExponential(1);
    else s = (+v.toFixed(a >= 100 ? 1 : a >= 10 ? 2 : 3)).toString();
    return s.replace("-", "−");
  }

  // =====================================================================
  // 1. Computational graph
  // =====================================================================
  (function graph() {
    const el = get("bp-graph");
    if (!el) return;
    const ui = { prev: get("bp-prev"), next: get("bp-next"), full: get("bp-full"), reset: get("bp-reset"), lr: get("bp-lr"),
      explain: get("bp-explain"), chal: get("ch-graph") };
    const X = 3, Y = 100, W0 = 20, B0 = 30;
    const S = { w: W0, b: B0, step: 0, updates: 0, old: null, hist: [], anim: null, raf: 0 };
    const lr = () => +ui.lr.value;

    function calc(w, b) {
      const u = w * X, yh = u + b, e = yh - Y, Lo = e * e;
      const gL = 1, ge = 2 * e, gyh = ge, gu = gyh, gb = gyh, gw = gu * X, gx = gu * w;
      return { w, b, x: X, y: Y, u, yh, e, L: Lo, g: { L: gL, e: ge, yh: gyh, u: gu, b: gb, w: gw, x: gx } };
    }
    const lossOf = (w, b) => calc(w, b).L;

    // node id, label, kind, position (fractions), forward step, backward step
    const NODES = [
      { id: "w", label: "w", sub: "weight (taka/km)", short: "w", leaf: true, p: [0.09, 0.22], f: 0, bstep: 9 },
      { id: "x", label: "x", sub: "trip (km)", short: "x km", leaf: true, p: [0.09, 0.5], f: 0, bstep: 9, data: true },
      { id: "b", label: "b", sub: "base fare", short: "b", leaf: true, p: [0.09, 0.8], f: 0, bstep: 8 },
      { id: "u", label: "×", sub: "u = w·x", short: "u", p: [0.31, 0.36], f: 1, bstep: 8 },
      { id: "yh", label: "+", sub: "ŷ = u + b", short: "ŷ guess", p: [0.52, 0.55], f: 2, bstep: 7 },
      { id: "y", label: "y", sub: "real fare", short: "y fare", leaf: true, p: [0.52, 0.86], f: 0, bstep: 99, data: true },
      { id: "e", label: "−", sub: "e = ŷ − y", short: "e", p: [0.72, 0.55], f: 3, bstep: 6 },
      { id: "L", label: "²", sub: "L = e²", short: "L loss", p: [0.91, 0.55], ps: [0.87, 0.2], f: 4, bstep: 5 },
    ];
    const EDGES = [["w", "u"], ["x", "u"], ["u", "yh"], ["b", "yh"], ["yh", "e"], ["y", "e"], ["e", "L"]];
    const byId = Object.fromEntries(NODES.map((n) => [n.id, n]));
    // which edges glow at which step (forward steps light edges into the node, backward steps the edges out of it, reversed)
    const STEP_EDGES = { 1: [["w", "u"], ["x", "u"]], 2: [["u", "yh"], ["b", "yh"]], 3: [["yh", "e"], ["y", "e"]], 4: [["e", "L"]],
      6: [["e", "L"]], 7: [["yh", "e"]], 8: [["u", "yh"], ["b", "yh"]], 9: [["w", "u"], ["x", "u"]] };
    const ACTIVE = { 1: ["u"], 2: ["yh"], 3: ["e"], 4: ["L"], 5: ["L"], 6: ["e"], 7: ["yh"], 8: ["u", "b"], 9: ["w"], 10: ["w", "b"] };

    const shown = () => (S.step === 10 ? S.old : calc(S.w, S.b));

    const view = L.canvas(el, (ctx, w, h, c) => {
      const v = shown();
      const small = w < 600, R = small ? 17 : 23;
      const P = (n) => { const q = small && n.ps ? n.ps : n.p; return [q[0] * w + (small && q[0] < 0.2 ? 10 : 0), q[1] * h]; };
      const t = S.anim ? Math.min(1, (performance.now() - S.anim.t0) / S.anim.dur) : 1;
      const back = S.step >= 5;
      // edges
      EDGES.forEach(([a, b2]) => {
        const A = P(byId[a]), B = P(byId[b2]);
        const glow = (STEP_EDGES[S.step] || []).some(([p, q]) => p === a && q === b2);
        ctx.strokeStyle = glow ? (back ? c.c5 : c.c1) : c.line; ctx.lineWidth = glow ? 3 : 1.6;
        ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
        // arrow head at the target
        const ang = Math.atan2(B[1] - A[1], B[0] - A[0]);
        const tx = B[0] - Math.cos(ang) * (R + 3), ty = B[1] - Math.sin(ang) * (R + 3);
        ctx.fillStyle = glow ? (back ? c.c5 : c.c1) : c.line;
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx - 9 * Math.cos(ang - 0.4), ty - 9 * Math.sin(ang - 0.4)); ctx.lineTo(tx - 9 * Math.cos(ang + 0.4), ty - 9 * Math.sin(ang + 0.4)); ctx.fill();
        if (glow && S.anim && t < 1) {
          const k = back ? 1 - t : t;
          ctx.fillStyle = back ? c.c5 : c.c1;
          ctx.beginPath(); ctx.arc(L.lerp(A[0], B[0], k), L.lerp(A[1], B[1], k), 6, 0, Math.PI * 2); ctx.fill();
        }
      });
      // pills
      const pill = (x, y, text, col, faint) => {
        ctx.font = `700 ${small ? 10 : 12}px ${c.mono}`;
        const tw = ctx.measureText(text).width + 12, ph = small ? 17 : 20;
        const xx = L.clamp(x - tw / 2, 2, w - tw - 2);
        ctx.fillStyle = faint ? c.surface : fade(col, 0.16); ctx.strokeStyle = faint ? c.line : col; ctx.lineWidth = 1.3;
        rrect(ctx, xx, y - ph / 2, tw, ph, ph / 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = faint ? c.muted : c.ink; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(text, xx + tw / 2, y + 0.5);
      };
      const active = ACTIVE[S.step] || [];
      NODES.forEach((n) => {
        const [x, y] = P(n);
        const on = active.includes(n.id);
        ctx.fillStyle = n.leaf ? (n.data ? c.surface2 : fade(c.accent, 0.14)) : c.surface;
        ctx.strokeStyle = on ? (back ? c.c5 : c.accent) : n.leaf ? (n.data ? c.line : c.accent) : c.ink2;
        ctx.lineWidth = on ? 3.5 : 1.6;
        ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = c.ink; ctx.font = `700 ${small ? 14 : 18}px ${c.font}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(n.label, x, y + 1);
        // forward value above
        const known = n.leaf || S.step >= n.f;
        const val = n.id === "yh" ? v.yh : v[n.id];
        const nm = n.leaf ? n.label : n.id === "yh" ? "ŷ" : n.id;
        if (known) pill(x, y - R - (small ? 13 : 16), small && !n.leaf ? num(val) : `${nm} = ${num(val)}`, c.c1);
        else pill(x, y - R - (small ? 13 : 16), small ? "?" : `${nm} = ?`, c.c1, true);
        // gradient pill + name under the node (compact on phones)
        const subTxt = small ? n.short : n.sub;
        const subFont = () => { ctx.fillStyle = c.muted; ctx.font = `600 ${small ? 9.5 : 11}px ${c.font}`; ctx.textAlign = "center"; ctx.textBaseline = "top"; };
        if (n.id !== "y" && S.step >= n.bstep) {
          const g = v.g[n.id];
          const faintX = n.id === "x";
          pill(x, y + R + (small ? 12 : 14), small ? `∂ ${num(g)}` : `∂L/∂${nm} = ${num(g)}`, c.c5, faintX);
          subFont();
          ctx.fillText(faintX ? (small ? "data" : "data: not updated") : subTxt, x, y + R + (small ? 23 : 28));
        } else { subFont(); ctx.fillText(subTxt, x, y + R + 5); }
      });
      // update panel
      if (S.step === 10) {
        ctx.font = `700 ${small ? 11 : 13}px ${c.mono}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
        const lines = [`w: ${num(S.old.w)} → ${num(S.w)}`, `b: ${num(S.old.b)} → ${num(S.b)}`];
        const bx = small ? w - 146 : w * 0.66, by = small ? h - 50 : h * 0.08;
        ctx.fillStyle = fade(c.good, 0.14); ctx.strokeStyle = c.good; ctx.lineWidth = 1.3;
        const bw = Math.min(w - bx - 6, small ? 140 : 200);
        rrect(ctx, bx, by, bw, small ? 44 : 52, 8); ctx.fill(); ctx.stroke();
        ctx.fillStyle = c.ink;
        lines.forEach((s, i) => ctx.fillText(s, bx + 10, by + (small ? 13 : 16) + i * (small ? 17 : 20)));
      }
      if (S.anim && t < 1 && !S.raf) S.raf = requestAnimationFrame(() => { S.raf = 0; view.redraw(); });
      if (S.anim && t >= 1) S.anim = null;
    });

    function explainHTML() {
      const v = shown(), s = S.step;
      const fw = (t) => `<span class="fw">${t}</span>`, bw = (t) => `<span class="bw">${t}</span>`;
      switch (s) {
        case 0: return `Guess = w × km + b. Press <b>Next step</b> to run the forward pass with w = ${num(S.w)} and b = ${num(S.b)}.`;
        case 1: return `${fw("Forward")} u = w × x = ${num(v.w)} × ${X} = <b>${num(v.u)}</b>`;
        case 2: return `${fw("Forward")} ŷ = u + b = ${num(v.u)} + ${num(v.b)} = <b>${num(v.yh)}</b> taka. That's the model's guess.`;
        case 3: return `${fw("Forward")} e = ŷ − y = ${num(v.yh)} − ${Y} = <b>${num(v.e)}</b>. The guess is ${v.e < 0 ? "too low" : v.e > 0 ? "too high" : "spot on"}.`;
        case 4: return `${fw("Forward")} Loss L = e² = <b>${num(v.L)}</b>. Now walk the blame backwards.`;
        case 5: return `${bw("Backward")} Start at the loss: ∂L/∂L = <b>1</b>.`;
        case 6: return `${bw("Backward")} The square node's local slope is 2e. ∂L/∂e = 1 × 2 × ${num(v.e)} = <b>${num(v.g.e)}</b>`;
        case 7: return `${bw("Backward")} ŷ − y has slope 1 with respect to ŷ, so it passes the gradient through: ∂L/∂ŷ = <b>${num(v.g.yh)}</b>`;
        case 8: return `${bw("Backward")} An add node copies the gradient to both inputs: ∂L/∂u = ∂L/∂b = <b>${num(v.g.u)}</b>`;
        case 9: return `${bw("Backward")} A multiply node scales by the <em>other</em> input: ∂L/∂w = ∂L/∂u × x = ${num(v.g.u)} × ${X} = <b>${num(v.g.w)}</b>`;
        case 10: return `<b>Update</b> (learning rate ${num(lr())}): w ← ${num(S.old.w)} − ${num(lr())} × (${num(S.old.g.w)}) = <b>${num(S.w)}</b>, &nbsp;b ← ${num(S.old.b)} − ${num(lr())} × (${num(S.old.g.b)}) = <b>${num(S.b)}</b>. New loss: <b>${num(lossOf(S.w, S.b))}</b>. Press Next to run forward again.`;
      }
      return "";
    }
    function doUpdate() {
      S.old = calc(S.w, S.b);
      S.w = S.old.w - lr() * S.old.g.w;
      S.b = S.old.b - lr() * S.old.g.b;
      S.updates++;
      S.hist.push(lossOf(S.w, S.b));
      S.step = 10;
    }
    function refresh(animate) {
      ui.explain.innerHTML = explainHTML();
      get("bp-w").textContent = num(S.w);
      get("bp-b").textContent = num(S.b);
      get("bp-n").textContent = String(S.updates);
      const lo = lossOf(S.w, S.b);
      get("bp-loss").textContent = num(lo);
      get("bp-loss-stat").className = "stat" + (lo < 1 ? " good" : lo > 100 ? " bad" : "");
      const hs = [lossOf(W0, B0)].concat(S.hist);
      get("bp-hist").textContent = (hs.length > 6 ? "… → " + hs.slice(-5).map(num).join(" → ") : hs.map(num).join(" → "));
      ui.prev.disabled = S.step === 0;
      L.challenge(ui.chal, S.updates >= 1 && S.updates <= 3 && lo < 1);
      if (animate && !L.reducedMotion() && STEP_EDGES[S.step]) S.anim = { t0: performance.now(), dur: 520 };
      view.redraw();
    }
    ui.next.addEventListener("click", () => {
      if (S.step === 9) doUpdate();
      else if (S.step === 10) S.step = 1;
      else S.step++;
      refresh(true);
    });
    ui.prev.addEventListener("click", () => {
      if (S.step === 10) { S.w = S.old.w; S.b = S.old.b; S.updates--; S.hist.pop(); S.step = 9; }
      else if (S.step > 0) S.step--;
      refresh(false);
    });
    ui.full.addEventListener("click", () => { doUpdate(); refresh(false); });
    ui.reset.addEventListener("click", () => { Object.assign(S, { w: W0, b: B0, step: 0, updates: 0, old: null, hist: [], anim: null }); refresh(false); });
    ui.lr.addEventListener("input", () => { if (S.step !== 10) refresh(false); else ui.explain.innerHTML = explainHTML(); });
    refresh(false);
  })();

  // =====================================================================
  // 2. Vanishing / exploding gradients
  // =====================================================================
  (function vanish() {
    const el = get("bp-vanish");
    if (!el) return;
    const ui = { depth: get("vg-depth"), act: get("vg-act"), w: get("vg-w"), chal: get("ch-vanish") };
    const SLOPE = { sigmoid: 0.7311 * 0.2689, tanh: 1 - Math.tanh(1) ** 2, relu: 1 };
    const factor = () => SLOPE[ui.act.value] * +ui.w.value;
    const grads = () => { const n = +ui.depth.value, f = factor(); return Array.from({ length: n }, (_, i) => Math.pow(f, n - i)); };
    const band = (g, c) => (g >= 0.1 && g <= 10 ? c.good : g >= 1e-3 && g <= 1e3 ? c.c5 : c.bad);

    const view = L.canvas(el, (ctx, w, h, c) => {
      const gs = grads(), n = gs.length;
      const lo = -12, hi = 6;
      const { sx, sy, pad } = L.axes(ctx, w, h, c, { x: [0, n], y: [lo, hi], ticks: 6, pad: { l: 56, r: 14, t: 18, b: 40 },
        xLabel: "layer (1 = first, next to the input) → last, next to the loss",
        fmtX: () => "", fmtY: (v) => (Math.round(v) === 0 ? "1" : "1e" + Math.round(v)).replace("-", "−") });
      // healthy band
      ctx.fillStyle = fade(c.good, 0.1); ctx.fillRect(pad.l, sy(1), w - pad.l - pad.r, sy(-1) - sy(1));
      const bw = (sx(1) - sx(0)) * 0.72;
      gs.forEach((g, i) => {
        const lg = L.clamp(Math.log10(Math.max(g, 1e-300)), lo, hi);
        const x = sx(i + 0.5) - bw / 2, y0 = sy(lo);
        ctx.fillStyle = band(g, c);
        ctx.fillRect(x, sy(lg), bw, y0 - sy(lg));
        if (n <= 16 || i === 0 || i === n - 1 || (i + 1) % 5 === 0) {
          ctx.fillStyle = c.muted; ctx.font = `600 10px ${c.font}`; ctx.textAlign = "center"; ctx.textBaseline = "top";
          ctx.fillText(String(i + 1), sx(i + 0.5), h - 38);
        }
      });
      ctx.fillStyle = c.good; ctx.font = `600 11px ${c.font}`; ctx.textAlign = "right"; ctx.textBaseline = "bottom";
      ctx.fillText("healthy: 0.1 to 10", w - pad.r - 4, sy(1) - 3);
    });
    function update() {
      const gs = grads(), first = gs[0], f = factor();
      get("vg-f").textContent = num(f);
      get("vg-first").textContent = num(first);
      get("vg-first-stat").className = "stat " + (first >= 0.1 && first <= 10 ? "good" : "bad");
      L.challenge(ui.chal, +ui.depth.value >= 20 && first >= 0.1 && first <= 10);
      view.redraw();
    }
    [ui.depth, ui.w].forEach((e) => e.addEventListener("input", update));
    ui.act.addEventListener("change", update);
    update();
  })();
})();
