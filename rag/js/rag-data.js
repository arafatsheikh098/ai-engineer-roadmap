/* RAG module · shared teaching data and toy models (loaded before each lesson's own script).
 *
 * Everything here is a TEACHING SIMULATION that runs in the browser with no network:
 *  - HANDBOOK: chunks of a made-up "Shapla University Student Handbook" (English + Bangla).
 *  - embed(): a hand-built, deterministic "toy embedding". It counts topic words (English AND
 *    Bangla) into ~11 concept dimensions, plus a few hashed word dimensions, then normalises.
 *    Real embedding models learn hundreds of dimensions from data; this one is hand-made so you
 *    can see why similar meaning lands nearby.
 *  - bm25(): a real, standard BM25 keyword scorer (k1 = 1.2, b = 0.75).
 *  - rerankScore(): a toy "cross-encoder" that rewards both meaning and exact rare words.
 * Exposed as window.RAGDATA.
 */
(function () {
  "use strict";

  /* ---------- the document collection ---------- */
  const HANDBOOK = [
    { id: "F1", section: "Fees & payments", page: 12, lang: "en", text: "Tuition fees for each semester must be paid by the 15th day of the semester. You can pay at the campus bank booth or through bKash or Nagad, using your student ID as the reference." },
    { id: "F2", section: "Fees & payments", page: 12, lang: "en", text: "If you pay after the deadline, a late fine of Tk 500 is added for each week of delay. After four weeks your course registration is put on hold." },
    { id: "F3", section: "Fees & payments", page: 13, lang: "en", text: "You may split the semester fee into three instalments by applying to the Accounts Office before the semester begins." },
    { id: "E1", section: "Exams & grades", page: 18, lang: "en", text: "Midterm exams are held in week 7 and final exams in week 15. The exam schedule is posted on the student portal two weeks before." },
    { id: "E2", section: "Exams & grades", page: 19, lang: "en", text: "To sit a final exam you need at least 70% attendance in that course. Students below 70% need written permission from the head of the department." },
    { id: "E3", section: "Exams & grades", page: 19, lang: "en", text: "Use Form R-12 to apply for a retake of a failed final exam. Submit it to the Controller of Examinations within 10 days of the result." },
    { id: "E4", section: "Exams & grades", page: 20, lang: "en", text: "Grades use a 4.00 scale. A CGPA below 2.00 for two semesters in a row puts a student on academic probation." },
    { id: "L1", section: "Library", page: 24, lang: "en", text: "The central library is open from 8:00 am to 10:00 pm, Saturday to Thursday. During final exam weeks it stays open 24 hours." },
    { id: "L2", section: "Library", page: 24, lang: "en", text: "Undergraduates can borrow up to 5 books for 14 days. The fine for a late book is Tk 10 per day." },
    { id: "L3", section: "Library", page: 25, lang: "en", text: "Group study rooms in the library can be booked for two hours at a time from the student portal." },
    { id: "H1", section: "Hostel life", page: 30, lang: "en", text: "Hostel seats are given each January based on distance from home and CGPA. Apply through the portal by 31 December." },
    { id: "H2", section: "Hostel life", page: 30, lang: "en", text: "Hostel gates close at 10:30 pm. Guests may visit the common room between 4 pm and 7 pm only." },
    { id: "H3", section: "Hostel life", page: 31, lang: "en", text: "Cooking in hostel rooms is not allowed. Each hall has a dining room that serves three meals a day." },
    { id: "T1", section: "Transport", page: 34, lang: "en", text: "University buses run from Agrabad, GEC Circle and Bahaddarhat. The first bus leaves at 7:00 am and the last bus returns at 6:30 pm." },
    { id: "T2", section: "Transport", page: 34, lang: "en", text: "Show your student ID card when boarding. A lost bus card can be replaced for Tk 200 at the Transport Office." },
    { id: "S1", section: "Scholarships", page: 40, lang: "en", text: "Students with a semester GPA of 3.75 or higher get a 50% tuition waiver for the next semester." },
    { id: "S2", section: "Scholarships", page: 40, lang: "en", text: "Need-based stipends are available. Apply with Form S-3 and a family income certificate before the 30th day of the semester." },
    { id: "A1", section: "Attendance", page: 44, lang: "en", text: "If you miss class because of illness, submit a medical certificate within 7 days to have the absence excused." },
    { id: "C1", section: "Clubs", page: 46, lang: "en", text: "The debate club and the cricket club recruit new members in the first month of each semester." },
    { id: "G1", section: "About the university", page: 3, lang: "en", text: "Shapla University was founded in 1998 and has about 9,000 students in four faculties." },
    { id: "B1", section: "বাংলা সারাংশ", page: 50, lang: "bn", text: "লাইব্রেরি সকাল ৮টা থেকে রাত ১০টা পর্যন্ত খোলা থাকে। পরীক্ষার সপ্তাহে লাইব্রেরি ২৪ ঘণ্টা খোলা।" },
    { id: "B2", section: "বাংলা সারাংশ", page: 50, lang: "bn", text: "সেমিস্টারের ১৫ তারিখের মধ্যে টিউশন ফি পরিশোধ করতে হবে। দেরি হলে প্রতি সপ্তাহে ৫০০ টাকা জরিমানা।" },
    { id: "B3", section: "বাংলা সারাংশ", page: 51, lang: "bn", text: "হোস্টেলের গেট রাত ১০:৩০-এ বন্ধ হয়। অতিথিরা বিকেল ৪টা থেকে ৭টা পর্যন্ত আসতে পারেন।" },
    { id: "B4", section: "বাংলা সারাংশ", page: 51, lang: "bn", text: "বিশ্ববিদ্যালয়ের বাস সকাল ৭টায় ছাড়ে এবং সন্ধ্যা ৬:৩০-এ ফেরে।" },
  ];

  /* ---------- toy embedding: concept dimensions ---------- */
  // Each concept: name, colour slot, 2D anchor (for drawing maps) and trigger words (EN + BN).
  // Words of 3+ letters also match as prefixes ("exam" matches "exams", "পরীক্ষা" matches "পরীক্ষার").
  const CONCEPTS = [
    { key: "fees", label: "fees & money", col: "c2", at: [-6.2, 5.2], words: ["fee", "fees", "tuition", "pay", "paid", "payment", "bkash", "nagad", "instalment", "installment", "fine", "tk", "taka", "cost", "costs", "much", "price", "charge", "ফি", "টাকা", "পরিশোধ", "বেতন", "জরিমানা", "টিউশন", "খরচ"] },
    { key: "exams", label: "exams & grades", col: "c1", at: [0.2, 7.4], words: ["exam", "examination", "midterm", "final", "retake", "result", "grade", "gpa", "cgpa", "marks", "probation", "পরীক্ষা", "ফলাফল", "রেজাল্ট", "রুটিন", "গ্রেড"] },
    { key: "library", label: "library", col: "c3", at: [6.6, 4.6], words: ["library", "libraries", "book", "books", "borrow", "study", "reading", "লাইব্রেরি", "গ্রন্থাগার", "বই"] },
    { key: "hostel", label: "hostel", col: "c4", at: [6.4, -3.6], words: ["hostel", "hall", "dorm", "seat", "guest", "cooking", "cook", "dining", "meal", "হোস্টেল", "হল", "হলে", "সিট", "আবাসিক", "অতিথি"] },
    { key: "transport", label: "transport", col: "c5", at: [0.8, -6.6], words: ["bus", "buses", "transport", "route", "boarding", "shuttle", "বাস", "পরিবহন"] },
    { key: "scholar", label: "scholarships", col: "c1", at: [-7.4, -1.2], words: ["scholarship", "waiver", "stipend", "merit", "need-based", "aid", "বৃত্তি", "স্কলারশিপ", "উপবৃত্তি", "মওকুফ"] },
    { key: "attend", label: "attendance", col: "c5", at: [3.6, 1.8], words: ["attendance", "absent", "absence", "class", "classes", "miss", "medical", "illness", "sick", "উপস্থিতি", "অনুপস্থিত", "ক্লাস", "অসুস্থ"] },
    { key: "sport", label: "cricket & sport", col: "c3", at: [-5.4, -7.2], words: ["cricket", "match", "six", "batsman", "bowler", "club", "football", "ক্রিকেট", "খেলা", "ম্যাচ"] },
    { key: "weather", label: "weather", col: "c4", at: [-1.4, -1.2], words: ["rain", "rainy", "monsoon", "flood", "weather", "storm", "বৃষ্টি", "বন্যা", "আবহাওয়া"] },
    // modifier dimension: questions and facts about time. Not drawn as a cluster.
    { key: "time", label: "time & dates", col: "c5", at: null, w: 0.5, words: ["when", "time", "open", "close", "closed", "hour", "hours", "am", "pm", "deadline", "date", "day", "days", "week", "weeks", "leave", "leaves", "কখন", "খোলা", "খোলে", "বন্ধ", "সময়", "সকাল", "রাত", "ঘণ্টা", "তারিখ", "সপ্তাহ", "ছাড়ে", "কবে"] },
  ];
  const HASH_DIMS = 48;      // hashed word buckets: exact shared words nudge similarity a bit
  const HASH_W = 0.22;
  const BIAS = 0.25;         // every text shares a little "it's a sentence" direction, like real models
  const DIM = CONCEPTS.length + HASH_DIMS + 1;

  const STOP = new Set(("a an the of to in on at by for from and or is are was were be been it its this that these those " +
    "i you he she we they my your our their me us do does did can could may might will would should shall " +
    "what which who whom how why where with as if than then so not no yes there here into about after before " +
    "up down out over under again any all each per get got have has had also just only").split(" ").concat(
    ["কি", "কী", "কে", "কোন", "এবং", "ও", "আর", "থেকে", "পর্যন্ত", "হয়", "হবে", "করতে", "আমি", "আমার", "আমরা", "কয়টা", "কত", "জন্য", "এর", "এ", "যায়", "থাকে", "হলে", "দিতে", "করে"]));

  /** Lower-case words. Keeps hyphenated codes like "r-12" and Bangla letters (incl. vowel signs). */
  function tokens(text) {
    return (String(text).toLowerCase().match(/[\p{L}\p{M}\p{N}]+(?:[-:.][\p{L}\p{M}\p{N}]+)*/gu) || [])
      .filter((t) => t.length > 1 || /\d/.test(t));
  }
  /** Tiny English plural stemmer so "exams" matches "exam" and "buses" matches "bus". Bangla is left alone. */
  function stem(t) {
    if (!/^[a-z]+$/.test(t) || t.length < 4) return t;
    if (t.endsWith("sses")) return t.slice(0, -2);
    if (t.endsWith("uses")) return t.slice(0, -2);
    if (t.endsWith("ies")) return t.slice(0, -3) + "y";
    if (t.endsWith("s") && !/(ss|us|is)$/.test(t)) return t.slice(0, -1);
    return t;
  }
  const QWORDS = new Set(["when", "many", "much", "during", "কখন", "কবে"]);  // question words a reranker doesn't need to see in the answer
  function contentTokens(text) { return tokens(text).filter((t) => !STOP.has(t)).map(stem); }

  function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  function conceptOf(tok) {
    const hits = [];
    CONCEPTS.forEach((c, i) => {
      if (c.words.some((w) => tok === w || (Array.from(w).length >= 3 && tok.startsWith(w)))) hits.push(i);
    });
    return hits;
  }

  /** Toy embedding: text -> unit vector of length DIM. Deterministic. */
  function embed(text) {
    const v = new Array(DIM).fill(0);
    contentTokens(text).forEach((t) => {
      conceptOf(t).forEach((i) => { v[i] += CONCEPTS[i].w || 1; });
      v[CONCEPTS.length + (hashStr(t) % HASH_DIMS)] += HASH_W;
    });
    v[DIM - 1] = BIAS;
    const n = Math.hypot(...v);
    return v.map((x) => x / n);
  }
  const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
  /** cosine similarity (our vectors are already unit length, so this is just the dot product) */
  function cosine(a, b) { const na = Math.hypot(...a), nb = Math.hypot(...b); return na && nb ? dot(a, b) / (na * nb) : 0; }

  /** Concept weights (0..1 share) of a text, for explaining "why it landed here". */
  function conceptWeights(text) {
    const w = new Array(CONCEPTS.length).fill(0);
    contentTokens(text).forEach((t) => conceptOf(t).forEach((i) => { w[i] += 1; }));
    return w;
  }

  /** 2D position for drawing: weighted average of topic anchors + a small stable jitter. */
  function mapXY(text, jitter = 1.25) {
    const w = conceptWeights(text);
    let sx = 0, sy = 0, sw = 0;
    CONCEPTS.forEach((c, i) => { if (c.at && w[i]) { sx += c.at[0] * w[i]; sy += c.at[1] * w[i]; sw += w[i]; } });
    const h = hashStr(text);
    const ang = ((h % 3600) / 3600) * Math.PI * 2, rad = jitter * (0.35 + ((h >>> 12) % 100) / 154);
    const x = sw ? sx / sw : 0, y = sw ? sy / sw : 0;
    return { x: x + (jitter ? Math.cos(ang) * rad : 0), y: y + (jitter ? Math.sin(ang) * rad : 0), topic: sw > 0 };
  }

  /* ---------- BM25 keyword search (real formula) ---------- */
  function makeBM25(docs, k1 = 1.2, b = 0.75) {
    const toks = docs.map((d) => contentTokens(d.text));
    const N = docs.length, avg = toks.reduce((s, t) => s + t.length, 0) / N;
    const df = new Map();
    toks.forEach((t) => new Set(t).forEach((w) => df.set(w, (df.get(w) || 0) + 1)));
    const idf = (w) => { const n = df.get(w) || 0; return Math.log(1 + (N - n + 0.5) / (n + 0.5)); };
    function score(query) {
      const q = contentTokens(query);
      return docs.map((d, i) => {
        const tf = new Map(); toks[i].forEach((w) => tf.set(w, (tf.get(w) || 0) + 1));
        let s = 0; const matched = [];
        q.forEach((w) => {
          const f = tf.get(w) || 0;
          if (!f) return;
          matched.push(w);
          s += idf(w) * (f * (k1 + 1)) / (f + k1 * (1 - b + b * toks[i].length / avg));
        });
        return { doc: d, score: s, matched: Array.from(new Set(matched)) };
      });
    }
    return { score, idf, df, N };
  }

  /* ---------- toy reranker ("cross-encoder" stand-in) ---------- */
  // Reads query and chunk TOGETHER: meaning overlap (cosine) + share of the query's rare words found in the chunk.
  function makeReranker(docs, bm) {
    const maxIdf = Math.log(1 + (bm.N + 0.5) / 0.5);
    return function rerankScore(query, doc, qv, dv) {
      const q = Array.from(new Set(contentTokens(query))).filter((w) => !QWORDS.has(w));
      const have = new Set(contentTokens(doc.text));
      let tot = 0, got = 0;
      q.forEach((w) => { const wi = bm.df.has(w) ? bm.idf(w) : maxIdf; tot += wi; if (have.has(w)) got += wi; });
      const cov = tot ? got / tot : 0;
      const cos = cosine(qv || embed(query), dv || embed(doc.text));
      return Math.max(0, Math.min(1, 0.4 * cos + 0.6 * cov - 0.05));
    };
  }

  /** Reciprocal rank fusion of several ranked id lists. */
  function rrf(lists, k = 60) {
    const s = new Map();
    lists.forEach((ids) => ids.forEach((id, r) => s.set(id, (s.get(id) || 0) + 1 / (k + r + 1))));
    return Array.from(s, ([id, score]) => ({ id, score })).sort((a, b) => b.score - a.score);
  }

  /** Roughly how many tokens a text costs (English ~4 chars/token; Bangla costs more). */
  function approxTokens(text) {
    let en = 0, bn = 0;
    for (const ch of String(text)) { if (/[ঀ-৿]/.test(ch)) bn++; else en++; }
    return Math.max(1, Math.round(en / 4 + bn / 1.6));
  }

  const BM = makeBM25(HANDBOOK);
  const VEC = HANDBOOK.map((d) => embed(d.text));

  window.RAGDATA = {
    HANDBOOK, CONCEPTS, DIM, tokens, contentTokens, embed, cosine, conceptWeights, mapXY,
    makeBM25, makeReranker, rrf, approxTokens, hashStr,
    bm25: BM, vectors: VEC, rerank: makeReranker(HANDBOOK, BM),
    /** Vector search over the handbook: [{doc, score}] sorted best first. */
    vectorSearch(query) {
      const q = embed(query);
      return HANDBOOK.map((d, i) => ({ doc: d, score: cosine(q, VEC[i]) })).sort((a, b) => b.score - a.score);
    },
    keywordSearch(query) { return BM.score(query).sort((a, b) => b.score - a.score); },
    byId(id) { return HANDBOOK.find((d) => d.id === id); },
    cite(d) { return `${d.section}, p. ${d.page}`; },
  };
})();
