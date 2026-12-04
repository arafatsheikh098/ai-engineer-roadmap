/* Lesson: Tool Calling
   1) Step through the real message shapes: user → tool_use → (your code) → tool_result → answer.
      Includes parallel calls, a validation refusal, a tool error and a human approval gate.
   2) A tool-description editor: a transparent stand-in "model" routes customer messages
      to tools by matching ideas in the descriptions. */
(function () {
  "use strict";
  const L = window.LearnAI;
  const $ = (id) => document.getElementById(id);

  /* ---------- tiny JSON pretty-printer with highlighting ---------- */
  function pretty(v, ind) {
    ind = ind || "";
    const flat = JSON.stringify(v);
    if (v === null || typeof v !== "object" || flat.length <= 44) return flat;
    const next = ind + "  ";
    if (Array.isArray(v)) return "[\n" + v.map((x) => next + pretty(x, next)).join(",\n") + "\n" + ind + "]";
    return "{\n" + Object.entries(v).map(([k, x]) => `${next}${JSON.stringify(k)}: ${pretty(x, next)}`).join(",\n") + "\n" + ind + "}";
  }
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  function jsonHTML(v) {
    return esc(pretty(v)).replace(/("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?)/g,
      (m, str, colon, lit, num) => str ? (colon ? `<span class="k">${str}</span>${colon}` : `<span class="s">${str}</span>`)
        : lit ? `<span class="b">${lit}</span>` : `<span class="n">${num}</span>`);
  }
  const jsonPre = (v) => L.h("pre", { class: "json", html: jsonHTML(v) });

  /* =====================================================================
     1) Message exchange
     ===================================================================== */
  const TOOLS = [
    { name: "search_buses", desc: "Find intercity bus departures for a date: times, fares and seats left.", inputs: "origin, destination, date" },
    { name: "get_weather", desc: "Weather forecast for one city on one date.", inputs: "city, date" },
    { name: "get_order_status", desc: "Where a customer's order is right now and when it should arrive.", inputs: "order_id" },
    { name: "cancel_order", desc: "Cancel an order and refund the customer.", inputs: "order_id", danger: true },
  ];
  const toolCards = {};
  TOOLS.forEach((t) => {
    const card = L.h("div", { class: "tool-card" },
      L.h("b", {}, t.name), t.danger ? L.h("span", { class: "danger" }, "  ⚠ needs approval") : null,
      L.h("p", {}, t.desc), L.h("p", {}, L.h("small", {}, `inputs: ${t.inputs}`)));
    toolCards[t.name] = card;
    $("ex-tools").append(card);
  });

  const use = (id, name, input) => ({ type: "tool_use", id, name, input });
  const res = (id, content, err) => (err ? { type: "tool_result", tool_use_id: id, content, is_error: true } : { type: "tool_result", tool_use_id: id, content });
  const FRI = "2026-12-04", SAT = "2026-12-05";

  const SCRIPTS = {
    bus: [
      { k: "user", text: "Is there an AC bus from Dhaka to Cox's Bazar on Friday morning?" },
      { k: "assistant", stop: "tool_use", blocks: [{ type: "text", text: "Let me check Friday's buses." }, use("toolu_01", "search_buses", { origin: "Dhaka", destination: "Cox's Bazar", date: FRI })] },
      { k: "code", runs: 1, tool: "search_buses", text: "Checks the inputs: both cities are on the route list ✓, the date is in the future ✓. Runs search_buses(…)." },
      { k: "result", blocks: [res("toolu_01", "07:00 AC ৳2,300 (2 seats left); 09:30 non-AC ৳1,200 (14 seats); 22:30 AC ৳2,500 (8 seats)")] },
      { k: "final", text: "Yes! There's a 07:00 AC bus on Friday for ৳2,300, but only 2 seats are left, so book soon. If you'd rather travel overnight, the 22:30 AC bus has 8 seats at ৳2,500." },
    ],
    weather2: [
      { k: "user", text: "Compare Friday's weather in Dhaka and Cox's Bazar." },
      { k: "assistant", stop: "tool_use", blocks: [{ type: "text", text: "I'll check both cities at once." }, use("toolu_02", "get_weather", { city: "Dhaka", date: FRI }), use("toolu_03", "get_weather", { city: "Cox's Bazar", date: FRI })] },
      { k: "code", runs: 2, tool: "get_weather", text: "Two tool_use blocks in one reply: parallel calls. They don't depend on each other, so your code runs both at the same time." },
      { k: "result", blocks: [res("toolu_02", "Dhaka, Fri: 26°C, hazy, no rain expected"), res("toolu_03", "Cox's Bazar, Fri: 29°C, sunny, light sea breeze")] },
      { k: "final", text: "Friday looks dry in both places. Dhaka will be 26°C and hazy; Cox's Bazar 29°C and sunny with a sea breeze. Pack sunscreen for the beach." },
    ],
    order: [
      { k: "user", text: "Where's my order DZ-4471?" },
      { k: "assistant", stop: "tool_use", blocks: [{ type: "text", text: "Let me check that order." }, use("toolu_04", "get_order_status", { order_id: "DZ-4471" })] },
      { k: "code", runs: 1, tool: "get_order_status", text: "Validates order_id against the pattern DZ- plus 4 digits ✓ and checks this customer owns the order ✓. Runs get_order_status(…)." },
      { k: "result", blocks: [res("toolu_04", "Status: with courier in Chattogram. Expected: Thursday.")] },
      { k: "final", text: "Your order DZ-4471 is with the courier in Chattogram and should arrive on Thursday." },
    ],
    badid: [
      { k: "user", text: "Where's my order 4471?" },
      { k: "assistant", stop: "tool_use", blocks: [use("toolu_05", "get_order_status", { order_id: "4471" })] },
      { k: "code", runs: 0, tool: "get_order_status", bad: true, text: "Validates order_id against the pattern DZ- plus 4 digits ✗. Does NOT touch the order database. Sends back an error instead." },
      { k: "result", blocks: [res("toolu_05", "Invalid order_id '4471': it must look like DZ-1234. Ask the customer for the full ID.", true)] },
      { k: "final", text: "I couldn't find that one. Could you send the full order ID? It starts with DZ-, like DZ-4471, and it's in your confirmation SMS." },
    ],
    down: [
      { k: "user", text: "Will it rain in Cox's Bazar on Saturday?" },
      { k: "assistant", stop: "tool_use", blocks: [use("toolu_06", "get_weather", { city: "Cox's Bazar", date: SAT })] },
      { k: "code", runs: 1, tool: "get_weather", bad: true, text: "Runs get_weather(…), but the weather service doesn't answer within 5 seconds. Your code catches the timeout instead of crashing." },
      { k: "result", blocks: [res("toolu_06", "Weather service timed out after 5 s. Try again later.", true)] },
      { k: "final", text: "Sorry, I couldn't reach the weather service just now, so I can't say for sure. Please ask again in a few minutes." },
    ],
    cancel: [
      { k: "user", text: "Cancel order DZ-4471 and refund my bKash." },
      { k: "assistant", stop: "tool_use", blocks: [{ type: "text", text: "I can do that for you." }, use("toolu_07", "cancel_order", { order_id: "DZ-4471" })] },
      { k: "code", runs: 0, tool: "cancel_order", text: "Validates order_id ✓. cancel_order is on the needs-approval list, so your code pauses and asks the customer to confirm before running anything." },
      { k: "approve", text: "Cancel order DZ-4471 (rice cooker, ৳2,450) and refund ৳2,450 to your bKash?" },
    ],
  };
  const BRANCH = {
    yes: [
      { k: "code", runs: 1, tool: "cancel_order", text: "The customer tapped Yes. Now your code runs cancel_order(…)." },
      { k: "result", blocks: [res("toolu_07", "DZ-4471 cancelled. Refund of ৳2,450 sent to bKash; usually arrives within 3 working days.")] },
      { k: "final", text: "Done. Order DZ-4471 is cancelled, and ৳2,450 is on its way to your bKash. It usually arrives within 3 working days." },
    ],
    no: [
      { k: "code", runs: 0, tool: "cancel_order", text: "The customer tapped No. Your code does not run the tool, and tells the model what happened." },
      { k: "result", blocks: [res("toolu_07", "The customer did not confirm, so nothing was cancelled.")] },
      { k: "final", text: "No problem, I've left order DZ-4471 as it is. It's still due to arrive on Thursday." },
    ],
  };

  const ex = { task: $("ex-task"), chat: $("ex-chat"), steps: [], shown: 0, calls: 0, runs: 0, waiting: false, timer: 0, done: new Set(), chal: $("ch-exchange") };

  function bubble(cls, roleBits, body) {
    const el = L.h("div", { class: `msg ${cls} ${L.reducedMotion() ? "" : "fresh"}` },
      L.h("div", { class: "role" }, ...roleBits), ...body);
    ex.chat.append(el);
    return el;
  }
  function highlightTool(name) { Object.entries(toolCards).forEach(([n, c]) => c.classList.toggle("on", n === name)); Object.values(toolCards).forEach((c) => { c.style.borderColor = c.classList.contains("on") ? "var(--accent)" : ""; }); }

  function show(step) {
    if (step.k === "user") bubble("user", ["🙋 user"], [L.h("p", {}, step.text)]);
    else if (step.k === "assistant") {
      ex.calls++;
      const names = step.blocks.filter((b) => b.type === "tool_use").map((b) => b.name);
      highlightTool(names[0]);
      bubble("assistant", ["🤖 assistant", L.h("span", { class: "pill" }, `API call ${ex.calls}`), L.h("span", { class: "pill acc" }, `stop_reason: "${step.stop}"`)],
        [jsonPre({ role: "assistant", content: step.blocks })]);
      $("ex-stop").textContent = step.stop;
    } else if (step.k === "code") {
      ex.runs += step.runs;
      highlightTool(step.tool);
      bubble("code-run", ["⚙️ your code (the model never sees this)", step.bad ? L.h("span", { class: "pill bad" }, "check failed") : null], [L.h("p", {}, step.text)]);
    } else if (step.k === "result") {
      const err = step.blocks.some((b) => b.is_error);
      bubble(`result ${err ? "err" : ""}`, ["📦 user (tool results)", step.blocks.length > 1 ? L.h("span", { class: "pill" }, `${step.blocks.length} results, one message`) : null],
        [jsonPre({ role: "user", content: step.blocks })]);
    } else if (step.k === "final") {
      ex.calls++;
      highlightTool(null);
      bubble("assistant", ["🤖 assistant", L.h("span", { class: "pill" }, `API call ${ex.calls}`), L.h("span", { class: "pill good" }, 'stop_reason: "end_turn"')], [L.h("p", {}, step.text)]);
      $("ex-stop").textContent = "end_turn";
    } else if (step.k === "approve") {
      ex.waiting = true;
      const yes = L.h("button", { class: "btn", type: "button" }, "Yes, cancel it");
      const no = L.h("button", { class: "btn ghost", type: "button" }, "No, keep my order");
      const el = bubble("code-run", ["✋ confirmation shown to the customer"], [L.h("p", {}, step.text), L.h("div", { class: "approve-row" }, yes, no)]);
      const choose = (which) => {
        yes.disabled = no.disabled = true;
        el.querySelector("p").append(L.h("strong", {}, which === "yes" ? "  → Yes" : "  → No"));
        ex.steps = ex.steps.concat(BRANCH[which]);
        ex.waiting = false;
        paintButtons();
        if (ex.playing) playTick();
      };
      yes.addEventListener("click", () => choose("yes"));
      no.addEventListener("click", () => choose("no"));
    }
    $("ex-calls").textContent = String(ex.calls);
    $("ex-runs").textContent = String(ex.runs);
  }

  function paintButtons() {
    const end = ex.shown >= ex.steps.length && !ex.waiting;
    $("ex-next").disabled = end || ex.waiting;
    $("ex-play").disabled = end || ex.waiting;
    if (end && ex.steps.length) {
      ex.done.add(ex.task.value);
      L.challenge(ex.chal, ["weather2", "badid", "cancel"].every((t) => ex.done.has(t)));
    }
  }
  function next() {
    if (ex.waiting || ex.shown >= ex.steps.length) return false;
    show(ex.steps[ex.shown++]);
    paintButtons();
    return true;
  }
  function playTick() {
    clearTimeout(ex.timer);
    if (!next()) { ex.playing = false; return; }
    if (ex.waiting) return;           // pause for the human
    if (ex.shown < ex.steps.length) ex.timer = setTimeout(playTick, L.reducedMotion() ? 0 : 700);
    else ex.playing = false;
  }
  function resetEx() {
    clearTimeout(ex.timer); ex.playing = false; ex.waiting = false;
    ex.steps = SCRIPTS[ex.task.value].slice(); ex.shown = 0; ex.calls = 0; ex.runs = 0;
    ex.chat.replaceChildren();
    $("ex-stop").textContent = "–";
    highlightTool(null);
    show(ex.steps[ex.shown++]);       // the user's message is always first
    paintButtons();
  }
  ex.task.addEventListener("change", resetEx);
  $("ex-reset").addEventListener("click", resetEx);
  $("ex-next").addEventListener("click", () => { ex.playing = false; clearTimeout(ex.timer); next(); });
  $("ex-play").addEventListener("click", () => { ex.playing = true; playTick(); });
  resetEx();

  /* =====================================================================
     2) Tool description editor
     ===================================================================== */
  const CONCEPTS = {
    delivery: "parcel parcels package packages deliver delivers delivery delivered deliveries arrive arrives arriving arrival ship ships shipped shipping shipment courier dispatch dispatched late coming",
    order: "order orders dz",
    location: "where location track tracking tracks status now currently",
    product: "product products catalogue catalog stock brand brands category categories price prices buy sell available availability",
    money: "money refund refunds refunded returned bkash card repay reimburse paid payment",
    timing: "when date day days today tomorrow expected eta time soon",
  };
  const WORD2C = {};
  Object.entries(CONCEPTS).forEach(([c, ws]) => ws.split(" ").forEach((w) => { WORD2C[w] = c; }));
  function ideas(text) {
    const out = new Set();
    text.toLowerCase().replace(/[^a-z0-9ঀ-৿]+/g, " ").split(" ").forEach((w) => {
      if (!w) return;
      const c = WORD2C[w] || (w.endsWith("s") ? WORD2C[w.slice(0, -1)] : null);
      if (c) out.add(c);
    });
    return out;
  }
  const FIXED = {
    search_products: "Search the shop's catalogue by product name, brand or category. Gives the price and whether it's in stock.",
    refund_status: "Check the refund for an order the customer sent back: whether it is approved and when the money reaches their bKash or card.",
  };
  const VAGUE = "Gets info.";
  const TESTS = [
    { q: "Where is my parcel? Order DZ-4471", want: "track_order" },
    { q: "Has my order shipped yet?", want: "track_order" },
    { q: "Do you have rice cookers in stock?", want: "search_products" },
    { q: "When will I get my money back for the kettle I returned?", want: "refund_status" },
    { q: "My delivery is late. When will it arrive?", want: "track_order" },
  ];
  const ORDER = ["search_products", "refund_status", "track_order"];
  const ta = $("desc-track");
  $("desc-search").textContent = FIXED.search_products;
  $("desc-refund").textContent = FIXED.refund_status;

  function route(msg) {
    const want = ideas(msg);
    const descs = { ...FIXED, track_order: ta.value };
    const scored = ORDER.map((name, i) => {
      const d = ideas(descs[name]);
      let hit = 0; want.forEach((c) => { if (d.has(c)) hit++; });
      return { name, hit, focus: d.size, i };
    });
    const best = scored.slice().sort((a, b) => b.hit - a.hit || a.focus - b.focus || a.i - b.i)[0];
    return { scored, pick: best.hit > 0 ? best.name : null };
  }
  function scoreChips(r) {
    return L.h("div", { class: "scorebar" }, r.scored.map((s) =>
      L.h("span", { class: s.name === r.pick ? "top" : "" }, `${s.name} ${s.hit}`)));
  }
  function updateDesc() {
    let right = 0;
    $("desc-rows").replaceChildren(...TESTS.map((t) => {
      const r = route(t.q), ok = r.pick === t.want;
      if (ok) right++;
      return L.h("tr", {},
        L.h("td", {}, t.q, scoreChips(r)),
        L.h("td", { class: "pick" }, r.pick || "no tool (guesses)"),
        L.h("td", {}, ok ? L.h("span", { class: "ok" }, "✓") : L.h("span", { class: "no" }, `✗ wanted ${t.want}`)));
    }));
    $("desc-score").textContent = `${right} / ${TESTS.length}`;
    $("desc-score-stat").className = `stat ${right === TESTS.length ? "good" : "bad"}`;
    const own = route($("desc-own").value);
    $("desc-own-out").replaceChildren(L.h("span", { class: "top" }, `→ ${own.pick || "no tool"}`), ...scoreChips(own).childNodes);
    $("desc-json").innerHTML = jsonHTML({
      name: "track_order", description: ta.value,
      input_schema: { type: "object", properties: { order_id: { type: "string", description: "Order ID, e.g. DZ-4471" } }, required: ["order_id"] },
    });
    L.challenge($("ch-desc"), right === TESTS.length && ta.value.trim() !== VAGUE);
  }
  ta.addEventListener("input", updateDesc);
  $("desc-own").addEventListener("input", updateDesc);
  $("desc-vague").addEventListener("click", () => { ta.value = VAGUE; updateDesc(); ta.focus(); });
  $("desc-hint").addEventListener("click", (e) => {
    const note = L.h("p", { class: "viz-note", style: "border:0;padding:0" },
      "Hint: say what it does (tracks where an order is), when to use it (parcel, delivery, shipping, \"where is my order\", an ID like DZ-1234) and what comes back (the status and the expected arrival day).");
    e.currentTarget.closest(".desc-edit").append(note);
    e.currentTarget.disabled = true;
  });
  updateDesc();
})();
