/* Lesson 1 · What is ML? (1) The mango sorter: a hand-written colour rule vs a "nearest
 * average" rule learned live from the mangoes the learner tastes. (2) Classic ML or LLM? */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L) return;
  const $ = (id) => document.getElementById(id);
  const cv = $("mango-canvas");
  if (!cv) return;

  const batchSel = $("mango-batch"), handBox = $("mango-hand");
  const ch = $("ch-mango");
  const N = 26;
  let seed = 7, batch = "amrapali", mangoes = [], hover = -1;
  let geom = null; // last axes, for hit testing

  function makeBatch() {
    const r = L.rng(seed + (batch === "langra" ? 1000 : 0));
    mangoes = [];
    for (let i = 0; i < N; i++) {
      const t = (i + r()) / N; // spread ripeness evenly across the basket
      let col, soft;
      if (batch === "amrapali") { col = 10 * t + r.normal() * 1.2; soft = 10 * t + r.normal() * 1.4; }
      else { col = r.range(0.6, 4.4); soft = 10 * t + r.normal() * 0.8; }
      col = L.clamp(col, 0.4, 9.6); soft = L.clamp(soft, 0.4, 9.6);
      // the hidden truth the learner discovers by tasting
      const ripe = batch === "amrapali" ? col + soft > 10 : soft > 5.2;
      mangoes.push({ col, soft, ripe, tasted: false, tilt: r.range(-0.6, 0.6) });
    }
  }

  const handRule = (m) => m.col > 5;

  function model() {
    const R = mangoes.filter((m) => m.tasted && m.ripe), U = mangoes.filter((m) => m.tasted && !m.ripe);
    if (!R.length || !U.length) return null;
    const avg = (a, k) => a.reduce((s, m) => s + m[k], 0) / a.length;
    return { r: { col: avg(R, "col"), soft: avg(R, "soft") }, u: { col: avg(U, "col"), soft: avg(U, "soft") } };
  }
  function predict(M, col, soft) {
    const dr = (col - M.r.col) ** 2 + (soft - M.r.soft) ** 2;
    const du = (col - M.u.col) ** 2 + (soft - M.u.soft) ** 2;
    return dr < du;
  }

  function draw(ctx, w, h, c) {
    const narrow = w < 460;
    const pad = narrow ? { l: 34, r: 10, t: 32, b: 38 } : { l: 46, r: 18, t: 32, b: 42 };
    const ax = L.axes(ctx, w, h, c, { x: [0, 10], y: [0, 10], pad, ticks: 5,
      xLabel: "Skin colour: green → yellow", yLabel: "Softness: hard → soft" });
    geom = ax;
    const { sx, sy } = ax;
    const M = model();
    const x0 = pad.l, y0 = pad.t, x1 = w - pad.r, y1 = h - pad.b;

    ctx.save();
    ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
    if (M) {
      // shade the two regions the learned rule creates
      const step = 8;
      for (let px = x0; px < x1; px += step) {
        for (let py = y0; py < y1; py += step) {
          const ripe = predict(M, sx.invert(px + step / 2), sy.invert(py + step / 2));
          ctx.fillStyle = L.alpha(ripe ? c.c2 : c.c1, c.dark ? 0.16 : 0.1);
          ctx.fillRect(px, py, step, step);
        }
      }
      // boundary: perpendicular bisector of the two averages
      const mx = (M.r.col + M.u.col) / 2, my = (M.r.soft + M.u.soft) / 2;
      const dx = -(M.r.soft - M.u.soft), dy = M.r.col - M.u.col;
      ctx.strokeStyle = c.ink; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(sx(mx - 40 * dx), sy(my - 40 * dy)); ctx.lineTo(sx(mx + 40 * dx), sy(my + 40 * dy)); ctx.stroke();
      // the two averages
      for (const [p, col, txt] of [[M.r, c.c2, "avg ripe"], [M.u, c.c1, "avg not ripe"]]) {
        const X = sx(p.col), Y = sy(p.soft);
        ctx.strokeStyle = col; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(X - 7, Y - 7); ctx.lineTo(X + 7, Y + 7); ctx.moveTo(X + 7, Y - 7); ctx.lineTo(X - 7, Y + 7); ctx.stroke();
        ctx.font = `600 11px ${c.font}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
        const tw = ctx.measureText(txt).width;
        ctx.fillStyle = L.alpha(c.surface, 0.85); ctx.fillRect(X + 9, Y - 8, tw + 6, 16);
        ctx.fillStyle = c.ink; ctx.fillText(txt, X + 12, Y);
      }
    }
    if (handBox && handBox.checked) {
      const X = sx(5);
      ctx.setLineDash([6, 5]); ctx.strokeStyle = c.c4; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(X, y0); ctx.lineTo(X, y1); ctx.stroke(); ctx.setLineDash([]);
    }
    // mangoes
    mangoes.forEach((m, i) => {
      const X = sx(m.col), Y = sy(m.soft);
      const rx = narrow ? 9 : 11, ry = narrow ? 7 : 8.5;
      ctx.save(); ctx.translate(X, Y); ctx.rotate(m.tilt);
      ctx.fillStyle = `color-mix(in srgb, ${c.c5} ${Math.round(m.col * 10)}%, ${c.c3})`;
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = m.tasted ? (m.ripe ? c.c2 : c.c1) : c.muted;
      ctx.lineWidth = m.tasted ? 3 : (i === hover ? 2.5 : 1.2);
      ctx.stroke();
      ctx.strokeStyle = c.ink2; ctx.lineWidth = 1.5; // little stem
      ctx.beginPath(); ctx.moveTo(rx - 2, -ry + 3); ctx.lineTo(rx + 2, -ry - 1); ctx.stroke();
      ctx.restore();
      if (m.tasted) {
        ctx.fillStyle = c.ink; ctx.font = `700 10px ${c.font}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(m.ripe ? "✓" : "✗", X, Y + 0.5);
      }
    });
    ctx.restore();

    if (!M) {
      const msg = narrow ? "Taste 1 ripe + 1 unripe mango" : "Taste at least one ripe and one unripe mango to start learning";
      ctx.font = `600 12px ${c.font}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const tw = ctx.measureText(msg).width + 16, cx = (x0 + x1) / 2;
      ctx.fillStyle = L.alpha(c.surface, 0.9); ctx.fillRect(cx - tw / 2, y0 + 6, tw, 22);
      ctx.fillStyle = c.ink; ctx.fillText(msg, cx, y0 + 17);
    }
  }

  const view = L.canvas(cv, draw);

  function update() {
    const M = model();
    const tasted = mangoes.filter((m) => m.tasted).length;
    $("mango-n").textContent = String(tasted);
    const handAcc = mangoes.filter((m) => handRule(m) === m.ripe).length / mangoes.length;
    $("mango-handacc").textContent = Math.round(handAcc * 100) + "%";
    let learnedAcc = null;
    if (M) learnedAcc = mangoes.filter((m) => predict(M, m.col, m.soft) === m.ripe).length / mangoes.length;
    $("mango-learned").textContent = learnedAcc == null ? "–" : Math.round(learnedAcc * 100) + "%";
    const ls = $("mango-learned-stat"), hs = $("mango-hand-stat");
    if (ls && hs) {
      ls.classList.toggle("good", learnedAcc != null && learnedAcc >= 0.9);
      hs.classList.toggle("bad", handAcc < 0.7);
      hs.classList.toggle("good", handAcc >= 0.9);
    }
    L.challenge(ch, batch === "langra" && learnedAcc != null && learnedAcc >= 0.9 && tasted <= 6);
    view.redraw();
  }

  function nearest(p) {
    if (!geom) return -1;
    let best = -1, bd = 18 * 18;
    mangoes.forEach((m, i) => {
      const d = (geom.sx(m.col) - p.x) ** 2 + (geom.sy(m.soft) - p.y) ** 2;
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }

  L.pointer(cv, {
    down(p) {
      const i = nearest(p);
      if (i >= 0 && !mangoes[i].tasted) { mangoes[i].tasted = true; update(); }
    },
    move(p) {
      const i = nearest(p);
      cv.style.cursor = i >= 0 && !mangoes[i].tasted ? "pointer" : "default";
      if (i !== hover) { hover = i; view.redraw(); }
    },
    leave() { if (hover !== -1) { hover = -1; view.redraw(); } },
  });

  const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
  on("mango-taste", "click", () => {
    const left = mangoes.filter((m) => !m.tasted);
    const r = L.rng(Date.now() & 0xffff);
    for (let k = 0; k < 3 && left.length; k++) left.splice(Math.floor(r() * left.length), 1)[0].tasted = true;
    update();
  });
  on("mango-new", "click", () => { seed++; makeBatch(); update(); });
  on("mango-reset", "click", () => { mangoes.forEach((m) => (m.tasted = false)); update(); });
  if (batchSel) batchSel.addEventListener("change", () => { batch = batchSel.value; makeBatch(); update(); });
  if (handBox) handBox.addEventListener("change", () => view.redraw());

  makeBatch();
  update();
})();

/* (2) Classic ML or LLM? Six jobs; the learner picks a tool for each and gets a reason. */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L) return;
  const grid = document.getElementById("task-grid");
  if (!grid) return;
  const ch = document.getElementById("ch-tasks");
  const TASKS = [
    { q: "🏠 Predict the monthly rent of a Chattogram flat from size, floor and area.", a: "ml",
      why: "A neat table of numbers in, one number out. A regression model or boosted trees does this in a millisecond and you can measure its error exactly." },
    { q: "✉️ Read an angry 3-paragraph customer complaint in Bangla and draft a polite reply.", a: "llm",
      why: "Messy language in, fluent language out. That is exactly what LLMs are good at. A classic model can't write a reply." },
    { q: "💸 Flag suspicious bKash payments within 50 ms, millions of times a day.", a: "ml",
      why: "Tabular features (amount, time, new receiver…), a yes/no answer, huge volume and a tight time limit. A small classifier is fast, cheap and easy to test." },
    { q: "📚 Answer staff questions using the company's 200-page HR policy.", a: "llm",
      why: "Understanding questions and documents written in plain language is LLM work. You'll build this with RAG in Step 6." },
    { q: "🍵 Forecast tomorrow's tea sales from past daily sales, weather and day of week.", a: "ml",
      why: "Numbers from a spreadsheet, predicting a number. Classic regression is the right size of tool." },
    { q: "🛍️ Write short, friendly descriptions for 300 new products on a Daraz shop.", a: "llm",
      why: "Generating natural text from a few facts is a language job. An LLM drafts these; a person checks them." },
  ];
  const picks = TASKS.map(() => null);

  TASKS.forEach((t, i) => {
    const verdict = L.h("p", { class: "verdict" });
    const why = L.h("p", { class: "task-why" }, t.why);
    const mk = (val, label) => L.h("button", { type: "button", "aria-pressed": "false", "data-v": val, onclick: () => choose(i, val) }, label);
    const card = L.h("div", { class: "task-card" },
      L.h("p", { class: "task-q" }, t.q),
      L.h("div", { class: "task-btns", role: "group", "aria-label": "Choose a tool" }, mk("ml", "📈 Classic ML"), mk("llm", "💬 LLM")),
      verdict, why);
    t.card = card; t.verdict = verdict;
    grid.append(card);
  });

  function choose(i, val) {
    picks[i] = val;
    const t = TASKS[i], ok = val === t.a;
    t.card.classList.toggle("right", ok);
    t.card.classList.toggle("wrong", !ok);
    t.card.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === val ? "true" : "false"));
    t.verdict.textContent = ok ? "✓ Good choice" : "✗ Not the best fit. Try the other one";
    const right = picks.filter((p, k) => p === TASKS[k].a).length;
    document.getElementById("task-score").textContent = `${right} / ${TASKS.length}`;
    const st = document.getElementById("task-score-stat");
    if (st) st.classList.toggle("good", right === TASKS.length);
    L.challenge(ch, right === TASKS.length);
  }
})();
