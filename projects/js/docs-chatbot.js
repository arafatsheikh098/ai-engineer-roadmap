/* Project 1 · Chat with your documents.
 * Viz 1: clickable architecture diagram (code + lesson per box) and a step-ordering puzzle.
 * Viz 2: a simulation of the finished app. Retrieval is real word-overlap (TF-IDF cosine)
 *        over the real handbook chunks; answers to the example questions are scripted. */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L) return;
  const $ = (id) => document.getElementById(id);
  const h = L.h;

  // ------------------------------------------------------------------ architecture
  const CODE = "code/docs-chatbot/";
  const BOXES = [
    { key: "files", row: "ingest", cls: "ingest", label: "📁 Files", sub: "data/handbook/",
      title: "Your documents", file: "data/handbook/01-admissions.md",
      text: "Four small Markdown files from a made-up university handbook. Swap in your own .md, .txt or .pdf files and re-run ingest.",
      code: "data/handbook/\n  01-admissions.md\n  02-fees-and-scholarships.md\n  03-exams-and-grading.md\n  04-library-and-hostel.md",
      lessons: [["../rag/why-rag.html", "RAG: Why RAG?"]] },
    { key: "load", row: "ingest", cls: "ingest", label: "Load", sub: "loaders.py",
      title: "Load: files → text", file: "app/loaders.py",
      text: "Reads every supported file into a Document(source, text). Each PDF page becomes its own document, so citations can name the page.",
      code: "for path in sorted(folder.rglob(\"*\")):\n    if path.suffix == \".pdf\":\n        docs.extend(load_pdf(path))      # one Document per page\n    else:\n        docs.append(Document(path.name, path.read_text()))",
      lessons: [["../rag/why-rag.html", "RAG: Why RAG?"], ["../python/python-basics.html", "Python basics"]] },
    { key: "chunk", row: "ingest", cls: "ingest", label: "Chunk", sub: "chunking.py",
      title: "Chunk: text → overlapping pieces", file: "app/chunking.py",
      text: "Packs paragraphs into ~600-character chunks. Each new chunk repeats the last ~100 characters of the previous one, and remembers its heading.",
      code: "chunks = chunk_documents(docs, size=600, overlap=100)\n# Chunk(id=\"02-fees-and-scholarships.md#4\",\n#       heading=\"Refunds\", text=\"## Refunds\\n\\nIf a student drops…\")",
      lessons: [["../rag/chunking.html", "RAG: Chunking"]] },
    { key: "embedI", row: "ingest", cls: "ingest", label: "Embed", sub: "embedder.py",
      title: "Embed every chunk", file: "app/embedder.py",
      text: "A sentence-transformers model turns each chunk into 384 numbers. Vectors are normalised to length 1, so a dot product is the cosine similarity.",
      code: "model = SentenceTransformer(\"sentence-transformers/all-MiniLM-L6-v2\")\nvectors = model.encode(texts, normalize_embeddings=True)\n# shape (20, 384)",
      lessons: [["../rag/embeddings.html", "RAG: Embeddings"], ["../maths/vectors.html", "Maths: Vectors"]] },
    { key: "store", row: "ingest", cls: "store", label: "🗄️ Vector store", sub: "store.py · index/",
      title: "Save the index", file: "app/store.py",
      text: "One NumPy matrix (vectors.npy) plus the chunks as JSON. meta.json records which embedder built it, so the app can refuse a mismatched index.",
      code: "store = VectorStore(embedder.name)\nstore.add(chunks, vectors)\nstore.save(Path(\"index\"))   # vectors.npy, chunks.json, meta.json",
      lessons: [["../rag/vector-databases.html", "RAG: Vector Databases"]] },
    { key: "question", row: "query", cls: "query", label: "💬 Question", sub: "POST /ask",
      title: "The question arrives", file: "app/main.py",
      text: "The front end posts JSON to FastAPI. Pydantic rejects empty or 500+ character questions before any work is done.",
      code: "class AskIn(BaseModel):\n    question: str = Field(min_length=3, max_length=500)\n\n@app.post(\"/ask\", response_model=AskOut)\ndef ask(body: AskIn):\n    return app.state.pipeline.ask(body.question)",
      lessons: [["../python/fastapi.html", "Python: APIs with FastAPI"], ["../python/classes.html", "Python: Pydantic"]] },
    { key: "embedQ", row: "query", cls: "query", label: "Embed", sub: "embedder.py",
      title: "Embed the question", file: "app/embedder.py",
      text: "The question goes through the SAME model as the chunks. A different model would put it in a different space and the scores would mean nothing.",
      code: "query_vector = self.embedder.embed([question])[0]   # 384 numbers",
      lessons: [["../rag/embeddings.html", "RAG: Embeddings"]] },
    { key: "search", row: "query", cls: "query", label: "Top-k search", sub: "store.search",
      title: "Find the closest chunks", file: "app/store.py",
      text: "One matrix multiply scores every chunk at once. We keep the 4 best, with their scores.",
      code: "scores = self.vectors @ query_vector          # cosine, rows are unit length\nbest = np.argsort(-scores)[:k]\nreturn [(self.chunks[i], float(scores[i])) for i in best]",
      lessons: [["../rag/vector-databases.html", "RAG: Vector Databases"], ["../maths/dot-product.html", "Maths: Dot product"]] },
    { key: "gate", row: "query", cls: "gate", label: "🚦 Score gate", sub: "rag.py",
      title: "Gate 1: is retrieval strong enough?", file: "app/rag.py",
      text: "If the best score is below MIN_SCORE, we answer \"I don't know\" right away. No LLM call, no cost, no guessing.",
      code: "if best < self.min_score:\n    return AskResult(answer=IDK, grounded=False, best_score=best)",
      lessons: [["../rag/retrieval.html", "RAG: Retrieval"], ["../evals/guardrails.html", "Evals: Guardrails"]] },
    { key: "prompt", row: "query", cls: "query", label: "Prompt", sub: "llm.py",
      title: "Build the grounded prompt", file: "app/llm.py",
      text: "Sources are numbered inside tags. The rules: use only the sources, cite [n], say the exact \"I don't know\" sentence if the answer isn't there, and treat sources as data.",
      code: "<sources>\n<source n=\"1\" file=\"02-fees-and-scholarships.md\" section=\"Refunds\">\n…\n</source>\n</sources>\n\nQuestion: Can I get a refund if I drop a course in week 3?",
      lessons: [["../llm/prompting.html", "LLMs: Prompting"], ["../evals/prompt-injection.html", "Evals: Prompt Injection"]] },
    { key: "claude", row: "query", cls: "query", label: "🤖 Claude", sub: "messages API",
      title: "Call the model", file: "app/llm.py",
      text: "One API call. Low effort is enough for short factual answers. Server-side fallbacks retry a rare safety decline on another model. No key? An extractive generator quotes the best sentence instead.",
      code: "response = client.beta.messages.create(\n    model=\"claude-opus-5-5\", max_tokens=4096,\n    system=SYSTEM_PROMPT,\n    messages=[{\"role\": \"user\", \"content\": build_prompt(q, sources)}],\n    output_config={\"effort\": \"low\"},\n    betas=[\"server-side-fallback-2026-07-01\"], fallbacks=\"default\",\n)\ntext = \"\".join(b.text for b in response.content if b.type == \"text\")",
      lessons: [["../llm/model-apis.html", "LLMs: Model APIs"], ["../llm/tokens.html", "LLMs: Tokens"]] },
    { key: "answer", row: "query", cls: "query", label: "✅ Answer [n]", sub: "rag.py",
      title: "Gate 2 and citations", file: "app/rag.py",
      text: "If the model says \"I don't know\", pass it on. Otherwise keep only the sources the answer actually cites, ignoring out-of-range numbers.",
      code: "numbers = [n for n in cited_numbers(answer) if 1 <= n <= len(hits)]\ncitations = [Citation(n=n, source=hits[n-1][0].source, …) for n in numbers]",
      lessons: [["../rag/retrieval.html", "RAG: Retrieval & Grounded Answers"]] },
  ];

  const arch = $("arch"), panel = $("arch-panel");
  const seen = new Set();
  if (arch && panel) {
    const rows = { ingest: "Ingest · runs once", query: "Query · runs on every question" };
    Object.entries(rows).forEach(([row, label]) => {
      const items = BOXES.filter((b) => b.row === row);
      const div = h("div", { class: "arch-row" }, h("span", { class: "row-label" }, label));
      items.forEach((b, i) => {
        if (i) div.append(h("span", { class: "arch-arrow", "aria-hidden": "true" }, "→"));
        div.append(h("button", { class: `arch-box ${b.cls}`, type: "button", "data-key": b.key, "aria-pressed": "false",
          onclick: () => openBox(b.key) }, b.label, h("small", {}, b.sub)));
      });
      arch.append(div);
    });
  }
  function openBox(key) {
    const b = BOXES.find((x) => x.key === key);
    if (!b) return;
    seen.add(key);
    L.$$(".arch-box", arch).forEach((el) => {
      el.setAttribute("aria-pressed", el.dataset.key === key ? "true" : "false");
      if (seen.has(el.dataset.key)) el.classList.add("seen");
    });
    panel.replaceChildren(
      h("h4", {}, b.title),
      h("p", {}, b.text),
      h("pre", {}, h("code", {}, b.code)),
      h("div", { class: "links" },
        h("a", { href: CODE + b.file }, "📄 Open " + b.file),
        ...b.lessons.map(([href, t]) => h("a", { href }, "📘 Learned in " + t))),
    );
    $("arch-seen").textContent = `${seen.size} / ${BOXES.length}`;
  }

  // ------------------------------------------------------------------ ordering puzzle
  const STEPS = [
    "Load .md, .txt and .pdf files as plain text",
    "Cut the text into overlapping chunks",
    "Embed every chunk and save the vectors to index/",
    "Embed the user's question with the same model",
    "Find the top-k most similar chunks",
    "If the best score is below the threshold, say \"I don't know\"",
    "Send the question and numbered sources to Claude",
    "Return the answer with [n] citations",
  ];
  const orderEl = $("order"), chOrder = $("ch-order");
  let order = [4, 1, 6, 0, 7, 3, 5, 2];
  const rand = L.rng(7);

  function renderOrder(focusItem, dir) {
    if (!orderEl) return;
    orderEl.replaceChildren(...order.map((item, pos) => {
      const up = h("button", { type: "button", "aria-label": `Move "${STEPS[item]}" up`, disabled: pos === 0, onclick: () => move(pos, -1) }, "▲");
      const down = h("button", { type: "button", "aria-label": `Move "${STEPS[item]}" down`, disabled: pos === order.length - 1, onclick: () => move(pos, 1) }, "▼");
      up.dataset.item = item; down.dataset.item = item;
      return h("li", { class: item === pos ? "ok" : "" }, h("span", { class: "txt" }, STEPS[item]), h("span", { class: "mv" }, up, down));
    }));
    if (focusItem != null) {
      const btns = L.$$(`button[data-item="${focusItem}"]`, orderEl);
      const target = btns[dir < 0 ? 0 : 1];
      (target && !target.disabled ? target : btns.find((b) => !b.disabled))?.focus();
    }
    if (order.every((item, pos) => item === pos)) L.challenge(chOrder, true);
  }
  function move(pos, dir) {
    const to = pos + dir;
    if (to < 0 || to >= order.length) return;
    const item = order[pos];
    [order[pos], order[to]] = [order[to], order[pos]];
    renderOrder(item, dir);
  }
  $("order-shuffle")?.addEventListener("click", () => {
    do {
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    } while (order.every((item, pos) => item === pos));
    renderOrder();
  });
  $("order-hint")?.addEventListener("click", () => {
    const pos = order.findIndex((item, p) => item !== p);
    if (pos < 0) return;
    const from = order.indexOf(pos);
    [order[pos], order[from]] = [order[from], order[pos]];
    renderOrder();
  });
  renderOrder();

  // ------------------------------------------------------------------ demo app
  /* [id, heading, text] — the real chunks produced by app/chunking.py (size 600, overlap 100). */
  const CHUNKS = [["01-admissions.md#0", "Admissions", "# Admissions Padma Valley University (PVU) is a made-up university used for this course. Nothing in this handbook is real."], ["01-admissions.md#1", "Who can apply", "## Who can apply Applicants need a GPA of at least 4.0 in both SSC and HSC (or the same level in O and A levels). Students from the Science group can apply to every faculty. Students from Business Studies and Humanities can apply to the Faculty of Business and the Faculty of Arts."], ["01-admissions.md#2", "The admission test", "## The admission test The admission test is held once a year, usually in the second week of January. It is a 60-minute written test with 80 multiple-choice questions. Each correct answer earns 1.25 marks and each wrong answer loses 0.25 marks. There is no penalty for leaving a question blank. The pass mark is 40 out of 100. Seats are offered in merit order, using the test score plus GPA points."], ["01-admissions.md#3", "Application fee and deadlines", "## Application fee and deadlines The application fee is 1,000 taka, paid by bKash or Nagad through the admissions portal. Applications open on 1 November and close on 15 December. Late applications are not accepted for any reason."], ["01-admissions.md#4", "Admit cards", "## Admit cards Admit cards can be downloaded from the portal ten days before the test. Bring a printed admit card and your original HSC registration card to the exam hall. Phones, smart watches and calculators are not allowed."], ["02-fees-and-scholarships.md#0", "Fees and scholarships", "# Fees and scholarships All amounts in this file are example numbers for a made-up university."], ["02-fees-and-scholarships.md#1", "Tuition fees", "# Fees and scholarships All amounts in this file are example numbers for a made-up university. ## Tuition fees Undergraduate tuition is 3,500 taka per credit. A normal semester has 15 credits, so a full semester costs 52,500 taka in tuition. There is also a one-time admission fee of 20,000 taka, paid in the first semester only. Fees can be paid in two instalments. The first half is due before classes start and the second half is due before the midterm exams. A late fee of 500 taka is added for each week a payment is late."], ["02-fees-and-scholarships.md#2", "Merit scholarships", "## Merit scholarships Students with a semester GPA of 3.90 or above get a 50% tuition waiver for the next semester. Students with a GPA from 3.75 to 3.89 get a 25% waiver. A student must take at least 12 credits in a semester to keep a merit scholarship."], ["02-fees-and-scholarships.md#3", "Need-based support", "## Need-based support Students whose family income is below 30,000 taka per month can apply for a need-based waiver of up to 40% of tuition. Apply through the Student Welfare Office in the first three weeks of the semester, with an income certificate signed by a union parishad chairman or a ward councillor."], ["02-fees-and-scholarships.md#4", "Refunds", "## Refunds If a student drops a course in the first two weeks of the semester, 100% of that course's tuition is refunded. In weeks three and four, 50% is refunded. After week four there is no refund. The admission fee is never refunded."], ["03-exams-and-grading.md#0", "How a course is marked", "# Exams and grading ## How a course is marked Each course is marked out of 100: class attendance 10, quizzes and assignments 20, the midterm exam 30 and the final exam 40. Students need at least 70% attendance to sit the final exam. A student below 70% gets an F in that course, whatever their other marks."], ["03-exams-and-grading.md#1", "Letter grades", "## Letter grades | Marks | Grade | Grade point | |-------|-------|-------------| | 80 and above | A+ | 4.00 | | 75 to 79 | A | 3.75 | | 70 to 74 | A- | 3.50 | | 65 to 69 | B+ | 3.25 | | 60 to 64 | B | 3.00 | | 50 to 59 | C | 2.50 | | 40 to 49 | D | 2.00 | | Below 40 | F | 0.00 |"], ["03-exams-and-grading.md#2", "Retakes", "## Retakes A student who gets an F can retake the course in a later semester. A student who gets a D or C can retake it once to improve the grade. After a retake, only the better grade counts towards the CGPA."], ["03-exams-and-grading.md#3", "Missing an exam", "## Missing an exam If you miss the midterm or final because of illness, send a medical certificate to your department within 7 days. The department may then allow a make-up exam. Without a certificate, a missed exam is marked zero."], ["03-exams-and-grading.md#4", "Academic probation", "## Academic probation A student whose CGPA falls below 2.25 is placed on academic probation. On probation, a student may take at most 12 credits per semester and must meet their academic adviser twice a semester."], ["04-library-and-hostel.md#0", "Library hours", "# Library and hostel ## Library hours The central library is open from 8:00 am to 10:00 pm, Saturday to Thursday. On Fridays it opens from 3:00 pm to 9:00 pm. During final exams the reading room stays open until midnight."], ["04-library-and-hostel.md#1", "Borrowing books", "## Borrowing books Undergraduate students can borrow up to 4 books at a time for 14 days. A loan can be renewed twice if nobody else has reserved the book. The late fine is 10 taka per book per day. Reference books and theses cannot be taken out of the library."], ["04-library-and-hostel.md#2", "Wi-Fi", "## Wi-Fi Campus Wi-Fi is free for students. Log in with your student ID and portal password. Each student can connect up to 2 devices at once."], ["04-library-and-hostel.md#3", "Hostel seats", "## Hostel seats The university has two hostels: Jamuna Hall for male students and Karnaphuli Hall for female students. Seats are given first to students whose home is more than 50 km from campus. Hostel rent is 2,500 taka per month, including water and electricity. Meals are paid separately in the dining hall."], ["04-library-and-hostel.md#4", "Hostel rules", "## Hostel rules Visitors may stay in the common room until 8:00 pm. Students must be back inside the hall by 10:30 pm unless they have written permission from the provost. Cooking in rooms is not allowed."]];

  const STOP = new Set("a an the is are was were be to of in on at for and or by with from it this that i you we can do does how what when where who if my me your there any much many".split(" "));
  const tokens = (s) => (s.toLowerCase().match(/[a-z0-9]+/g) || [])
    .filter((w) => !STOP.has(w)).map((w) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w));

  const docs = CHUNKS.map(([id, head, text]) => ({ id, head, text, file: id.split("#")[0], toks: tokens(head + " " + text) }));
  const df = new Map();
  docs.forEach((d) => new Set(d.toks).forEach((w) => df.set(w, (df.get(w) || 0) + 1)));
  const idf = (w) => Math.log((docs.length + 1) / ((df.get(w) || 0) + 1)) + 1;
  function vec(toks) {
    const v = new Map();
    toks.forEach((w) => v.set(w, (v.get(w) || 0) + 1));
    let norm = 0;
    v.forEach((tf, w) => { const x = tf * idf(w); v.set(w, x); norm += x * x; });
    norm = Math.sqrt(norm) || 1;
    v.forEach((x, w) => v.set(w, x / norm));
    return v;
  }
  docs.forEach((d) => { d.v = vec(d.toks); });
  function search(q, k = 4) {
    const qv = vec(tokens(q));
    return docs.map((d) => { let s = 0; qv.forEach((x, w) => { s += x * (d.v.get(w) || 0); }); return { d, s }; })
      .sort((a, b) => b.s - a.s).slice(0, k);
  }

  const PRESETS = [
    { key: "lib", short: "📚 Library fine", q: "How much is the late fine for library books?", expect: "04-library-and-hostel.md#1",
      a: "The late fine is 10 taka per book per day {c}. You can borrow up to 4 books at a time, for 14 days {c}." },
    { key: "refund", short: "💸 Refund in week 3", q: "Can I get a refund if I drop a course in week 3?", expect: "02-fees-and-scholarships.md#4",
      a: "Partly. If you drop a course in week three or four, 50% of that course's tuition is refunded {c}. After week four there is no refund {c}." },
    { key: "schol", short: "🎓 50% scholarship", q: "What GPA do I need for a 50% scholarship?", expect: "02-fees-and-scholarships.md#2",
      a: "You need a semester GPA of 3.90 or above to get a 50% tuition waiver for the next semester {c}. You must also take at least 12 credits that semester {c}." },
    { key: "exam", short: "🤒 Missed exam", q: "What happens if I miss the final exam because I am sick?", expect: "03-exams-and-grading.md#3",
      a: "Send a medical certificate to your department within 7 days {c}. The department may then allow a make-up exam. Without a certificate, the missed exam is marked zero {c}." },
    { key: "wifi", short: "🔑 Wi-Fi password", q: "What is the hostel Wi-Fi password?", expect: null, a: null },
    { key: "cricket", short: "🏏 Cricket ground", q: "When does the cricket ground open on Friday?", expect: null, a: null },
  ];
  const HANDBOOK = ["lib", "refund", "schol", "exam"];
  const IDK = "I don't know based on the handbook.";

  const qIn = $("demo-q"), thrIn = $("demo-thr"), hitsEl = $("demo-hits"), chat = $("demo-chat"), chThr = $("ch-thr");
  const SCALE = 0.8;  // bar width: score / SCALE

  function esc(s) { return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }

  function answerFor(q, hits, thr) {
    const best = hits[0] ? hits[0].s : 0;
    if (best < thr) return { text: IDK, idk: true, called: false, why: "gate 1: best score below threshold" };
    const preset = PRESETS.find((p) => p.q.toLowerCase() === q.trim().toLowerCase());
    if (preset) {
      if (!preset.a) return { text: IDK, idk: true, called: true, why: "gate 2: the model found no answer in the sources" };
      const rank = hits.findIndex((x) => x.d.id === preset.expect);
      if (rank < 0) return { text: IDK, idk: true, called: true, why: "gate 2: the right chunk wasn't retrieved" };
      return { text: preset.a.replaceAll("{c}", `[${rank + 1}]`), idk: false, called: true, cites: [rank] };
    }
    // typed question: quote the best sentence of the top chunk (the app's no-key mode)
    const qt = new Set(tokens(q));
    const body = hits[0].d.text.replace(/^#+\s*/, "").replace(hits[0].d.head, "").trim();
    const sentences = body.split(/(?<=[.!?])\s+/).filter((s) => s.length > 8);
    let bestS = sentences[0] || hits[0].d.text, bestN = -1;
    sentences.forEach((s) => { const n = tokens(s).filter((w) => qt.has(w)).length; if (n > bestN) { bestN = n; bestS = s; } });
    return { text: `${bestS} [1]`, idk: false, called: false, cites: [0], extractive: true, why: "no-LLM mode: quoting the best sentence" };
  }

  function ask(replaceLast) {
    if (!qIn || !hitsEl || !chat) return;
    const q = qIn.value.trim();
    if (q.length < 3) return;
    const thr = +thrIn.value;
    const hits = search(q);
    const res = answerFor(q, hits, thr);
    hitsEl.replaceChildren(...hits.map((x, i) => {
      const bar = h("span", { class: "bar" + (x.s < thr ? " below" : "") },
        h("i", { style: `width:${Math.min(100, (100 * x.s) / SCALE)}%` }),
        h("span", { class: "thr", style: `left:${Math.min(100, (100 * thr) / SCALE)}%` }),
        h("b", {}, x.s.toFixed(2)));
      return h("li", {}, h("span", { class: "src", title: x.d.text }, `[${i + 1}] ${x.d.file} · ${x.d.head}`), bar);
    }));
    const html = esc(res.text).replace(/\[(\d)\]/g, '<span class="cite">[$1]</span>');
    const sources = (res.cites || []).map((r) => `[${r + 1}] ${hits[r].d.file} · ${hits[r].d.head}`).join("<br>");
    const bot = h("div", { class: "bubble bot" + (res.idk ? " idk" : ""), html: html + (sources ? `<div class="sources">${esc(sources).replaceAll("&lt;br&gt;", "<br>")}</div>` : `<div class="sources">${esc(res.why || "")}</div>`) });
    if (replaceLast === true && chat.children.length >= 2) { chat.lastChild.remove(); chat.lastChild.remove(); }
    chat.append(h("div", { class: "bubble user" }, q), bot);
    while (chat.children.length > 6) chat.firstChild.remove();
    $("demo-best").textContent = hits[0] ? hits[0].s.toFixed(2) : "–";
    $("demo-called").textContent = res.called ? "yes" : res.extractive ? "no (quote mode)" : "no";
    if (res.called) {
      const inTok = 160 + Math.round(hits.reduce((s, x) => s + x.d.text.length, 0) / 4) + Math.round(q.length / 4);
      const outTok = res.idk ? 12 : 60;
      $("demo-cost").textContent = `$${((inTok * 4 + outTok * 20) / 1e6).toFixed(4)} (~${inTok}+${outTok} tok)`;
    } else $("demo-cost").textContent = "$0";
    checkThreshold();
  }

  function bestScore(q) { const hits = search(q, 1); return hits[0] ? hits[0].s : 0; }
  function checkThreshold() {
    if (!thrIn) return;
    const thr = +thrIn.value;
    const okBook = HANDBOOK.every((k) => bestScore(PRESETS.find((p) => p.key === k).q) >= thr);
    const cricketOut = bestScore(PRESETS.find((p) => p.key === "cricket").q) < thr;
    L.challenge(chThr, okBook && cricketOut);
  }

  const presetBox = $("demo-presets");
  if (presetBox) PRESETS.forEach((p) => presetBox.append(h("button", { class: "btn ghost", type: "button", onclick() { qIn.value = p.q; ask(); } }, p.short)));
  $("demo-ask")?.addEventListener("click", () => ask());
  qIn?.addEventListener("keydown", (e) => { if (e.key === "Enter") ask(); });
  thrIn?.addEventListener("input", () => ask(true));     // re-answer the same question, don't add bubbles
  ask();
})();
