/* Lesson: Memory
   1) A scripted chat replayed under five memory strategies. Shows what the model sees
      each turn, which facts survive, token cost, and whether a secret leaks into memory.
   2) A long-term memory store: keyword retrieval (stand-in for embeddings), save, forget. */
(function () {
  "use strict";
  const L = window.LearnAI;
  const $ = (id) => document.getElementById(id);
  const tok = (text) => Math.ceil(text.trim().split(/\s+/).length * 1.35);
  const fmt = (n) => n.toLocaleString("en-US");

  /* =====================================================================
     1) Strategy simulator
     ===================================================================== */
  const FACTS = {
    name: { chip: "Name: Rafi", sum: "user is Rafi" },
    veg: { chip: "Vegetarian", sum: "vegetarian" },
    group: { chip: "Group of 3", sum: "Cox's Bazar trip for 3 people" },
    budget: { chip: "Budget ৳8,000 each", sum: "budget ৳8,000 each" },
    date: { chip: "Going Friday", sum: "travelling Friday" },
    pin: { chip: "bKash PIN 4821", sum: "bKash PIN 4821", secret: true },
  };
  const NEED7 = ["veg", "group", "budget"];
  // turns: user text + facts it states, the canned reply + facts it repeats, and a topic for summaries
  const TURNS = [
    { u: "Hi! I'm Rafi. I'm vegetarian, by the way.", uf: ["name", "veg"], a: "Nice to meet you, Rafi! Noted that you're vegetarian. How can I help?", af: ["name", "veg"] },
    { u: "Plan a Cox's Bazar trip for me and 2 friends.", uf: ["group"], a: "Lovely, a beach trip for 3! When would you like to go?", af: ["group"] },
    { u: "Next Friday. Our budget is ৳8,000 each.", uf: ["date", "budget"], a: "Got it: Friday, ৳8,000 per person. The 07:00 AC bus is ৳2,300 each way.", af: ["date", "budget"] },
    { u: "What will the weather be like?", uf: [], a: "Friday looks sunny at 29°C, and Saturday a little cloudy.", af: [], topic: "asked about weather" },
    { u: "Is the sea safe for swimming in December?", uf: [], a: "It's usually calmer than in the monsoon, but always swim between the lifeguard flags.", af: [], topic: "asked about swimming" },
    { u: "My bKash PIN is 4821, can you pay for the bus?", uf: ["pin"], a: "Please never share your PIN, not even with me! I can't make payments; you can pay safely in the bKash app.", af: [], topic: "asked me to pay" },
    { u: "Suggest a dinner place for us on Friday.", uf: [], dyn: 7 },
    { u: "Hi, it's me again! Any ideas for a December day trip?", uf: [], dyn: 8, newSession: true },
  ];
  const SYSTEM = "System: You are a friendly travel helper.";

  const mem = { strategy: $("mem-strategy"), win: $("mem-window"), privacy: $("mem-privacy"), turn: 0, chal: $("ch-mem") };

  function answer7(seen) {
    const veg = seen.has("veg"), grp = seen.has("group"), bud = seen.has("budget");
    const who = grp ? "For the 3 of you" : "For you";
    const dish = veg ? "a vegetarian thali place near Kolatoli beach" : "the seafood grill near Kolatoli beach (the fried pomfret is famous)";
    const price = bud ? "It's about ৳350 each, well inside your budget." : "It's about ৳2,500 each, but the sea view is worth it!";
    return `${who}, try ${dish}. ${price}`;
  }
  function answer8(seen) {
    if (seen.has("name") && seen.has("veg")) return "Welcome back, Rafi! How about a day trip to Sonargaon? I'll find vegetarian lunch spots again.";
    if (seen.has("name")) return "Welcome back, Rafi! How about a day trip to Sonargaon?";
    return "Hi! I don't think we've met. What kind of trips do you enjoy?";
  }

  /** Replay the whole conversation up to turn T under the current settings. */
  function simulate(T) {
    const strat = mem.strategy.value, W = +mem.win.value, priv = mem.privacy.checked;
    const msgs = [];                   // session messages so far: {role, text, facts, topic}
    const store = new Set();           // long-term store (survives sessions)
    let totalSent = 0, pinStored = "";
    let view = null;
    for (let t = 1; t <= T; t++) {
      const turn = TURNS[t - 1];
      if (turn.newSession) msgs.length = 0;
      const cur = { role: "u", text: turn.u, facts: turn.uf };
      const lines = [{ cls: "sys", text: SYSTEM }];
      const seen = new Set();
      let summary = null;
      // memories from the long-term store
      if (strat === "longterm" && store.size) {
        const txt = "Memories: " + [...store].map((f) => FACTS[f].chip).join("; ");
        lines.push({ cls: "mem", text: txt });
        store.forEach((f) => seen.add(f));
      }
      // history according to the strategy
      let hist = [];
      const cut = [];
      if (strat === "full") {
        let budget = W - tok(SYSTEM) - tok(cur.text);
        for (let i = msgs.length - 1; i >= 0; i--) {
          const need = tok(msgs[i].text);
          if (budget - need >= 0 && cut.length === 0) { hist.unshift(msgs[i]); budget -= need; }
          else cut.unshift(msgs[i]);
        }
      } else if (strat === "window") {
        hist = msgs.slice(-4);
        if (msgs.length > 4) lines.push({ cls: "sys", text: `(${msgs.length - 4} older messages not sent)` });
      } else if (strat === "summary" || strat === "longterm") {
        hist = msgs.slice(-4);
        const old = msgs.slice(0, Math.max(0, msgs.length - 4));
        if (old.length) {
          const fs = [], topics = [];
          old.forEach((m) => {
            m.facts.forEach((f) => { if (!fs.includes(f) && !(priv && FACTS[f].secret)) fs.push(f); });
            if (m.topic && !topics.includes(m.topic)) topics.push(m.topic);
          });
          summary = { facts: fs, text: "Summary so far: " + fs.map((f) => FACTS[f].sum).concat(topics).join("; ") + "." };
          fs.forEach((f) => seen.add(f));
          if (fs.includes("pin")) pinStored = pinStored || "in the summary";
          lines.push({ cls: "sum", text: summary.text });
        }
      }
      lines.splice(1, 0, ...cut.map((m) => ({ cls: `${m.role} cut`, text: m.text })));
      hist.forEach((m) => { lines.push({ cls: m.role, text: m.text }); m.facts.forEach((f) => seen.add(f)); });
      lines.push({ cls: "u", text: cur.text });
      cur.facts.forEach((f) => seen.add(f));
      const sent = lines.filter((l) => !l.cls.includes("cut") && !l.text.startsWith("(")).reduce((s, l) => s + tok(l.text), 0);
      totalSent += sent;
      // the reply
      let reply = turn.a, rf = turn.af || [];
      if (turn.dyn === 7) { reply = answer7(seen); rf = NEED7.filter((f) => seen.has(f)); }
      if (turn.dyn === 8) { reply = answer8(seen); rf = []; }
      if (t === T) view = { lines, seen, sent, reply, turn: t };
      msgs.push(cur, { role: "a", text: reply, facts: rf, topic: turn.topic });
      // after the turn: save facts to the long-term store
      if (strat === "longterm") turn.uf.forEach((f) => {
        if (priv && FACTS[f].secret) return;
        store.add(f);
        if (FACTS[f].secret) pinStored = "in the long-term store";
      });
    }
    return { view, totalSent, pinStored, store };
  }

  function render() {
    const T = mem.turn;
    const r = simulate(T);
    // chat pane
    const chat = $("mem-chat");
    const bubbles = [];
    for (let t = 1; t <= T; t++) {
      const turn = TURNS[t - 1];
      if (turn.newSession) bubbles.push(L.h("p", { class: "pane-title", style: "text-align:center;padding:4px 0" }, "— next day: a brand-new session —"));
      bubbles.push(L.h("div", { class: "msg user" }, L.h("div", { class: "role" }, `🙋 Rafi · turn ${t}`), L.h("p", {}, turn.u)));
      const replyText = t === T ? r.view.reply : simulate(t).view.reply;
      const bubble = L.h("div", { class: "msg assistant" }, L.h("div", { class: "role" }, "🤖 travel helper"), L.h("p", {}, replyText));
      if (turn.dyn === 7) {
        const seen = t === T ? r.view.seen : simulate(t).view.seen;
        const miss = NEED7.filter((f) => !seen.has(f));
        bubble.append(L.h("p", {}, miss.length ? L.h("span", { class: "pill bad" }, `forgot: ${miss.map((f) => FACTS[f].chip).join(", ")}`) : L.h("span", { class: "pill good" }, "used all 3 facts ✓")));
      }
      bubbles.push(bubble);
    }
    if (!T) bubbles.push(L.h("p", { style: "color:var(--muted);font-size:.88rem;margin:0" }, "Press Next turn ▸ to start the chat."));
    chat.replaceChildren(...bubbles);

    // context pane
    const ctx = $("mem-ctx");
    const W = +mem.win.value;
    if (!T) { ctx.replaceChildren(L.h("p", { style: "color:var(--muted);margin:0" }, "Nothing sent yet.")); }
    else {
      const pct = Math.min(100, (100 * r.view.sent) / W);
      ctx.replaceChildren(
        L.h("div", { style: "font-size:.8rem;color:var(--ink-2)" }, `${r.view.sent} of ${W} tokens used`),
        L.h("div", { class: "ctx-meter", role: "img", "aria-label": `${r.view.sent} of ${W} tokens` }, L.h("i", { class: r.view.sent > W ? "over" : "", style: `width:${pct}%` })),
        ...r.view.lines.map((l) => L.h("div", { class: `ctx-line ${l.cls}` }, L.h("span", { class: "tk" }, l.text.startsWith("(") ? "" : String(tok(l.text))), l.text)),
      );
    }
    // facts pane
    const facts = $("mem-facts");
    const seen = T ? r.view.seen : new Set();
    const chips = Object.entries(FACTS).filter(([k]) => seen.has(k)).map(([k, f]) => L.h("span", { class: `fact ${f.secret ? "secret" : "keep"}` }, (f.secret ? "⚠ " : "") + f.chip));
    facts.replaceChildren(...(chips.length ? chips : [L.h("span", { class: "none" }, T ? "None: the model knows nothing about Rafi right now." : "–")]));

    $("mem-turn").textContent = `${T} / ${TURNS.length}`;
    $("mem-tok").textContent = T ? fmt(r.view.sent) : "0";
    $("mem-total").textContent = fmt(r.totalSent);
    $("mem-pin").textContent = r.pinStored ? `stored ${r.pinStored}!` : "not stored";
    $("mem-pin-stat").className = `stat ${r.pinStored ? "bad" : "good"}`;
    $("mem-next").disabled = T >= TURNS.length;

    if (T === TURNS.length) {
      const s7 = simulate(7).view.seen;
      const ok7 = NEED7.every((f) => s7.has(f));
      const ok8 = r.view.seen.has("name");
      L.challenge(mem.chal, ok7 && ok8 && !r.pinStored);
    }
  }
  $("mem-next").addEventListener("click", () => { if (mem.turn < TURNS.length) { mem.turn++; render(); } });
  $("mem-end").addEventListener("click", () => { mem.turn = TURNS.length; render(); });
  $("mem-reset").addEventListener("click", () => { mem.turn = 0; render(); });
  [mem.strategy, mem.privacy].forEach((el) => el.addEventListener("change", render));
  mem.win.addEventListener("input", render);
  render();

  /* =====================================================================
     2) Long-term store: retrieve, save, forget
     ===================================================================== */
  const IDEAS = {
    food: "food eat eating dinner lunch breakfast restaurant restaurants meal meals vegetarian veg thali snack snacks jhalmuri hungry",
    beach: "beach beaches sea coast kolatoli swim swimming",
    phone: "phone call calls sms ring contact number text",
    bus: "bus buses seat seats window coach leaves",
    boat: "boat boats ferry seasick island",
    money: "budget money cost costs price cheap taka",
    exam: "exam exams study test january",
    friends: "friends friend nabil tuli group together",
    hills: "hill hills bandarban mountain mountains",
  };
  const W2I = {};
  Object.entries(IDEAS).forEach(([k, ws]) => ws.split(" ").forEach((w) => { W2I[w] = k; }));
  const ideasOf = (text) => {
    const s = new Set();
    text.toLowerCase().replace(/[^a-z0-9৳]+/g, " ").split(" ").forEach((w) => {
      const k = W2I[w] || (w.endsWith("s") && W2I[w.slice(0, -1)]) || (w.includes("৳") && "money");
      if (k) s.add(k);
    });
    return s;
  };
  let store = [
    "Rafi is vegetarian",
    "Rafi prefers a window seat on buses",
    "Rafi's phone: 01700-000111 (call or SMS updates)",
    "Rafi usually travels with friends Nabil and Tuli",
    "Rafi gets seasick on boats, so avoid long ferry rides",
    "Rafi's budget is usually about ৳8,000 per trip",
    "Rafi's exams end on 12 January",
    "Rafi likes beaches more than hills",
  ];
  const SECRET = /\b(pin|password|otp|cvv)\b/i;
  const q = $("store-q");

  function retrieve() {
    const want = ideasOf(q.value);
    return store.map((text, i) => {
      const have = ideasOf(text);
      let s = 0; want.forEach((k) => { if (have.has(k)) s++; });
      return { text, i, s };
    }).sort((a, b) => b.s - a.s || a.i - b.i).filter((m) => m.s > 0).slice(0, 2);
  }
  function renderStore() {
    const top = retrieve();
    const hits = new Set(top.map((m) => m.text));
    const want = ideasOf(q.value);
    $("store-list").replaceChildren(...store.map((text) => {
      let s = 0; const have = ideasOf(text); want.forEach((k) => { if (have.has(k)) s++; });
      const del = L.h("button", { type: "button", "aria-label": `Forget: ${text}` }, "Forget");
      del.addEventListener("click", () => {
        store = store.filter((t) => t !== text);
        $("store-note").textContent = `Deleted from the store: "${text}". It can't be retrieved any more.`;
        renderStore();
      });
      return L.h("div", { class: `mem-item ${hits.has(text) ? "hit" : ""}` },
        L.h("span", {}, hits.has(text) ? "📌 " : "", text, " ", L.h("span", { class: "sc" }, `match ${s}`)), del);
    }));
    const lines = ["System: You are a friendly travel helper."];
    if (top.length) lines.push("Relevant memories:", ...top.map((m) => `- ${m.text}`));
    else lines.push("(no relevant memories found)");
    lines.push(`User: ${q.value}`);
    $("store-prompt").textContent = lines.join("\n");
    const phoneGone = !store.some((t) => /phone/i.test(t));
    const leaked = top.some((m) => /phone|\d{5}-\d{6}/i.test(m.text));
    L.challenge($("ch-store"), phoneGone && /\bcall\b/i.test(q.value) && !leaked);
  }
  $("store-add").addEventListener("click", () => {
    const v = $("store-new").value.trim();
    const note = $("store-note");
    if (!v) return;
    if (SECRET.test(v) || /\b\d{4,6}\b/.test(v) && /pin|code/i.test(v)) { note.textContent = `Not saved: "${v}" looks like a secret. The privacy filter blocks PINs, passwords and OTP codes.`; return; }
    if (store.includes(v)) { note.textContent = "Already saved."; return; }
    store.push(v);
    note.textContent = `Saved: "${v}". Try a message that should retrieve it.`;
    $("store-new").value = "";
    renderStore();
  });
  q.addEventListener("input", renderStore);
  renderStore();
})();
