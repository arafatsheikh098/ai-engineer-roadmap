/* Lesson: Tokens.
   Viz 1: a byte-level BPE teaching tokenizer, trained in the browser on the tiny-lm English corpus
          (x3) plus a little Bangla, like web data. NOT any provider's real tokenizer.
   Viz 2: a merge-step stepper where the learner predicts the next merge. */
(function () {
  "use strict";

  /* ---------- pure BPE core (also runs in Node for testing) ---------- */
  const BN_TEXT = [
    "চট্টগ্রামে আজ খুব বৃষ্টি হচ্ছে", "আমি রোজ সকালে গরম চা খাই", "চায়ের দোকানে অনেক মানুষ বসে আছে",
    "রিকশাওয়ালা বৃষ্টিতে ভিজে গেছে", "আমরা বিকেলে মাঠে ক্রিকেট খেলি", "মা বৃষ্টির দিনে খিচুড়ি রান্না করেন",
    "বৃষ্টির দিনে খিচুড়ি খেতে ভালো লাগে", "কর্ণফুলী নদীতে অনেক নৌকা চলে", "আমার বাবা একটি চায়ের দোকান চালান",
    "চায়ের দোকানে গরম চা আর বিস্কুট পাওয়া যায়", "বাসে করে আমরা ঢাকা যাব", "ছেলেরা মাঠে ক্রিকেট খেলছে",
    "বর্ষায় চট্টগ্রামের পাহাড় সবুজ হয়ে যায়", "দোকানদার বলল চা গরম আছে", "রিকশায় চড়ে আমি স্কুলে যাই",
    "চট্টগ্রামের মানুষ চা খেতে ভালোবাসে", "বৃষ্টি থামলে আমরা মাঠে যাব", "নদীতে নৌকা করে মাছ আসে",
    "সকালে চায়ের দোকানে খুব ভিড় হয়", "চট্টগ্রামের বাজারে অনেক মাছ পাওয়া যায়", "আজ বিকেলে ক্রিকেট খেলা হবে",
    "গরম চা আর বৃষ্টি খুব ভালো লাগে",
  ];
  const PROPER = /\b(chattogram|bangladesh|dhaka|karnaphuli|friday)\b/g;
  /** English lines get a capital first letter and capitalised place names, like real text. */
  function englishLines(corpus) {
    return corpus.trim().split("\n").map((s) => s.trim()).filter(Boolean)
      .map((s) => s.replace(PROPER, (m) => m[0].toUpperCase() + m.slice(1)))
      .map((s) => s[0].toUpperCase() + s.slice(1));
  }
  /** Pre-tokenise like GPT-style tokenizers: a word keeps its leading space; digits go in groups of up to 3. */
  const CHUNK = /\s?\p{L}[\p{L}\p{M}']*|\s?\p{N}{1,3}|\s?[^\s\p{L}\p{N}]+|\s+/gu;
  const chunks = (text) => String(text).match(CHUNK) || [];
  const enc = new TextEncoder();
  /** A chunk as a list of single-byte symbols (each byte stored as one char 0-255). */
  const toBytes = (s) => Array.from(enc.encode(s), (b) => String.fromCharCode(b));

  function trainBPE(lines, maxMerges) {
    const counts = new Map();
    lines.forEach((ln) => chunks(ln).forEach((c) => counts.set(c, (counts.get(c) || 0) + 1)));
    let words = Array.from(counts, ([c, n]) => ({ sym: toBytes(c), n }));
    const merges = [];
    for (let m = 0; m < maxMerges; m++) {
      const pairs = new Map();
      words.forEach(({ sym, n }) => {
        for (let i = 0; i < sym.length - 1; i++) { const k = sym[i] + "\u0000" + sym[i + 1]; pairs.set(k, (pairs.get(k) || 0) + n); }
      });
      let best = null, bestN = 1;
      pairs.forEach((n, k) => { if (n > bestN || (n === bestN && best !== null && k < best)) { best = k; bestN = n; } });
      if (best === null || bestN < 2) break;
      const [a, b] = best.split("\u0000");
      merges.push({ a, b, n: bestN });
      words = words.map(({ sym, n }) => ({ sym: mergeAll(sym, a, b), n }));
    }
    return merges;
  }
  function mergeAll(sym, a, b) {
    const out = [];
    for (let i = 0; i < sym.length; i++) {
      if (i < sym.length - 1 && sym[i] === a && sym[i + 1] === b) { out.push(a + b); i++; } else out.push(sym[i]);
    }
    return out;
  }
  /** Encode text with the first k merges (lowest rank first, as GPT-2 does). Returns byte-string tokens. */
  function encode(text, merges, k) {
    const rank = new Map();
    for (let i = 0; i < Math.min(k, merges.length); i++) rank.set(merges[i].a + "\u0000" + merges[i].b, i);
    const out = [];
    chunks(text).forEach((c) => {
      let sym = toBytes(c);
      while (sym.length > 1) {
        let bi = -1, br = Infinity;
        for (let i = 0; i < sym.length - 1; i++) { const r = rank.get(sym[i] + "\u0000" + sym[i + 1]); if (r !== undefined && r < br) { br = r; bi = i; } }
        if (bi < 0) break;
        sym = sym.slice(0, bi).concat([sym[bi] + sym[bi + 1]], sym.slice(bi + 2));
      }
      out.push(...sym);
    });
    return out;
  }
  const dec = new TextDecoder("utf-8", { fatal: true });
  /** Byte-string token -> readable text, or null if it is only part of a character. */
  function show(tok) {
    try { return dec.decode(Uint8Array.from(tok, (ch) => ch.charCodeAt(0))); } catch (e) { return null; }
  }
  const core = { BN_TEXT, englishLines, chunks, trainBPE, encode, show, toBytes };
  if (typeof module !== "undefined") module.exports = core;

  /* ---------- browser ---------- */
  const L = typeof window !== "undefined" && window.LearnAI;
  if (!L) return;
  const get = (id) => document.getElementById(id);
  const set = (id, s) => { const el = get(id); if (el) el.textContent = s; };

  /* ===================== Viz 1: live tokenizer ===================== */
  const T = window.TinyLM;
  const ui = { text: get("tk-text"), k: get("tk-k"), chips: get("tk-chips"), ids: get("tk-ids"), presets: get("tk-presets"), price: get("tk-price"), chal: get("ch-tok") };
  const PRESETS = {
    en: "The tea stall near the station is busy when the rain stops.",
    bn: "বৃষ্টি থামলে স্টেশনের কাছে চায়ের দোকানে খুব ভিড় হয়।",
    code: "def fare(km):\n    return 30 + 12 * km",
    num: "Call 01712345678 before 2025-06-14 to pay 1,250 taka.",
    emoji: "Rain again 🌧️ but hot tea ☕ makes it fine 😄",
  };
  let MERGES = [];
  if (ui.text && ui.chips && T) {
    const lines = englishLines(T.corpus);
    MERGES = trainBPE(lines.concat(lines, lines, BN_TEXT), 900);
    if (ui.k) { ui.k.max = String(MERGES.length); L.syncRange(ui.k); }
    const S = { touched: false };
    const vocabId = (tok) => {           // base vocabulary = 256 bytes, then one ID per merge
      if (tok.length === 1) return tok.charCodeAt(0);
      const i = MERGES.findIndex((m) => m.a + m.b === tok);
      return i < 0 ? -1 : 256 + i;
    };
    function update() {
      const k = ui.k ? +ui.k.value : MERGES.length;
      const text = ui.text.value;
      const toks = encode(text, MERGES, k);
      ui.chips.replaceChildren(...toks.map((t, i) => {
        const s = show(t);
        if (s === null) {
          const sp = t[0] === " ", bytes = Array.from(sp ? t.slice(1) : t, (ch) => ch.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0"));
          const el = L.h("span", { class: "tok byte", title: "Raw bytes: only part of a character, because the tokenizer never learned to merge the whole character" });
          if (sp) el.append(L.h("span", { class: "sp" }, "␣"));
          el.append("<" + bytes.join(" ") + ">");
          return el;
        }
        const el = L.h("span", { class: "tok c" + ((i % 5) + 1) });
        if (s === "\n") el.append(L.h("span", { class: "sp" }, "↵"));
        else if (/^\s/.test(s)) { el.append(L.h("span", { class: "sp" }, s[0] === " " ? "␣" : "↵"), s.slice(1)); }
        else el.append(s);
        return el;
      }));
      if (ui.ids) ui.ids.textContent = "IDs: [" + toks.slice(0, 60).map(vocabId).join(", ") + (toks.length > 60 ? ", …" : "") + "]";
      const chars = Array.from(text).length;
      const words = (text.match(/[\p{L}\p{N}]+/gu) || []).length;
      const bytes = new TextEncoder().encode(text).length;
      set("tk-chars", String(chars));
      set("tk-words", String(words));
      set("tk-bytes", String(bytes));
      set("tk-n", String(toks.length));
      set("tk-ratio", toks.length ? (chars / toks.length).toFixed(2) : "–");
      set("tk-vocab", String(256 + k));
      const price = ui.price ? +ui.price.value : 3;
      const cost = (toks.length * 10000 * price) / 1e6;
      set("tk-cost", "$" + cost.toFixed(cost < 1 ? 3 : 2));
      // challenge: 6+ English words, each exactly one token, using the full vocabulary
      const wordChunks = chunks(text).filter((c) => /^\s?[A-Za-z]+$/.test(c));
      const allChunksWords = chunks(text).every((c) => /^\s?[A-Za-z]+$/.test(c) || /^\s+$/.test(c) || /^[.,!?]$/.test(c));
      const oneEach = wordChunks.every((c) => encode(c, MERGES, k).length === 1);
      if (S.touched && wordChunks.length >= 6 && allChunksWords && oneEach) L.challenge(ui.chal, true);
    }
    ui.text.addEventListener("input", () => { S.touched = true; update(); });
    ui.k && ui.k.addEventListener("input", () => { S.touched = true; update(); });
    ui.price && ui.price.addEventListener("input", update);
    ui.presets && ui.presets.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-p]");
      if (!b) return;
      ui.text.value = PRESETS[b.dataset.p] || ""; S.touched = true; update();
    });
    update();
  }

  /* ===================== Viz 2: merge-step stepper ===================== */
  const mu = { corpus: get("mg-corpus"), words: get("mg-words"), table: get("mg-pairs"), auto: get("mg-auto"), reset: get("mg-reset"), msg: get("mg-msg"), chal: get("ch-merge") };
  const CORPORA = {
    tea: [["tea", 5], ["team", 2], ["ten", 3]],
    cha: [["cha", 5], ["chai", 4], ["chal", 3], ["chhata", 2]],
    bus: [["bus", 4], ["busy", 3], ["use", 3], ["user", 2]],
  };
  const M = { words: [], vocab: [], merges: [], streak: 0, best: 0, revealed: false, lastWrong: null };
  function loadCorpus() {
    const c = CORPORA[mu.corpus ? mu.corpus.value : "tea"] || CORPORA.tea;
    M.words = c.map(([w, n]) => ({ sym: Array.from(w), n }));
    M.vocab = Array.from(new Set(c.flatMap(([w]) => Array.from(w)))).sort();
    M.merges = []; M.streak = 0; M.lastWrong = null;
    if (mu.msg) mu.msg.textContent = "Which neighbouring pair appears most often in the whole corpus? Remember to multiply by how often each word appears. Click your guess.";
    renderMerge();
  }
  function pairCounts() {
    const m = new Map();
    M.words.forEach(({ sym, n }) => { for (let i = 0; i < sym.length - 1; i++) { const k = sym[i] + "\u0000" + sym[i + 1]; m.set(k, (m.get(k) || 0) + n); } });
    return Array.from(m, ([k, n]) => ({ a: k.split("\u0000")[0], b: k.split("\u0000")[1], n })).sort((x, y) => (x.a + x.b).localeCompare(y.a + y.b));
  }
  function doMerge(p) {
    M.words = M.words.map(({ sym, n }) => ({ sym: mergeAll(sym, p.a, p.b), n }));
    M.vocab.push(p.a + p.b);
    M.merges.push(p);
  }
  function renderMerge() {
    if (!mu.words || !mu.table) return;
    mu.words.replaceChildren(...M.words.map(({ sym, n }) => L.h("span", { class: "word" },
      ...sym.map((s, i) => L.h("span", { class: "tok c" + ((i % 5) + 1) }, s)), L.h("small", {}, "×" + n))));
    const pc = pairCounts(), max = Math.max(0, ...pc.map((p) => p.n));
    const body = mu.table.querySelector("tbody");
    const live = pc.filter((p) => p.n >= 2);
    if (!live.length) {
      body.replaceChildren(L.h("tr", {}, L.h("td", { colspan: "2" }, "No pair appears twice any more: every common word is now one token. Training stops here.")));
    } else {
      body.replaceChildren(...pc.map((p) => {
        const btn = L.h("button", { type: "button", "aria-label": `Predict merge ${p.a} + ${p.b}` }, `${p.a} + ${p.b}`);
        btn.addEventListener("click", () => guess(p, max));
        return L.h("tr", { class: (M.revealed && p.n === max ? "best" : "") + (M.lastWrong && M.lastWrong.a === p.a && M.lastWrong.b === p.b ? " miss" : "") },
          L.h("td", {}, btn), L.h("td", { class: "mono" }, M.revealed ? String(p.n) : "?"));
      }));
    }
    set("mg-step", String(M.merges.length));
    set("mg-vocab", M.vocab.join(" · "));
    set("mg-streak", String(M.streak));
    if (mu.auto) mu.auto.disabled = !live.length;
  }
  function guess(p, max) {
    if (p.n < 2) { if (mu.msg) mu.msg.textContent = `"${p.a}${p.b}" appears only once, so it would never be merged.`; return; }
    M.revealed = true;
    if (p.n === max) {
      M.streak++; M.lastWrong = null;
      doMerge(p);
      if (mu.msg) mu.msg.textContent = `✅ Right: ${p.a} + ${p.b} appears ${p.n} times, the most. It becomes the new token "${p.a}${p.b}".`;
      if (M.streak >= 3) L.challenge(mu.chal, true);
    } else {
      M.streak = 0; M.lastWrong = p;
      const top = pairCounts().filter((q) => q.n === max).map((q) => `${q.a} + ${q.b}`).join(" or ");
      if (mu.msg) mu.msg.textContent = `❌ ${p.a} + ${p.b} appears ${p.n} times, but ${top} appears ${max} times. Counts are now shown; try again.`;
    }
    renderMerge();
    M.revealed = false;
  }
  if (mu.words && mu.table) {
    mu.corpus && mu.corpus.addEventListener("change", loadCorpus);
    mu.reset && mu.reset.addEventListener("click", loadCorpus);
    mu.auto && mu.auto.addEventListener("click", () => {
      const pc = pairCounts(), max = Math.max(0, ...pc.map((q) => q.n));
      const p = pc.find((q) => q.n === max);
      if (!p || max < 2) return;
      M.streak = 0; M.revealed = true; M.lastWrong = null;
      doMerge(p);
      if (mu.msg) mu.msg.textContent = `Merged ${p.a} + ${p.b} (${p.n} times). Your streak resets when the machine does it for you.`;
      renderMerge(); M.revealed = false;
    });
    loadCorpus();
  }
})();
