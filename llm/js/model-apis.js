/* Lesson: Model APIs.
   Viz 1: a request builder that shows the Messages API JSON body / Python call and a simulated
          (streamed) response with stop_reason, usage and cost at EXAMPLE prices.
   Viz 2: a rate-limit timeline: 12 requests in a burst against a token-bucket limiter, with
          different retry strategies. Everything here is simulated; no network calls. */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L) return;
  const get = (id) => document.getElementById(id);
  const set = (id, s) => { const el = get(id); if (el) el.textContent = s; };
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const est = (s) => Math.max(1, Math.ceil(s.length / 4));

  /* ===================== Viz 1: request builder ===================== */
  // Example prices only (made-up round numbers, $ per million tokens), plus illustrative speeds.
  const MODELS = {
    "claude-opus-5-5": { size: "large", inP: 7, outP: 35, ttft: 1.1, tps: 55 },
    "claude-sonnet-5-5": { size: "medium", inP: 2.5, outP: 12.5, ttft: 0.7, tps: 85 },
    "claude-haiku-5-5": { size: "small", inP: 0.6, outP: 3, ttft: 0.35, tps: 160 },
  };
  const SYSTEM = "You are a concise assistant for a Bangladeshi online shop.";
  const PRESETS = {
    explain: {
      msg: "Explain the monsoon in one sentence for a 12-year-old.",
      reply: {
        large: "The monsoon is Bangladesh's rainy season: from about June to October, warm, wet winds blow in from the Bay of Bengal and drop heavy rain almost every day.",
        medium: "The monsoon is the rainy season, when wet winds from the Bay of Bengal bring heavy rain to Bangladesh from about June to October.",
        small: "The monsoon is the season of heavy rain brought by wet winds from the sea, roughly June to October.",
      },
    },
    classify: {
      msg: "Classify this review as positive, negative or mixed: \"Fast delivery but 3 mangoes were squashed.\"",
      reply: { large: "Mixed: the customer is happy with the speed of delivery but unhappy that 3 mangoes were damaged.", medium: "Mixed. Fast delivery is a positive, squashed mangoes a negative.", small: "Mixed." },
      json: { label: "mixed" },
    },
    extract: {
      msg: "Extract the customer name, phone and order total from: \"Rina Akter, 01700-000123, ordered 3 kg Langra for 360 taka.\"",
      reply: { large: "Name: Rina Akter. Phone: 01700-000123. Order total: 360 taka.", medium: "Name: Rina Akter, phone: 01700-000123, total: 360 taka.", small: "Rina Akter, 01700-000123, 360 taka." },
      json: { name: "Rina Akter", phone: "01700-000123", total_taka: 360 },
    },
  };
  const SCHEMAS = {
    explain: { type: "object", properties: { answer: { type: "string" } }, required: ["answer"], additionalProperties: false },
    classify: { type: "object", properties: { label: { type: "string", enum: ["positive", "negative", "mixed"] } }, required: ["label"], additionalProperties: false },
    extract: { type: "object", properties: { name: { type: "string" }, phone: { type: "string" }, total_taka: { type: "integer" } }, required: ["name", "phone", "total_taka"], additionalProperties: false },
  };
  const ui = {
    model: get("api-model"), preset: get("api-msg"), sys: get("api-sys"), max: get("api-max"), stream: get("api-stream"), json: get("api-json"), temp: get("api-temp"),
    send: get("api-send"), code: get("api-code"), out: get("api-out"), events: get("api-events"), usage: get("api-usage"), chal: get("ch-api"), tabs: document.querySelectorAll("#api-tabs button"),
  };
  let tab = "json", timer = 0, touched = false;

  function cfg() {
    return { model: ui.model.value, preset: ui.preset.value, sys: ui.sys.checked, max: +ui.max.value, stream: ui.stream.checked, json: ui.json.checked, temp: ui.temp.checked };
  }
  function body(c) {
    const b = { model: c.model, max_tokens: c.max };
    if (c.sys) b.system = SYSTEM;
    b.messages = [{ role: "user", content: PRESETS[c.preset].msg }];
    if (c.temp) b.temperature = 0.2;
    if (c.json) b.output_config = { format: { type: "json_schema", schema: SCHEMAS[c.preset] } };
    if (c.stream) b.stream = true;
    return b;
  }
  function highlightJSON(obj) {
    return esc(JSON.stringify(obj, null, 2))
      .replace(/(&quot;|")([^"\n]*?)\1(\s*:)/g, '<span class="k">"$2"</span>$3')
      .replace(/:\s"([^"\n]*)"/g, ': <span class="s">"$1"</span>')
      .replace(/:\s(-?\d+(?:\.\d+)?|true|false)/g, ': <span class="n">$1</span>')
      .replace(/("temperature")/, '<span class="hl">$1</span>');
  }
  function pyStr(s) { return JSON.stringify(s); }
  function python(c) {
    const lines = ["import anthropic", "", "client = anthropic.Anthropic()  # reads ANTHROPIC_API_KEY from the environment", ""];
    const args = [`    model=${pyStr(c.model)},`, `    max_tokens=${c.max},`];
    if (c.sys) args.push(`    system=${pyStr(SYSTEM)},`);
    args.push(`    messages=[{"role": "user", "content": ${pyStr(PRESETS[c.preset].msg)}}],`);
    if (c.temp) args.push(`    temperature=0.2,  # ✗ current Claude models reject sampling parameters`);
    if (c.json) args.push(`    output_config={"format": {"type": "json_schema", "schema": SCHEMA}},`);
    if (c.json) lines.splice(3, 0, `SCHEMA = ${JSON.stringify(SCHEMAS[c.preset])}`.replace(/false/g, "False").replace(/true/g, "True"), "");
    if (c.stream) {
      lines.push("with client.messages.stream(", ...args, ") as stream:", "    for text in stream.text_stream:", "        print(text, end=\"\", flush=True)", "    final = stream.get_final_message()", "", "print(final.stop_reason, final.usage.input_tokens, final.usage.output_tokens)");
    } else {
      lines.push("response = client.messages.create(", ...args, ")", "", "for block in response.content:", "    if block.type == \"text\":", "        print(block.text)", "print(response.stop_reason, response.usage.input_tokens, response.usage.output_tokens)");
    }
    return lines.map((l) => esc(l).replace(/(#.*)$/, '<span class="c">$1</span>')).join("\n");
  }
  function renderCode() {
    const c = cfg();
    ui.code.innerHTML = tab === "json"
      ? `<span class="c">POST https://api.anthropic.com/v1/messages\nheaders: x-api-key: $ANTHROPIC_API_KEY · anthropic-version · content-type: application/json</span>\n\n` + highlightJSON(body(c))
      : python(c);
    ui.tabs.forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
  }
  function result(c) {
    const M = MODELS[c.model], P = PRESETS[c.preset];
    if (c.temp) return { error: true };
    let text = c.json ? JSON.stringify(P.json || { answer: P.reply[M.size] }) : P.reply[M.size];
    const inTok = 8 + est(P.msg) + (c.sys ? est(SYSTEM) : 0) + (c.json ? 40 + est(JSON.stringify(SCHEMAS[c.preset])) : 0);
    const fullOut = est(text) + 2;
    let stop = "end_turn", outTok = fullOut;
    if (fullOut > c.max) { stop = "max_tokens"; outTok = c.max; text = text.slice(0, Math.max(1, (c.max - 2) * 4)); }
    const cost = (inTok * M.inP + outTok * M.outP) / 1e6;
    const secs = M.ttft + outTok / M.tps;
    return { text, inTok, outTok, stop, cost, secs, ttft: M.ttft, jsonOk: c.json && stop === "end_turn" };
  }
  function chunksOf(text) { return text.match(/.{1,4}/gs) || []; }

  function send() {
    touched = true;
    clearInterval(timer);
    const c = cfg(), R = result(c);
    ui.events.replaceChildren();
    const ev = (name, detail) => ui.events.append(L.h("li", {}, L.h("b", {}, name), detail ? " " + detail : ""));
    ui.out.className = "stream-out";
    if (R.error) {
      ui.out.classList.add("err");
      ui.out.textContent = JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "(simulated) temperature is not supported for this model" } }, null, 2);
      ev("HTTP 400", "Bad Request: not retried, because the request itself is wrong");
      ui.usage.textContent = "No usage: the request was rejected before the model ran, so nothing is billed.";
      set("api-stop", "–"); set("api-cost", "–"); set("api-time", "–");
      return;
    }
    if (c.json) ui.out.classList.add("json");
    const finish = () => {
      ui.out.textContent = R.text;
      if (c.json) { let ok = true; try { JSON.parse(R.text); } catch (e) { ok = false; } if (!ok) ui.out.append(L.h("span", { class: "muted" }, "\n\n⚠ JSON cut off by max_tokens: json.loads() would fail.")); }
      if (c.stream) { ev("content_block_stop"); ev("message_delta", `stop_reason: "${R.stop}", usage.output_tokens: ${R.outTok}`); ev("message_stop"); }
      else ev("HTTP 200", `one complete message after ${R.secs.toFixed(2)} s (simulated)`);
      ui.usage.textContent = JSON.stringify({ stop_reason: R.stop, usage: { input_tokens: R.inTok, output_tokens: R.outTok } }, null, 2);
      set("api-stop", R.stop); set("api-cost", "$" + R.cost.toFixed(6)); set("api-time", `${R.ttft.toFixed(2)} s / ${R.secs.toFixed(2)} s`);
      const st = get("api-stop-stat"); if (st) { st.classList.toggle("good", R.stop === "end_turn"); st.classList.toggle("bad", R.stop !== "end_turn"); }
      if (c.preset === "extract" && R.jsonOk && MODELS[c.model].size === "small") L.challenge(ui.chal, true);
    };
    set("api-stop", "…"); set("api-cost", "…"); set("api-time", "…");
    ui.usage.textContent = "waiting…";
    if (c.stream && !L.reducedMotion()) {
      ev("message_start", `usage.input_tokens: ${R.inTok}`);
      ev("content_block_start", "type: \"text\"");
      const parts = chunksOf(R.text); let i = 0;
      ui.out.textContent = "";
      const cursor = L.h("span", { class: "cursor" });
      ui.out.append(cursor);
      setTimeout(() => {
        timer = setInterval(() => {
          if (i >= parts.length) { clearInterval(timer); finish(); return; }
          cursor.before(parts[i]);
          if (i < 6) ev("content_block_delta", `text_delta: ${JSON.stringify(parts[i])}`);
          else if (i === 6) ev("…", "more deltas");
          i++;
        }, 1000 / Math.min(40, MODELS[c.model].tps / 2));
      }, R.ttft * 400);
    } else if (c.stream) {
      ev("message_start", `usage.input_tokens: ${R.inTok}`); ev("content_block_start"); ev("content_block_delta", "(many text deltas)"); finish();
    } else {
      ui.out.textContent = "⏳ waiting for the whole reply…";
      timer = setTimeout(finish, L.reducedMotion() ? 0 : Math.min(1500, R.secs * 500));
    }
  }
  if (ui.model && ui.preset && ui.code && ui.out) {
    [ui.model, ui.preset, ui.sys, ui.stream, ui.json, ui.temp].forEach((el) => el && el.addEventListener("change", renderCode));
    ui.max && ui.max.addEventListener("input", renderCode);
    ui.tabs.forEach((b) => b.addEventListener("click", () => { tab = b.dataset.tab; renderCode(); }));
    ui.send && ui.send.addEventListener("click", send);
    renderCode();
    ui.out.textContent = "Press Send to make a (simulated) request.";
  }

  /* ===================== Viz 2: rate limits and backoff ===================== */
  /** 12 requests arrive in a burst. The server allows a burst of 4, then refills 1 request per second. */
  function simulate(strategy, maxRetries, base, seed) {
    const N = 12, cap = 4, rate = 1, r = L.rng(seed);
    let tokens = cap, last = 0;
    const q = [];
    for (let i = 0; i < N; i++) q.push({ t: i * 0.001, id: i, n: 0 });
    const attempts = [], status = new Array(N).fill("pending"), doneAt = new Array(N).fill(0);
    let guard = 0;
    while (q.length && guard++ < 2000) {
      q.sort((a, b) => a.t - b.t || a.id - b.id);
      const e = q.shift();
      tokens = Math.min(cap, tokens + (e.t - last) * rate); last = e.t;
      if (tokens >= 1) { tokens -= 1; attempts.push({ t: e.t, id: e.id, ok: true }); status[e.id] = "ok"; doneAt[e.id] = e.t; continue; }
      const retryAfter = Math.ceil((1 - tokens) / rate);
      attempts.push({ t: e.t, id: e.id, ok: false });
      if (e.n >= maxRetries) { status[e.id] = "failed"; doneAt[e.id] = e.t; continue; }
      let wait;
      if (strategy === "immediate") wait = 0.05;
      else if (strategy === "fixed") wait = base;
      else if (strategy === "exp") wait = base * 2 ** e.n;
      else if (strategy === "jitter") wait = base * 2 ** e.n * (0.5 + r());
      else wait = retryAfter;
      q.push({ t: e.t + wait, id: e.id, n: e.n + 1 });
    }
    return { attempts, status, doneAt, ok: status.filter((s) => s === "ok").length, e429: attempts.filter((a) => !a.ok).length, end: Math.max(...doneAt) };
  }
  const rl = { canvas: get("rl-canvas"), strat: get("rl-strat"), retries: get("rl-retries"), base: get("rl-base"), again: get("rl-again"), chal: get("ch-retry") };
  const R2 = { seed: 1, res: null };
  if (rl.canvas && rl.strat && rl.retries && rl.base) {
    const view = L.canvas(rl.canvas, (ctx, w, h, c) => {
      const res = R2.res; if (!res) return;
      const tmax = Math.max(12, Math.ceil(res.end + 1));
      const pad = { l: 40, r: 14, t: 16, b: 34 };
      const sx = L.scale([0, tmax], [pad.l, w - pad.r]);
      const lane = (h - pad.t - pad.b) / 12, sy = (id) => pad.t + lane * (id + 0.5);
      ctx.font = `11px ${c.font}`; ctx.fillStyle = c.muted; ctx.strokeStyle = c.line; ctx.lineWidth = 1;
      for (let t = 0; t <= tmax; t += tmax > 24 ? 4 : 2) {
        const X = sx(t); ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.moveTo(X, pad.t); ctx.lineTo(X, h - pad.b); ctx.stroke(); ctx.globalAlpha = 1;
        ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(t + " s", X, h - pad.b + 6);
      }
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      for (let i = 0; i < 12; i++) ctx.fillText("#" + (i + 1), pad.l - 6, sy(i));
      // the 12-second goal line
      ctx.strokeStyle = c.c5; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(sx(12), pad.t); ctx.lineTo(sx(12), h - pad.b); ctx.stroke(); ctx.setLineDash([]);
      for (let i = 0; i < 12; i++) {
        const at = res.attempts.filter((a) => a.id === i);
        ctx.strokeStyle = L.alpha(c.muted, 0.6); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(sx(0), sy(i)); ctx.lineTo(sx(res.doneAt[i]), sy(i)); ctx.stroke();
        at.forEach((a) => {
          ctx.fillStyle = a.ok ? c.good : c.bad;
          ctx.beginPath(); ctx.arc(sx(a.t), sy(i), a.ok ? 5.5 : 4, 0, Math.PI * 2); ctx.fill();
        });
        if (res.status[i] === "failed") {
          const X = sx(res.doneAt[i]) + 10, Y = sy(i);
          ctx.strokeStyle = c.bad; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X - 4, Y - 4); ctx.lineTo(X + 4, Y + 4); ctx.moveTo(X + 4, Y - 4); ctx.lineTo(X - 4, Y + 4); ctx.stroke();
        }
      }
    });
    let touchedRL = false;
    const run = () => {
      R2.res = simulate(rl.strat.value, +rl.retries.value, +rl.base.value, R2.seed);
      const r = R2.res;
      set("rl-ok", `${r.ok} / 12`); set("rl-429", String(r.e429)); set("rl-total", String(r.attempts.length)); set("rl-end", r.end.toFixed(1) + " s");
      const okS = get("rl-ok-stat"); if (okS) { okS.classList.toggle("good", r.ok === 12); okS.classList.toggle("bad", r.ok < 12); }
      if (touchedRL && r.ok === 12 && r.e429 <= 14 && r.end <= 12) L.challenge(rl.chal, true);
      view.redraw();
    };
    [rl.strat].forEach((el) => el.addEventListener("change", () => { touchedRL = true; run(); }));
    [rl.retries, rl.base].forEach((el) => el.addEventListener("input", () => { touchedRL = true; run(); }));
    rl.again && rl.again.addEventListener("click", () => { touchedRL = true; R2.seed++; run(); });
    run();
  }
})();
