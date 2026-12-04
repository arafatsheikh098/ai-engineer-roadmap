/* Lesson: Neural Networks. (1) a tweakable neuron with its activation curve,
   (2) an animated forward pass through a hand-wired 2-2-1 ReLU network that solves XOR. */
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
  const fmt = (v, d = 2) => (Math.abs(v) < 0.5 * Math.pow(10, -d) ? (0).toFixed(d) : v.toFixed(d)).replace("-", "−");
  function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }

  // ---------- activations ----------
  const ACT = {
    sigmoid: { f: (z) => 1 / (1 + Math.exp(-z)), y: [-0.1, 1.1], name: "sigmoid" },
    relu: { f: (z) => Math.max(0, z), y: [-1, 6], name: "ReLU" },
    tanh: { f: (z) => Math.tanh(z), y: [-1.15, 1.15], name: "tanh" },
    gelu: { f: (z) => 0.5 * z * (1 + Math.tanh(Math.sqrt(2 / Math.PI) * (z + 0.044715 * z * z * z))), y: [-1, 6], name: "GELU" },
  };

  // =====================================================================
  // 1. Tweakable neuron
  // =====================================================================
  (function neuron() {
    const el = get("nn-neuron");
    if (!el) return;
    const ui = { x1: get("nn-x1"), x2: get("nn-x2"), w1: get("nn-w1"), w2: get("nn-w2"), b: get("nn-b"), act: get("nn-act"),
      ripe: get("nn-ripe"), green: get("nn-green"), chal: get("ch-neuron") };
    const MANGO = { ripe: [0.9, 0.8], green: [0.2, 0.1] };
    const v = (k) => +ui[k].value;
    const act = () => ACT[ui.act.value] || ACT.sigmoid;
    const zOf = (x1, x2) => v("w1") * x1 + v("w2") * x2 + v("b");

    const view = L.canvas(el, (ctx, w, h, c) => {
      const A = act(), x1 = v("x1"), x2 = v("x2"), w1 = v("w1"), w2 = v("w2"), b = v("b");
      const z = zOf(x1, x2), out = A.f(z);
      const small = w < 600;
      // geometry
      const netH = small ? h * 0.52 : h;
      const inX = small ? 40 : 70, sumX = small ? w * 0.48 : w * 0.34, outX = small ? w - 44 : w * 0.93;
      const inY = small ? [netH * 0.36, netH * 0.84] : [netH * 0.3, netH * 0.72], sumY = small ? netH * 0.6 : netH * 0.5;
      const R = small ? 20 : 26;
      const plot = small ? { x: 46, y: netH + 8, w: w - 64, h: h - netH - 30 } : { x: w * 0.48, y: 40, w: w * 0.32, h: h - 90 };

      // edges input -> sum
      [[x1, w1], [x2, w2]].forEach(([xv, wv], i) => {
        const col = wv >= 0 ? c.c1 : c.c2;
        ctx.strokeStyle = fade(col, 0.35 + 0.6 * Math.min(1, Math.abs(wv) / 4));
        ctx.lineWidth = 1 + Math.abs(wv) * 2;
        ctx.beginPath(); ctx.moveTo(inX + R, inY[i]); ctx.lineTo(sumX - R, sumY); ctx.stroke();
        const mx = (inX + sumX) / 2, my = (inY[i] + sumY) / 2 + (i ? 16 : -16);
        ctx.fillStyle = col; ctx.font = `700 ${small ? 11 : 12}px ${c.mono}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(`w${i ? "₂" : "₁"} = ${fmt(wv, 1)}`, mx, my);
      });
      // edge sum -> activation -> output
      ctx.strokeStyle = c.ink2; ctx.lineWidth = 2;
      if (small) {
        ctx.beginPath(); ctx.moveTo(sumX + R, sumY); ctx.lineTo(outX - R, sumY); ctx.stroke();
        ctx.fillStyle = c.muted; ctx.font = `600 11px ${c.font}`; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
        ctx.fillText(`${A.name}(z)`, (sumX + outX) / 2, sumY - 6);
      } else {
        ctx.beginPath(); ctx.moveTo(sumX + R, sumY); ctx.lineTo(plot.x - 6, sumY); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(plot.x + plot.w + 6, sumY); ctx.lineTo(outX - R, sumY); ctx.stroke();
      }
      // nodes
      const node = (x, y, fill, stroke, top, bottom, label) => {
        ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = c.ink; ctx.font = `700 ${small ? 12 : 14}px ${c.mono}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(label, x, y + 0.5);
        ctx.font = `600 ${small ? 10.5 : 12}px ${c.font}`; ctx.fillStyle = c.ink2;
        if (top) { ctx.textBaseline = "bottom"; ctx.fillText(top, x, y - R - 5); }
        if (bottom) { ctx.textBaseline = "top"; ctx.fillText(bottom, x, y + R + 5); }
      };
      node(inX, inY[0], c.surface2, c.line, small ? null : "x₁ softness", small ? "x₁ softness" : null, fmt(x1));
      node(inX, inY[1], c.surface2, c.line, null, "x₂ smell", fmt(x2));
      node(sumX, sumY, c.surface, c.ink2, "Σ + bias", `b = ${fmt(b, 1)}`, fmt(z, small ? 1 : 2));
      node(outX, sumY, fade(c.accent, 0.18), c.accent, "output", null, fmt(out, small ? 1 : 2));

      // activation plot
      const zr = [-6, 6];
      const sx = L.scale(zr, [plot.x, plot.x + plot.w]), sy = L.scale(A.y, [plot.y + plot.h, plot.y]);
      ctx.fillStyle = c.surface2; rrect(ctx, plot.x - 4, plot.y - 4, plot.w + 8, plot.h + 8, 8); ctx.fill();
      ctx.strokeStyle = c.line; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(plot.x, sy(0)); ctx.lineTo(plot.x + plot.w, sy(0)); ctx.moveTo(sx(0), plot.y); ctx.lineTo(sx(0), plot.y + plot.h); ctx.stroke();
      ctx.strokeStyle = c.accent; ctx.lineWidth = 2.5; ctx.beginPath();
      for (let i = 0; i <= 120; i++) {
        const zz = zr[0] + (i / 120) * (zr[1] - zr[0]);
        const yy = L.clamp(A.f(zz), A.y[0], A.y[1]);
        if (i) ctx.lineTo(sx(zz), sy(yy)); else ctx.moveTo(sx(zz), sy(yy));
      }
      ctx.stroke();
      ctx.fillStyle = c.muted; ctx.font = `600 11px ${c.font}`; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText(`${A.name}(z)`, plot.x + 4, plot.y + 2);
      ctx.textAlign = "right"; ctx.textBaseline = "bottom"; ctx.fillText("z →", plot.x + plot.w - 2, sy(0) - 2);
      // mango markers
      [["ripe", c.c3], ["green", c.c5]].forEach(([k, col]) => {
        const zz = zOf(...MANGO[k]);
        if (zz < zr[0] || zz > zr[1]) return;
        const yy = L.clamp(A.f(zz), A.y[0], A.y[1]);
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(sx(zz), sy(yy), 4, 0, Math.PI * 2); ctx.fill();
      });
      // current z marker
      const zc = L.clamp(z, zr[0], zr[1]), yc = L.clamp(out, A.y[0], A.y[1]);
      ctx.setLineDash([4, 4]); ctx.strokeStyle = c.ink2; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(sx(zc), sy(0)); ctx.lineTo(sx(zc), sy(yc)); ctx.lineTo(plot.x, sy(yc)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = c.accent; ctx.strokeStyle = c.surface; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx(zc), sy(yc), 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.font = `600 10.5px ${c.font}`; ctx.textAlign = "left"; ctx.textBaseline = "bottom";
      let lx = plot.x + 4; const ly = plot.y + plot.h + (small ? 18 : 20);
      [["● ripe", c.c3], ["● green", c.c5], ["● current", c.accent]].forEach(([t, col]) => { ctx.fillStyle = col; ctx.fillText(t, lx, ly); lx += ctx.measureText(t).width + 12; });
      if (z < zr[0] || z > zr[1]) { ctx.fillStyle = c.muted; ctx.textAlign = "right"; ctx.fillText("z off the chart", plot.x + plot.w, ly); }
    });

    function update() {
      const A = act();
      const z = zOf(v("x1"), v("x2"));
      const pr = A.f(zOf(...MANGO.ripe)), pg = A.f(zOf(...MANGO.green));
      get("nn-z").textContent = fmt(z);
      get("nn-out").textContent = fmt(A.f(z), 3);
      get("nn-pr").textContent = fmt(pr, 3);
      get("nn-pg").textContent = fmt(pg, 3);
      const sig = ui.act.value === "sigmoid";
      get("nn-ripe-stat").className = "stat" + (sig ? (pr > 0.8 ? " good" : " bad") : "");
      get("nn-green-stat").className = "stat" + (sig ? (pg < 0.2 ? " good" : " bad") : "");
      L.challenge(ui.chal, sig && pr > 0.8 && pg < 0.2);
      const x = [v("x1"), v("x2")];
      ui.ripe.setAttribute("aria-pressed", String(x[0] === 0.9 && x[1] === 0.8));
      ui.green.setAttribute("aria-pressed", String(x[0] === 0.2 && x[1] === 0.1));
      view.redraw();
    }
    const setMango = (k) => { ui.x1.value = MANGO[k][0]; ui.x2.value = MANGO[k][1]; L.syncRange(ui.x1); L.syncRange(ui.x2); update(); };
    ui.ripe.addEventListener("click", () => setMango("ripe"));
    ui.green.addEventListener("click", () => setMango("green"));
    ["x1", "x2", "w1", "w2", "b"].forEach((k) => ui[k].addEventListener("input", update));
    ui.act.addEventListener("change", update);
    update();
  })();

  // =====================================================================
  // 2. Forward pass through a 2-2-1 network (XOR)
  // =====================================================================
  (function xorNet() {
    const el = get("nn-net");
    if (!el) return;
    const ui = { inputs: get("xor-inputs"), run: get("xor-run"), step: get("xor-step"), v2: get("xor-v2"), body: get("xor-body"), chal: get("ch-xor") };
    const W1 = [[1, 1], [1, 1]], B1 = [0, -1];
    const S = { x: [1, 1], stage: 0, anim: null, raf: 0, ran: false };
    const relu = (z) => Math.max(0, z);
    function forward(x) {
      const z = W1.map((r, j) => r[0] * x[0] + r[1] * x[1] + B1[j]);
      const hh = z.map(relu);
      const o = 1 * hh[0] + +ui.v2.value * hh[1];
      return { z, h: hh, o, say: o > 0.5 ? 1 : 0 };
    }

    const view = L.canvas(el, (ctx, w, h, c) => {
      const f = forward(S.x), v2 = +ui.v2.value;
      const small = w < 560, R = small ? 22 : 28;
      const X = [small ? 40 : w * 0.12, w * 0.5, w - (small ? 46 : w * 0.14)];
      const P = { i: [[X[0], h * 0.3], [X[0], h * 0.7]], h: [[X[1], h * 0.26], [X[1], h * 0.74]], o: [[X[2], h * 0.5]] };
      const now = performance.now();
      const t = S.anim ? Math.min(1, (now - S.anim.t0) / S.anim.dur) : 1;
      const animLayer = S.anim ? S.anim.layer : -1;              // 0: input->hidden, 1: hidden->output
      const shownHidden = S.stage >= 1, shownOut = S.stage >= 2;
      // edges
      const edge = (a, b, wv, label, layer, k) => {
        const col = wv >= 0 ? c.c1 : c.c2;
        const lit = (layer === 0 && shownHidden) || (layer === 1 && shownOut) || animLayer === layer;
        ctx.strokeStyle = wv === 0 ? c.line : fade(col, lit ? 0.9 : 0.45);
        ctx.lineWidth = wv === 0 ? 1.2 : 1.2 + Math.abs(wv) * 1.6;
        ctx.setLineDash(wv === 0 ? [5, 5] : []);
        ctx.beginPath(); ctx.moveTo(a[0] + R, a[1]); ctx.lineTo(b[0] - R, b[1]); ctx.stroke(); ctx.setLineDash([]);
        // pulse
        if (animLayer === layer) {
          const px = L.lerp(a[0] + R, b[0] - R, t), py = L.lerp(a[1], b[1], t);
          ctx.fillStyle = c.c5; ctx.beginPath(); ctx.arc(px, py, small ? 5 : 6.5, 0, Math.PI * 2); ctx.fill();
        }
        const lt = layer === 0 ? 0.3 : 0.6;
        const lx = L.lerp(a[0], b[0], lt), ly = L.lerp(a[1], b[1], lt) + (k % 2 ? 12 : -12);
        ctx.font = `700 ${small ? 10 : 11.5}px ${c.mono}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        const tw = ctx.measureText(label).width + 8;
        ctx.fillStyle = c.surface; ctx.fillRect(lx - tw / 2, ly - 8, tw, 16);
        ctx.fillStyle = wv === 0 ? c.muted : col; ctx.fillText(label, lx, ly);
      };
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) edge(P.i[i], P.h[j], W1[j][i], `${W1[j][i]}`, 0, i * 2 + j);
      edge(P.h[0], P.o[0], 1, "1", 1, 0);
      edge(P.h[1], P.o[0], v2, fmt(v2, 1), 1, 1);
      // nodes
      const node = (p, txt, active, fill) => {
        ctx.fillStyle = fill || c.surface2; ctx.strokeStyle = active ? c.accent : c.line; ctx.lineWidth = active ? 2.5 : 1.5;
        ctx.beginPath(); ctx.arc(p[0], p[1], R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = c.ink; ctx.font = `700 ${small ? 12 : 14}px ${c.mono}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(txt, p[0], p[1] + 0.5);
      };
      const cap = (p, txt, below, col) => {
        ctx.fillStyle = col || c.ink2; ctx.font = `600 ${small ? 10 : 11.5}px ${c.font}`; ctx.textAlign = "center";
        ctx.textBaseline = below ? "top" : "bottom";
        ctx.fillText(txt, p[0], p[1] + (below ? R + 5 : -R - 5));
      };
      S.x.forEach((xv, i) => { node(P.i[i], String(xv), true, fade(c.c1, 0.15)); cap(P.i[i], `x${i ? "₂" : "₁"}`, i === 1); });
      const hDone = shownHidden && !(animLayer === 0);
      f.h.forEach((hv, j) => {
        node(P.h[j], hDone ? fmt(hv, 0) : "?", hDone, hDone && hv > 0 ? fade(c.c3, 0.2) : null);
        const lab = `h${j ? "₂" : "₁"} · bias ${B1[j]}`;
        cap(P.h[j], hDone ? `${lab} · z=${f.z[j]} → ReLU ${hv}` : lab, j === 1);
      });
      const oDone = shownOut && !(animLayer === 1);
      node(P.o[0], oDone ? fmt(f.o, 1) : "?", oDone, oDone ? fade(f.say === (S.x[0] ^ S.x[1]) ? c.good : c.bad, 0.2) : null);
      cap(P.o[0], "output", false);
      if (oDone) {
        const ok = f.say === (S.x[0] ^ S.x[1]);
        cap(P.o[0], `says ${f.say} ${ok ? "✓" : "✗"}`, true, ok ? c.good : c.bad);
      }
      ctx.fillStyle = c.muted; ctx.font = `600 10.5px ${c.font}`; ctx.textBaseline = "bottom";
      ctx.textAlign = "center";
      ctx.fillText("input", X[0], h - 4); ctx.fillText("hidden layer (ReLU)", X[1], h - 4); ctx.fillText("output", X[2], h - 4);
      if (S.anim && !S.raf) S.raf = requestAnimationFrame(tick);
    });

    function tick() {
      S.raf = 0;
      if (!S.anim) return;
      if (performance.now() - S.anim.t0 >= S.anim.dur) {
        S.stage = S.anim.layer + 1;
        const chain = S.anim.chain;
        S.anim = null;
        if (chain && S.stage < 2) { startAnim(S.stage); return; }
        table();
      }
      view.redraw();
    }
    function startAnim(layer, chain) {
      if (L.reducedMotion()) { S.stage = chain ? 2 : layer + 1; S.anim = null; table(); view.redraw(); return; }
      S.anim = { layer, t0: performance.now(), dur: 750, chain: chain || (S.anim && S.anim.chain) };
      view.redraw();
    }
    function table() {
      const v2 = +ui.v2.value;
      const rows = [[0, 0], [0, 1], [1, 0], [1, 1]];
      let allOk = true;
      ui.body.replaceChildren(...rows.map((x) => {
        const hh = [relu(x[0] + x[1]), relu(x[0] + x[1] - 1)];
        const o = hh[0] + v2 * hh[1], say = o > 0.5 ? 1 : 0, want = x[0] ^ x[1], ok = say === want;
        if (!ok) allOk = false;
        const cur = x[0] === S.x[0] && x[1] === S.x[1];
        return L.h("tr", { class: cur ? "cur" : "" },
          L.h("td", {}, String(x[0])), L.h("td", {}, String(x[1])), L.h("td", {}, String(want)),
          L.h("td", { class: "mono" }, fmt(o, 1)), L.h("td", {}, String(say)),
          L.h("td", { class: ok ? "ok" : "no" }, ok ? "✓" : "✗"));
      }));
      L.challenge(ui.chal, allOk && S.ran && S.stage === 2 && S.x[0] === 1 && S.x[1] === 1);
    }

    ui.inputs.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-in]");
      if (!b) return;
      S.x = b.dataset.in.split(",").map(Number);
      L.$$("button[data-in]", ui.inputs).forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
      S.stage = 0; S.anim = null; table(); view.redraw();
    });
    ui.run.addEventListener("click", () => { S.ran = true; S.stage = 0; S.anim = null; startAnim(0, true); });
    ui.step.addEventListener("click", () => {
      if (S.anim) return;
      S.ran = true;
      if (S.stage >= 2) { S.stage = 0; table(); view.redraw(); return; }
      startAnim(S.stage, false);
    });
    ui.v2.addEventListener("input", () => { table(); view.redraw(); });
    table();
  })();
})();
