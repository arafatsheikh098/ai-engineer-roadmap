/* Lesson 2 · Embeddings. (1) A meaning map: 31 English/Bangla sentences embedded with the toy
 * model from rag-data.js and drawn in 2D; the learner's query is placed and its nearest
 * neighbours light up with cosine scores. (2) A draggable two-arrow cosine playground. */
(function () {
  "use strict";
  const L = window.LearnAI, R = window.RAGDATA;
  if (!L || !R) return;
  const $ = (id) => document.getElementById(id);
  const h = L.h;

  /* ===================== Viz 1: meaning map ===================== */
  const MAP = [
    "Pay tuition by the 15th of the semester", "The late fine is Tk 500 a week", "You can pay fees with bKash or Nagad", "টিউশন ফি কীভাবে পরিশোধ করব?",
    "Final exams are held in week 15", "Retake a failed exam with Form R-12", "Exam results come out on the portal", "পরীক্ষার রুটিন কবে দেবে?",
    "The library opens at 8 am", "Borrow up to 5 books for 14 days", "Book a group study room in the library", "লাইব্রেরিতে কয়টা বই নেওয়া যায়?",
    "Hostel gates close at 10:30 pm", "Apply for a hostel seat in December", "No cooking in hostel rooms", "হোস্টেলে সিট পাওয়ার নিয়ম কী?",
    "The first bus leaves GEC Circle at 7 am", "Replace a lost bus card for Tk 200", "বিশ্ববিদ্যালয়ের বাস কখন ছাড়ে?",
    "Need-based stipend: apply with Form S-3", "Merit scholarships for top students", "বৃত্তির জন্য কীভাবে আবেদন করব?",
    "Submit a medical certificate if you miss class", "You need 70% attendance", "অসুস্থ হয়ে ক্লাস মিস করলে কী করব?",
    "Bangladesh won the cricket match", "The batsman hit a six", "আজ বিকেলে ক্রিকেট খেলা হবে",
    "Heavy rain is expected in Chattogram tonight", "Monsoon floods block the road", "আজ খুব বৃষ্টি হচ্ছে",
  ];
  const isBn = (s) => /[ঀ-৿]/.test(s);
  const dominant = (text) => {
    const w = R.conceptWeights(text);
    let best = -1, bw = 0;
    R.CONCEPTS.forEach((c, i) => { if (c.at && w[i] > bw) { bw = w[i]; best = i; } });
    return best;
  };
  const PTS = MAP.map((t) => ({ t, v: R.embed(t), p: R.mapXY(t), k: dominant(t), bn: isBn(t) }));

  const cv = $("em-canvas"), qIn = $("em-q");
  if (cv && qIn) {
    const S = { hover: -1, touched: false };
    let geom = null, cur = null, placed = [];

    function compute() {
      const q = qIn.value.trim();
      const v = R.embed(q || " ");
      const ranked = PTS.map((p, i) => ({ i, s: R.cosine(v, p.v) })).sort((a, b) => b.s - a.s);
      cur = { q, v, pos: R.mapXY(q, 0), ranked, top: ranked.slice(0, 3) };
    }
    const short = (s, n) => (Array.from(s).length > n ? Array.from(s).slice(0, n - 1).join("") + "…" : s);

    function labelBox(ctx, c, text, x, y, w, opts = {}) {
      ctx.font = `${opts.bold ? 700 : 500} 11.5px ${c.font}`;
      const tw = ctx.measureText(text).width, pad = 4, bh = 18;
      let lx = x + 9, ly = y - bh / 2;
      if (lx + tw + pad * 2 > w - 4) lx = x - 9 - tw - pad * 2;
      lx = Math.max(4, lx);
      // nudge down until it doesn't overlap a label already placed this frame
      const bw = tw + pad * 2;
      for (let n = 0; n < 8 && placed.some((b) => lx < b.x + b.w && lx + bw > b.x && ly < b.y + b.h && ly + bh > b.y); n++) ly += bh + 2;
      placed.push({ x: lx, y: ly, w: bw, h: bh });
      y = ly + bh / 2;
      ctx.fillStyle = L.alpha(c.surface, 0.92);
      ctx.strokeStyle = opts.stroke || c.line; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(lx, ly, tw + pad * 2, bh, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = opts.color || c.ink; ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(text, lx + pad, y + 0.5);
    }

    const view = L.canvas(cv, (ctx, w, hh, c) => {
      if (!cur) compute();
      placed = [];
      const pad = 22, span = 22;
      const sxk = (w - pad * 2) / span, syk = (hh - pad * 2) / span;   // stretch to fill: the 2D layout is only a picture
      const X = (x) => w / 2 + x * sxk, Y = (y) => hh / 2 - y * syk;
      geom = { X, Y };
      // grid
      ctx.strokeStyle = c.line; ctx.lineWidth = 1; ctx.globalAlpha = 0.6;
      for (let g = -10; g <= 10; g += 5) { ctx.beginPath(); ctx.moveTo(X(g), Y(-11)); ctx.lineTo(X(g), Y(11)); ctx.stroke(); ctx.beginPath(); ctx.moveTo(X(-11), Y(g)); ctx.lineTo(X(11), Y(g)); ctx.stroke(); }
      ctx.globalAlpha = 1;
      // cluster names
      ctx.font = `700 11px ${c.font}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      R.CONCEPTS.forEach((k) => {
        if (!k.at) return;
        ctx.fillStyle = L.alpha(c[k.col], 0.85);
        ctx.fillText(k.label.toUpperCase(), X(k.at[0]), Y(k.at[1] + 2.5));
      });
      // lines to neighbours
      const qx = X(cur.pos.x), qy = Y(cur.pos.y);
      cur.top.forEach((r, n) => {
        const p = PTS[r.i];
        ctx.strokeStyle = L.alpha(c.accent, 0.85 - n * 0.2); ctx.lineWidth = 2.5 - n * 0.5; ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(X(p.p.x), Y(p.p.y)); ctx.stroke();
      });
      ctx.setLineDash([]);
      // dots
      PTS.forEach((p, i) => {
        const col = p.k >= 0 ? c[R.CONCEPTS[p.k].col] : c.muted;
        const isTop = cur.top.some((r) => r.i === i);
        ctx.fillStyle = col;
        ctx.beginPath();
        if (p.bn) { const r = isTop ? 6.5 : 5; ctx.moveTo(X(p.p.x), Y(p.p.y) - r); ctx.lineTo(X(p.p.x) + r, Y(p.p.y)); ctx.lineTo(X(p.p.x), Y(p.p.y) + r); ctx.lineTo(X(p.p.x) - r, Y(p.p.y)); ctx.closePath(); }
        else ctx.arc(X(p.p.x), Y(p.p.y), isTop ? 6 : 4.5, 0, Math.PI * 2);
        ctx.fill();
        if (isTop) { ctx.strokeStyle = c.ink; ctx.lineWidth = 1.5; ctx.stroke(); }
      });
      // query star
      ctx.fillStyle = c.accent; ctx.strokeStyle = c.surface; ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) { const r = i % 2 ? 5 : 12, t = -Math.PI / 2 + (i * Math.PI) / 5; ctx.lineTo(qx + r * Math.cos(t), qy + r * Math.sin(t)); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // labels: neighbours, hovered, query
      const lim = w < 520 ? 22 : 34;
      cur.top.forEach((r, n) => { const p = PTS[r.i]; labelBox(ctx, c, `${n + 1}. ${short(p.t, lim)}  ${r.s.toFixed(2)}`, X(p.p.x), Y(p.p.y), w, { stroke: c.accent }); });
      if (S.hover >= 0 && !cur.top.some((r) => r.i === S.hover)) { const p = PTS[S.hover]; labelBox(ctx, c, short(p.t, lim + 8), X(p.p.x), Y(p.p.y), w); }
      labelBox(ctx, c, "★ " + short(cur.q || "(empty)", lim), qx, qy - 20, w, { bold: true, color: c.accent, stroke: c.accent });
      if (!cur.pos.topic && cur.q) { ctx.fillStyle = c.muted; ctx.font = `12px ${c.font}`; ctx.textAlign = "center"; ctx.fillText("No topic words recognised: the query lands in the middle, near nothing.", w / 2, hh - 12); }
      // legend
      ctx.font = `11px ${c.font}`; ctx.fillStyle = c.muted; ctx.textAlign = "right"; ctx.textBaseline = "top";
      ctx.fillText("● English   ◆ Bangla", w - 10, 8);
    });

    function update() {
      compute();
      const nn = $("em-nn");
      if (nn) nn.replaceChildren(...cur.ranked.slice(0, 5).map((r, n) => {
        const p = PTS[r.i];
        return h("div", { class: "nn" },
          h("span", { class: "rank" }, `#${n + 1}`),
          h("span", {}, h("span", { lang: p.bn ? "bn" : null }, p.t), h("span", { class: "bar" }, h("i", { style: `width:${Math.max(0, r.s) * 100}%` }))),
          h("span", { class: "sc" }, r.s.toFixed(2)));
      }));
      const w = R.conceptWeights(cur.q);
      const box = $("em-concepts");
      const chips = R.CONCEPTS.map((k, i) => (w[i] ? h("span", { class: "pill acc" }, `${k.label} ×${w[i]}`) : null)).filter(Boolean);
      if (box) box.replaceChildren(...(chips.length ? chips : [h("span", { class: "muted", style: "font-size:.88rem" }, "No topic words found. Only the shared 'sentence' direction and a few word buckets are non-zero, so every score is low.")]));
      const vec = $("em-vec");
      if (vec) vec.textContent = `Vector (${cur.v.length} numbers, first 10 = topic dimensions): [${cur.v.slice(0, 10).map((x) => x.toFixed(2)).join(", ")}, …]`;
      // challenge: top match shares no content words with the query, similarity >= 0.75
      const top = cur.ranked[0];
      if (S.touched && top && top.s >= 0.75) {
        const qw = new Set(R.contentTokens(cur.q));
        const shared = R.contentTokens(PTS[top.i].t).some((t) => qw.has(t));
        if (!shared && qw.size) L.challenge($("ch-map"), true);
      }
      view.redraw();
    }

    qIn.addEventListener("input", () => { S.touched = true; qIn.lang = isBn(qIn.value) ? "bn" : "en"; update(); });
    const pre = $("em-presets");
    if (pre) pre.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      qIn.value = b.textContent; qIn.lang = isBn(qIn.value) ? "bn" : "en"; S.touched = true; update();
    });
    const nearestDot = (pt) => {
      if (!geom) return -1;
      let best = -1, bd = 16;
      PTS.forEach((p, i) => { const d = Math.hypot(geom.X(p.p.x) - pt.x, geom.Y(p.p.y) - pt.y); if (d < bd) { bd = d; best = i; } });
      return best;
    };
    L.pointer(cv, {
      down(pt) { const i = nearestDot(pt); if (i >= 0) { qIn.value = PTS[i].t; S.touched = true; update(); } },
      move(pt) { const i = nearestDot(pt); if (i !== S.hover) { S.hover = i; view.redraw(); } },
      leave() { if (S.hover !== -1) { S.hover = -1; view.redraw(); } },
    });
    update();
  }

  /* ===================== Viz 2: cosine playground ===================== */
  const cc = $("cos-canvas");
  if (cc) {
    const V = { a: { x: 3, y: 1 }, b: { x: 1, y: 2.5 } };
    let drag = null, geom = null, touched = false;
    const len = (p) => Math.hypot(p.x, p.y);
    const view = L.canvas(cc, (ctx, w, hh, c) => {
      const span = 12, s = Math.min(w, hh) / span, ox = w / 2, oy = hh / 2;
      const X = (x) => ox + x * s, Y = (y) => oy - y * s;
      geom = { X, Y, s, ox, oy };
      ctx.strokeStyle = c.line; ctx.lineWidth = 1;
      for (let g = -6; g <= 6; g++) {
        ctx.globalAlpha = g === 0 ? 1 : 0.5;
        ctx.beginPath(); ctx.moveTo(X(g), 0); ctx.lineTo(X(g), hh); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, Y(g)); ctx.lineTo(w, Y(g)); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // angle arc
      const aa = Math.atan2(V.a.y, V.a.x), ab = Math.atan2(V.b.y, V.b.x);
      let d = ab - aa; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      ctx.strokeStyle = c.c5; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(ox, oy, 34, -aa, -(aa + d), d > 0); ctx.stroke();
      const arrow = (p, col, name) => {
        const x1 = X(p.x), y1 = Y(p.y), ang = Math.atan2(y1 - oy, x1 - ox);
        ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(x1, y1); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - 13 * Math.cos(ang - 0.4), y1 - 13 * Math.sin(ang - 0.4)); ctx.lineTo(x1 - 13 * Math.cos(ang + 0.4), y1 - 13 * Math.sin(ang + 0.4)); ctx.fill();
        ctx.beginPath(); ctx.arc(x1, y1, 9, 0, Math.PI * 2); ctx.globalAlpha = 0.25; ctx.fill(); ctx.globalAlpha = 1;
        ctx.font = `700 14px ${c.font}`; ctx.textAlign = "left"; ctx.textBaseline = "bottom";
        ctx.fillText(`${name} (${p.x.toFixed(1)}, ${p.y.toFixed(1)})`, Math.min(x1 + 10, w - 110), Math.max(18, y1 - 6));
      };
      arrow(V.a, c.c1, "A"); arrow(V.b, c.c2, "B");
    });
    function readout() {
      const dp = V.a.x * V.b.x + V.a.y * V.b.y, na = len(V.a), nb = len(V.b);
      const cos = na && nb ? dp / (na * nb) : 0;
      const set = (id, s) => { const el = $(id); if (el) el.textContent = s; };
      set("cos-dot", dp.toFixed(2)); set("cos-na", na.toFixed(2)); set("cos-nb", nb.toFixed(2));
      set("cos-ang", `${(Math.acos(L.clamp(cos, -1, 1)) * 180 / Math.PI).toFixed(0)}°`); set("cos-val", cos.toFixed(2));
      const ratio = Math.max(na, nb) / Math.max(1e-6, Math.min(na, nb));
      if (touched) L.challenge($("ch-cos"), cos >= 0.95 && ratio >= 3);
      view.redraw();
    }
    const snap = (v) => Math.round(v * 10) / 10;
    L.pointer(cc, {
      down(p) {
        if (!geom) return;
        const dA = Math.hypot(geom.X(V.a.x) - p.x, geom.Y(V.a.y) - p.y), dB = Math.hypot(geom.X(V.b.x) - p.x, geom.Y(V.b.y) - p.y);
        drag = Math.min(dA, dB) < 30 ? (dA <= dB ? "a" : "b") : null;
      },
      move(p, e, down) {
        if (!down || !drag || !geom) return;
        const lim = (geom.ox / geom.s) - 0.3, limY = (geom.oy / geom.s) - 0.3;
        V[drag] = { x: snap(L.clamp((p.x - geom.ox) / geom.s, -lim, lim)), y: snap(L.clamp((geom.oy - p.y) / geom.s, -limY, limY)) };
        if (len(V[drag]) < 0.3) V[drag] = { x: 0.3, y: 0 };
        touched = true; readout();
      },
      up() { drag = null; },
    });
    document.querySelectorAll("[data-cos]").forEach((b) => b.addEventListener("click", () => {
      const k = b.dataset.cos;
      V.a = { x: 3, y: 1 };
      V.b = k === "same" ? { x: 1.5, y: 0.5 } : k === "perp" ? { x: -1, y: 3 } : { x: -3, y: -1 };
      touched = true; readout();
    }));
    readout();
  }
})();
