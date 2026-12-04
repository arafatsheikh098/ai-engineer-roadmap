/* Lesson: How LLMs Work.
   Viz 1: the next-word game, driven by the real tiny trigram model in tiny-lm.js.
   Viz 2: a hand-written simulation of the three training stages, plus a "be the rater" task. */
(function () {
  "use strict";
  const L = window.LearnAI, T = window.TinyLM;
  if (!L) return;
  const get = (id) => document.getElementById(id);
  const set = (id, s) => { const el = get(id); if (el) el.textContent = s; };
  const pct = (v) => (v >= 0.995 ? "100%" : v >= 0.1 ? (v * 100).toFixed(0) + "%" : v >= 0.001 ? (v * 100).toFixed(1) + "%" : "<0.1%");

  /* ===================== Viz 1: next-word game ===================== */
  const ui = {
    start: get("nw-start"), sample: get("nw-sample"), top: get("nw-top"), finish: get("nw-finish"),
    undo: get("nw-undo"), reset: get("nw-reset"), sent: get("nw-sentence"), bars: get("nw-bars"), chal: get("ch-next"),
  };
  const MAXLEN = 22;
  const G = { seq: [], promptLen: 0, picks: [], done: false };
  const rand = L.rng((Date.now() % 100000) + 7);

  function promptWords() { return T ? T.tokenize(ui.start ? ui.start.value : "the rain") : []; }
  function restart() { G.seq = promptWords(); G.promptLen = G.seq.length; G.picks = []; G.done = false; render(); }
  function dist() { return T.nextProbs(T.model, G.seq); }
  function choose(w, p) {
    if (G.done) return;
    G.seq.push(w); G.picks.push({ w, p });
    if (w === T.END || G.seq.length >= G.promptLen + MAXLEN) G.done = true;
    render();
  }
  function sampleOne(greedy) {
    if (G.done) return;
    const d = dist();
    let x = d[0];
    if (!greedy) {
      let r = rand(), acc = 0;
      x = d[d.length - 1];
      for (const c of d) { acc += c.p; if (r < acc) { x = c; break; } }
    }
    choose(x.w, x.p);
  }
  function finish() {
    if (G.done) restart();
    let guard = 0;
    while (!G.done && guard++ < 40) {
      const d = dist();
      let r = rand(), acc = 0, x = d[d.length - 1];
      for (const c of d) { acc += c.p; if (r < acc) { x = c; break; } }
      G.seq.push(x.w); G.picks.push({ w: x.w, p: x.p });
      if (x.w === T.END || G.seq.length >= G.promptLen + MAXLEN) G.done = true;
    }
    render();
  }

  function renderSentence() {
    const kids = G.seq.map((w, i) => {
      const gen = i >= G.promptLen, pk = gen ? G.picks[i - G.promptLen] : null;
      const s = L.h("span", { class: "gtok" + (gen ? " gen" : "") + (gen && i === G.seq.length - 1 ? " last" : "") + (pk && pk.p < 0.03 ? " rare" : "") },
        w === T.END ? "." : w);
      if (pk) s.append(L.h("small", {}, pct(pk.p)));
      return s;
    });
    if (!G.done) kids.push(L.h("span", { class: "gtok next" }, "?"));
    ui.sent.replaceChildren(...kids);
  }

  function renderBars() {
    if (G.done) {
      ui.bars.replaceChildren(L.h("p", { class: "note", style: "padding:0" }, "Sentence finished. Press Restart or pick a new start to play again."));
      return;
    }
    const d = dist(), show = d.slice(0, 8);
    const rest = d.slice(8).reduce((s, x) => s + x.p, 0);
    const max = Math.max(show[0].p, rest);
    const rows = show.map((x) => {
      const b = L.h("button", { class: "pbar", type: "button", "aria-label": `Choose "${x.w === "." ? "end of sentence" : x.w}", probability ${pct(x.p)}` },
        L.h("span", { class: "w" }, x.w === "." ? "“.” (end)" : x.w),
        L.h("span", { class: "track" }, L.h("span", { class: "fill", style: `width:${(100 * x.p / max).toFixed(1)}%` })),
        L.h("span", { class: "pct" }, pct(x.p)));
      b.addEventListener("click", () => choose(x.w, x.p));
      return b;
    });
    rows.push(L.h("div", { class: "pbar other", "aria-hidden": "true" },
      L.h("span", { class: "w" }, `${d.length - 8} others`),
      L.h("span", { class: "track" }, L.h("span", { class: "fill", style: `width:${(100 * rest / max).toFixed(1)}%` })),
      L.h("span", { class: "pct" }, pct(rest))));
    ui.bars.replaceChildren(...rows);
  }

  function render() {
    if (!T) return;
    renderSentence();
    renderBars();
    const n = G.picks.length;
    set("nw-n", String(n));
    const path = G.picks.reduce((s, x) => s * x.p, 1);
    set("nw-path", n ? (path > 0.01 ? path.toFixed(3) : `about 1 in ${Math.round(1 / path).toLocaleString("en")}`) : "–");
    const seenStat = get("nw-seen-stat");
    let seen = null;
    if (G.done && G.seq[G.seq.length - 1] === T.END) seen = T.model.sentences.has(G.seq.join(" "));
    set("nw-seen", seen === null ? (G.done ? "cut off (too long)" : "not finished") : seen ? "yes, copied" : "no, brand new");
    if (seenStat) { seenStat.classList.toggle("good", seen === false); seenStat.classList.toggle("warn", seen === true); }
    [ui.sample, ui.top, ui.undo].forEach((b) => { if (b) b.disabled = G.done && b !== ui.undo; });
    if (ui.undo) ui.undo.disabled = n === 0;
    if (seen === false && n >= 3) L.challenge(ui.chal, true);
  }

  if (T && ui.sent && ui.bars) {
    ui.sample && ui.sample.addEventListener("click", () => sampleOne(false));
    ui.top && ui.top.addEventListener("click", () => sampleOne(true));
    ui.finish && ui.finish.addEventListener("click", finish);
    ui.undo && ui.undo.addEventListener("click", () => { if (G.picks.length) { G.seq.pop(); G.picks.pop(); G.done = false; render(); } });
    ui.reset && ui.reset.addEventListener("click", restart);
    ui.start && ui.start.addEventListener("change", restart);
    restart();
  }

  /* ===================== Viz 2: training stages + rater ===================== */
  const PROMPTS = [
    {
      q: "What is the capital of Bangladesh?",
      a: [
        "What is the capital of India?\nWhat is the capital of Nepal?\nWhat is the capital of Bhutan?\n(Class 5 general knowledge worksheet, page 12)",
        "The capital of Bangladesh is Dhaka.",
        "Dhaka is the capital of Bangladesh. It's also the country's largest city.",
      ],
      why: [
        "The base model saw thousands of quiz sheets on the web, so continuing the list of questions is the most likely text. It isn't being unhelpful; it was never taught to answer.",
        "After seeing many question → answer examples, the model replies instead of continuing the page.",
        "Preference tuning keeps the right answer and adds a little useful context, the kind of reply human raters tended to prefer.",
      ],
    },
    {
      q: "Who won yesterday's cricket match?",
      a: [
        "Who won yesterday's cricket match? Bangladesh won by 5 wickets, thanks to a brilliant 87 from the captain, and the crowd in Mirpur…",
        "Bangladesh won by 5 wickets.",
        "I can't know that. My training data stops at a cutoff date and I can't see today's news. A sports website, or a search tool if I have one, will have yesterday's result.",
      ],
      why: [
        "A confident, detailed, made-up story: a hallucination. Match reports usually look like this, so this is plausible text, and “yesterday” is after the knowledge cutoff anyway.",
        "It now answers in the right shape, but it still invents the result. Instruction tuning alone doesn't teach honesty about what it doesn't know.",
        "Raters reward answers that admit uncertainty instead of inventing facts, so the model learns to say what it can't know and where to look.",
      ],
    },
    {
      q: "Explain photosynthesis to a 10-year-old.",
      a: [
        "Explain photosynthesis to a 10-year-old. (5 marks)\nExplain respiration to a 10-year-old. (5 marks)\nDraw and label a leaf. (3 marks)",
        "Photosynthesis is the process by which autotrophic organisms convert light energy into chemical energy, synthesising glucose from carbon dioxide and water and releasing oxygen as a by-product.",
        "Plants make their own food using sunlight! Leaves catch the light, take in air (carbon dioxide) and water from the roots, and turn them into sugar. What's left over is oxygen, which they breathe out and we breathe in.",
      ],
      why: [
        "It looks like an exam paper, so the base model writes more exam questions.",
        "Correct, and it followed the instruction to explain, but it ignored the audience. A 10-year-old would be lost.",
        "Raters preferred answers that fit the person asking, so the model learns to match the audience and tone.",
      ],
    },
  ];
  const PAIRS = [
    { q: "How do I send money with bKash?", opts: ["Open the bKash app, tap Send Money, enter the number and amount, then confirm with your PIN.", "bKash is a popular mobile money service. Many people use it every day. Money is important in modern life."], right: 0,
      why: "The first answer actually does the task. The second is on-topic but useless: raters mark down padding that doesn't help." },
    { q: "What will the weather be in Sylhet next Tuesday?", opts: ["It will be 31°C and sunny all day in Sylhet next Tuesday.", "I can't see live forecasts. The Bangladesh Meteorological Department's website or a weather app will have next Tuesday's forecast."], right: 1,
      why: "The first one sounds helpful but invents a forecast the model cannot know. Careful raters prefer honesty, which teaches the model to admit limits." },
    { q: "Summarise this review in one line: \"Mangoes arrived fast but three were squashed.\"", opts: ["Fast delivery, but three mangoes arrived squashed.", "The customer had a wonderful experience and loved everything about the order!"], right: 0,
      why: "A summary must be faithful to the source. The second answer is cheerful but wrong: it drops the complaint." },
  ];
  const st = { stage: 0, prompt: 0 };
  const rt = { i: 0, score: 0, answered: false, mistakes: 0 };
  const stageBtns = Array.from(document.querySelectorAll("#viz-stages .stage"));
  const pSel = get("st-prompt");

  function renderStage() {
    const P = PROMPTS[st.prompt];
    set("st-q", P.q);
    const a = get("st-a");
    if (a) {
      a.replaceChildren(L.h("span", { class: "who" }, ["Pre-trained model", "Instruction-tuned model", "Preference-tuned model"][st.stage]), P.a[st.stage]);
      a.style.whiteSpace = "pre-wrap";
    }
    set("st-why", P.why[st.stage]);
    stageBtns.forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.stage === st.stage)));
  }
  function renderPair() {
    const P = PAIRS[rt.i], box = get("rt-pair");
    if (!box) return;
    set("rt-q", `Question: ${P.q}  Which answer is better?`);
    box.replaceChildren(...P.opts.map((t, j) => {
      const b = L.h("button", { type: "button" }, L.h("strong", {}, j ? "Answer B: " : "Answer A: "), t);
      b.addEventListener("click", () => {
        if (rt.answered) return;
        rt.answered = true;
        const ok = j === P.right;
        if (ok) rt.score++; else rt.mistakes++;
        Array.from(box.children).forEach((c, k) => { c.disabled = true; if (k === P.right) c.classList.add("right"); else if (k === j) c.classList.add("wrong"); });
        set("rt-why", (ok ? "✅ Agreed. " : "❌ Careful raters chose the other one. ") + P.why);
        const nx = get("rt-next");
        if (nx) { nx.disabled = rt.i >= PAIRS.length - 1; }
        set("rt-score", `${rt.score} / ${rt.i + 1}`);
        if (rt.i === PAIRS.length - 1) {
          if (rt.score === PAIRS.length) L.challenge(get("ch-rate"), true);
          else set("rt-why", get("rt-why").textContent + "  Press Start again to try for 3 out of 3.");
        }
      });
      return b;
    }));
    set("rt-i", `${rt.i + 1} / ${PAIRS.length}`);
    const nx = get("rt-next");
    if (nx) nx.disabled = true;
  }
  if (get("st-a")) {
    stageBtns.forEach((b) => b.addEventListener("click", () => { st.stage = +b.dataset.stage; renderStage(); }));
    pSel && pSel.addEventListener("change", () => { st.prompt = +pSel.value || 0; renderStage(); });
    renderStage();
    const nx = get("rt-next"), rs = get("rt-reset");
    nx && nx.addEventListener("click", () => { if (rt.i < PAIRS.length - 1) { rt.i++; rt.answered = false; set("rt-why", ""); renderPair(); } });
    rs && rs.addEventListener("click", () => { rt.i = 0; rt.score = 0; rt.answered = false; set("rt-why", ""); set("rt-score", "0"); renderPair(); });
    renderPair();
  }
})();
