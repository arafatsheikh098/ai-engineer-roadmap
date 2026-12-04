/* Lesson: Multi-Step Workflows
   1) Pattern gallery: seven clickable diagrams; a simulated task flows through each.
   2) Match jobs to the simplest pattern. */
(function () {
  "use strict";
  const L = window.LearnAI;
  const $ = (id) => document.getElementById(id);

  /* ---------- patterns ----------
     node: [id, x, y, label, kind, info]   kind: llm | code | tool | human | io
     steps: { go: [[from, to, curve?]], log, cls }  (all edges in a step animate together) */
  const N = (id, x, y, label, kind, info) => ({ id, x, y, label, kind, info });
  const PATTERNS = [
    {
      id: "chain", name: "Prompt chaining", who: "your code",
      task: "Write a Bangla Facebook post for a Cox's Bazar tour.",
      about: "<b>Fixed steps, one after another.</b> Each LLM call does one easier job, and a code check (a gate) between them stops bad output early. Use it when a task splits cleanly into known steps.",
      nodes: [
        N("in", 0.08, 0.36, "Task", "io", "The request comes in."),
        N("o", 0.29, 0.64, "Outline", "llm", "LLM call 1: write a 3-point outline. A short, focused job."),
        N("g", 0.5, 0.36, "Gate", "code", "Your code checks the outline: 3 points? mentions the price? If not, stop or retry before spending more calls."),
        N("d", 0.71, 0.64, "Bangla post", "llm", "LLM call 2: write the full post in Bangla from the approved outline."),
        N("out", 0.92, 0.36, "Post", "io", "The finished post."),
      ],
      edges: [["in", "o"], ["o", "g"], ["g", "d"], ["d", "out"]],
      steps: [
        { go: [["in", "o"]], cls: "llm", log: "LLM call 1 writes an outline: sea beach, sunset at Inani, ৳7,500 package price." },
        { go: [["o", "g"]], cls: "code", log: "Your code checks it: 3 points ✓, price mentioned ✓. Gate open." },
        { go: [["g", "d"]], cls: "llm", log: "LLM call 2 writes the full post in Bangla from the outline." },
        { go: [["d", "out"]], cls: "done", log: "Done: 2 LLM calls with a free code check between them." },
      ],
    },
    {
      id: "route", name: "Routing", who: "a model picks a branch",
      tasks: ["“When will I get my refund for the kettle?”", "“My parcel is late, where is it?”", "“Do you have rice cookers in stock?”"],
      about: "<b>Classify first, then send to a specialist.</b> A cheap model labels the message; your code sends it to the handler with the right prompt and tools. Each handler stays small and focused.",
      nodes: [
        N("in", 0.08, 0.5, "Message", "io", "A customer message arrives at the shop."),
        N("c", 0.32, 0.5, "Classify", "llm", "LLM call 1 (a small, cheap model is fine): reply with one label: refund, delivery or product."),
        N("r1", 0.64, 0.18, "Refunds", "llm", "Handler with a refund prompt and a refund_status tool."),
        N("r2", 0.64, 0.5, "Delivery", "llm", "Handler with a delivery prompt and a track_order tool."),
        N("r3", 0.64, 0.82, "Products", "llm", "Handler with a product prompt and a search_products tool."),
        N("out", 0.91, 0.5, "Reply", "io", "The answer goes back to the customer."),
      ],
      edges: [["in", "c"], ["c", "r1"], ["c", "r2"], ["c", "r3"], ["r1", "out"], ["r2", "out"], ["r3", "out"]],
      build(run) {
        const k = run % 3, h = ["r1", "r2", "r3"][k], label = ["refund", "delivery", "product"][k];
        return [
          { go: [["in", "c"]], cls: "llm", log: `LLM call 1 labels the message: “${label}”.` },
          { go: [["c", h]], cls: "llm", log: `Your code sends it to the ${label} handler (LLM call 2), with only the tools that handler needs.` },
          { go: [[h, "out"]], cls: "done", log: "Reply sent. The other two handlers never ran. Press Run again for a different message." },
        ];
      },
    },
    {
      id: "parallel", name: "Parallelisation", who: "your code",
      task: "Check a hotel review before publishing it.",
      about: "<b>Independent work at the same time.</b> Sectioning: each call does one narrow check. Voting: ask the same question several times and take the majority. You wait only for the slowest call.",
      nodes: [
        N("in", 0.08, 0.5, "Review", "io", "A new hotel review: “Lovely sea view! Call the manager on 01700-000222 for discounts.”"),
        N("a", 0.38, 0.17, "Spam?", "llm", "One LLM call with one job: is this spam?"),
        N("b", 0.38, 0.5, "Rude?", "llm", "One LLM call with one job: is this rude or hateful?"),
        N("c", 0.38, 0.83, "Phone no.?", "llm", "One LLM call with one job: does it contain personal contact details?"),
        N("m", 0.66, 0.5, "Combine", "code", "Your code combines the three answers into one decision."),
        N("out", 0.91, 0.5, "Publish", "io", "Publish, edit or block the review."),
      ],
      edges: [["in", "a"], ["in", "b"], ["in", "c"], ["a", "m"], ["b", "m"], ["c", "m"], ["m", "out"]],
      steps: [
        { go: [["in", "a"], ["in", "b"], ["in", "c"]], cls: "llm", log: "3 LLM calls start at the same moment, each with one narrow question." },
        { go: [["a", "m"], ["b", "m"], ["c", "m"]], cls: "code", log: "Answers: spam ✗, rude ✗, phone number ✓ found." },
        { go: [["m", "out"]], cls: "done", log: "Your code hides the phone number, then publishes. 3 calls, but only one call's worth of waiting." },
      ],
    },
    {
      id: "orch", name: "Orchestrator–workers", who: "the model",
      task: "Plan a 3-day Cox's Bazar trip for a family of 5.",
      about: "<b>An LLM splits the job at run time.</b> The orchestrator decides which subtasks this request needs, workers do them, and the results are combined. Use it when you can't know the pieces in advance.",
      nodes: [
        N("in", 0.08, 0.5, "Request", "io", "A family of 5 wants a 3-day trip."),
        N("o", 0.3, 0.5, "Orchestrator", "llm", "Reads the request and decides the subtasks itself. A honeymoon request might get different ones."),
        N("w1", 0.6, 0.16, "Transport", "llm", "Worker: buses or flights for 5, with its own search tool."),
        N("w2", 0.6, 0.5, "Hotel", "llm", "Worker: a family room near the beach."),
        N("w3", 0.6, 0.84, "Kids' food", "llm", "Worker: child-friendly restaurants. The orchestrator added this because of the family."),
        N("s", 0.88, 0.5, "Combine", "llm", "One last LLM call merges the workers' results into a single plan."),
      ],
      edges: [["in", "o"], ["o", "w1"], ["o", "w2"], ["o", "w3"], ["w1", "s"], ["w2", "s"], ["w3", "s"]],
      steps: [
        { go: [["in", "o"]], cls: "llm", log: "The orchestrator decides this request needs 3 subtasks: transport, hotel, and child-friendly food." },
        { go: [["o", "w1"], ["o", "w2"], ["o", "w3"]], cls: "llm", log: "3 workers run side by side, each with a short, focused prompt and its own tools." },
        { go: [["w1", "s"], ["w2", "s"], ["w3", "s"]], cls: "llm", log: "A final call combines the three results into one day-by-day plan." },
        { go: [], cls: "done", log: "Done: 5 LLM calls. The model, not your code, chose the subtasks." },
      ],
    },
    {
      id: "evalopt", name: "Evaluator–optimizer", who: "code loop, model grades",
      task: "Translate a bus-counter notice into polite Bangla.",
      about: "<b>Write, grade, rewrite.</b> A generator drafts; an evaluator grades against a clear checklist and gives feedback; repeat until it passes or a round limit is hit.",
      nodes: [
        N("in", 0.08, 0.6, "Task", "io", "The English notice and the goal: polite, clear Bangla."),
        N("g", 0.38, 0.6, "Generator", "llm", "Writes (or rewrites) the translation, using any feedback."),
        N("e", 0.68, 0.6, "Evaluator", "llm", "Grades the draft out of 10 against a checklist: polite? all facts kept? natural Bangla? Pass mark: 8."),
        N("out", 0.92, 0.6, "Done", "io", "The approved translation."),
      ],
      edges: [["in", "g"], ["g", "e"], ["e", "g", -1], ["e", "out"]],
      steps: [
        { go: [["in", "g"]], cls: "llm", log: "Draft 1 written." },
        { go: [["g", "e"]], cls: "llm", log: "Grade 5/10: too formal, and the departure time is missing." },
        { go: [["e", "g", -1]], cls: "llm", log: "Feedback goes back. Draft 2 written." },
        { go: [["g", "e"]], cls: "llm", log: "Grade 7/10: time added, but one phrase still sounds stiff." },
        { go: [["e", "g", -1]], cls: "llm", log: "Feedback goes back. Draft 3 written." },
        { go: [["g", "e"]], cls: "llm", log: "Grade 9/10 ✓ passes the bar of 8." },
        { go: [["e", "out"]], cls: "done", log: "Done after 3 rounds = 6 LLM calls. A max-rounds limit would have stopped it if it never passed." },
      ],
    },
    {
      id: "plan", name: "Planning", who: "the model",
      task: "Get me to Cox's Bazar on Friday and book a room.",
      about: "<b>Plan first, then execute.</b> A planner writes a checklist; an executor works through it with tools and asks for a new plan when a step fails. The written plan makes progress visible.",
      nodes: [
        N("in", 0.08, 0.32, "Goal", "io", "The user's goal."),
        N("p", 0.32, 0.32, "Planner", "llm", "Writes a checklist: 1) find a bus, 2) book a room. Rewrites it if a step fails."),
        N("x", 0.62, 0.32, "Executor", "llm", "Works on one checklist step at a time, calling tools."),
        N("t", 0.62, 0.8, "Tools", "tool", "search_buses, book_room…"),
        N("out", 0.9, 0.32, "Done", "io", "Every step ticked."),
      ],
      edges: [["in", "p"], ["p", "x"], ["x", "t", 1], ["t", "x", 1], ["x", "p", -1], ["x", "out"]],
      steps: [
        { go: [["in", "p"]], cls: "llm", log: "Planner: ☐ 1. find a Friday bus ☐ 2. book a sea-view room." },
        { go: [["p", "x"]], cls: "llm", log: "Executor takes step 1." },
        { go: [["x", "t", 1]], cls: "code", log: "Calls search_buses(Dhaka → Cox's Bazar, Fri)." },
        { go: [["t", "x", 1]], cls: "llm", log: "07:00 AC bus found ✓. Step 2: calls book_room(Sea Pearl guesthouse)…" },
        { go: [["x", "t", 1]], cls: "fail", log: "…error: fully booked." },
        { go: [["t", "x", 1]], cls: "llm", log: "The executor reports the failure." },
        { go: [["x", "p", -1]], cls: "llm", log: "Replan: ☑ 1. bus ☐ 2b. book the next guesthouse on the list." },
        { go: [["p", "x"]], cls: "llm", log: "Executor takes step 2b and books the second guesthouse ✓." },
        { go: [["x", "out"]], cls: "done", log: "All steps ticked. The plan changed once, because the world didn't match it." },
      ],
    },
    {
      id: "human", name: "Human approval", who: "a person",
      task: "Refund ৳2,500 to a customer's bKash.",
      about: "<b>Pause before anything risky.</b> The system shows a person exactly what it is about to do. Nothing happens until they approve. Rejecting is always safe.",
      nodes: [
        N("in", 0.08, 0.5, "Request", "io", "“I returned the kettle. Please refund me.”"),
        N("a", 0.32, 0.5, "Agent drafts", "llm", "Looks up the order and drafts the action: refund ৳2,500 to bKash 01XXX-XXX-321."),
        N("h", 0.58, 0.5, "Person checks", "human", "A staff member sees the exact action and amount, and approves or rejects it."),
        N("ok", 0.86, 0.2, "Refund sent", "tool", "Only now does your code call the payment tool."),
        N("no", 0.86, 0.8, "Not sent", "io", "Nothing happens. The agent is told why, and can tell the customer."),
      ],
      edges: [["in", "a"], ["a", "h"], ["h", "ok"], ["h", "no"]],
      steps: [
        { go: [["in", "a"]], cls: "llm", log: "The agent checks the order (returned ✓, paid ৳2,500 ✓) and drafts: refund ৳2,500 to bKash 01XXX-XXX-321." },
        { go: [["a", "h"]], cls: "human", log: "Paused. Waiting for a person: press ✓ Approve or ✗ Reject above.", wait: true },
      ],
      branch: {
        yes: [{ go: [["h", "ok"]], cls: "done", log: "Approved by a person, so your code runs the refund tool." }],
        no: [{ go: [["h", "no"]], cls: "done", log: "Rejected. Nothing was sent; the agent explains to the customer that a staff member will follow up." }],
      },
    },
  ];

  const F = {
    canvas: $("flow-canvas"), idx: 0, steps: [], at: 0, lit: new Set(), moving: [], t: 0,
    raf: 0, timer: 0, runs: {}, seen: new Set(), calls: 0, seq: 0, picked: null, waiting: false,
  };
  const P = () => PATTERNS[F.idx];

  // tabs
  const tabs = PATTERNS.map((p, i) => {
    const b = L.h("button", { type: "button", "aria-pressed": i === 0 ? "true" : "false" }, p.name);
    b.addEventListener("click", () => select(i));
    $("flow-tabs").append(b);
    return b;
  });

  function geom(w, h) {
    const narrow = w < 560;
    const bw = narrow ? Math.min(74, w * 0.18) : Math.min(124, w * 0.17), bh = narrow ? 34 : 40;
    const padX = bw / 2 + 6, padY = bh / 2 + 10;
    const pos = {};
    // x: 0.08..0.92 maps onto the full usable width; y: 0..1 onto the usable height
    P().nodes.forEach((n) => { pos[n.id] = { x: padX + ((n.x - 0.08) / 0.84) * (w - 2 * padX), y: padY + n.y * (h - 2 * padY), n }; });
    return { pos, bw, bh, narrow };
  }
  const COL = (c, kind) => ({ llm: c.accent, code: c.c4, tool: c.c1, human: c.c5, io: c.muted })[kind];

  function edgePath(g, a, b, curve) {
    const A = g.pos[a], B = g.pos[b];
    const clip = (P1, P2) => {   // point where segment P1->P2 leaves box around P1
      const dx = P2.x - P1.x, dy = P2.y - P1.y;
      const s = Math.min((g.bw / 2 + 3) / Math.max(Math.abs(dx), 1e-6), (g.bh / 2 + 3) / Math.max(Math.abs(dy), 1e-6));
      return { x: P1.x + dx * s, y: P1.y + dy * s };
    };
    if (!curve) { const s = clip(A, B), e = clip(B, A); return { s, e, c: null }; }
    // curved: bow above (−1) or offset sideways (+1)
    if (curve < 0) {
      const lift = g.bh * 1.6;
      const s = { x: A.x, y: A.y - g.bh / 2 - 2 }, e = { x: B.x + (A.x < B.x ? -10 : 10), y: B.y - g.bh / 2 - 2 };
      return { s, e, c: { x: (s.x + e.x) / 2, y: Math.min(s.y, e.y) - lift } };
    }
    const off = A.y < B.y ? -14 : 14;     // vertical pair: draw two parallel lanes
    const s = clip(A, B), e = clip(B, A);
    return { s: { x: s.x + off, y: s.y }, e: { x: e.x + off, y: e.y }, c: null };
  }
  const at = (p, t) => p.c
    ? { x: (1 - t) * (1 - t) * p.s.x + 2 * (1 - t) * t * p.c.x + t * t * p.e.x, y: (1 - t) * (1 - t) * p.s.y + 2 * (1 - t) * t * p.c.y + t * t * p.e.y }
    : { x: p.s.x + (p.e.x - p.s.x) * t, y: p.s.y + (p.e.y - p.s.y) * t };
  function drawEdge(ctx, p, color, width) {
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(p.s.x, p.s.y);
    if (p.c) ctx.quadraticCurveTo(p.c.x, p.c.y, p.e.x, p.e.y); else ctx.lineTo(p.e.x, p.e.y);
    ctx.stroke();
    const q = at(p, 0.96), ang = Math.atan2(p.e.y - q.y, p.e.x - q.x);
    ctx.beginPath(); ctx.moveTo(p.e.x, p.e.y);
    ctx.lineTo(p.e.x - 8 * Math.cos(ang - 0.42), p.e.y - 8 * Math.sin(ang - 0.42));
    ctx.lineTo(p.e.x - 8 * Math.cos(ang + 0.42), p.e.y - 8 * Math.sin(ang + 0.42));
    ctx.closePath(); ctx.fill();
  }

  let G = null;
  const view = L.canvas(F.canvas, (ctx, w, h, c) => {
    const g = (G = geom(w, h));
    P().edges.forEach(([a, b, cv]) => drawEdge(ctx, edgePath(g, a, b, cv), L.alpha(c.muted, 0.7), 1.4));
    // moving dots
    F.moving.forEach(([a, b, cv]) => {
      const p = edgePath(g, a, b, cv);
      drawEdge(ctx, p, c.accent, 2.4);
      const d = at(p, F.t);
      ctx.fillStyle = c.accent; ctx.beginPath(); ctx.arc(d.x, d.y, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = c.surface; ctx.lineWidth = 2; ctx.stroke();
    });
    // nodes
    P().nodes.forEach((n) => {
      const p = g.pos[n.id], col = COL(c, n.kind), lit = F.lit.has(n.id), pick = F.picked === n.id;
      const x = p.x - g.bw / 2, y = p.y - g.bh / 2, r = n.kind === "human" ? g.bh / 2 : 9;
      ctx.beginPath();
      if (n.kind === "code") { // diamond-ish: cut corners
        const k = 8;
        ctx.moveTo(x + k, y); ctx.lineTo(x + g.bw - k, y); ctx.lineTo(x + g.bw, y + g.bh / 2); ctx.lineTo(x + g.bw - k, y + g.bh);
        ctx.lineTo(x + k, y + g.bh); ctx.lineTo(x, y + g.bh / 2); ctx.closePath();
      } else {
        ctx.moveTo(x + r, y); ctx.arcTo(x + g.bw, y, x + g.bw, y + g.bh, r); ctx.arcTo(x + g.bw, y + g.bh, x, y + g.bh, r);
        ctx.arcTo(x, y + g.bh, x, y, r); ctx.arcTo(x, y, x + g.bw, y, r); ctx.closePath();
      }
      ctx.fillStyle = lit ? L.alpha(col, 0.28) : c.surface; ctx.fill();
      ctx.fillStyle = L.alpha(col, lit ? 0 : 0.08); ctx.fill();
      ctx.lineWidth = pick ? 3 : lit ? 2.2 : 1.4; ctx.strokeStyle = pick ? c.ink : col; ctx.stroke();
      ctx.fillStyle = c.ink; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      let fs = g.narrow ? 10.5 : 12.5;
      ctx.font = `700 ${fs}px ${c.font}`;
      while (ctx.measureText(n.label).width > g.bw - 8 && fs > 8) { fs -= 0.5; ctx.font = `700 ${fs}px ${c.font}`; }
      ctx.fillText(n.label, p.x, p.y + 1);
    });
  });

  function setAbout(html) { $("flow-about").innerHTML = html; }
  function select(i) {
    F.idx = i;
    tabs.forEach((b, j) => b.setAttribute("aria-pressed", j === i ? "true" : "false"));
    reset();
  }
  function taskText() {
    const p = P();
    return p.tasks ? p.tasks[(F.runs[p.id] || 0) % p.tasks.length] : p.task;
  }
  function reset() {
    cancelAnimationFrame(F.raf); clearTimeout(F.timer);
    F.steps = []; F.at = 0; F.lit = new Set(); F.moving = []; F.calls = 0; F.seq = 0; F.picked = null; F.waiting = false; F.running = false;
    $("flow-log").replaceChildren();
    $("flow-task").textContent = taskText();
    setAbout(P().about);
    $("flow-yes").hidden = $("flow-no").hidden = true;
    $("flow-run").disabled = false;
    stats();
    view.redraw();
  }
  function stats() {
    $("flow-calls").textContent = String(F.calls);
    $("flow-steps").textContent = String(F.seq);
    $("flow-who").textContent = P().who;
  }
  function log(text, cls) { const d = L.h("div", { class: cls || "" }, text); $("flow-log").append(d); $("flow-log").scrollTop = 1e6; }

  function run() {
    reset();
    const p = P();
    F.steps = (p.build ? p.build(F.runs[p.id] || 0) : p.steps).slice();
    F.running = true;
    $("flow-run").disabled = true;
    F.lit.add(p.nodes[0].id);
    nextStep();
  }
  function nextStep() {
    if (F.at >= F.steps.length) { finish(); return; }
    const s = F.steps[F.at++];
    F.moving = s.go;
    if (s.go.length) F.seq++;
    const kinds = s.go.map(([, b]) => P().nodes.find((n) => n.id === b).kind);
    F.calls += kinds.filter((k) => k === "llm").length;
    const dur = L.reducedMotion() ? 1 : 750;
    const t0 = performance.now();
    const tick = (now) => {
      F.t = Math.min(1, (now - t0) / dur);
      view.paintNow();
      if (F.t < 1) { F.raf = requestAnimationFrame(tick); return; }
      s.go.forEach(([, b]) => F.lit.add(b));
      F.moving = [];
      log(s.log, s.cls);
      stats();
      view.redraw();
      if (s.wait) { F.waiting = true; $("flow-yes").hidden = $("flow-no").hidden = false; $("flow-yes").focus(); return; }
      F.timer = setTimeout(nextStep, L.reducedMotion() ? 0 : 350);
    };
    F.raf = requestAnimationFrame(tick);
  }
  function decide(which) {
    if (!F.waiting) return;
    F.waiting = false;
    $("flow-yes").hidden = $("flow-no").hidden = true;
    F.steps = F.steps.concat(P().branch[which]);
    nextStep();
  }
  function finish() {
    const p = P();
    F.running = false;
    F.runs[p.id] = (F.runs[p.id] || 0) + 1;
    F.seen.add(p.id);
    tabs[F.idx].classList.add("seen");
    $("flow-run").disabled = false;
    if (p.tasks) $("flow-task").textContent = `${taskText()} (next run)`;
    L.challenge($("ch-flow"), F.seen.size === PATTERNS.length);
  }

  $("flow-run").addEventListener("click", run);
  $("flow-reset").addEventListener("click", reset);
  $("flow-yes").addEventListener("click", () => decide("yes"));
  $("flow-no").addEventListener("click", () => decide("no"));
  L.pointer(F.canvas, {
    down(pt) {
      if (!G) return;
      const hit = P().nodes.find((n) => Math.abs(G.pos[n.id].x - pt.x) <= G.bw / 2 && Math.abs(G.pos[n.id].y - pt.y) <= G.bh / 2);
      if (!hit) return;
      F.picked = hit.id;
      setAbout(`<b>${hit.label}</b> (${{ llm: "LLM call", code: "your code", tool: "tool", human: "a person", io: "input / output" }[hit.kind]}): ${hit.info}`);
      view.redraw();
    },
  });
  // keyboard access to the node descriptions: arrow keys cycle through boxes when the canvas is focused
  F.canvas.tabIndex = 0;
  F.canvas.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const ns = P().nodes, i = ns.findIndex((n) => n.id === F.picked);
    const n = ns[(i + (e.key === "ArrowRight" ? 1 : ns.length - 1) + (i < 0 ? 1 : 0)) % ns.length];
    F.picked = n.id;
    setAbout(`<b>${n.label}</b>: ${n.info}`);
    view.redraw();
  });
  reset();

  /* =====================================================================
     2) Match jobs to patterns
     ===================================================================== */
  const OPTS = ["Single LLM call", "Prompt chaining", "Routing", "Parallelisation", "Orchestrator–workers", "Evaluator–optimizer", "Human approval"];
  const JOBS = [
    { q: "Sort shop messages into refund, delivery or product questions, each answered by its own specialised prompt.", a: 2, why: "Different kinds of input need different handling: label first, then send each to its specialist." },
    { q: "Fix the spelling in one sentence.", a: 0, why: "One clear job with no steps. Anything more adds cost and waiting for nothing." },
    { q: "Write a Bangla slogan, have a second call grade it against a checklist, and rewrite until it passes.", a: 5, why: "Draft → grade → rewrite is exactly the evaluator–optimizer loop (with a round limit)." },
    { q: "Check one review for spam, rudeness and phone numbers at the same time.", a: 3, why: "Three independent checks known in advance: run them side by side and wait only for the slowest." },
    { q: "Send a ৳2,500 bKash refund to a customer.", a: 6, why: "Money can't easily come back. A person approves before the tool runs." },
    { q: "Write a product description, check it's under 300 characters, then format it as HTML.", a: 1, why: "Fixed steps in a fixed order, with a code check between them." },
    { q: "Update a codebase where you can't know in advance which files need changing.", a: 4, why: "The subtasks depend on the request, so a model must decide them at run time and hand them to workers." },
  ];
  const rows = JOBS.map((j, i) => {
    const sel = L.h("select", { "aria-label": `Pattern for job ${i + 1}` },
      L.h("option", { value: "" }, "Choose a pattern…"), ...OPTS.map((o, k) => L.h("option", { value: String(k) }, o)));
    const why = L.h("p", { class: "why" });
    const row = L.h("div", { class: "match-row" }, L.h("span", {}, `${i + 1}. ${j.q}`), sel, why);
    sel.addEventListener("change", () => { row.classList.remove("right", "wrong"); });
    $("match-list").append(row);
    return { row, sel, why, j };
  });
  $("match-check").addEventListener("click", () => {
    let right = 0;
    rows.forEach(({ row, sel, why, j }) => {
      const v = sel.value === "" ? -1 : +sel.value;
      row.classList.remove("right", "wrong");
      if (v < 0) return;
      const ok = v === j.a;
      if (ok) right++;
      row.classList.add(ok ? "right" : "wrong");
      why.textContent = ok ? `✓ ${j.why}` : `✗ Not the best fit. Think about who decides the steps, and whether they're known in advance.`;
    });
    $("match-score").textContent = `${right} / ${JOBS.length} right`;
    L.challenge($("ch-match"), right === JOBS.length);
  });
  $("match-reset").addEventListener("click", () => {
    rows.forEach(({ row, sel }) => { sel.value = ""; row.classList.remove("right", "wrong"); });
    $("match-score").textContent = "";
  });
})();
