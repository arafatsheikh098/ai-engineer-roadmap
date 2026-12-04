/* Lesson: What is an Agent?
   1) A scripted agent trace (think → act → observe) with a max-steps stop rule.
   2) An autonomy dial: match jobs to the lowest design level that can do them. */
(function () {
  "use strict";
  const L = window.LearnAI;
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => n.toLocaleString("en-US");
  const NO_LIMIT = 16;

  /* ---------- shared drawing helpers ---------- */
  function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function arrow(ctx, x1, y1, x2, y2, color, dashed) {
    const a = Math.atan2(y2 - y1, x2 - x1);
    ctx.save();
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 1.6;
    if (dashed) ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2 - 7 * Math.cos(a), y2 - 7 * Math.sin(a)); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - 9 * Math.cos(a - 0.4), y2 - 9 * Math.sin(a - 0.4));
    ctx.lineTo(x2 - 9 * Math.cos(a + 0.4), y2 - 9 * Math.sin(a + 0.4));
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  function box(ctx, c, x, y, w, h, label, sub, opts) {
    const o = opts || {};
    rrect(ctx, x - w / 2, y - h / 2, w, h, 9);
    ctx.fillStyle = o.fill || c.surface2; ctx.fill();
    ctx.lineWidth = o.lw || 1.2; ctx.strokeStyle = o.stroke || c.line; ctx.stroke();
    ctx.fillStyle = o.ink || c.ink; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = `700 ${o.size || 12.5}px ${c.font}`;
    ctx.fillText(label, x, sub ? y - 7 : y);
    if (sub) { ctx.font = `${o.subSize || 10.5}px ${c.font}`; ctx.fillStyle = o.subInk || c.muted; ctx.fillText(sub, x, y + 8); }
  }

  /* =====================================================================
     1) The agent loop trace
     ===================================================================== */
  const HAPPY = [
    { think: "I need Friday bus options from Dhaka to Cox's Bazar first.", tool: "search_buses", args: { from: "Dhaka", to: "Cox's Bazar", date: "Fri" },
      obs: "07:00 AC ৳2,300 (2 seats) · 22:30 AC ৳2,500 (8 seats) · 23:15 non-AC ৳1,200 (sold out)" },
    { think: "Two seats on the 07:00 AC bus, the cheapest AC option. It's a beach trip, so the weather matters next.", tool: "get_weather", args: { city: "Cox's Bazar", days: "Fri–Sun" },
      obs: "Fri sunny 29°C · Sat cloudy 28°C · Sun light rain 27°C" },
    { think: "Good weather Friday and Saturday. Now a room for 2 nights.", tool: "search_hotels", args: { city: "Cox's Bazar", nights: 2, guests: 2 },
      obs: "Sea-view guesthouse ৳2,500/night · Kolatoli hotel ৳3,800/night" },
    { think: "Check the cheapest combination fits the ৳15,000 budget.", tool: "calculator", args: { expr: "2*2300*2 + 2*2500" },
      obs: "14200" },
    { think: "৳14,200 fits the budget with ৳800 spare. I have everything I need.",
      answer: "Take the 07:00 AC bus on Friday (৳2,300 each way per person) and stay 2 nights at the sea-view guesthouse (৳2,500/night). Total ৳14,200 for two, under your ৳15,000 budget. Friday and Saturday look sunny; pack an umbrella for Sunday." },
  ];
  const SOLD_THOUGHTS = [
    "I need Friday bus options from Dhaka to Cox's Bazar first.",
    "Everything is sold out. Maybe seats opened up. I'll search again.",
    "Still sold out. Let me check once more, it might update.",
    "Perhaps someone cancelled. Searching again.",
    "The user wants Friday, so I should keep trying the same search.",
  ];
  const SOLD_OBS = "0 seats free on Friday (Eid rush): all 9 departures sold out";
  const RUNAWAY_CAP = 40;
  const tokensFor = (turn) => 600 + 250 * (turn - 1) + 80;

  const loop = {
    canvas: $("loop-canvas"), task: $("loop-task"), max: $("loop-max"), maxOut: $("loop-max-out"),
    trace: $("loop-trace"), chal: $("ch-loop"),
    events: [], shown: 0, timer: 0, phase: null, turn: 0,
    okHappy: new Set(), okSold: new Set(),
  };

  function buildEvents(task, max) {
    const ev = [];
    for (let turn = 1; ; turn++) {
      if (max !== NO_LIMIT && turn > max) {
        ev.push({ turn: turn - 1, kind: "stop", text: task === "happy"
          ? `Your code ends the loop after ${max} turn${max > 1 ? "s" : ""}, before the plan is finished. The user gets a half-done reply: "Sorry, I ran out of steps. Friday buses and weather look fine, but I haven't priced the whole trip."`
          : `Your code ends the loop after ${max} turn${max > 1 ? "s" : ""} and replies: "Sorry, every Friday bus I checked is sold out. Shall I try Saturday, or the train?"` });
        break;
      }
      if (task === "sold" && turn > RUNAWAY_CAP) {
        ev.push({ turn: turn - 1, kind: "runaway", text: `Still looping after ${RUNAWAY_CAP} turns, so this demo pulled the plug. A real agent with no stop rule would keep going (and keep billing) until something outside it broke.` });
        break;
      }
      if (task === "happy") {
        const s = HAPPY[turn - 1];
        ev.push({ turn, kind: "think", text: s.think });
        if (s.answer) { ev.push({ turn, kind: "answer", text: s.answer }); break; }
        ev.push({ turn, kind: "act", tool: s.tool, args: s.args });
        ev.push({ turn, kind: "observe", text: s.obs });
      } else {
        ev.push({ turn, kind: "think", text: SOLD_THOUGHTS[Math.min(turn - 1, SOLD_THOUGHTS.length - 1)] });
        ev.push({ turn, kind: "act", tool: "search_buses", args: { from: "Dhaka", to: "Cox's Bazar", date: "Fri" } });
        ev.push({ turn, kind: "observe", text: SOLD_OBS });
      }
    }
    return ev;
  }

  const ICON = { think: "💭", act: "🔧", observe: "👀", answer: "✅", stop: "⛔", runaway: "♾️" };
  const LABEL = { think: "Think", act: "Act: tool call", observe: "Observe: tool result", answer: "Final answer (model is done)", stop: "Stop rule fired", runaway: "No stop rule" };

  function renderEvent(e) {
    let card = loop.trace.lastElementChild;
    if (e.kind === "think" || !card) {
      card = L.h("div", { class: "turn" },
        L.h("header", {}, `Turn ${e.turn}`, L.h("span", { class: "pill" }, `${fmt(tokensFor(e.turn))} tokens`)));
      loop.trace.append(card);
    }
    let body;
    if (e.kind === "act") {
      const args = Object.entries(e.args).map(([k, v]) => `${k}=${typeof v === "string" ? `"${v}"` : v}`).join(", ");
      body = L.h("code", {}, `${e.tool}(${args})`);
    } else body = document.createTextNode(e.text);
    card.append(L.h("div", { class: `phase ${e.kind === "runaway" ? "stop" : e.kind} fresh` },
      L.h("span", { class: "ico", "aria-hidden": "true" }, ICON[e.kind]),
      L.h("div", {}, L.h("span", { class: "lbl" }, LABEL[e.kind]), body)));
    loop.trace.scrollTop = loop.trace.scrollHeight;
  }

  function stats() {
    const shown = loop.events.slice(0, loop.shown);
    const turns = shown.filter((e) => e.kind === "think").length;
    const tools = shown.filter((e) => e.kind === "act").length;
    let tokens = 0;
    for (let t = 1; t <= turns; t++) tokens += tokensFor(t);
    $("loop-turns").textContent = String(turns);
    $("loop-tools").textContent = String(tools);
    $("loop-tokens").textContent = fmt(tokens);
    const last = shown[shown.length - 1];
    const st = $("loop-status"), box_ = $("loop-status-stat");
    box_.className = "stat";
    if (!last) st.textContent = "ready";
    else if (last.kind === "answer") { st.textContent = `answered in ${turns} turns`; box_.className = "stat good"; }
    else if (last.kind === "stop") { st.textContent = "stopped by step limit"; box_.className = "stat bad"; }
    else if (last.kind === "runaway") { st.textContent = "looping forever"; box_.className = "stat bad"; }
    else st.textContent = "running…";
    return { turns, last };
  }

  function finished() {
    const { turns, last } = stats();
    const max = +loop.max.value;
    if (loop.task.value === "happy" && last.kind === "answer") loop.okHappy.add(max);
    if (loop.task.value === "sold" && last.kind === "stop" && turns <= 6) loop.okSold.add(max);
    const both = [...loop.okHappy].some((m) => loop.okSold.has(m));
    L.challenge(loop.chal, both);
  }

  function advance() {
    if (loop.shown >= loop.events.length) return false;
    const e = loop.events[loop.shown++];
    loop.phase = e.kind; loop.turn = e.turn;
    renderEvent(e);
    stats();
    loopView.redraw();
    if (loop.shown >= loop.events.length) { finished(); setRunning(false); }
    return true;
  }

  function setRunning(on) {
    clearTimeout(loop.timer); loop.timer = 0;
    $("loop-run").textContent = on ? "Pause ❚❚" : "Run ▶";
    loop.running = on;
  }
  function runTick() {
    if (!loop.running) return;
    if (!advance()) { setRunning(false); return; }
    if (loop.shown >= loop.events.length) return;
    const fast = L.reducedMotion() ? 0 : loop.shown < 15 ? 380 : 70;
    loop.timer = setTimeout(runTick, fast);
  }

  function resetLoop() {
    setRunning(false);
    const m = +loop.max.value;
    loop.maxOut.textContent = m === NO_LIMIT ? "∞ no limit" : String(m);
    loop.events = buildEvents(loop.task.value, m);
    loop.shown = 0; loop.phase = null; loop.turn = 0;
    loop.trace.replaceChildren();
    stats();
    loopView.redraw();
  }

  const loopView = L.canvas(loop.canvas, (ctx, w, h, c) => {
    const narrow = w < 520;
    const bw = narrow ? Math.min(92, w * 0.25) : 118, bh = 40;
    const cx = narrow ? w * 0.36 : w * 0.38;
    const r = Math.min(h * 0.34, narrow ? w * 0.2 : 120);
    const cy = h / 2 + 0.225 * r;
    const P = {
      think: { x: cx, y: cy - r, label: "💭 Think", sub: "pick next step" },
      act: { x: cx + r * 0.95, y: cy + r * 0.55, label: "🔧 Act", sub: "call a tool" },
      observe: { x: cx - r * 0.95, y: cy + r * 0.55, label: "👀 Observe", sub: "read result" },
    };
    const exitW = narrow ? Math.min(96, w * 0.27) : 132;
    const ex = w - exitW / 2 - 8;
    const ans = { x: ex, y: h * 0.27 }, stop = { x: ex, y: h * 0.76 };
    const hot = loop.phase;
    const on = (k) => hot === k || (k === "answer" && hot === "answer") || (k === "stop" && (hot === "stop" || hot === "runaway"));

    // ring arrows
    const edge = (a, b) => {
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), ux = dx / d, uy = dy / d;
      const pad = (ax, ay) => Math.min(bw / 2 / Math.max(Math.abs(ax), 1e-6), bh / 2 / Math.max(Math.abs(ay), 1e-6)) + 4;
      const p1 = pad(ux, uy);
      arrow(ctx, a.x + ux * p1, a.y + uy * p1, b.x - ux * p1, b.y - uy * p1, c.muted);
    };
    edge(P.think, P.act); edge(P.act, P.observe); edge(P.observe, P.think);
    // exits
    arrow(ctx, P.think.x + bw / 2 + 2, P.think.y, ans.x - exitW / 2 - 2, ans.y, on("answer") ? c.good : c.muted);
    arrow(ctx, P.act.x + bw / 2 + 2, P.act.y, stop.x - exitW / 2 - 2, stop.y, on("stop") ? c.bad : c.muted, true);

    Object.entries(P).forEach(([k, p]) => {
      const active = hot === k;
      box(ctx, c, p.x, p.y, bw, bh, p.label, p.sub, {
        fill: active ? c.accentSoft : c.surface2, stroke: active ? c.accent : c.line, lw: active ? 2.5 : 1.2, size: narrow ? 11.5 : 12.5,
      });
    });
    box(ctx, c, ans.x, ans.y, exitW, bh, "✅ Answer", "model says done", {
      fill: on("answer") ? L.alpha(c.good, 0.18) : c.surface2, stroke: on("answer") ? c.good : c.line, lw: on("answer") ? 2.5 : 1.2, size: narrow ? 11.5 : 12.5,
    });
    box(ctx, c, stop.x, stop.y, exitW, bh, "⛔ Stop rule", "your code ends it", {
      fill: on("stop") ? L.alpha(c.bad, 0.16) : c.surface2, stroke: on("stop") ? c.bad : c.line, lw: on("stop") ? 2.5 : 1.2, size: narrow ? 11.5 : 12.5,
    });
    // centre counter
    const m = +loop.max.value;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = c.ink; ctx.font = `800 ${narrow ? 18 : 22}px ${c.font}`;
    ctx.fillText(`turn ${loop.turn}`, cx, cy + 4);
    ctx.fillStyle = hot === "runaway" ? c.bad : c.muted; ctx.font = `${narrow ? 10.5 : 12}px ${c.font}`;
    ctx.fillText(m === NO_LIMIT ? "limit: none ∞" : `limit: ${m}`, cx, cy + (narrow ? 20 : 24));
  });

  loop.task.addEventListener("change", resetLoop);
  loop.max.addEventListener("input", resetLoop);
  $("loop-reset").addEventListener("click", resetLoop);
  $("loop-step").addEventListener("click", () => { setRunning(false); advance(); });
  $("loop-run").addEventListener("click", () => {
    if (loop.running) { setRunning(false); return; }
    if (loop.shown >= loop.events.length) resetLoop();
    setRunning(true); runTick();
  });
  resetLoop();

  /* =====================================================================
     2) Autonomy dial
     ===================================================================== */
  const LEVELS = [
    { name: "0 · One LLM call", m: [95, 15, 8, 10] },
    { name: "1 · Workflow (your code picks the steps)", m: [80, 40, 30, 20] },
    { name: "2 · Agent with read-only tools", m: [50, 80, 65, 35] },
    { name: "3 · Agent that can act, with approval", m: [40, 90, 80, 70] },
  ];
  const METERS = ["Predictability", "Flexibility", "Cost & waiting time", "Damage if it goes wrong"];
  const JOBS = [
    { need: 0, short: "Translate",
      over: "It works, but a loop or pipeline adds cost and delay to a job with no lookups and no decisions in it.",
      just: "One call translates the text. There's nothing to look up and nothing to decide." },
    { need: 1, short: "Nightly report",
      under: "One call can't fetch the reviews, split 200 of them into batches and email the result. You need several steps.",
      over: "An agent could do it, but you'd pay it to rediscover the same steps every night, and it might do them differently each time.",
      just: "The steps are known in advance: fetch → summarise in batches → combine → email. Your code runs that same path every night, and you can test it." },
    { need: 2, short: "Cheapest route",
      under: "Without tools the model can't see live prices or seats, so it would guess. A fixed pipeline can't know in advance whether to check trains after the buses look full.",
      over: "Booking and payment tools add risk to a question that only needs reading.",
      just: "The next lookup depends on what the last one found, so the model should choose. The tools only read, so a wrong step costs little." },
    { need: 3, short: "Book & pay",
      under: "Read-only tools can't book or pay, and a fixed path can't adapt when the first choice is full.",
      just: "It must search, decide, then act. Because it spends real money, a human approves the payment before it happens." },
  ];
  const dial = { canvas: $("dial-canvas"), range: $("dial"), out: $("dial-out"), task: $("dial-task"), chal: $("ch-dial"), solved: new Set() };

  const meterEls = METERS.map((name) => {
    const bar = L.h("i");
    const row = L.h("div", { class: "meter-row" }, name, L.h("div", { class: "bar", role: "img", "aria-label": name }, bar));
    $("dial-meters").append(row);
    return { bar, row };
  });
  function paintTicks() {
    $("dial-ticks").replaceChildren(...JOBS.map((j, i) =>
      L.h("span", { class: `pill ${dial.solved.has(i) ? "good" : ""}` }, `${dial.solved.has(i) ? "✓" : "○"} ${j.short}`)));
  }
  function updateDial() {
    const lv = +dial.range.value;
    dial.out.textContent = `${lv} of 3`;
    LEVELS[lv].m.forEach((v, i) => {
      meterEls[i].bar.style.width = v + "%";
      meterEls[i].bar.style.background = i === 0 || i === 1 ? "var(--accent)" : v > 60 ? "var(--bad)" : "var(--c5)";
      meterEls[i].row.querySelector(".bar").setAttribute("aria-label", `${METERS[i]}: ${v} out of 100`);
    });
    $("dial-verdict").textContent = ""; $("dial-verdict").className = "verdict";
    dialView.redraw();
  }
  $("dial-check").addEventListener("click", () => {
    const lv = +dial.range.value, i = +dial.task.value, j = JOBS[i];
    const v = $("dial-verdict");
    if (lv === j.need) { v.className = "verdict good"; v.textContent = `✓ Just right. ${j.just}`; dial.solved.add(i); }
    else if (lv < j.need) { v.className = "verdict bad"; v.textContent = `✗ Too little. ${j.under}`; }
    else { v.className = "verdict meh"; v.textContent = `△ Overkill. ${j.over}`; }
    paintTicks();
    L.challenge(dial.chal, dial.solved.size === JOBS.length);
  });
  dial.range.addEventListener("input", updateDial);
  dial.task.addEventListener("change", updateDial);

  const dialView = L.canvas(dial.canvas, (ctx, w, h, c) => {
    const lv = +dial.range.value;
    const narrow = w < 520;
    const fs = narrow ? 11 : 12.5;
    const bh = 42;
    ctx.fillStyle = c.accent; ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.font = `700 ${narrow ? 12 : 13.5}px ${c.font}`;
    ctx.fillText(`Level ${LEVELS[lv].name}`, 12, 10);
    if (lv <= 1) {
      const items = lv === 0
        ? [["🙋 User", "request"], ["💬 LLM", "one call"], ["📄 Reply", ""]]
        : [["🙋 User", "request"], ["💬 LLM", "step 1"], ["⚙️ Code", "check"], ["💬 LLM", "step 2"], ["📄 Reply", ""]];
      const n = items.length, gap = narrow ? 14 : 26, pad = 12;
      const bw = Math.min(130, (w - 2 * pad - gap * (n - 1)) / n);
      const total = n * bw + (n - 1) * gap, x0 = (w - total) / 2 + bw / 2, y = h * 0.48;
      items.forEach((it, i) => {
        const x = x0 + i * (bw + gap);
        if (i > 0) arrow(ctx, x - bw / 2 - gap + 2, y, x - bw / 2 - 2, y, c.muted);
        const llm = it[0].includes("LLM");
        box(ctx, c, x, y, bw, bh, it[0], it[1], { fill: llm ? c.accentSoft : c.surface2, stroke: llm ? c.accent : c.line, size: fs, subSize: narrow ? 9.5 : 10.5 });
      });
      ctx.fillStyle = c.ink2; ctx.textAlign = "center"; ctx.font = `${narrow ? 11 : 12.5}px ${c.font}`;
      ctx.fillText(lv === 0 ? "One prompt in, one reply out. No tools, no loop." : "Your code fixes the order. Same path every run.", w / 2, h * 0.48 + bh / 2 + 28);
      return;
    }
    // agent levels
    const bwS = narrow ? 62 : 96;
    const y = h * 0.3;
    const ux = 8 + bwS / 2, rx = w - 8 - bwS / 2, lx = w / 2;
    const lw = narrow ? 92 : 130;
    box(ctx, c, ux, y, bwS, bh, "🙋 User", "", { size: fs });
    box(ctx, c, rx, y, bwS, bh, "📄 Reply", "", { size: fs });
    box(ctx, c, lx, y, lw, bh, "💬 LLM", "chooses next step", { fill: c.accentSoft, stroke: c.accent, size: fs, subSize: narrow ? 9.5 : 10.5 });
    arrow(ctx, ux + bwS / 2 + 2, y, lx - lw / 2 - 2, y, c.muted);
    arrow(ctx, lx + lw / 2 + 2, y, rx - bwS / 2 - 2, y, c.good);
    // loop to tools
    const ty = h * 0.76;
    const readX = lv === 3 ? lx - (narrow ? 70 : 110) : lx;
    const tw = narrow ? 118 : 170;
    box(ctx, c, readX, ty, tw, bh, "🔎 Read tools", narrow ? "buses · weather" : "search_buses · get_weather", { size: fs, subSize: narrow ? 9.5 : 10.5 });
    // call (blue) and result (green) arrows between the LLM box and a tool box
    const link = (tx, viaGate) => {
      const top = y + bh / 2 + 2, bot = ty - bh / 2 - 2;
      const sx = lx + (tx - lx) * 0.3;
      if (viaGate) {
        const gx = (sx + tx) / 2 - 12, gy = (top + bot) / 2;
        arrow(ctx, sx - 8, top, gx - 6, gy - 11, c.c1);
        arrow(ctx, gx, gy + 12, tx - 8, bot, c.c1);
        ctx.fillStyle = c.c5; ctx.beginPath(); ctx.arc(gx, gy, 11, 0, Math.PI * 2); ctx.fill();
        ctx.font = `700 11px ${c.font}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("✋", gx, gy + 1);
        ctx.fillStyle = c.ink2; ctx.textAlign = "left"; ctx.font = `${narrow ? 10 : 11.5}px ${c.font}`;
        ctx.fillText(narrow ? "approve" : "human approves", gx + 15, gy);
      } else arrow(ctx, sx - 8, top, tx - 8, bot, c.c1);
      arrow(ctx, tx + (viaGate ? 14 : 8), bot, sx + (viaGate ? 14 : 8), top, c.c3);
    };
    link(readX, false);
    if (lv === 3) {
      const ax = lx + (narrow ? 70 : 110);
      box(ctx, c, ax, ty, tw, bh, "💳 Action tools", narrow ? "book · pay" : "book_seat · pay_bkash", { fill: L.alpha(c.bad, 0.1), stroke: c.bad, size: fs, subSize: narrow ? 9.5 : 10.5 });
      link(ax, true);
    }
    ctx.fillStyle = c.muted; ctx.textAlign = "center"; ctx.font = `${narrow ? 10 : 11.5}px ${c.font}`;
    ctx.fillText("loop until done or stopped", lv === 3 ? readX : lx + (narrow ? 0 : 0), ty + bh / 2 + 16);
  });

  paintTicks();
  updateDial();
})();
