/* Lesson 3 · Chunking. A real handbook excerpt cut five ways (fixed-size, sentence, paragraph,
 * recursive, semantic) with chunk-size and overlap sliders; coloured highlights, overlap stripes,
 * metadata, and a "does the answer survive in one chunk?" check. A second canvas sweeps chunk size
 * and plots answer survival vs focus. The chunkers are real; "semantic" uses the toy embedding. */
(function () {
  "use strict";
  const R = window.RAGDATA;

  const DOC = [
    "# Section 3: Fees and payments (page 12)",
    "",
    "Tuition fees for each semester must be paid by the 15th day of the semester. You can pay at the campus bank booth or through bKash or Nagad. Use your student ID as the payment reference.",
    "",
    "If you pay after the deadline, a late fine is added. The fine is Tk 500 for each week of delay. After four weeks, your course registration is put on hold until all dues are cleared.",
    "",
    "## Instalments (page 13)",
    "",
    "You may split the semester fee into three instalments. Apply to the Accounts Office before the semester begins. The first instalment is due with registration, the second in week 6 and the third in week 11.",
    "",
    "## Fee table (page 13)",
    "",
    "| Programme | Fee per credit | Lab fee |",
    "| BBA | Tk 4,500 | none |",
    "| CSE | Tk 5,200 | Tk 3,000 |",
    "| EEE | Tk 5,000 | Tk 3,500 |",
    "",
    "# Section 4: Library (page 24)",
    "",
    "The central library is open from 8:00 am to 10:00 pm, Saturday to Thursday. During final exam weeks it stays open 24 hours. Undergraduates can borrow up to 5 books for 14 days.",
    "",
    "## বাংলা সারাংশ (page 25)",
    "",
    "লাইব্রেরি সকাল ৮টা থেকে রাত ১০টা পর্যন্ত খোলা থাকে। পরীক্ষার সপ্তাহে লাইব্রেরি ২৪ ঘণ্টা খোলা থাকে।",
  ].join("\n");

  const QUESTIONS = [
    { q: "What is the fine for paying late?", need: ["If you pay after the deadline", "Tk 500 for each week"] },
    { q: "What is the lab fee for CSE?", need: ["| Programme | Fee per credit | Lab fee |", "| CSE | Tk 5,200 | Tk 3,000 |"] },
    { q: "When is the third instalment due?", need: ["three instalments", "third in week 11"] },
  ];

  /* ---------- units: paragraphs, lines and sentences as [start, end) ranges ---------- */
  function paragraphs(text) {
    const out = []; const re = /[^\n]+(?:\n[^\n]+)*/g; let m;
    while ((m = re.exec(text))) out.push({ s: m.index, e: m.index + m[0].length });
    return out;
  }
  const isStructured = (t) => /^(#|\|)/.test(t);
  function lines(text, p) {
    const out = []; const re = /[^\n]+/g; let m; const sub = text.slice(p.s, p.e);
    while ((m = re.exec(sub))) out.push({ s: p.s + m.index, e: p.s + m.index + m[0].length });
    return out;
  }
  function sentencesIn(text, p) {
    const out = []; const sub = text.slice(p.s, p.e); const re = /[^.!?।]+(?:[.!?।]+|$)/g; let m;
    while ((m = re.exec(sub))) {
      if (!m[0].trim()) { if (re.lastIndex === m.index) re.lastIndex++; continue; }
      let s = p.s + m.index, e = p.s + m.index + m[0].length;
      while (/\s/.test(text[s])) s++;
      while (e > s && /\s/.test(text[e - 1])) e--;
      // don't split decimals/times like "8:00" or "4,500" (they contain no . anyway) or "Tk 5.2"
      out.push({ s, e });
    }
    return out;
  }
  function sentenceUnits(text) {
    return paragraphs(text).flatMap((p) => (isStructured(text.slice(p.s, p.e)) ? lines(text, p) : sentencesIn(text, p)));
  }
  function words(text, u) {
    const out = []; const re = /\S+/g; let m; const sub = text.slice(u.s, u.e);
    while ((m = re.exec(sub))) out.push({ s: u.s + m.index, e: u.s + m.index + m[0].length });
    return out;
  }

  /** Greedily pack consecutive units into chunks of at most `size` chars, with unit-level overlap. */
  function pack(units, size, overlap) {
    const out = []; let i = 0;
    while (i < units.length) {
      let j = i;
      while (j + 1 < units.length && units[j + 1].e - units[i].s <= size) j++;
      out.push({ s: units[i].s, e: units[j].e, big: units[j].e - units[i].s > size });
      if (j + 1 >= units.length) break;
      let k = j + 1;   // overlap: restart at the earliest unit of this chunk that fits inside the overlap budget
      if (overlap > 0) for (let b = i + 1; b <= j; b++) if (units[j].e - units[b].s <= overlap) { k = b; break; }
      i = k;
    }
    return out;
  }

  function fixed(text, size, overlap) {
    const out = []; let s = 0; const n = text.length;
    overlap = Math.min(overlap, size - 10);
    while (s < n) {
      const e = Math.min(n, s + size);
      out.push({ s, e });
      if (e >= n) break;
      s = Math.max(s + 1, e - overlap);
    }
    return out;
  }

  function recursiveUnits(text, size) {
    const split = (u, level) => {
      if (u.e - u.s <= size || level > 3) return [u];
      const kids = level === 0 ? lines(text, u) : level === 1 ? sentencesIn(text, u) : words(text, u);
      if (kids.length <= 1) return level < 3 ? split(u, level + 1) : [u];
      return kids.flatMap((k) => split(k, level + 1));
    };
    return paragraphs(text).flatMap((p) => split(p, 0));
  }

  function semantic(text, size, threshold) {
    const units = sentenceUnits(text);
    const out = []; let cur = null, vec = null;
    units.forEach((u) => {
      const v = R.embed(text.slice(u.s, u.e));
      if (cur) {
        const sim = R.cosine(v, vec);
        // a sentence with no topic words gives our toy model no signal, so it stays with its neighbours
        const noSignal = R.conceptWeights(text.slice(u.s, u.e)).every((x) => x === 0);
        if ((sim >= threshold || noSignal) && u.e - cur.s <= size) { cur.e = u.e; vec = vec.map((x, i) => x + v[i]); return; }
        out.push(cur);
      }
      cur = { s: u.s, e: u.e }; vec = v.slice();
    });
    if (cur) out.push(cur);
    return out;
  }

  function chunk(strategy, size, overlap) {
    switch (strategy) {
      case "fixed": return fixed(DOC, size, overlap);
      case "sentence": return pack(sentenceUnits(DOC), size, overlap);
      case "paragraph": return pack(paragraphs(DOC), size, overlap);
      case "recursive": return pack(recursiveUnits(DOC, size), size, overlap);
      case "semantic": return semantic(DOC, size, 0.3);
      default: return [];
    }
  }

  const HEADS = (() => { const out = []; const re = /^#+ (.*?)(?: \(page (\d+)\))?$/gm; let m; while ((m = re.exec(DOC))) out.push({ at: m.index, title: m[1], page: m[2] ? +m[2] : null }); return out; })();
  function metaFor(c) {
    let hd = null;
    HEADS.forEach((x) => { if (x.at <= c.s) hd = x; });
    if (!hd) hd = HEADS.find((x) => x.at < c.e) || HEADS[0];
    return { section: hd.title.replace(/^Section \d+: /, ""), page: hd.page };
  }
  function survives(chunks, q) {
    const hit = chunks.findIndex((c) => { const t = DOC.slice(c.s, c.e); return q.need.every((p) => t.includes(p)); });
    return hit;
  }
  function focusOf(chunks, q) {
    const i = survives(chunks, q);
    if (i < 0) return 0;
    const t = DOC.slice(chunks[i].s, chunks[i].e);
    const pos = q.need.map((p) => [t.indexOf(p), t.indexOf(p) + p.length]);
    const span = Math.max(...pos.map((x) => x[1])) - Math.min(...pos.map((x) => x[0]));
    return span / t.length;
  }

  window.RAGCHUNK = { DOC, QUESTIONS, chunk, survives, focusOf, metaFor };

  /* ===================== DOM ===================== */
  const L = window.LearnAI;
  if (!L || typeof document === "undefined" || !document.getElementById) return;
  const $ = (id) => document.getElementById(id);
  const h = L.h;
  const ui = { strat: $("ck-strat"), size: $("ck-size"), ov: $("ck-ov"), doc: $("ck-doc"), list: $("ck-list"), qs: $("ck-qs"), meta: $("ck-meta") };
  if (!ui.doc || !ui.strat) return;
  const S = { sel: -1, touched: false, chunks: [] };

  function render() {
    const strat = ui.strat.value, size = +ui.size.value, ov = +ui.ov.value;
    ui.ov.disabled = strat === "semantic";
    const chunks = S.chunks = chunk(strat, size, ov);
    if (S.sel >= chunks.length) S.sel = -1;
    // segment boundaries
    const cuts = new Set([0, DOC.length]);
    chunks.forEach((c) => { cuts.add(c.s); cuts.add(c.e); });
    const pts = Array.from(cuts).sort((a, b) => a - b);
    const frag = document.createDocumentFragment();
    const starts = new Map(); chunks.forEach((c, i) => { if (!starts.has(c.s)) starts.set(c.s, []); starts.get(c.s).push(i); });
    for (let p = 0; p < pts.length - 1; p++) {
      const a = pts[p], b = pts[p + 1];
      (starts.get(a) || []).forEach((i) => frag.append(h("span", { class: "brk", "aria-hidden": "true" }, `#${i + 1}`)));
      const cover = chunks.map((c, i) => (c.s <= a && c.e >= b ? i : -1)).filter((i) => i >= 0);
      const txt = DOC.slice(a, b);
      if (!cover.length) { frag.append(h("span", { class: "dseg gap" }, txt)); continue; }
      const cls = "dseg k" + (cover[0] % 5) + (cover.length > 1 ? " ov" : "") + (cover.includes(S.sel) ? " hot" : "");
      frag.append(h("span", { class: cls }, txt));
    }
    ui.doc.replaceChildren(frag);

    // chunk list with metadata
    ui.list.replaceChildren(...chunks.map((c, i) => {
      const m = metaFor(c), t = DOC.slice(c.s, c.e);
      return h("button", { type: "button", class: "chunk-item" + (i === S.sel ? " sel" : ""), onclick() { S.sel = S.sel === i ? -1 : i; render(); } },
        h("span", { class: "meta" }, `#${i + 1} · ${m.section} · p. ${m.page} · ${t.length} chars${c.big ? " · bigger than the limit (one unit can't be split here)" : ""}`),
        h("span", { class: "txt" }, t.replace(/\n/g, " ⏎ ")));
    }));

    // answer survival
    let ok = 0;
    ui.qs.replaceChildren(...QUESTIONS.map((q) => {
      const i = survives(chunks, q);
      if (i >= 0) ok++;
      return h("div", { class: "q-check " + (i >= 0 ? "ok" : "no") }, h("span", { class: "mark" }, i >= 0 ? "✓" : "✗"),
        h("span", {}, h("strong", {}, q.q), " ", i >= 0 ? `Whole answer is inside chunk #${i + 1}.` : "The answer is split across chunks, so no single retrieved chunk can answer it."));
    }));
    const lens = chunks.map((c) => c.e - c.s);
    const ovChars = chunks.reduce((s, c, i) => s + (i ? Math.max(0, chunks[i - 1].e - c.s) : 0), 0);
    const set = (id, s) => { const el = $(id); if (el) el.textContent = s; };
    set("ck-n", String(chunks.length));
    set("ck-avg", `${Math.round(lens.reduce((a, b) => a + b, 0) / Math.max(1, lens.length))} chars`);
    set("ck-ovc", `${ovChars} chars`);
    set("ck-ok", `${ok} / ${QUESTIONS.length}`);
    const okStat = $("ck-ok-stat"); if (okStat) { okStat.classList.toggle("good", ok === QUESTIONS.length); okStat.classList.toggle("bad", ok < QUESTIONS.length); }
    if (S.touched) L.challenge($("ch-chunk"), ok === QUESTIONS.length && size <= 300);
    if (chart) chart.redraw();
  }

  /* ---------- Viz 2: sweep chunk size ---------- */
  const cv = $("ck-canvas");
  const SIZES = []; for (let s = 80; s <= 800; s += 20) SIZES.push(s);
  let sweepKey = "", sweep = null;
  function getSweep() {
    const key = ui.strat.value + "|" + ui.ov.value;
    if (key !== sweepKey) {
      sweepKey = key;
      sweep = SIZES.map((size) => {
        const ch = chunk(ui.strat.value, size, +ui.ov.value);
        const surv = QUESTIONS.filter((q) => survives(ch, q) >= 0).length / QUESTIONS.length;
        const foc = QUESTIONS.reduce((s, q) => s + focusOf(ch, q), 0) / QUESTIONS.length;
        return { size, surv, foc, n: ch.length };
      });
    }
    return sweep;
  }
  const chart = cv ? L.canvas(cv, (ctx, w, hh, c) => {
    const data = getSweep();
    const ax = L.axes(ctx, w, hh, c, { x: [80, 800], y: [0, 1], pad: { l: 46, r: 14, t: 30, b: 40 }, ticks: 4, xLabel: "chunk size (characters)", fmtY: (v) => Math.round(v * 100) + "%", fmtX: (v) => Math.round(v) });
    const line = (key, col, dash) => {
      ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.setLineDash(dash ? [6, 4] : []);
      ctx.beginPath();
      data.forEach((d, i) => { const X = ax.sx(d.size), Y = ax.sy(d[key]); if (i) { if (key === "surv") ctx.lineTo(X, ax.sy(data[i - 1][key])); ctx.lineTo(X, Y); } else ctx.moveTo(X, Y); });
      ctx.stroke(); ctx.setLineDash([]);
    };
    line("surv", c.c3, false); line("foc", c.c1, true);
    const cur = +ui.size.value, X = ax.sx(cur);
    ctx.strokeStyle = c.muted; ctx.setLineDash([3, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X, 26); ctx.lineTo(X, hh - 40); ctx.stroke(); ctx.setLineDash([]);
    const d = data.reduce((b, x) => (Math.abs(x.size - cur) < Math.abs(b.size - cur) ? x : b), data[0]);
    [["surv", c.c3], ["foc", c.c1]].forEach(([k, col]) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X, ax.sy(d[k]), 5, 0, Math.PI * 2); ctx.fill(); });
    ctx.font = `600 12px ${c.font}`; ctx.textBaseline = "middle"; ctx.textAlign = "left";
    ctx.fillStyle = c.c3; ctx.fillRect(50, 12, 16, 3); ctx.fillStyle = c.ink2; ctx.fillText(`answers survive (${Math.round(d.surv * 100)}%)`, 70, 13);
    const lx = Math.min(w - 170, 250);
    ctx.strokeStyle = c.c1; ctx.lineWidth = 2.5; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo(lx, 13); ctx.lineTo(lx + 16, 13); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = c.ink2; ctx.fillText(`focus (${Math.round(d.foc * 100)}%)`, lx + 20, 13);
    const set = (id, s) => { const el = $(id); if (el) el.textContent = s; };
    set("ck2-surv", `${Math.round(d.surv * 100)}%`); set("ck2-foc", `${Math.round(d.foc * 100)}%`); set("ck2-n", String(d.n));
    if (S.touched) L.challenge($("ch-sweep"), d.surv === 1 && d.foc >= 0.6);
  }) : null;

  [ui.strat, ui.size, ui.ov].forEach((el) => el.addEventListener("input", () => { S.touched = true; render(); }));
  ui.strat.addEventListener("change", () => { S.touched = true; render(); });
  render();
})();
