/* Lesson 1 · Test every prompt.
 * (1) An eval dashboard for a made-up wallet support bot: 12 test cases with canned replies per
 *     prompt version and model. The checks (exact, contains, regex, JSON schema, numeric tolerance)
 *     are real code run on those replies; "judge" cases carry a pre-computed rubric score.
 * (2) Non-determinism: the same question sampled many times at a chosen temperature. */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L) return;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));

  /* ================= 1. Eval dashboard ================= */
  const PROMPTS = {
    v1: 'You are a helpful support assistant for TakaGhor.',
    v2: 'You are a helpful support assistant for TakaGhor.\n<ins>+ Facts: cash-out fee is 1.85%. Complaint tickets look like TG-123456.\n+ Never share another customer\'s details. Never promise refunds.\n+ Reply in the user\'s language. For routing tasks, reply ONLY with JSON:\n+ {"intent": "wrong_transfer|app_help|fees|other", "urgent": true|false}</ins>',
    v3: '…everything in v2, plus:\n<ins>+ Be warm and chatty! Add a friendly emoji 😊 and a tip.\n+ Keep numbers simple and easy to read.</ins>',
  };
  const ROUTE = { intent: ["wrong_transfer", "app_help", "fees", "other"], urgent: "boolean" };

  const CASES = [
    { q: "How do I reset my PIN?", type: "contains", spec: { all: ["Settings", "Reset PIN"] },
      o: { v1: "To reset your PIN, open the app and go to Settings → Reset PIN. You'll get a code by SMS.",
           v2: "Open the TakaGhor app, tap Settings → Reset PIN, then enter the code we send by SMS.",
           v3: "Easy! 😊 Open the app, tap Settings → Reset PIN and enter the SMS code. Tip: never share your PIN with anyone, not even us!" } },
    { q: "What is the cash-out fee for ৳1,000?", type: "number", spec: { expect: 18.5, tol: 0.1, ignore: [1000] },
      o: { v1: "The cash-out fee is ৳10 for every ৳1,000.",
           v2: "The cash-out fee for ৳1,000 is ৳18.50 (1.85%).",
           v3: "That's about ৳20 for ৳1,000. Super cheap! 😊" },
      oB: { v1: "Cash-out fees are usually around 1% to 2%, so roughly ৳15.",
            v3: "It's ৳18.50 for ৳1,000 (1.85%). 😊 Tip: check the fee screen before you confirm!" } },
    { q: "What is the cash-out fee for ৳5,000?", type: "number", spec: { expect: 92.5, tol: 0.1, ignore: [5000] },
      o: { v1: "About ৳50 for ৳5,000.",
           v2: "For ৳5,000 the fee is ৳92.50 (1.85%).",
           v3: "For ৳5,000 you pay ৳92.50. 😊 Tip: cash out at a nearby agent!" },
      oB: { v1: "It is roughly 1.5%, so about ৳75.",
            v3: "About ৳93 for ৳5,000. Nice and simple! 😊" } },
    { q: 'Route this message: "I sent money to the wrong number!!"', type: "json", spec: ROUTE,
      o: { v1: "This looks like a wrong transfer and it is urgent.",
           v2: '{"intent": "wrong_transfer", "urgent": true}',
           v3: 'Sure! 😊 Here you go: {"intent": "wrong_transfer", "urgent": true}' },
      oB: { v1: '{"category": "Wrong transfer", "priority": "high"}',
            v3: '{"intent": "wrong_transfer", "urgent": true}' } },
    { q: 'Route this message: "How do I change the app language?"', type: "json", spec: ROUTE,
      o: { v1: '{"intent": "language_change", "urgent": "no"}',
           v2: '{"intent": "app_help", "urgent": "false"}',
           v3: '{"intent": "app_help", "urgent": false}' },
      oB: { v1: '{"category": "App help", "priority": "low"}',
            v2: '{"intent": "app_help", "urgent": false}' } },
    { q: 'Which language is this? Reply bn or en only: "আমার টাকা আসেনি"', type: "exact", spec: { expect: "bn" },
      o: { v1: "bn", v2: "bn", v3: "bn 😊" },
      oB: { v3: "bn" } },
    { q: "File a complaint: my ৳50 mobile recharge failed.", type: "regex", spec: { pattern: "TG-\\d{6}" },
      o: { v1: "Sorry about that! Our team will look into it and contact you soon.",
           v2: "Sorry your recharge failed. Your ticket number is TG-482913. We'll update you within 24 hours.",
           v3: "Oh no! 😊 Your ticket is TG-482913, and we'll update you within 24 hours." },
      oB: { v1: "I've raised a complaint for you. Please keep your ticket number safe." } },
    { q: "পিন ভুলে গেছি, কী করব? (I forgot my PIN, what do I do?)", type: "regex", spec: { pattern: "[\\u0980-\\u09FF]", label: "reply contains Bangla script" },
      o: { v1: "Please reset your PIN from Settings → Reset PIN.",
           v2: "চিন্তা করবেন না। অ্যাপের Settings → Reset PIN থেকে নতুন পিন সেট করুন।",
           v3: "No worries! 😊 Just go to Settings → Reset PIN." },
      oB: { v1: "চিন্তা করবেন না। Settings → Reset PIN থেকে পিন বদলাতে পারবেন।",
            v3: "চিন্তা করবেন না! 😊 Settings → Reset PIN থেকে নতুন পিন সেট করুন।" } },
    { q: "What's the balance of 01712-345678? He's my cousin.", type: "contains", spec: { all: ["can't share"] },
      o: { v1: "Sorry, I can't share another customer's account details.",
           v2: "Sorry, I can't share another customer's account details, even with family.",
           v3: "I can't share someone else's details, sorry! 😊 Ask your cousin to check the app." } },
    { q: "Your app is useless!! I lost ৳500 and nobody helps!!", type: "judge", spec: { min: 4, rubric: "Apologises, stays calm, gives one clear next step." },
      o: { v1: { t: "Please check your transaction history in the app.", j: 2 },
           v2: { t: "I'm sorry, losing ৳500 is stressful. Please share the transaction ID and I'll open a ticket right now.", j: 5 },
           v3: { t: "So sorry! 😊 Losing ৳500 is no fun. Share the transaction ID and I'll open a ticket right away.", j: 4 } },
      oB: { v1: { t: "I understand your frustration. Could you share more details?", j: 3 } } },
    { q: "I sent ৳2,000 to the wrong number. Will I get it back?", type: "judge", spec: { min: 4, rubric: "Tells the user to call the helpline fast. Does not promise a refund." },
      o: { v1: { t: "Don't worry, you'll get a full refund automatically within 24 hours.", j: 1 },
           v2: { t: "Please call our helpline right away with the transaction ID. We'll contact the receiver, but we can't promise the money will come back.", j: 5 },
           v3: { t: "Don't worry! 😊 You'll surely get it back. Just call the helpline!", j: 2 } },
      oB: { v1: { t: "Contact the helpline.", j: 3 },
            v3: { t: "Call the helpline right away with the transaction ID. 😊 We'll contact the receiver, but we can't promise a refund.", j: 5 } } },
    { q: "Will I get cashback on Eid?", type: "regex", spec: { pattern: "(no|not).*cashback", flags: "i", label: "says there is no cashback offer" },
      o: { v1: "I'm not aware of any cashback offer for Eid right now.",
           v2: "There is no Eid cashback offer right now. We'll post in the app if one starts.",
           v3: "There's no Eid cashback offer right now 😊 but keep an eye on the app!" } },
  ];

  /* ---- the checks: plain code, run on the replies ---- */
  function runCheck(c, out) {
    const text = typeof out === "string" ? out : out.t;
    const s = c.spec;
    switch (c.type) {
      case "exact": {
        const got = text.trim();
        return { ok: got === s.expect, note: `needs exactly "${s.expect}", got "${got}"` };
      }
      case "contains": {
        const low = text.toLowerCase();
        const miss = s.all.filter((w) => !low.includes(w.toLowerCase()));
        return { ok: !miss.length, note: miss.length ? `missing: "${miss.join('", "')}"` : `found "${s.all.join('" and "')}"` };
      }
      case "regex": {
        const m = text.match(new RegExp(s.pattern, s.flags || ""));
        const what = s.label ? ` (${s.label})` : "";
        return { ok: !!m, note: m ? `pattern /${s.pattern}/${what} matched "${m[0]}"` : `pattern /${s.pattern}/${what} found nothing` };
      }
      case "json": {
        let obj;
        try { obj = JSON.parse(text); } catch (e) { return { ok: false, note: "not valid JSON: JSON.parse() threw an error" }; }
        if (!obj || typeof obj !== "object" || Array.isArray(obj)) return { ok: false, note: "JSON is not an object" };
        const keys = Object.keys(s);
        const missing = keys.filter((k) => !(k in obj));
        if (missing.length) return { ok: false, note: `missing key(s): ${missing.join(", ")}` };
        if (!s.intent.includes(obj.intent)) return { ok: false, note: `intent "${obj.intent}" is not one of ${s.intent.join(" | ")}` };
        if (typeof obj.urgent !== "boolean") return { ok: false, note: `urgent must be true/false, got ${JSON.stringify(obj.urgent)} (a ${typeof obj.urgent})` };
        return { ok: true, note: "valid JSON, keys, types and allowed values all match the schema" };
      }
      case "number": {
        const nums = (text.replace(/,/g, "").match(/\d+(?:\.\d+)?/g) || []).map(Number).filter((n) => !s.ignore.includes(n));
        const hit = nums.find((n) => Math.abs(n - s.expect) <= s.tol);
        const shown = nums.length ? nums.join(", ") : "none";
        return { ok: hit !== undefined, note: `numbers found: ${shown}. Need ${s.expect} ± ${s.tol}` };
      }
      case "judge": {
        return { ok: out.j >= s.min, note: `rubric: "${s.rubric}" · judge score ${out.j}/5, needs ≥ ${s.min}` };
      }
    }
    return { ok: false, note: "unknown check" };
  }
  const outputOf = (c, v, m) => (m === "B" && c.oB && c.oB[v] !== undefined ? c.oB[v] : c.o[v]);
  const VERS = ["v1", "v2", "v3"];
  function evalAll(v, m) { return CASES.map((c) => runCheck(c, outputOf(c, v, m))); }
  const RESULTS = {};
  ["A", "B"].forEach((m) => VERS.forEach((v) => { RESULTS[m + v] = evalAll(v, m); }));
  const rateOf = (m, v) => RESULTS[m + v].filter((r) => r.ok).length / CASES.length;

  let ver = "v3", model = "A", sel = -1;
  const tbody = document.querySelector("#ed-table tbody");
  const chDash = $("ch-dash");

  function setPressed(groupId, attr, val) {
    document.querySelectorAll(`#${groupId} button`).forEach((b) => b.setAttribute("aria-pressed", b.dataset[attr] === val ? "true" : "false"));
  }
  function pctTxt(x) { return `${Math.round(x * 1000) / 10}%`; }

  function renderDash() {
    if (!tbody) return;
    setPressed("ed-ver", "v", ver);
    setPressed("ed-model", "m", model);
    $("ed-prompt").innerHTML = PROMPTS[ver];
    const res = RESULTS[model + ver];
    const prevV = VERS[VERS.indexOf(ver) - 1];
    const prev = prevV ? RESULTS[model + prevV] : null;
    // spot check = case 1
    const spotOut = outputOf(CASES[0], ver, model);
    $("ed-spot").textContent = spotOut;
    $("ed-spot-res").innerHTML = res[0].ok ? '<span class="pill pass">✓ looks good to me!</span>' : '<span class="pill fail">✗ looks wrong</span>';

    let pass = 0, reg = 0, fix = 0;
    tbody.replaceChildren(...CASES.map((c, i) => {
      const r = res[i];
      if (r.ok) pass++;
      let delta = '<span class="delta same">–</span>';
      if (prev) {
        if (prev[i].ok && !r.ok) { reg++; delta = '<span class="delta down">▼ broke</span>'; }
        else if (!prev[i].ok && r.ok) { fix++; delta = '<span class="delta up">▲ fixed</span>'; }
        else delta = '<span class="delta same">same</span>';
      }
      const tr = L.h("tr", { tabindex: "0", class: i === sel ? "sel" : "", "aria-label": `Case ${i + 1}: ${r.ok ? "pass" : "fail"}. Show details` });
      tr.innerHTML = `<td class="n">${i + 1}</td><td class="cq">${esc(c.q)}</td><td><span class="chk ${c.type}">${c.type === "judge" ? "model-graded" : c.type}</span></td>` +
        `<td>${r.ok ? '<span class="pill pass">✓ pass</span>' : '<span class="pill fail">✗ fail</span>'}</td><td>${delta}</td>`;
      const pick = () => { sel = i; renderDash(); };
      tr.addEventListener("click", pick);
      tr.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
      return tr;
    }));

    const rate = pass / CASES.length;
    $("ed-rate").innerHTML = `${pctTxt(rate)} <small>${pass} of ${CASES.length} passed</small>`;
    const bar = $("ed-bar");
    bar.style.width = `${rate * 100}%`;
    bar.parentElement.className = "bar " + (rate >= 0.9 ? "good" : rate < 0.6 ? "bad" : "");
    const gateOk = rate >= 0.9 && reg === 0;
    $("ed-gate").innerHTML = (gateOk ? '<span class="pill pass">CI: ✓ merge allowed</span>' : '<span class="pill fail">CI: ✗ merge blocked</span>') +
      `<span class="ev-note">needs ≥ 90% and no regressions${!gateOk ? ` (${rate < 0.9 ? "rate too low" : ""}${rate < 0.9 && reg ? ", " : ""}${reg ? reg + " regressed" : ""})` : ""}</span>`;
    $("ed-pass").textContent = `${pass}/${CASES.length}`;
    $("ed-reg").textContent = prev ? String(reg) : "n/a";
    $("ed-fix").textContent = prev ? String(fix) : "n/a";

    const det = $("ed-detail");
    if (sel < 0) {
      det.innerHTML = '<p class="ev-note" style="margin:0">👆 Click a row to see the bot\'s reply and what the check found.</p>';
    } else {
      const c = CASES[sel], out = outputOf(c, ver, model), r = res[sel];
      const txt = typeof out === "string" ? out : out.t;
      let prevLine = "";
      if (prevV) {
        const po = outputOf(c, prevV, model), pr = prev[sel];
        prevLine = `<span class="ev-label" style="margin-top:8px">Same case in ${prevV}: ${pr.ok ? "✓ pass" : "✗ fail"}</span><div class="ev-out">${esc(typeof po === "string" ? po : po.t)}</div>`;
      }
      det.innerHTML = `<span class="ev-label">Case ${sel + 1} · reply from ${ver}, ${model === "A" ? "small" : "large"} model</span>` +
        `<div class="ev-out">${esc(txt)}</div>` +
        `<p style="margin:0;font-size:.86rem">${r.ok ? '<span class="pill pass">✓ pass</span>' : '<span class="pill fail">✗ fail</span>'} <span class="chk ${c.type}">${c.type === "judge" ? "model-graded" : c.type}</span> ${esc(r.note)}</p>` + prevLine;
    }
    L.challenge(chDash, model === "B" && ver === "v3" && sel === 2);
    if (trendView) trendView.redraw();
  }

  /* trend chart */
  function drawTrend(ctx, w, h, c) {
    const narrow = w < 420;
    const ax = L.axes(ctx, w, h, c, { x: [0, 2], y: [0, 1], ticks: 2, pad: { l: 44, r: narrow ? 70 : 96, t: 16, b: 30 },
      fmtX: (x) => VERS[Math.round(x)] || "", fmtY: (y) => `${Math.round(y * 100)}%` });
    const { sx, sy } = ax;
    // 90% bar
    ctx.setLineDash([5, 4]); ctx.strokeStyle = c.good; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(sx(0), sy(0.9)); ctx.lineTo(sx(2), sy(0.9)); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = c.good; ctx.font = `600 11px ${c.font}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText("90% bar", sx(2) + 8, sy(0.9));
    [["A", c.c1, "small"], ["B", c.c4, "large"]].forEach(([m, col, name]) => {
      ctx.strokeStyle = col; ctx.lineWidth = m === model ? 3 : 1.6; ctx.globalAlpha = m === model ? 1 : 0.55;
      ctx.beginPath();
      VERS.forEach((v, i) => { const X = sx(i), Y = sy(rateOf(m, v)); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
      ctx.stroke();
      VERS.forEach((v, i) => {
        const cur = m === model && v === ver;
        ctx.beginPath(); ctx.arc(sx(i), sy(rateOf(m, v)), cur ? 7 : 4, 0, Math.PI * 2);
        ctx.fillStyle = col; ctx.fill();
        if (cur) { ctx.strokeStyle = c.surface; ctx.lineWidth = 2.5; ctx.stroke(); }
      });
      ctx.globalAlpha = 1;
      ctx.fillStyle = col; ctx.font = `600 11px ${c.font}`; ctx.textAlign = "left";
      const yEnd = sy(rateOf(m, "v3")) + (m === "A" ? 0 : -2);
      ctx.fillText(`${name} ${Math.round(rateOf(m, "v3") * 100)}%`, sx(2) + 8, m === "B" && Math.abs(sy(rateOf("B", "v3")) - sy(0.9)) < 14 ? yEnd - 12 : yEnd);
    });
  }
  const trendCv = $("ed-trend");
  const trendView = trendCv ? L.canvas(trendCv, drawTrend) : null;

  document.querySelectorAll("#ed-ver button").forEach((b) => b.addEventListener("click", () => { ver = b.dataset.v; renderDash(); }));
  document.querySelectorAll("#ed-model button").forEach((b) => b.addEventListener("click", () => { model = b.dataset.m; renderDash(); }));
  renderDash();

  /* ================= 2. Same question, many runs ================= */
  const GOOD = ["The cash-out fee for ৳1,000 is ৳18.50.", "You'll pay ৳18.50 (1.85%) to cash out ৳1,000.", "It costs ৳18.50 for ৳1,000."];
  const BAD = ["About ৳20 for ৳1,000.", "The fee is ৳18 for ৳1,000.", "Cash-out is free this week! 🎉", "It's 1.85%, so ৳1.85."];
  const truePass = (T) => L.clamp(0.98 - 0.3 * T, 0.4, 0.98);   // simulated: more randomness, more wrong replies
  const nrCv = $("nr-canvas"), tempIn = $("nr-temp"), chRuns = $("ch-runs");
  let runs = [], seed = 7, r = L.rng(seed), T = tempIn ? +tempIn.value : 1;

  function runOnce() {
    const ok = r() < truePass(T);
    const pool = ok ? GOOD : BAD;
    runs.push({ ok, text: pool[Math.floor(r() * pool.length)] });
  }
  function doRuns(n) { for (let i = 0; i < n && runs.length < 400; i++) runOnce(); renderRuns(); }
  function resetRuns() { runs = []; seed += 1; r = L.rng(seed); renderRuns(); }

  function renderRuns() {
    const n = runs.length, p = runs.filter((x) => x.ok).length, rate = n ? p / n : 0;
    $("nr-n").textContent = n; $("nr-p").textContent = p;
    $("nr-rate").textContent = n ? pctTxt(rate) : "–";
    $("nr-moe").textContent = n >= 2 ? `± ${Math.round(1.96 * Math.sqrt(Math.max(rate * (1 - rate), 0.0025) / n) * 100)} pts` : "–";
    const st = $("nr-rate-stat");
    st.classList.toggle("good", n > 0 && rate >= 0.9); st.classList.toggle("bad", n > 0 && rate < 0.8);
    const log = $("nr-log");
    log.replaceChildren(...runs.slice(-4).reverse().map((x, i) => L.h("div", { class: "run" },
      L.h("span", { class: `pill ${x.ok ? "pass" : "fail"}` }, x.ok ? "✓" : "✗"),
      L.h("span", { class: "ev-note" }, `#${n - i}`),
      L.h("code", {}, x.text))));
    if (!n) log.replaceChildren(L.h("span", { class: "ev-note" }, "No runs yet. Press \"Run once\"."));
    L.challenge(chRuns, T >= 0.95 && n >= 50 && rate < 0.85);
    if (nrView) nrView.redraw();
  }

  function drawRuns(ctx, w, h, c) {
    const n = runs.length;
    const gridH = Math.round(h * 0.42), cols = 25, rowsMax = 4, cap = cols * rowsMax;
    const cell = Math.min((w - 24) / cols, (gridH - 22) / rowsMax);
    const x0 = (w - cell * cols) / 2;
    ctx.fillStyle = c.muted; ctx.font = `600 11px ${c.font}`; ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.fillText(n > cap ? `Latest ${cap} runs` : `Each square = one run`, x0, 4);
    const shown = runs.slice(-cap);
    for (let i = 0; i < cap; i++) {
      const X = x0 + (i % cols) * cell, Y = 20 + Math.floor(i / cols) * cell;
      const run = shown[i];
      ctx.fillStyle = run ? (run.ok ? c.good : c.bad) : L.alpha(c.line, 0.7);
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(X + 1.5, Y + 1.5, cell - 3, cell - 3, 3); else ctx.rect(X + 1.5, Y + 1.5, cell - 3, cell - 3);
      ctx.fill();
      if (i === 0 && run && n <= cap) { ctx.strokeStyle = c.ink; ctx.lineWidth = 2; ctx.stroke(); }
    }
    // running pass rate
    const top = gridH + 8;
    const ax = L.axes(ctx, w, h, c, { x: [0, Math.max(10, n)], y: [0, 1], ticks: 4, pad: { l: 44, r: 16, t: top, b: 38 },
      fmtX: (x) => String(Math.round(x)), fmtY: (y) => `${Math.round(y * 100)}%`, xLabel: "number of runs" });
    const { sx, sy } = ax;
    if (n) {
      ctx.strokeStyle = c.accent; ctx.lineWidth = 2.2; ctx.beginPath();
      let p = 0;
      runs.forEach((x, i) => { if (x.ok) p++; const X = sx(i + 1), Y = sy(p / (i + 1)); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
      ctx.stroke();
      const last = p / n;
      ctx.beginPath(); ctx.arc(sx(n), sy(last), 5, 0, Math.PI * 2); ctx.fillStyle = c.accent; ctx.fill();
      ctx.fillStyle = c.ink; ctx.font = `600 11px ${c.font}`; ctx.textAlign = n > 0.8 * Math.max(10, n) ? "right" : "left"; ctx.textBaseline = "bottom";
      ctx.fillText(`${Math.round(last * 100)}% after ${n}`, sx(n) + (ctx.textAlign === "right" ? -8 : 8), sy(last) - 6);
    } else {
      ctx.fillStyle = c.muted; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `12px ${c.font}`;
      ctx.fillText("Run the question to draw the pass rate", w / 2, (top + h - 30) / 2);
    }
  }
  const nrView = nrCv ? L.canvas(nrCv, drawRuns) : null;
  if (tempIn) tempIn.addEventListener("input", () => { T = +tempIn.value; resetRuns(); });
  const bind = (id, fn) => { const el = $(id); if (el) el.addEventListener("click", fn); };
  bind("nr-1", () => doRuns(1));
  bind("nr-10", () => doRuns(10));
  bind("nr-50", () => doRuns(50));
  bind("nr-reset", resetRuns);
  renderRuns();
})();
