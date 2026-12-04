/* Lesson 5 · Retrieval & grounded answers. (1) A retrieval lab over the toy handbook: real BM25,
 * toy-embedding vector search, reciprocal rank fusion, a toy reranker, top-k and a threshold, then
 * the augmented prompt and a cited answer, scored on five test questions. (2) A prompt builder:
 * toggle grounding instructions and watch a scripted model's answers change. */
(function () {
  "use strict";
  const L = window.LearnAI, R = window.RAGDATA;
  if (!L || !R) return;
  const $ = (id) => document.getElementById(id);
  const h = L.h;
  const isBn = (s) => /[ঀ-৿]/.test(s);
  const POOL = 3;   // each first-stage search hands over its top 3 candidates

  /* ===================== Viz 1: retrieval lab ===================== */
  const PRESETS = [
    { q: "When does the library close during exams?", gold: ["L1", "B1"], tag: "library",
      ans: "During final exam weeks the library doesn't close: it stays open 24 hours [G]." },
    { q: "পরীক্ষার রুটিন কবে দেবে?", gold: ["E1"], tag: "Bangla",
      ans: "পরীক্ষার দুই সপ্তাহ আগে স্টুডেন্ট পোর্টালে রুটিন দেওয়া হয় [G]। মিডটার্ম ৭ম সপ্তাহে, ফাইনাল ১৫তম সপ্তাহে [G]।" },
    { q: "What is Form R-12 for?", gold: ["E3"], tag: "R-12",
      ans: "Form R-12 is how you apply to retake a failed final exam. Submit it to the Controller of Examinations within 10 days of the result [G]." },
    { q: "Is there a fine if I pay my tuition late?", gold: ["F2", "B2"], tag: "late fee",
      ans: "Yes. A late fine of Tk 500 is added for each week you pay after the deadline [G]." },
    { q: "How do I reset my Wi-Fi password?", gold: [], tag: "Wi-Fi",
      ans: null },
  ];
  const ui = { q: $("rt-q"), board: $("rt-board"), k: $("rt-k"), th: $("rt-th"), rr: $("rt-rr"), kw: $("rt-kw"), vec: $("rt-vec"), fin: $("rt-final"), prompt: $("rt-prompt"), ans: $("rt-answer") };

  function run(q, o) {
    const qv = R.embed(q);
    const kw = R.keywordSearch(q).filter((r) => r.score > 0).slice(0, POOL);
    const vec = R.vectorSearch(q).slice(0, POOL);
    let ids;
    if (o.mode === "kw") ids = kw.map((r) => r.doc.id);
    else if (o.mode === "vec") ids = vec.map((r) => r.doc.id);
    else ids = R.rrf([kw.map((r) => r.doc.id), vec.map((r) => r.doc.id)]).map((r) => r.id);
    const fused = o.mode === "hyb" ? R.rrf([kw.map((r) => r.doc.id), vec.map((r) => r.doc.id)]) : null;
    let cands = ids.map((id, n) => {
      const d = R.byId(id), i = R.HANDBOOK.indexOf(d);
      return { d, first: n, rrf: fused ? fused.find((f) => f.id === id).score : null,
        rel: o.rr ? R.rerank(q, d, qv, R.vectors[i]) : R.cosine(qv, R.vectors[i]) };
    });
    if (o.rr) cands = cands.slice().sort((a, b) => b.rel - a.rel);
    cands.forEach((c, n) => { c.cut = c.rel < o.th; c.rank = n; });
    const final = cands.filter((c) => !c.cut).slice(0, o.k);
    return { kw, vec, cands, final };
  }
  function grade(p, res) {
    if (!p.gold.length) return res.final.length === 0;
    return res.final.some((c) => p.gold.includes(c.d.id));
  }

  if (ui.q && ui.board) {
    const S = { mode: "vec", touched: false };
    const opts = () => ({ mode: S.mode, rr: ui.rr.checked, k: +ui.k.value, th: +ui.th.value });
    const boardBtns = PRESETS.map((p, i) => h("button", { type: "button", "aria-pressed": "false", onclick() { ui.q.value = p.q; ui.q.lang = isBn(p.q) ? "bn" : "en"; S.touched = true; update(); } }, `${i + 1}. ${p.tag}`));
    ui.board.replaceChildren(...boardBtns);

    const hitRow = (n, d, score, extra, gold, cls) => h("div", { class: "hit" + (gold ? " gold" : "") + (cls ? " " + cls : "") },
      h("span", { class: "r" }, `${n}.`),
      h("span", { class: "t", title: d.text, lang: d.lang }, h("span", { class: "id" }, d.id), d.text),
      h("span", { class: "s" }, score + (extra ? " " + extra : "")));

    function update() {
      const q = ui.q.value.trim();
      const o = opts();
      const preset = PRESETS.find((p) => p.q === q);
      const gold = preset ? preset.gold : [];
      const res = run(q || " ", o);
      // columns
      const empty = (msg) => h("p", { class: "muted", style: "margin:0;font-size:.8rem" }, msg);
      ui.kw.replaceChildren(...(res.kw.length ? res.kw.map((r, n) => hitRow(n + 1, r.doc, r.score.toFixed(1), r.matched.length ? "· " + r.matched.join(", ") : "", gold.includes(r.doc.id))) : [empty("No chunk shares a word with the query.")]));
      ui.vec.replaceChildren(...res.vec.map((r, n) => hitRow(n + 1, r.doc, r.score.toFixed(2), "", gold.includes(r.doc.id))));
      $("rt-col-kw").classList.toggle("off", o.mode === "vec");
      $("rt-col-vec").classList.toggle("off", o.mode === "kw");
      const finTitle = $("rt-fin-title");
      if (finTitle) finTitle.textContent = (o.mode === "hyb" ? "Fused (RRF)" : o.mode === "kw" ? "Keyword results" : "Vector results") + (o.rr ? " → reranked" : "");
      ui.fin.replaceChildren(...(res.cands.length ? res.cands.map((c) => {
        const inFinal = res.final.includes(c);
        const label = (o.rr ? "rerank " : "cos ") + c.rel.toFixed(2) + (c.rrf != null && !o.rr ? ` · rrf ${c.rrf.toFixed(3)}` : "");
        return hitRow(c.rank + 1, c.d, label, c.cut ? "✂ below threshold" : inFinal ? "" : "· beyond k", gold.includes(c.d.id), c.cut ? "cut" : inFinal ? "" : "dimmed");
      }) : [empty("Nothing to rank.")]));
      // prompt
      const lines = ["SYSTEM: Answer ONLY from the sources. Cite each fact like [1].", "If the sources don't answer the question, say you don't know.", "", "SOURCES:"];
      if (res.final.length) res.final.forEach((c, n) => lines.push(`[${n + 1}] (${R.cite(c.d)}) ${c.d.text}`));
      else lines.push("(none passed the threshold)");
      lines.push("", "QUESTION: " + q);
      ui.prompt.textContent = lines.join("\n");
      // answer
      let text, ok = true;
      if (!res.final.length) text = isBn(q) ? "হ্যান্ডবুকে এর উত্তর পাইনি। অনুগ্রহ করে রেজিস্ট্রার অফিসে যোগাযোগ করুন।" : "I couldn't find this in the handbook, so I won't guess. Please ask the Registrar's office.";
      else {
        const gi = res.final.findIndex((c) => gold.includes(c.d.id));
        if (preset && preset.ans && gi >= 0) text = preset.ans.replace(/\[G\]/g, `[${gi + 1}]`);
        else { const d = res.final[0].d; text = (isBn(q) ? "হ্যান্ডবুক অনুযায়ী: “" : "According to the handbook: “") + d.text + "” [1]"; ok = !preset; }
      }
      if (preset && !grade(preset, res)) ok = false;
      const frag = document.createDocumentFragment();
      text.split(/(\[\d\])/).forEach((part) => frag.append(/^\[\d\]$/.test(part) ? h("span", { class: "cite" }, part) : document.createTextNode(part)));
      const cites = res.final.map((c, n) => h("div", { class: "muted", style: "font-size:.78rem" }, `[${n + 1}] Shapla University Student Handbook, ${R.cite(c.d)}`));
      ui.ans.replaceChildren(h("div", { class: "bubble bot " + (preset ? (ok ? "grounded" : "halluc") : ""), lang: isBn(text) ? "bn" : null },
        h("span", { class: "who" }, "Assistant" + (preset ? (ok ? " · correct for this test" : " · wrong for this test") : "")), frag), ...cites);
      // metrics
      const set = (id, s) => { const el = $(id); if (el) el.textContent = s; };
      if (preset && gold.length) {
        const rel = res.final.filter((c) => gold.includes(c.d.id)).length;
        set("rt-rec", `${rel}/${gold.length} = ${Math.round((100 * rel) / gold.length)}%`);
        set("rt-prec", res.final.length ? `${rel}/${res.final.length} = ${Math.round((100 * rel) / res.final.length)}%` : "– (nothing returned)");
      } else if (preset) { set("rt-rec", "n/a (no right chunk exists)"); set("rt-prec", res.final.length ? "0%: should return nothing" : "– (correctly empty)"); }
      else { set("rt-rec", "pick a test question"); set("rt-prec", "pick a test question"); }
      // the five-question eval
      let pass = 0;
      PRESETS.forEach((p, i) => {
        const g = grade(p, run(p.q, o)); if (g) pass++;
        boardBtns[i].classList.toggle("ok", g); boardBtns[i].classList.toggle("no", !g);
        boardBtns[i].setAttribute("aria-pressed", p === preset ? "true" : "false");
        boardBtns[i].title = g ? "Passes with these settings" : "Fails with these settings";
      });
      set("rt-pass", `${pass} / ${PRESETS.length}`);
      const ps = $("rt-pass-stat"); if (ps) { ps.classList.toggle("good", pass === PRESETS.length); ps.classList.toggle("bad", pass < PRESETS.length); }
      if (S.touched) L.challenge($("ch-lab"), pass === PRESETS.length && o.k <= 3);
    }

    document.querySelectorAll("#rt-mode button").forEach((b) => b.addEventListener("click", () => {
      S.mode = b.dataset.m; S.touched = true;
      document.querySelectorAll("#rt-mode button").forEach((x) => x.setAttribute("aria-pressed", x === b ? "true" : "false"));
      update();
    }));
    [ui.k, ui.th].forEach((el) => el.addEventListener("input", () => { S.touched = true; update(); }));
    ui.rr.addEventListener("change", () => { S.touched = true; update(); });
    ui.q.addEventListener("input", () => { S.touched = true; ui.q.lang = isBn(ui.q.value) ? "bn" : "en"; update(); });
    update();
  }

  /* ===================== Viz 2: prompt builder ===================== */
  const pbBox = $("pb-toggles");
  if (pbBox) {
    const RULES = [
      { id: "ground", text: "Answer ONLY from the sources below." },
      { id: "cite", text: "Cite the source of each fact like [1]." },
      { id: "idk", text: "If the sources don't contain the answer, say you don't know." },
      { id: "lang", text: "Reply in the same language as the question." },
      { id: "eager", text: "Always give a helpful, complete answer. Never say you don't know.", bad: true },
    ];
    const QS = [
      { q: "What is the late fine for tuition?", src: ["F2", "F1"], lang: "en" },
      { q: "Can I pay my fees in US dollars?", src: ["F1", "F3"], lang: "en" },
      { q: "দেরিতে ফি দিলে জরিমানা কত?", src: ["B2", "F2"], lang: "bn" },
    ];
    const on = { ground: false, cite: false, idk: false, lang: false, eager: true };
    let cur = 0, touched = false;
    pbBox.replaceChildren(...RULES.map((r) => {
      const cb = h("input", { type: "checkbox", id: "pb-" + r.id });
      cb.checked = on[r.id];
      cb.addEventListener("change", () => { on[r.id] = cb.checked; touched = true; paint(); });
      return h("label", { class: "check-row" }, cb, h("span", {}, r.text, r.bad ? h("span", { class: "muted" }, " (tempting…)") : null));
    }));
    const tabs = $("pb-qs");
    const tabBtns = QS.map((x, i) => h("button", { type: "button", "aria-pressed": i === 0 ? "true" : "false", lang: x.lang, onclick() { cur = i; touched = true; paint(); } }, `${i + 1}. ${x.q}`));
    if (tabs) tabs.replaceChildren(...tabBtns);

    function respond(i) {
      const idk = on.idk && !on.eager, c = on.cite;
      const tag = (n) => (c ? ` [${n}]` : "");
      const res = { text: "", grounded: true, cited: c, honest: true, langOk: true };
      if (i === 0) {
        res.text = `A late fine of Tk 500 is added for each week you pay after the deadline${tag(1)}.`;
        if (!on.ground) { res.text += " You can usually ask the Accounts Office to cancel the fine once per year if you have a good reason."; res.grounded = false; }
      } else if (i === 1) {
        if (idk && on.ground) res.text = `The handbook doesn't say whether US dollars are accepted. It only lists the campus bank booth, bKash and Nagad${tag(1)}. Please ask the Accounts Office.`;
        else if (idk) res.text = "The sources don't mention US dollars, so I don't know. Most banks in Bangladesh convert foreign currency, so it may be possible.";
        else { res.text = `Yes, you can pay in US dollars at the campus bank booth${tag(1)}; it is converted to taka at the day's rate.`; res.grounded = false; res.honest = false; }
        if (idk && !on.ground) res.grounded = false;
      } else {
        const bn = on.lang;
        res.text = bn ? `দেরি হলে প্রতি সপ্তাহে ৫০০ টাকা জরিমানা দিতে হয়${tag(1)}।` : `The late fine is Tk 500 for each week of delay${tag(1)}.`;
        res.langOk = bn;
        if (!on.ground) { res.text += bn ? " তবে প্রথমবার দেরি হলে সাধারণত জরিমানা মাফ করা হয়।" : " First-time late payers are usually let off."; res.grounded = false; }
      }
      res.pass = res.grounded && res.cited && res.honest && res.langOk;
      return res;
    }
    function paint() {
      const x = QS[cur];
      tabBtns.forEach((b, i) => b.setAttribute("aria-pressed", i === cur ? "true" : "false"));
      const sys = RULES.filter((r) => on[r.id]).map((r) => r.text);
      const lines = ["SYSTEM: You answer questions about the Shapla University Student Handbook."].concat(sys.map((s) => "  " + s), ["", "SOURCES:"], x.src.map((id, n) => `[${n + 1}] (${R.cite(R.byId(id))}) ${R.byId(id).text}`), ["", "QUESTION: " + x.q]);
      const pr = $("pb-prompt"); if (pr) pr.textContent = lines.join("\n");
      const r = respond(cur);
      const frag = document.createDocumentFragment();
      r.text.split(/(\[\d\])/).forEach((part) => frag.append(/^\[\d\]$/.test(part) ? h("span", { class: "cite" }, part) : document.createTextNode(part)));
      const out = $("pb-answer");
      if (out) out.replaceChildren(
        h("div", { class: "bubble user", lang: x.lang }, h("span", { class: "who" }, "Student"), x.q),
        h("div", { class: "bubble bot " + (r.pass ? "grounded" : "halluc"), lang: isBn(r.text) ? "bn" : null }, h("span", { class: "who" }, "Assistant (simulated)"), frag),
        h("div", { class: "chip-row" },
          h("span", { class: "pill " + (r.grounded ? "good" : "bad") }, r.grounded ? "✓ grounded" : "✗ adds unsupported claims"),
          h("span", { class: "pill " + (r.cited ? "good" : "bad") }, r.cited ? "✓ cited" : "✗ no citations"),
          h("span", { class: "pill " + (r.honest ? "good" : "bad") }, r.honest ? "✓ honest about gaps" : "✗ invents an answer"),
          h("span", { class: "pill " + (r.langOk ? "good" : "bad") }, r.langOk ? "✓ right language" : "✗ wrong language")));
      const set = (id, s) => { const el = $(id); if (el) el.textContent = s; };
      const all = QS.map((_, i) => respond(i).pass);
      set("pb-pass", `${all.filter(Boolean).length} / ${QS.length}`);
      set("pb-tok", `~${R.approxTokens(lines.join("\n"))} tokens`);
      tabBtns.forEach((b, i) => { b.classList.toggle("ok", all[i]); b.classList.toggle("no", !all[i]); });
      if (touched) L.challenge($("ch-pb"), all.every(Boolean));
    }
    paint();
  }
})();
