/* Lesson 1 · Why RAG? A simulated "no RAG vs RAG" pipeline over the toy handbook, stepped by
 * the learner, plus a "which tool fits?" scenario sorter. Retrieval is real (toy embedding from
 * rag-data.js); the model's answers are scripted, and the caption says so. */
(function () {
  "use strict";
  const L = window.LearnAI, R = window.RAGDATA;
  if (!L || !R) return;
  const $ = (id) => document.getElementById(id);
  const h = L.h;

  /* ===================== Viz 1: the pipeline ===================== */
  const ui = {
    preset: $("wr-preset"), q: $("wr-q"), on: $("wr-on"), off: $("wr-off"), step: $("wr-step"), all: $("wr-all"), reset: $("wr-reset"),
    pipe: $("wr-pipe"), snips: $("wr-snips"), prompt: $("wr-prompt"), chat: $("wr-chat"), ch: $("ch-pipe"),
  };
  if (ui.pipe && ui.q) {
    const PRESETS = [
      { q: "When does the library close during exam week?", gold: ["L1", "B1"],
        rag: "During final exam weeks the central library stays open 24 hours, so it doesn't close at all [G]. On normal days it closes at 10:00 pm [G].",
        none: "Most university libraries close at around 8 pm, and during exams they usually stay open until 11 pm. So the library probably closes at 11 pm in exam week." },
      { q: "What is the late fine for tuition fees?", gold: ["F2", "B2"],
        rag: "If you pay after the deadline, a late fine of Tk 500 is added for each week of delay [G]. After four weeks your course registration is put on hold [G].",
        none: "Universities in Bangladesh usually charge a one-time late fee of Tk 200 to Tk 300 if you miss the payment date." },
      { q: "লাইব্রেরি কখন খোলে?", gold: ["B1", "L1"], bn: true,
        rag: "লাইব্রেরি সকাল ৮টায় খোলে এবং রাত ১০টায় বন্ধ হয় [G]। পরীক্ষার সপ্তাহে ২৪ ঘণ্টা খোলা থাকে [G]।",
        none: "সাধারণত বিশ্ববিদ্যালয়ের লাইব্রেরি সকাল ৯টায় খোলে।" },
      { q: "Can I keep a pet cat in the hostel?", gold: [], idk: true,
        rag: "The handbook doesn't mention pets, so I can't say yes or no. Please ask the hostel office. The closest rules I found are about cooking and visitors [1][2].",
        none: "Yes, small pets like cats are usually allowed in university hostels, as long as your roommate agrees and you keep the room clean." },
    ];
    const S = { mode: "rag", step: 0, timer: 0, preset: 0, doneRagBn: new Set(), doneNoneBn: new Set() };
    const isBn = (s) => /[ঀ-৿]/.test(s);
    const norm = (s) => s.trim().replace(/\s+/g, " ").toLowerCase();
    const stages = () => S.mode === "rag"
      ? ["Embed question", "Search handbook", "Build prompt", "Generate"]
      : ["Build prompt", "Generate"];

    function current() {
      const text = ui.q.value.trim();
      const p = PRESETS.find((x) => norm(x.q) === norm(text));
      return { text, p };
    }
    function retrieve(text) { return R.vectorSearch(text).slice(0, 3); }

    function buildPrompt(text, hits) {
      const frag = document.createDocumentFragment();
      const add = (cls, s) => frag.append(cls ? h("span", { class: cls }, s) : document.createTextNode(s));
      if (S.mode === "rag") {
        add("sys", "SYSTEM: You answer questions about the Shapla University Student Handbook.\nAnswer ONLY from the sources. Cite each fact like [1].\nIf the sources don't contain the answer, say so.\n\n");
        add(null, "SOURCES:\n");
        hits.forEach((r, i) => add("inj", `[${i + 1}] (${R.cite(r.doc)}) ${r.doc.text}\n`));
        add(null, "\n");
        add("usr", "QUESTION: " + text);
      } else {
        add("sys", "SYSTEM: You are a helpful assistant for university students.\n\n");
        add("usr", "QUESTION: " + text);
      }
      return frag;
    }
    function promptText(text, hits) {
      const d = h("div"); d.append(buildPrompt(text, hits)); return d.textContent;
    }

    function answerFor(text, hits) {
      const { p } = current();
      if (S.mode !== "rag") {
        if (p) return { text: p.none, grounded: false };
        return { text: isBn(text) ? "আমার কাছে শাপলা বিশ্ববিদ্যালয়ের হ্যান্ডবুক নেই, তবে সাধারণত রেজিস্ট্রার অফিস এটা ঠিক করে।" : "I can't see Shapla University's handbook, but at most universities this is handled by the registrar's office, usually within a week.", grounded: false };
      }
      if (p && p.idk) return { text: p.rag, grounded: true, idk: true };
      if (p) {
        const rank = hits.findIndex((r) => p.gold.includes(r.doc.id));
        if (rank >= 0) return { text: p.rag.replace(/\[G\]/g, `[${rank + 1}]`), grounded: true };
      }
      const top = hits[0];
      if (!top || top.score < 0.5) return { text: isBn(text) ? "হ্যান্ডবুকে এ বিষয়ে কিছু পাইনি, তাই অনুমান করব না।" : "I couldn't find anything about that in the handbook, so I won't guess.", grounded: true, idk: true };
      return { text: (isBn(text) ? "হ্যান্ডবুক অনুযায়ী: “" : "From the handbook: “") + top.doc.text + "” [1]", grounded: true };
    }

    function richText(s) {
      const frag = document.createDocumentFragment();
      s.split(/(\[\d\])/).forEach((part) => {
        if (/^\[\d\]$/.test(part)) frag.append(h("span", { class: "cite", title: "Citation" }, part));
        else if (part) frag.append(document.createTextNode(part));
      });
      return frag;
    }

    function render() {
      const { text } = current();
      const st = stages();
      // pipeline strip
      const kids = [];
      if (S.mode !== "rag") {
        ["Embed question", "Search handbook"].forEach((name) => { kids.push(h("span", { class: "stage skip", title: "Skipped without RAG" }, h("span", { class: "n" }, "–"), name)); kids.push(h("span", { class: "arrow", "aria-hidden": "true" }, "→")); });
      }
      st.forEach((name, i) => {
        kids.push(h("span", { class: "stage" + (i < S.step ? " on" : "") + (i === S.step - 1 ? " now" : "") }, h("span", { class: "n" }, String(i + 1)), name));
        if (i < st.length - 1) kids.push(h("span", { class: "arrow", "aria-hidden": "true" }, "→"));
      });
      ui.pipe.replaceChildren(...kids);

      const hits = text ? retrieve(text) : [];
      const rag = S.mode === "rag";
      const sPrompt = rag ? 3 : 1, sGen = rag ? 4 : 2;

      // retrieved panel
      if (!rag) ui.snips.replaceChildren(h("p", { class: "muted", style: "margin:0" }, "No RAG: the model gets only the question. Nothing is looked up."));
      else if (S.step === 0) ui.snips.replaceChildren(h("p", { class: "muted", style: "margin:0" }, "Press “Next step” to start."));
      else {
        const v = R.embed(text);
        const shown = v.map((x, i) => [x, i]).filter(([x]) => Math.abs(x) > 0.001).slice(0, 5).map(([x]) => x.toFixed(2));
        const items = [h("p", { class: "vec-row", style: "margin:0 0 4px" }, `Question → vector of ${v.length} numbers: [${shown.join(", ")}, …]`)];
        if (S.step >= 2) {
          hits.forEach((r, i) => items.push(h("div", { class: "snip" + (r.score < 0.5 ? " dim" : "") },
            h("div", { class: "meta" }, h("b", {}, `[${i + 1}]`), h("span", {}, R.cite(r.doc)), h("span", { class: "pill acc" }, "similarity " + r.score.toFixed(2))),
            h("div", { lang: r.doc.lang }, r.doc.text))));
        } else items.push(h("p", { class: "muted", style: "margin:0" }, "Next: compare this vector with all 24 stored chunk vectors."));
        ui.snips.replaceChildren(...items);
      }

      // prompt panel
      if (S.step >= sPrompt && text) ui.prompt.replaceChildren(buildPrompt(text, hits));
      else ui.prompt.textContent = rag ? "The prompt is built after retrieval." : "Press “Next step”.";

      // chat + readouts
      const set = (id, s) => { const el = $(id); if (el) el.textContent = s; };
      const chat = [h("div", { class: "bubble user", lang: isBn(text) ? "bn" : null }, h("span", { class: "who" }, "Student"), text || "…")];
      const gs = $("wr-ground-stat");
      if (gs) gs.classList.remove("good", "bad");
      if (S.step >= sGen && text) {
        const a = answerFor(text, hits);
        const cites = (a.text.match(/\[\d\]/g) || []).length;
        const bubble = h("div", { class: "bubble bot " + (a.grounded ? "grounded" : "halluc"), lang: isBn(a.text) ? "bn" : null },
          h("span", { class: "who" }, rag ? "Assistant · with sources" : "Assistant · from memory"), richText(a.text));
        if (!a.grounded) bubble.append(h("div", { class: "muted", style: "font-size:.78rem;margin-top:6px" }, "⚠️ Sounds confident, but nothing backs it up. The real rule may be different."));
        chat.push(bubble);
        set("wr-cites", String(cites));
        set("wr-ground", a.grounded ? (a.idk ? "yes, admits the gap" : "yes, cited") : "no, a guess");
        if (gs) gs.classList.add(a.grounded ? "good" : "bad");
        // challenge bookkeeping
        if (isBn(text)) {
          const key = norm(text);
          if (rag && cites > 0 && !a.idk) S.doneRagBn.add(key);
          if (!rag) S.doneNoneBn.add(key);
          for (const k of S.doneRagBn) if (S.doneNoneBn.has(k)) L.challenge(ui.ch, true);
        }
      } else {
        if (S.step > 0 && S.step < sGen) chat.push(h("div", { class: "bubble bot" }, h("span", { class: "who" }, "Assistant"), h("span", { class: "typing muted" }, "waiting for the prompt ")));
        set("wr-cites", "–"); set("wr-ground", "–");
      }
      ui.chat.replaceChildren(...chat);
      set("wr-tok", S.step >= sPrompt && text ? `~${R.approxTokens(promptText(text, hits))} tokens` : "–");
      ui.step.disabled = S.step >= st.length || !text;
      ui.step.textContent = S.step >= st.length ? "Done ✓" : `Next step ▸ (${S.step + 1}/${st.length})`;
    }

    function stopTimer() { if (S.timer) { clearInterval(S.timer); S.timer = 0; } }
    function restart() { stopTimer(); S.step = 0; render(); }
    function setMode(m) {
      S.mode = m;
      ui.on.setAttribute("aria-pressed", m === "rag" ? "true" : "false");
      ui.off.setAttribute("aria-pressed", m === "rag" ? "false" : "true");
      restart();
    }
    ui.step.addEventListener("click", () => { stopTimer(); if (S.step < stages().length) { S.step++; render(); } });
    ui.all.addEventListener("click", () => {
      stopTimer();
      if (S.step >= stages().length) S.step = 0;
      if (L.reducedMotion()) { S.step = stages().length; render(); return; }
      S.step++; render();
      S.timer = setInterval(() => { if (S.step >= stages().length) { stopTimer(); return; } S.step++; render(); }, 650);
    });
    ui.reset.addEventListener("click", restart);
    ui.on.addEventListener("click", () => setMode("rag"));
    ui.off.addEventListener("click", () => setMode("none"));
    ui.preset.addEventListener("change", () => { const p = PRESETS[+ui.preset.value]; if (p) { ui.q.value = p.q; ui.q.lang = p.bn ? "bn" : "en"; } restart(); });
    ui.q.addEventListener("input", () => { ui.q.lang = isBn(ui.q.value) ? "bn" : "en"; restart(); });
    ui.q.addEventListener("keydown", (e) => { if (e.key === "Enter") ui.all.click(); });
    render();
  }

  /* ===================== Viz 2: which tool fits? ===================== */
  const box = $("wr-scen");
  if (box) {
    const TOOLS = [["rag", "RAG"], ["ft", "Fine-tuning"], ["long", "Paste into long context"]];
    const SCEN = [
      { t: "A bank's help chatbot must answer from 3,000 FAQ and policy pages that change every week, and show customers the source.", a: "rag",
        why: "Lots of pages, frequent changes, and sources required: the classic RAG case. Re-index the changed pages each week; no retraining." },
      { t: "Every reply must be in your company's formal Bangla style, in one fixed JSON layout.", a: "ft",
        why: "Style and format are behaviour, not knowledge. Fine-tuning on examples (or strong prompting with examples) shapes behaviour." },
      { t: "A student wants a summary of one 20-page PDF, once.", a: "long",
        why: "One small document, one time. Just paste it. Building an index would be more work than the task itself." },
      { t: "A ministry has 40 years of circulars (millions of words). Staff ask about any of them, in Bangla or English.", a: "rag",
        why: "Far too big for any context window, and you need the exact circular as evidence. Retrieve the few relevant ones per question." },
      { t: "A clinic wants a small, fast model that sorts patient messages into 12 categories, and has 20,000 labelled examples.", a: "ft",
        why: "A narrow skill with lots of labelled examples: fine-tune a small model. There's no document to look up." },
      { t: "A lawyer needs to compare two 30-page contracts clause by clause, right now.", a: "long",
        why: "Two documents that fit comfortably in the window, and the task needs all of both at once. Retrieval might skip a clause that matters." },
    ];
    const picks = SCEN.map(() => null);
    const cards = SCEN.map((s, i) => {
      const why = h("p", { class: "why", hidden: true });
      const btns = TOOLS.map(([k, label]) => h("button", { class: "btn ghost", type: "button", "aria-pressed": "false", onclick() { picks[i] = k; paint(); } }, label));
      const card = h("div", { class: "card-q" }, h("p", {}, h("strong", {}, `${i + 1}. `), s.t), h("div", { class: "btn-row", role: "group", "aria-label": `Tool for scenario ${i + 1}` }, btns), why);
      return { card, btns, why };
    });
    box.replaceChildren(...cards.map((c) => c.card));
    function paint() {
      let right = 0;
      cards.forEach((c, i) => {
        const p = picks[i], ok = p === SCEN[i].a;
        if (ok) right++;
        c.card.classList.toggle("right", p != null && ok);
        c.card.classList.toggle("wrong", p != null && !ok);
        c.btns.forEach((b, j) => { const on = TOOLS[j][0] === p; b.setAttribute("aria-pressed", on ? "true" : "false"); b.classList.toggle("ghost", !on); });
        c.why.hidden = p == null;
        c.why.textContent = p == null ? "" : (ok ? "✅ " : "❌ Not the best fit. ") + SCEN[i].why;
      });
      const sc = $("wr-score"); if (sc) sc.textContent = `${right} / ${SCEN.length}`;
      L.challenge($("ch-pick"), right === SCEN.length);
    }
    paint();
  }
})();
