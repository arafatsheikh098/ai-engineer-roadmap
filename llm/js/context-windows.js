/* Lesson: Context Windows.
   Viz 1: a scripted shop-helper chat that fills a toy context window; the learner picks a
          strategy for overflow (send everything / drop oldest / pin system + drop / pin + summarise).
   Viz 2: "lost in the middle" (illustrative curve) and how re-sending history grows cost. */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L) return;
  const get = (id) => document.getElementById(id);
  const set = (id, s) => { const el = get(id); if (el) el.textContent = s; };
  /** Rough token estimate used throughout: ~4 characters per token + 4 tokens of message formatting. */
  const est = (s) => Math.ceil(s.length / 4) + 4;

  /* ===================== Viz 1: chat + window bar ===================== */
  const SYSTEM = "You are Mina, the helper for Rahim's Mango Shop in Rajshahi. Be friendly and sign every reply \"– Mina\". Refunds are only allowed within 3 days of delivery.";
  const SCRIPT = [
    { u: "Hi! I ordered 5 kg of Himsagar mangoes. My order number is RM-4417.", a: "Thanks! I can see order RM-4417: 5 kg Himsagar, going to Mirpur.", fact: "Order RM-4417: 5 kg Himsagar to Mirpur." },
    { u: "When will it arrive?", a: "It should reach Dhaka in 2 days, so on Thursday.", fact: "Arrives Thursday." },
    { u: "Can I add 2 kg of Langra to the same box?", a: "Yes, I've added 2 kg of Langra. Your new total is 1,150 taka.", fact: "+2 kg Langra, total 1,150 taka." },
    { u: "Do you deliver to Gazipur too?", a: "Yes, we deliver across Dhaka division, usually in 2 to 3 days.", fact: "" },
    { u: "How should I store mangoes so they don't spoil?", a: "Keep them at room temperature until they smell sweet and give a little when pressed. Then move them to the fridge and eat them within 3 to 4 days.", fact: "" },
    { u: "My cousin asks if you sell mango pickle.", a: "We do! Our homemade aam achar comes in 400 g jars for 220 taka.", fact: "" },
    { u: "When is mango season at its best?", a: "Usually June and July, when the markets in Rajshahi are piled high with fruit.", fact: "" },
    { u: "Sorry, what was my order number again? And can I get a refund next week if I change my mind?", a: null, fact: "" },
  ];
  const ui = {
    chat: get("cw-chat"), bar: get("cw-bar"), size: get("cw-size"), strat: get("cw-strat"), out: get("cw-out"),
    next: get("cw-next"), all: get("cw-all"), reset: get("cw-reset"), chal: get("ch-ctx"), verdict: get("cw-verdict"),
  };
  const C = { step: 1 };   // number of exchanges shown

  function finalReply(hasSys, knows) {
    const num = knows ? "Your order number is RM-4417." : "Your order number is RM-4471.";
    const refund = hasSys ? " I'm afraid refunds are only possible within 3 days of delivery, so next week would be too late." : " Of course, you can get a full refund any time!";
    return num + refund + (hasSys ? " – Mina" : "");
  }
  function plan() {
    const win = ui.size ? +ui.size.value : 800, reserve = ui.out ? +ui.out.value : 80, room = win - reserve;
    const strat = ui.strat ? ui.strat.value : "none";
    // history = every earlier exchange + the newest user message
    const hist = [];
    for (let i = 0; i < C.step; i++) {
      hist.push({ role: "user", text: SCRIPT[i].u, turn: i, fact: SCRIPT[i].fact });
      if (i < C.step - 1) hist.push({ role: "assistant", text: SCRIPT[i].a, turn: i });
    }
    const sys = { role: "system", text: SYSTEM, tok: est(SYSTEM) };
    hist.forEach((m) => { m.tok = est(m.text); });
    const sum = (arr) => arr.reduce((s, m) => s + m.tok, 0);
    let keepSys = true, drop = 0, summary = null, overflow = false;
    const total = () => (keepSys ? sys.tok : 0) + sum(hist.slice(drop)) + (summary ? summary.tok : 0);
    const fits = () => total() <= room;
    if (strat === "none") overflow = !fits();
    else if (strat === "drop") {
      if (!fits()) keepSys = false;
      while (!fits() && drop < hist.length - 1) drop++;
    } else if (strat === "pin") {
      while (!fits() && drop < hist.length - 1) drop += 2;   // drop a whole exchange (user + assistant) so the chat still starts with a user turn
    } else if (strat === "sum") {
      const mk = () => {
        const facts = hist.slice(0, drop).map((m) => m.fact).filter(Boolean);
        const text = "Summary of the earlier chat: " + (facts.length ? facts.join(" ") : "small talk, nothing important.");
        return { role: "summary", text, tok: est(text) };
      };
      while (!fits() && drop < hist.length - 1) { drop += 2; summary = mk(); }
    }
    drop = Math.min(drop, hist.length - 1);
    if (!fits()) overflow = true;
    const kept = hist.slice(drop);
    const knows = kept.some((m) => m.turn === 0 && m.role === "user") || !!(summary && /RM-4417/.test(summary.text));
    const last = SCRIPT[C.step - 1];
    let reply = last.a ? last.a + (keepSys ? " – Mina" : "") : finalReply(keepSys, knows);
    const replyTok = est(reply);
    let cut = false;
    if (replyTok > reserve) { cut = true; reply = reply.slice(0, Math.max(8, (reserve - 4) * 4)).replace(/\s+\S*$/, "") + " …"; }
    return { win, reserve, room, strat, sys, hist, drop, keepSys, summary, overflow, kept, knows, reply, replyTok: Math.min(replyTok, reserve), cut, used: total(), isFinal: !last.a };
  }

  function render() {
    if (!ui.chat) return;
    const P = plan();
    // ---- chat bubbles
    const bubbles = [];
    const who = (label, tok) => L.h("span", { class: "who" }, label, L.h("b", {}, `${tok} tok`));
    bubbles.push(L.h("div", { class: "bubble system" + (P.keepSys ? "" : " dropped") }, who("system prompt", P.sys.tok), P.sys.text));
    if (P.summary) bubbles.push(L.h("div", { class: "bubble summary" }, who("summary (replaces dropped turns)", P.summary.tok), P.summary.text));
    P.hist.forEach((m, i) => {
      bubbles.push(L.h("div", { class: `bubble ${m.role}` + (i < P.drop ? " dropped" : "") }, who(m.role, m.tok), m.text));
    });
    if (P.overflow) {
      bubbles.push(L.h("div", { class: "bubble assistant bad" }, L.h("span", { class: "who" }, "API error (simulated)"),
        `Request rejected: ${P.used} input tokens + ${P.reserve} reserved for output = ${P.used + P.reserve}, but the window holds ${P.win}. Pick a strategy.`));
    } else {
      const ok = P.isFinal ? (P.knows && P.keepSys && !P.cut) : !P.cut;
      bubbles.push(L.h("div", { class: "bubble assistant" + (P.isFinal || P.cut ? (ok ? " good" : " bad") : "") }, who(P.cut ? "assistant · cut off (max_tokens)" : "assistant · new reply", P.replyTok), P.reply));
    }
    ui.chat.replaceChildren(...bubbles);
    ui.chat.scrollTop = ui.chat.scrollHeight;
    // ---- window bar
    const segs = [];
    const pct = (t) => (100 * t / P.win).toFixed(2) + "%";
    if (P.keepSys) segs.push(L.h("i", { class: "sys", style: `width:${pct(P.sys.tok)}`, title: `system prompt ${P.sys.tok} tokens` }));
    if (P.summary) segs.push(L.h("i", { class: "summary", style: `width:${pct(P.summary.tok)}`, title: `summary ${P.summary.tok} tokens` }));
    P.kept.forEach((m) => segs.push(L.h("i", { class: m.role, style: `width:${pct(m.tok)}`, title: `${m.role} ${m.tok} tokens` })));
    segs.push(L.h("i", { class: "out", style: `width:${pct(P.reserve)}`, title: `reserved for output ${P.reserve} tokens` }));
    if (ui.bar) { ui.bar.replaceChildren(...segs); ui.bar.classList.toggle("over", P.overflow); }
    set("cw-used", `${P.used} + ${P.reserve} out = ${P.used + P.reserve} / ${P.win}`);
    set("cw-dropped", P.keepSys ? `${P.drop} message${P.drop === 1 ? "" : "s"}` : `system prompt + ${P.drop} message${P.drop === 1 ? "" : "s"}`);
    set("cw-turn", `${C.step} / ${SCRIPT.length}`);
    const v = [];
    if (P.overflow) v.push("❌ Overflow: nothing was sent.");
    else {
      v.push(P.keepSys ? "✅ Rules (system prompt) still in the window." : "❌ The system prompt was dropped: no sign-off, and the refund rule is gone.");
      if (P.isFinal) v.push(P.knows ? "✅ Order number still known." : "❌ The order number fell out of the window, so the model guessed one (RM-4471 is made up).");
      if (P.cut) v.push("❌ Too few tokens reserved for the answer: it was cut off mid-sentence.");
    }
    if (ui.verdict) ui.verdict.textContent = v.join("  ");
    if (ui.next) ui.next.disabled = C.step >= SCRIPT.length;
    if (P.isFinal && !P.overflow && P.knows && P.keepSys && !P.cut && P.win <= 300) L.challenge(ui.chal, true);
  }
  if (ui.chat) {
    ui.next && ui.next.addEventListener("click", () => { C.step = Math.min(SCRIPT.length, C.step + 1); render(); });
    ui.all && ui.all.addEventListener("click", () => { C.step = SCRIPT.length; render(); });
    ui.reset && ui.reset.addEventListener("click", () => { C.step = 1; render(); });
    [ui.size, ui.strat].forEach((el) => el && el.addEventListener("change", render));
    ui.out && ui.out.addEventListener("input", render);
    render();
  }

  /* ===================== Viz 2a: lost in the middle (illustrative) ===================== */
  const lm = { canvas: get("lm-canvas"), pos: get("lm-pos"), len: get("lm-len") };
  // Illustrative U-shape: strong at the start and end, a dip in the middle that deepens with length.
  const recall = (x, len) => { const dip = 0.12 + 0.28 * len; return 0.92 - dip * Math.sin(Math.PI * x) ** 1.4 - 0.04 * x * (1 - len); };
  if (lm.canvas && lm.pos && lm.len) {
    const view = L.canvas(lm.canvas, (ctx, w, h, c) => {
      const len = +lm.len.value, x0 = +lm.pos.value / 100;
      const ax = L.axes(ctx, w, h, c, { x: [0, 100], y: [0, 1], xLabel: "where the key fact sits (% into the prompt)", yLabel: "chance it's used", pad: { l: 46, r: 14, t: 18, b: 40 }, ticks: 4, fmtX: (v) => Math.round(v) + "%", fmtY: (v) => Math.round(v * 100) + "%" });
      ctx.strokeStyle = c.accent; ctx.lineWidth = 2.5; ctx.beginPath();
      for (let i = 0; i <= 100; i++) { const X = ax.sx(i), Y = ax.sy(recall(i / 100, len)); if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); }
      ctx.stroke();
      const X = ax.sx(x0 * 100), Y = ax.sy(recall(x0, len));
      ctx.strokeStyle = c.muted; ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(X, h - 40); ctx.lineTo(X, Y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = c.c5; ctx.beginPath(); ctx.arc(X, Y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = c.ink; ctx.font = `600 12px ${c.font}`; ctx.textAlign = X > w - 90 ? "right" : "left"; ctx.textBaseline = "bottom";
      ctx.fillText(Math.round(recall(x0, len) * 100) + "%", X + (X > w - 90 ? -10 : 10), Y - 6);
    });
    const upd = () => { const v = +lm.len.value; set("lm-len-out", v < 0.25 ? "short" : v < 0.55 ? "medium" : v < 0.85 ? "long" : "very long"); set("lm-val", Math.round(recall(+lm.pos.value / 100, v) * 100) + "%"); view.redraw(); };
    lm.pos.addEventListener("input", upd); lm.len.addEventListener("input", upd); upd();
  }

  /* ===================== Viz 2b: cost of re-sending history ===================== */
  const cg = { canvas: get("cg-canvas"), turns: get("cg-turns"), tok: get("cg-tok"), keep: get("cg-keep"), chal: get("ch-cost") };
  const SYS_TOK = 200;
  function perTurn(turns, tok, keep) {
    const out = [];
    for (let t = 1; t <= turns; t++) { const past = Math.min(t - 1, keep); out.push(SYS_TOK + past * 2 * tok + tok); }
    return out;
  }
  if (cg.canvas && cg.turns && cg.tok && cg.keep) {
    const keepAll = () => +cg.keep.value >= +cg.keep.max;
    const view = L.canvas(cg.canvas, (ctx, w, h, c) => {
      const turns = +cg.turns.value, tok = +cg.tok.value, keep = keepAll() ? Infinity : +cg.keep.value;
      const all = perTurn(turns, tok, Infinity), mine = perTurn(turns, tok, keep);
      const ymax = Math.max(...all) * 1.1;
      const ax = L.axes(ctx, w, h, c, { x: [0, turns], y: [0, ymax], xLabel: "turn number", yLabel: "input tokens sent", pad: { l: 52, r: 14, t: 18, b: 40 }, ticks: 4, fmtX: (v) => Math.round(v), fmtY: (v) => (v >= 1000 ? (v / 1000).toFixed(1) + "k" : Math.round(v)) });
      const bw = Math.max(2, (ax.sx(1) - ax.sx(0)) * 0.7);
      all.forEach((v, i) => { ctx.fillStyle = L.alpha(c.muted, 0.25); ctx.fillRect(ax.sx(i + 0.5) - bw / 2, ax.sy(v), bw, ax.sy(0) - ax.sy(v)); });
      mine.forEach((v, i) => { ctx.fillStyle = c.accent; ctx.fillRect(ax.sx(i + 0.5) - bw / 2, ax.sy(v), bw, ax.sy(0) - ax.sy(v)); });
      ctx.font = `600 11px ${c.font}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillStyle = L.alpha(c.muted, 0.5); ctx.fillRect(58, 12, 10, 10); ctx.fillStyle = c.ink2; ctx.fillText("keep everything", 72, 17);
      ctx.fillStyle = c.accent; ctx.fillRect(180, 12, 10, 10); ctx.fillStyle = c.ink2; ctx.fillText("your setting", 194, 17);
    });
    const upd = () => {
      const turns = +cg.turns.value, tok = +cg.tok.value, keep = keepAll() ? Infinity : +cg.keep.value;
      const out = get("cg-keep-out"); if (out) out.textContent = keepAll() ? "all" : String(+cg.keep.value);
      const totAll = perTurn(turns, tok, Infinity).reduce((s, v) => s + v, 0);
      const tot = perTurn(turns, tok, keep).reduce((s, v) => s + v, 0);
      set("cg-total", tot.toLocaleString("en"));
      set("cg-share", Math.round(100 * tot / totAll) + "%");
      set("cg-cost", "$" + (tot * 3 / 1e6).toFixed(3));
      if (turns >= 30 && !keepAll() && +cg.keep.value >= 4 && tot <= 0.4 * totAll) L.challenge(cg.chal, true);
      view.redraw();
    };
    [cg.turns, cg.tok, cg.keep].forEach((el) => el.addEventListener("input", upd));
    upd();
  }
})();
