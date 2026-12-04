/* Project 2 · A tool-using agent.
 * Viz 1: step through a scripted trace of the starter agent (max_steps slider, approve/deny the booking,
 *        live memory list and JSON log lines).
 * Viz 2: a canvas diagram of the loop; the active part follows the trace, and every part is clickable. */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L) return;
  const $ = (id) => document.getElementById(id);
  const h = L.h;

  // ------------------------------------------------------------------ the scripted run
  const REQUEST = "Plan a 2-day Sylhet trip for 3 friends from Dhaka this Friday. Our budget is ৳6,000 each. What's the weather, what is our total budget in USD, and please book the cheapest morning bus.";
  const WEATHER = '{"city": "Sylhet", "forecast": [{"day": "Fri", "summary": "Light rain", "rain_chance": 70}, {"day": "Sat", "summary": "Showers, clearing later", "rain_chance": 50}, …], "note": "canned example forecast"}';
  const BUSES = '{"buses": [{"bus_id": "PX-101", "depart": "06:30", "ac": false, "fare_bdt": 650, "seats_left": 9}, {"bus_id": "MT-205", "depart": "08:00", "ac": true, "fare_bdt": 1200, "seats_left": 4}, {"bus_id": "SC-330", "depart": "14:00", "fare_bdt": 700, …}, …]}';
  const BUDGET_IN = '{"items": [{"label": "Bus Dhaka→Sylhet ×3", "amount_bdt": 1950}, {"label": "Bus back ×3", "amount_bdt": 1950}, {"label": "Guesthouse 2 nights", "amount_bdt": 6000}, {"label": "Food", "amount_bdt": 4500}, {"label": "CNG & boats", "amount_bdt": 1800}], "people": 3}';
  const BUDGET_OUT = '{"total_bdt": 16200, "people": 3, "per_person_bdt": 5400}';

  // Each model call = one step. kind: think | call | obs | confirm | final
  const MODEL_CALLS = [
    { tokens: [1200, 120], think: "I need facts, not guesses: the Sylhet forecast and the Dhaka→Sylhet buses. I can ask for both at once.",
      calls: [["get_weather", '{"city": "Sylhet"}', WEATHER], ["find_buses", '{"from_city": "Dhaka", "to_city": "Sylhet"}', BUSES]] },
    { tokens: [1650, 160], think: "Cheapest morning bus: PX-101 at 06:30, ৳650 a seat. I'll add up a sample trip with the budget tool, and convert the total budget of 3 × ৳6,000 to USD.",
      calls: [["calculate_budget", BUDGET_IN, BUDGET_OUT], ["convert_currency", '{"amount": 18000, "from_currency": "BDT", "to_currency": "USD"}', '{"result": 150.0, "note": "example fixed rates, not live"}']] },
    { tokens: [2050, 90], think: "The user asked me to book the cheapest morning bus. Booking has a side effect, so the human will be asked first.",
      calls: [["book_bus_seat", '{"bus_id": "PX-101", "passengers": 3, "lead_passenger": "Rafi"}', '{"booking_ref": "BK-3F9A21", "total_fare_bdt": 1950, "note": "pretend booking"}']], confirm: true },
    { tokens: [2300, 230], final: {
      yes: "All set! 🚌 Booked 3 seats on Padma Express PX-101, Friday 06:30 → Sylhet 12:30, ref BK-3F9A21 (৳1,950). Example forecast: light rain on Friday (70%), clearing by Sunday, so pack umbrellas. A sample 2-day plan costs ৳16,200 in total, ৳5,400 each, under your ৳6,000 budget. Your total budget of ৳18,000 is about $150 at example rates.",
      no: "No problem, I haven't booked anything. The cheapest morning bus is Padma Express PX-101 at 06:30 (৳650 a seat, 9 left). Example forecast: light rain on Friday, clearing by Sunday. A sample plan costs ৳16,200 in total (৳5,400 each), and your ৳18,000 budget is about $150 at example rates. Would you like a different bus?" } },
  ];
  const NEEDED = MODEL_CALLS.length;   // 4 model calls finish the job

  const listEl = $("tr-list"), memEl = $("tr-mem"), logEl = $("tr-log"), maxIn = $("tr-max");
  const nextBtn = $("tr-next"), runBtn = $("tr-run"), ch = $("ch-trace");
  let st;

  function reset() {
    st = { call: 0, phase: "user", tool: 0, decision: null, done: false, tokens: 0, events: [], mem: [], logs: [], node: "user", maxUsed: +maxIn.value };
    render();
  }

  function push(kind, label, body, extra) {
    st.events.push(Object.assign({ kind, label, body }, extra || {}));
  }
  function log(obj) { st.logs.push(JSON.stringify(obj)); }

  /* Advance by one visible event. Returns false when nothing more can happen. */
  function step() {
    if (st.done || st.phase === "await") return false;
    const max = +maxIn.value;
    st.maxUsed = max;
    if (st.phase === "user") {
      push("user", "User", REQUEST);
      st.mem.push(["user", REQUEST]);
      log({ kind: "user", text: REQUEST.slice(0, 40) + "…" });
      st.phase = "model"; st.node = "model";
      return true;
    }
    if (st.phase === "model") {
      if (st.call >= max) {
        push("stop", `Stopped · max_steps = ${max}`, `I stopped after ${max} step${max > 1 ? "s" : ""} without finishing. Try a simpler request.`);
        st.mem.push(["assistant", "(stopped: step limit)"]);
        log({ kind: "stop", reason: "max_steps" });
        st.done = true; st.node = "stop";
        return true;
      }
      const m = MODEL_CALLS[st.call];
      st.tokens += m.tokens[0] + m.tokens[1];
      if (m.final) {
        const text = m.final[st.decision === false ? "no" : "yes"];
        push("final", `Model call ${st.call + 1} · final answer (stop_reason: end_turn)`, text);
        st.mem.push(["assistant", "text: " + text.slice(0, 60) + "…"]);
        log({ kind: "model", step: st.call + 1, stop_reason: "end_turn", tools: [], input_tokens: m.tokens[0], output_tokens: m.tokens[1] });
        st.call++; st.done = true; st.node = "final";
        return true;
      }
      push("think", `Model call ${st.call + 1} · thinking out loud`, m.think);
      m.calls.forEach(([name, args]) => push("call", `tool_use · ${name}`, args));
      st.mem.push(["assistant", "text + " + m.calls.map((c) => `tool_use(${c[0]})`).join(" + ")]);
      log({ kind: "model", step: st.call + 1, stop_reason: "tool_use", tools: m.calls.map((c) => c[0]), input_tokens: m.tokens[0], output_tokens: m.tokens[1] });
      st.phase = m.confirm ? "confirm" : "tools"; st.tool = 0; st.node = "decide";
      return true;
    }
    if (st.phase === "confirm") {
      const [name, args] = MODEL_CALLS[st.call].calls[0];
      push("confirm", "Human confirmation needed", `The agent wants to run ${name} with ${args}`, { ask: true });
      st.phase = "await"; st.node = "confirm";
      return true;
    }
    if (st.phase === "tools") {
      const m = MODEL_CALLS[st.call];
      const [name, args, out] = m.calls[st.tool];
      const declined = m.confirm && st.decision === false;
      push("obs", `tool_result · ${name}${declined ? " (declined)" : ""}`, declined ? "The user declined this action. It did not happen. Do not retry it." : out);
      log({ kind: "tool", name, input: JSON.parse(args), status: declined ? "declined" : "ok", ms: declined ? 0 : 2 + st.tool });
      st.node = "tool";
      st.tool++;
      if (st.tool >= m.calls.length) {
        st.mem.push(["user", m.calls.map((c) => `tool_result(${c[0]})`).join(" + ")]);
        st.call++; st.phase = "model"; st.node = "observe";
      }
      return true;
    }
    return false;
  }

  function decide(yes) {
    if (st.phase !== "await") return;
    st.decision = yes;
    const ev = st.events[st.events.length - 1];
    ev.ask = false;
    ev.body += yes ? "\n→ You typed yes." : "\n→ You said no.";
    st.phase = "tools";
    step();
    render();
    nextBtn.focus();
  }

  function render() {
    if (!listEl) return;
    listEl.replaceChildren(...st.events.map((e, i) => {
      const li = h("li", { class: e.kind + (i === st.events.length - 1 ? " latest" : "") },
        h("span", { class: "k" }, e.label),
        e.kind === "call" || e.kind === "obs" ? h("code", {}, e.body) : h("span", { style: "white-space:pre-wrap" }, e.body));
      if (e.ask) li.append(h("div", { class: "confirm-row" },
        h("button", { class: "btn", type: "button", onclick: () => decide(true) }, "✓ Approve booking"),
        h("button", { class: "btn ghost", type: "button", onclick: () => decide(false) }, "✗ Deny")));
      return li;
    }));
    if (!st.events.length) listEl.append(h("li", {}, h("span", { class: "k" }, "Ready"), "Press Next step ▸ to send the user's request."));
    listEl.scrollTop = listEl.scrollHeight;
    memEl.replaceChildren(...(st.mem.length ? st.mem : [["—", "empty"]]).map(([r, t]) => h("li", { title: t }, h("span", { class: "role" }, r + ": "), t)));
    logEl.textContent = st.logs.join("\n") || "(no lines yet)";
    logEl.scrollTop = logEl.scrollHeight;
    $("tr-steps").textContent = `${st.call} / ${maxIn.value}`;
    $("tr-tokens").textContent = st.tokens.toLocaleString("en-US");
    const booked = st.decision === true && st.events.some((e) => e.kind === "obs" && e.label.includes("book_bus_seat"));
    $("tr-booking").textContent = booked ? "BK-3F9A21" : st.decision === false ? "declined" : "none";
    $("tr-status").textContent = st.done ? (st.node === "final" ? "finished" : "stopped: step limit") : st.phase === "await" ? "waiting for you" : st.events.length ? "running" : "ready";
    nextBtn.disabled = st.done || st.phase === "await";
    runBtn.disabled = st.done || st.phase === "await";
    if (st.done && st.node === "final" && st.decision === true && st.maxUsed === NEEDED) L.challenge(ch, true);
    loopView && loopView.redraw();
  }

  if (listEl && maxIn && nextBtn) {
    nextBtn.addEventListener("click", () => { step(); render(); });
    runBtn.addEventListener("click", () => { let guard = 0; while (step() && guard++ < 50); render(); });
    $("tr-reset").addEventListener("click", restart);
    maxIn.addEventListener("input", restart);          // a new limit means a new run
  }

  // ------------------------------------------------------------------ the loop diagram
  const NODES = [
    { key: "user", x: 0.11, y: 0.2, label: "🙋 User message", info: "<b>User message.</b> <code>ask()</code> appends the text to <code>self.messages</code>. Memory starts here." },
    { key: "model", x: 0.37, y: 0.2, label: "🤖 Model call", info: "<b>Model call.</b> <code>client.beta.messages.create(…, tools=TOOL_SPECS, messages=self.messages)</code>. One call = one step. The whole reply is appended to memory." },
    { key: "decide", x: 0.65, y: 0.2, label: "tool_use?", diamond: true, info: "<b>Any tool_use blocks?</b> If yes, run them. If no, the reply's text is the final answer and the loop ends." },
    { key: "final", x: 0.89, y: 0.2, label: "✅ Answer", info: "<b>Final answer.</b> No tool calls means the model is done. Return its text blocks." },
    { key: "confirm", x: 0.65, y: 0.52, label: "🙋 Confirm?", info: "<b>Side-effect check.</b> If the tool has <code>needs_confirmation</code>, call <code>confirm(name, args)</code>. A no becomes a tool_result saying it didn't happen." },
    { key: "tool", x: 0.65, y: 0.84, label: "🧰 Run tool", info: "<b>Run the tool.</b> <code>run_tool()</code> calls your Python function. A <code>ToolError</code> becomes a result with <code>is_error: true</code>, never a crash. Each call is logged." },
    { key: "observe", x: 0.37, y: 0.84, label: "📝 Results → memory", info: "<b>Observe.</b> All tool_result blocks go back in ONE user message, matched by <code>tool_use_id</code>." },
    { key: "limit", x: 0.37, y: 0.52, label: "step < max?", diamond: true, info: "<b>Step limit.</b> <code>for step in range(max_steps)</code>. If the budget of model calls is used up, stop politely instead of looping forever." },
    { key: "stop", x: 0.11, y: 0.52, label: "🛑 Stop", info: "<b>Stopped.</b> The loop appends an assistant note so the history stays valid, and tells the user it ran out of steps." },
  ];
  const EDGES = [["user", "model"], ["model", "decide"], ["decide", "final", "no"], ["decide", "confirm", "yes"],
    ["confirm", "tool"], ["tool", "observe"], ["observe", "limit"], ["limit", "model", "yes"], ["limit", "stop", "no"]];
  let picked = null;
  const cv = $("loop-canvas"), info = $("loop-info");
  let loopView = null;

  function draw(ctx, w, hh, c) {
    const narrow = w < 520;
    const bw = Math.min(132, w * (narrow ? 0.2 : 0.18)), bh = narrow ? 40 : 38;
    const pos = (n) => ({ x: n.x * w, y: n.y * hh });
    const active = picked || (st ? st.node : "user");
    ctx.font = `${narrow ? 10 : 12}px ${c.font}`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    // edges
    EDGES.forEach(([a, b, lab]) => {
      const A = pos(NODES.find((n) => n.key === a)), B = pos(NODES.find((n) => n.key === b));
      const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
      const padA = Math.abs(ux) > Math.abs(uy) ? bw / 2 : bh / 2, padB = padA + 4;
      const x1 = A.x + ux * padA, y1 = A.y + uy * padA, x2 = B.x - ux * padB, y2 = B.y - uy * padB;
      ctx.strokeStyle = c.muted; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.fillStyle = c.muted;
      ctx.beginPath(); ctx.moveTo(x2 + ux * 4, y2 + uy * 4); ctx.lineTo(x2 - ux * 6 - uy * 5, y2 - uy * 6 + ux * 5); ctx.lineTo(x2 - ux * 6 + uy * 5, y2 - uy * 6 - ux * 5); ctx.fill();
      if (lab) {
        ctx.fillStyle = lab === "yes" ? c.good : c.bad;
        ctx.font = `600 ${narrow ? 10 : 11}px ${c.font}`;
        ctx.fillText(lab, (x1 + x2) / 2 + (Math.abs(uy) > 0.5 ? 14 : 0), (y1 + y2) / 2 - (Math.abs(ux) > 0.5 ? 9 : 0));
        ctx.font = `${narrow ? 10 : 12}px ${c.font}`;
      }
    });
    // nodes
    NODES.forEach((n) => {
      const { x, y } = pos(n), on = n.key === active;
      ctx.fillStyle = on ? c.accent : c.surface;
      ctx.strokeStyle = on ? c.accent : n.key === "stop" ? c.bad : n.key === "confirm" ? c.c5 : c.line;
      ctx.lineWidth = on ? 2.5 : 1.5;
      ctx.beginPath();
      if (n.diamond) { ctx.moveTo(x, y - bh / 2 - 4); ctx.lineTo(x + bw / 2, y); ctx.lineTo(x, y + bh / 2 + 4); ctx.lineTo(x - bw / 2, y); ctx.closePath(); }
      else if (ctx.roundRect) ctx.roundRect(x - bw / 2, y - bh / 2, bw, bh, 9);
      else ctx.rect(x - bw / 2, y - bh / 2, bw, bh);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = on ? (getComputedStyle(document.body).getPropertyValue("--accent-ink").trim() || "#fff") : c.ink;
      const words = n.label.split(" ");
      if (narrow && n.label.length > 12 && words.length > 1) {
        const mid = Math.ceil(words.length / 2);
        ctx.fillText(words.slice(0, mid).join(" "), x, y - 6); ctx.fillText(words.slice(mid).join(" "), x, y + 7);
      } else ctx.fillText(n.label, x, y);
    });
    if (st) {
      ctx.textAlign = "left"; ctx.fillStyle = c.muted; ctx.font = `${narrow ? 10 : 12}px ${c.font}`;
      ctx.fillText(`model calls used: ${st.call} / ${maxIn ? maxIn.value : "?"}`, 8, hh - 10);
    }
  }

  function pick(key) {
    picked = key;
    const n = NODES.find((x) => x.key === key);
    if (info && n) info.innerHTML = n.info;
    L.$$("#loop-nodes .chip-btn").forEach((b) => b.setAttribute("aria-pressed", b.dataset.key === key ? "true" : "false"));
    loopView && loopView.redraw();
  }

  if (cv) {
    loopView = L.canvas(cv, draw);
    cv.addEventListener("click", (e) => {
      const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      let best = null, bd = 1e9;
      NODES.forEach((n) => { const d = Math.hypot(n.x * r.width - x, n.y * r.height - y); if (d < bd) { bd = d; best = n; } });
      if (best && bd < 80) pick(best.key);
    });
    const row = $("loop-nodes");
    NODES.forEach((n) => row && row.append(h("button", { class: "chip-btn", type: "button", "data-key": n.key, "aria-pressed": "false", onclick: () => pick(n.key) }, n.label)));
    // following the trace again clears a manual pick
    [nextBtn, runBtn].forEach((b) => b && b.addEventListener("click", () => { picked = null; L.$$("#loop-nodes .chip-btn").forEach((x) => x.setAttribute("aria-pressed", "false")); loopView.redraw(); }));
  }

  function restart() { reset(); step(); step(); render(); }   // start with the request sent, so the trace isn't empty
  if (maxIn) restart();
})();
