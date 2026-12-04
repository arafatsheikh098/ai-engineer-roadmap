/* Lesson: Training a Network. A from-scratch MLP trained live in the browser.
   (1) Training lab: dataset, optimizer (SGD / momentum / Adam), learning rate, batch size.
   (2) Overfitting lab: tiny noisy dataset, big network, dropout and weight decay, train/val curves. */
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

  // ---------------- data ----------------
  const DOM = 1.25;
  function makeData(kind, n, noise, seed) {
    const r = L.rng(seed), pts = [];
    for (let i = 0; i < n; i++) {
      let x, y, l;
      if (kind === "circle") {
        l = i % 2;
        const rad = l ? r() * 0.5 : 0.7 + r() * 0.3, a = r() * Math.PI * 2;
        x = rad * Math.cos(a); y = rad * Math.sin(a);
      } else if (kind === "xor") {
        x = r() * 2 - 1; y = r() * 2 - 1;
        x += x > 0 ? 0.06 : -0.06; y += y > 0 ? 0.06 : -0.06;
        l = x * y > 0 ? 1 : 0;
      } else if (kind === "spiral") {
        l = i % 2;
        const t = r();
        const rad = 0.1 + t * 0.9, a = t * 2 * Math.PI * 1.25 + (l ? Math.PI : 0);
        x = rad * Math.cos(a); y = rad * Math.sin(a);
      } else {          // "moons": two interleaved half circles
        l = i % 2;
        const a = r() * Math.PI;
        x = l ? 1 - Math.cos(a) - 0.5 : Math.cos(a) - 0.5;
        y = l ? 0.25 - Math.sin(a) * 0.8 : Math.sin(a) * 0.8 - 0.25;
        x *= 0.7; y *= 0.9;
      }
      x += r.normal() * noise; y += r.normal() * noise;
      pts.push([x, y, l]);
    }
    return pts;
  }

  // ---------------- network ----------------
  function makeNet(sizes, seed) {
    const r = L.rng(seed), layers = [];
    for (let l = 1; l < sizes.length; l++) {
      const nin = sizes[l - 1], nout = sizes[l];
      const W = new Float64Array(nin * nout), b = new Float64Array(nout);
      const s = Math.sqrt(1 / nin);                          // Xavier-style for tanh
      for (let i = 0; i < W.length; i++) W[i] = r.normal() * s;
      const z = () => new Float64Array(nin * nout), zb = () => new Float64Array(nout);
      layers.push({ nin, nout, W, b, gW: z(), gb: zb(), mW: z(), mb: zb(), vW: z(), vb: zb(),
        z: zb(), a: zb(), d: zb(), mask: zb() });
    }
    return { sizes, layers, input: new Float64Array(2), t: 0 };
  }
  function forward(net, x, y, drop, r) {
    net.input[0] = x; net.input[1] = y;
    let prev = net.input;
    const n = net.layers.length;
    for (let l = 0; l < n; l++) {
      const Ly = net.layers[l], last = l === n - 1;
      for (let o = 0; o < Ly.nout; o++) {
        let s = Ly.b[o];
        const off = o * Ly.nin;
        for (let i = 0; i < Ly.nin; i++) s += Ly.W[off + i] * prev[i];
        Ly.z[o] = s;
        if (last) Ly.a[o] = 1 / (1 + Math.exp(-s));
        else {
          let a = Math.tanh(s);
          if (drop > 0 && r) { const keep = r() >= drop ? 1 / (1 - drop) : 0; Ly.mask[o] = keep; a *= keep; } else Ly.mask[o] = 1;
          Ly.a[o] = a;
        }
      }
      prev = Ly.a;
    }
    return prev[0];
  }
  function backward(net, target) {
    const n = net.layers.length;
    for (let l = n - 1; l >= 0; l--) {
      const Ly = net.layers[l];
      if (l === n - 1) Ly.d[0] = Ly.a[0] - target;            // sigmoid + cross-entropy
      else {
        const nx = net.layers[l + 1];
        for (let i = 0; i < Ly.nout; i++) {
          let s = 0;
          for (let o = 0; o < nx.nout; o++) s += nx.W[o * nx.nin + i] * nx.d[o];
          const t = Math.tanh(Ly.z[i]);
          Ly.d[i] = s * Ly.mask[i] * (1 - t * t);
        }
      }
      const prev = l ? net.layers[l - 1].a : net.input;
      for (let o = 0; o < Ly.nout; o++) {
        const d = Ly.d[o];
        Ly.gb[o] += d;
        const off = o * Ly.nin;
        for (let i = 0; i < Ly.nin; i++) Ly.gW[off + i] += d * prev[i];
      }
    }
  }
  function step(net, opt, lr, bs, wd) {
    net.t++;
    const b1 = 0.9, b2 = 0.999, eps = 1e-8;
    const c1 = 1 - Math.pow(b1, net.t), c2 = 1 - Math.pow(b2, net.t);
    const upd = (P, G, M, V, decay) => {
      for (let i = 0; i < P.length; i++) {
        let g = G[i] / bs + (decay ? wd * P[i] : 0);
        if (opt === "sgd") P[i] -= lr * g;
        else if (opt === "momentum") { M[i] = 0.9 * M[i] + g; P[i] -= lr * M[i]; }
        else {
          M[i] = b1 * M[i] + (1 - b1) * g; V[i] = b2 * V[i] + (1 - b2) * g * g;
          P[i] -= lr * (M[i] / c1) / (Math.sqrt(V[i] / c2) + eps);
        }
        G[i] = 0;
      }
    };
    for (const Ly of net.layers) { upd(Ly.W, Ly.gW, Ly.mW, Ly.vW, true); upd(Ly.b, Ly.gb, Ly.mb, Ly.vb, false); }
  }
  function epoch(net, data, o, r) {
    const n = data.length, idx = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    const bs = Math.min(o.bs, n);
    let k = 0;
    for (let q = 0; q < n; q++) {
      const p = data[idx[q]];
      forward(net, p[0], p[1], o.drop, r); backward(net, p[2]);
      if (++k === bs) { step(net, o.opt, o.lr, k, o.wd); k = 0; }
    }
    if (k) step(net, o.opt, o.lr, k, o.wd);
  }
  function evaluate(net, data) {
    let loss = 0, acc = 0;
    for (const p of data) {
      const q = Math.min(1 - 1e-7, Math.max(1e-7, forward(net, p[0], p[1], 0, null)));
      loss -= p[2] ? Math.log(q) : Math.log(1 - q);
      if ((q > 0.5) === (p[2] === 1)) acc++;
    }
    return { loss: loss / data.length, acc: acc / data.length };
  }

  // ---------------- a reusable "lab": heatmap + loss curve + play loop ----------------
  function makeLab(o) {
    const S = { net: null, train: [], val: [], epoch: 0, playing: false, raf: 0, visible: true, rng: L.rng(5),
      hist: { tr: [], va: [] }, last: null, diverged: false, best: { loss: Infinity, epoch: 0 } };
    const G = 44;
    const off = document.createElement("canvas"); off.width = G; off.height = G;
    const octx = off.getContext("2d"), img = octx.createImageData(G, G);

    function record() {
      const tr = evaluate(S.net, S.train), va = evaluate(S.net, S.val);
      S.last = { tr, va };
      if (!isFinite(tr.loss)) S.diverged = true;
      S.hist.tr.push(tr.loss); S.hist.va.push(va.loss);
      if (va.loss < S.best.loss) S.best = { loss: va.loss, epoch: S.epoch };
    }
    function reset(seedBump) {
      const c = o.cfg();
      S.train = o.data().train; S.val = o.data().val;
      S.seed = (S.seed || 1) + (seedBump ? 1 : 0);
      S.net = makeNet(c.sizes, S.seed * 7919);
      S.rng = L.rng(S.seed * 31 + 7);
      S.epoch = 0; S.diverged = false; S.hist = { tr: [], va: [] }; S.best = { loss: Infinity, epoch: 0 };
      record(); draw();
    }
    function train(n) {
      const c = o.cfg();
      for (let e = 0; e < n && !S.diverged && (!o.maxEpochs || S.epoch < o.maxEpochs); e++) {
        epoch(S.net, S.train, c, S.rng);
        S.epoch++;
        record();
      }
    }
    const heat = L.canvas(o.heatEl, (ctx, w, h, c) => {
      if (!S.net) return;
      const A = rgbOf(c.c1) || [47, 111, 223], B = rgbOf(c.c2) || [224, 86, 59], Sf = rgbOf(c.surface) || [255, 255, 255];
      const d = img.data;
      for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
        const p = forward(S.net, -DOM + ((i + 0.5) / G) * 2 * DOM, DOM - ((j + 0.5) / G) * 2 * DOM, 0, null);
        const col = p > 0.5 ? B : A, t = 0.08 + 0.5 * Math.min(1, Math.abs(p - 0.5) * 2), k = (j * G + i) * 4;
        d[k] = Sf[0] + (col[0] - Sf[0]) * t; d[k + 1] = Sf[1] + (col[1] - Sf[1]) * t; d[k + 2] = Sf[2] + (col[2] - Sf[2]) * t; d[k + 3] = 255;
      }
      octx.putImageData(img, 0, 0);
      const size = Math.min(w - 20, h - 20), ox = (w - size) / 2, oy = (h - size) / 2;
      ctx.imageSmoothingEnabled = true; ctx.drawImage(off, ox, oy, size, size);
      ctx.strokeStyle = c.line; ctx.strokeRect(ox + 0.5, oy + 0.5, size - 1, size - 1);
      const X = (v) => ox + ((v + DOM) / (2 * DOM)) * size, Y = (v) => oy + ((DOM - v) / (2 * DOM)) * size;
      const r = size < 300 ? 2.8 : 3.6;
      ctx.save(); ctx.beginPath(); ctx.rect(ox, oy, size, size); ctx.clip();
      if (o.showVal) for (const p of S.val) {
        ctx.strokeStyle = p[2] ? c.c2 : c.c1; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(X(p[0]), Y(p[1]), r * 0.9, 0, Math.PI * 2); ctx.stroke();
      }
      for (const p of S.train) {
        ctx.fillStyle = p[2] ? c.c2 : c.c1; ctx.strokeStyle = c.surface; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(X(p[0]), Y(p[1]), o.bigDots ? r * 1.5 : r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
      if (S.diverged) {
        ctx.fillStyle = fade(c.surface, 0.88); ctx.fillRect(ox, oy + size / 2 - 24, size, 48);
        ctx.fillStyle = c.bad; ctx.font = `700 14px ${c.font}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("Training blew up. Lower the learning rate.", ox + size / 2, oy + size / 2);
      }
    });
    const loss = L.canvas(o.lossEl, (ctx, w, h, c) => {
      const H = S.hist, n = Math.max(2, H.tr.length);
      const maxE = Math.max(o.maxEpochs || 100, Math.ceil((n - 1) / 100) * 100);
      const fin = H.tr.concat(H.va).filter(isFinite);
      const ymax = Math.max(0.2, Math.min(o.ymax || 1.5, Math.ceil(Math.max(0.1, ...fin) * 5) / 5));
      const { sx, sy } = L.axes(ctx, w, h, c, { x: [0, maxE], y: [0, ymax], ticks: 4, pad: { l: 40, r: 12, t: 26, b: 34 }, xLabel: "epoch",
        fmt: (v) => (v >= 10 ? Math.round(v).toString() : String(+v.toFixed(2))) });
      const stride = Math.max(1, Math.floor(H.tr.length / 400));
      const line = (arr, col, dash) => {
        ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash(dash || []); ctx.beginPath();
        let started = false;
        for (let i = 0; i < arr.length; i += (i + stride < arr.length ? stride : 1)) {
          const v = arr[i]; if (!isFinite(v)) break;
          const Xp = sx(i), Yp = sy(Math.min(v, ymax));
          if (!started) { ctx.moveTo(Xp, Yp); started = true; } else ctx.lineTo(Xp, Yp);
          if (i === arr.length - 1) break;
        }
        ctx.stroke(); ctx.setLineDash([]);
      };
      line(H.va, c.c2, [5, 4]);
      line(H.tr, c.accent);
      if (o.markBest && isFinite(S.best.loss) && S.epoch > 0) {
        ctx.fillStyle = c.good; ctx.beginPath(); ctx.arc(sx(S.best.epoch), sy(Math.min(S.best.loss, ymax)), 4.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.font = `600 11px ${c.font}`; ctx.textBaseline = "middle"; ctx.textAlign = "left";
      let lx = 46;
      const key = (t, col, dash) => { ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(lx, 12); ctx.lineTo(lx + 16, 12); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = c.ink2; ctx.fillText(t, lx + 20, 12); lx += ctx.measureText(t).width + 36; };
      key("train loss", c.accent); key("validation loss", c.c2, [5, 4]);
      if (o.markBest) { ctx.fillStyle = c.good; ctx.beginPath(); ctx.arc(lx + 4, 12, 4, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = c.ink2; ctx.fillText("best val", lx + 12, 12); }
    });
    function draw() { o.readouts(S); heat.redraw(); loss.redraw(); }
    let perFrame = 2;
    function frame() {
      S.raf = 0;
      if (!S.playing || !S.visible) return;
      const t0 = performance.now();
      train(perFrame);
      const dt = performance.now() - t0;
      perFrame = L.clamp(Math.round(perFrame * (dt > 14 ? 0.7 : dt < 7 ? 1.3 : 1)) || 1, 1, o.maxPerFrame || 8);
      if (S.diverged || (o.maxEpochs && S.epoch >= o.maxEpochs)) setPlaying(false);
      o.readouts(S); heat.paintNow(); loss.paintNow();
      if (S.playing) S.raf = requestAnimationFrame(frame);
    }
    function setPlaying(on) {
      S.playing = on;
      if (o.playBtn) { o.playBtn.textContent = on ? "⏸ Pause" : "▶ Train"; o.playBtn.setAttribute("aria-pressed", on ? "true" : "false"); }
      if (on && !S.raf && S.visible) S.raf = requestAnimationFrame(frame);
      if (!on && S.raf) { cancelAnimationFrame(S.raf); S.raf = 0; }
    }
    if ("IntersectionObserver" in window) new IntersectionObserver((ents) => {
      S.visible = ents[0].isIntersecting;
      if (S.visible && S.playing && !S.raf) S.raf = requestAnimationFrame(frame);
    }).observe(o.heatEl);
    if (o.playBtn) o.playBtn.addEventListener("click", () => {
      if (S.diverged || (o.maxEpochs && S.epoch >= o.maxEpochs)) reset(false);
      if (L.reducedMotion() && !S.playing) { train(o.jump || 100); draw(); return; }
      setPlaying(!S.playing);
    });
    return { S, reset, train, draw, setPlaying };
  }

  // =====================================================================
  // 1. Training lab
  // =====================================================================
  (function lab1() {
    const heatEl = get("tr-heat");
    if (!heatEl) return;
    const ui = { data: get("tr-data"), opt: get("tr-opt"), lr: get("tr-lr"), bs: get("tr-bs"), play: get("tr-play"), step: get("tr-step"), reset: get("tr-reset"), chal: get("ch-train") };
    let kind = "circle";
    let cache = null;
    const data = () => {
      if (!cache || cache.kind !== kind) cache = { kind, train: makeData(kind, 200, 0.06, 11), val: makeData(kind, 100, 0.06, 23) };
      return cache;
    };
    const lab = makeLab({
      heatEl, lossEl: get("tr-loss"), playBtn: ui.play, showVal: false, data, ymax: 1.2, maxPerFrame: 6,
      cfg: () => ({ sizes: [2, 10, 10, 1], opt: ui.opt.value, lr: +ui.lr.value, bs: +ui.bs.value, drop: 0, wd: 0 }),
      readouts(S) {
        const R = S.last, f = (v) => (isFinite(v) ? v.toFixed(3) : "💥");
        get("tr-epoch").textContent = String(S.epoch);
        get("tr-steps").textContent = String(S.net ? S.net.t : 0);
        if (!R) return;
        get("tr-trl").textContent = f(R.tr.loss);
        get("tr-val").textContent = f(R.va.loss);
        get("tr-acc").textContent = Math.round(R.va.acc * 100) + "%";
        get("tr-acc-stat").className = "stat " + (R.va.acc >= 0.9 ? "good" : "");
        L.challenge(ui.chal, kind === "spiral" && S.epoch > 0 && S.epoch <= 300 && R.va.acc >= 0.9);
      },
    });
    ui.data.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-set]");
      if (!b) return;
      kind = b.dataset.set;
      L.$$("button[data-set]", ui.data).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      lab.reset(false);
    });
    ui.step.addEventListener("click", () => { lab.setPlaying(false); if (lab.S.diverged) lab.reset(false); lab.train(1); lab.draw(); });
    ui.reset.addEventListener("click", () => { lab.setPlaying(false); lab.reset(true); });
    [ui.opt, ui.lr, ui.bs].forEach((el) => el.addEventListener("change", () => { lab.setPlaying(false); lab.reset(false); }));
    lab.reset(false);
  })();

  // =====================================================================
  // 2. Overfitting lab
  // =====================================================================
  (function lab2() {
    const heatEl = get("of-heat");
    if (!heatEl) return;
    const ui = { drop: get("of-drop"), wd: get("of-wd"), play: get("of-play"), reset: get("of-reset"), chal: get("ch-overfit") };
    const MAX = 1200;
    const D = { train: makeData("moons", 30, 0.18, 3), val: makeData("moons", 300, 0.18, 77) };
    const lab = makeLab({
      heatEl, lossEl: get("of-loss"), playBtn: ui.play, showVal: false, bigDots: true, data: () => D, ymax: 1.6, markBest: true,
      maxEpochs: MAX, maxPerFrame: 12, jump: MAX,
      cfg: () => ({ sizes: [2, 40, 40, 1], opt: "adam", lr: 0.01, bs: 30, drop: +ui.drop.value, wd: +ui.wd.value }),
      readouts(S) {
        const R = S.last, f = (v) => (isFinite(v) ? v.toFixed(3) : "💥");
        get("of-epoch").textContent = `${S.epoch} / ${MAX}`;
        if (!R) return;
        get("of-trl").textContent = f(R.tr.loss);
        get("of-val").textContent = f(R.va.loss);
        get("of-best").textContent = `${f(S.best.loss)} (epoch ${S.best.epoch})`;
        const gap = R.va.loss / S.best.loss;
        get("of-gap").textContent = S.epoch ? `+${Math.round((gap - 1) * 100)}%` : "–";
        get("of-gap-stat").className = "stat " + (S.epoch >= MAX ? (gap <= 1.1 ? "good" : "bad") : "");
        L.challenge(ui.chal, S.epoch >= MAX && gap <= 1.1 && R.va.loss < 0.4);
      },
    });
    ui.reset.addEventListener("click", () => { lab.setPlaying(false); lab.reset(false); });
    [ui.drop, ui.wd].forEach((el) => el.addEventListener("change", () => { lab.setPlaying(false); lab.reset(false); }));
    lab.reset(false);
  })();
})();
