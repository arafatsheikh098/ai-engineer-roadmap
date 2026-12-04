/* Lesson 5 · Monitoring. (1) A live, simulated dashboard: latency percentiles, error rate,
 * output tokens and 👎 rate, with alert rules and injectable incidents. (2) A trace waterfall
 * of multi-step agent requests: click spans to find the slow or wasteful step. */
(function () {
  "use strict";

  /* PURE-START */
  const INCIDENT_LEN = 10;
  const CAUSES = {
    provider: { name: "LLM provider slowdown" },
    prompt: { name: "Bad prompt deploy (support-v15)" },
    ratelimit: { name: "Rate limiting (429 errors)" },
  };
  /** One simulated minute of metrics. inc = active incident kind or null. */
  function minute(rand, inc) {
    const n = () => rand() * 2 - 1;
    let p50 = 1.4 + n() * 0.08, p95 = 2.6 + Math.abs(n()) * 0.35, p99 = 0, err = 0.5 + Math.abs(n()) * 0.3;
    let tok = 260 + n() * 15, down = 6 + n() * 1.5;
    if (rand() < 0.07) p95 += 1.3 + rand() * 1.0;           // a normal, short latency blip
    if (rand() < 0.07) err += 1.8 + rand() * 1.5;            // a normal, short error blip
    p99 = p95 + 1.1 + Math.abs(n()) * 0.6;
    if (inc === "provider") { p50 *= 2.3; p95 *= 2.7; p99 *= 3.0; err += 2.5 + rand(); }
    if (inc === "prompt") { tok *= 2.4; p50 *= 1.6; p95 *= 1.6; p99 *= 1.6; down = 21 + n() * 3; }
    if (inc === "ratelimit") { err += 13 + n() * 2; down += 3; }
    return { p50, p95, p99, err, tok, down, inc };
  }
  /** Replay alert rules over a history. Returns firings with real/false flags. */
  function alerts(hist, th) {
    const out = [];
    let runP = 0, runE = 0, firingP = false, firingE = false;
    hist.forEach((m, i) => {
      runP = m.p95 > th.p95 ? runP + 1 : 0;
      runE = m.err > th.err ? runE + 1 : 0;
      if (!runP) firingP = false;
      if (!runE) firingE = false;
      if (runP >= th.dur && !firingP) { firingP = true; out.push({ i, what: "p95", real: !!m.inc, t: m.t }); }
      if (runE >= th.dur && !firingE) { firingE = true; out.push({ i, what: "err", real: !!m.inc, t: m.t }); }
    });
    return out;
  }
  const API = { minute, alerts, CAUSES, INCIDENT_LEN };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  /* PURE-END */

  if (typeof window === "undefined") return;
  const L = window.LearnAI;
  if (!L) return;
  const $ = (id) => document.getElementById(id);

  /* ===================== Viz 1: live dashboard ===================== */
  const ui = {
    lat: $("md-lat"), err: $("md-err"), tok: $("md-tok"), fb: $("md-fb"),
    thP: $("md-thp"), thE: $("md-the"), dur: $("md-dur"), inc: $("md-inc"),
    alerts: $("md-alerts"), logs: $("md-logs"), ch: $("ch-md"), chd: $("ch-diag"),
  };
  if (ui.lat && ui.err && ui.tok && ui.fb && ui.thP) {
    const WIN = 40;
    let hist = [], t = 0, rand = L.rng(21), timer = 0, playing = !L.reducedMotion();
    let incident = null, incStart = -1, mystery = null, lastProvider = -1;
    const th = () => ({ p95: +ui.thP.value, err: +ui.thE.value, dur: +ui.dur.value });
    const clock = (m) => { const mm = 12 * 60 + m; return `${String(Math.floor(mm / 60) % 24).padStart(2, "0")}:${String(mm % 60).padStart(2, "0")}`; };

    function step() {
      const active = incident && t - incStart < INCIDENT_LEN ? incident : null;
      if (incident && !active) incident = null;
      const m = minute(rand, active);
      m.t = t; hist.push(m); if (hist.length > WIN) hist.shift();
      t++;
      logLine(m);
    }
    const hex = () => Math.floor(rand() * 0xffff).toString(16).padStart(4, "0");
    function logLine(m) {
      if (!ui.logs) return;
      const status = rand() * 100 < m.err ? (m.inc === "ratelimit" ? 429 : 504) : 200;
      const lat = Math.round((status === 429 ? 0.15 : m.p50 * (0.7 + rand() * 0.8)) * 1000);
      const rec = {
        ts: clock(m.t) + ":" + String(Math.floor(rand() * 60)).padStart(2, "0"), level: status === 200 ? "info" : "error",
        request_id: "req_" + hex() + hex(), model: "claude-sonnet-5-5", prompt_version: m.inc === "prompt" ? "support-v15" : "support-v14",
        latency_ms: lat, ttft_ms: status === 200 ? Math.round(lat * 0.28) : null,
        input_tokens: status === 429 ? 0 : 1400 + Math.round(rand() * 200), output_tokens: status === 200 ? Math.round(m.tok * (0.8 + rand() * 0.4)) : 0,
        status, error: status === 429 ? "rate_limit_error" : status === 504 ? "upstream_timeout" : null,
      };
      const lines = ui.logs.textContent ? ui.logs.textContent.split("\n") : [];
      lines.push(JSON.stringify(rec));
      ui.logs.textContent = lines.slice(-7).join("\n");
    }

    function chart(canvas, label, series, opts) {
      return L.canvas(canvas, (ctx, w, h, c) => {
        const pad = { l: 40, r: 10, t: 30, b: 20 };
        const vals = hist.flatMap((m) => series.map((s) => s.get(m)));
        const max = Math.max(opts.min, ...vals, opts.th ? opts.th() * 1.15 : 0) * 1.1;
        const X = (i) => pad.l + ((w - pad.l - pad.r) * (i + WIN - hist.length)) / (WIN - 1);
        const Y = L.scale([0, max], [h - pad.b, pad.t]);
        ctx.strokeStyle = c.line; ctx.lineWidth = 1; ctx.font = `10px ${c.font}`; ctx.fillStyle = c.muted; ctx.textAlign = "right"; ctx.textBaseline = "middle";
        for (let k = 0; k <= 3; k++) { const v = (max / 1.1) * (k / 3), y = Y(v); ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke(); ctx.globalAlpha = 1; ctx.fillText(opts.fmt(v), pad.l - 4, y); }
        hist.forEach((m, i) => { if (m.inc) { ctx.fillStyle = L.alpha(c.bad, 0.1); ctx.fillRect(X(i) - 4, pad.t, 8.5, h - pad.t - pad.b); } });
        if (opts.th) {
          const y = Y(opts.th());
          ctx.strokeStyle = c.bad; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = c.bad; ctx.textAlign = "right"; ctx.textBaseline = "bottom"; ctx.font = `600 10px ${c.font}`; ctx.fillText("alert line", w - pad.r, y - 2);
        }
        series.forEach((s) => {
          ctx.strokeStyle = c[s.col]; ctx.lineWidth = s.w || 2; ctx.beginPath();
          hist.forEach((m, i) => (i ? ctx.lineTo(X(i), Y(s.get(m))) : ctx.moveTo(X(i), Y(s.get(m)))));
          ctx.stroke();
        });
        if (opts.marks) alerts(hist, th()).filter((a) => a.what === opts.marks).forEach((a) => {
          ctx.fillStyle = a.real ? c.bad : c.c5; ctx.beginPath(); ctx.arc(X(a.i), pad.t - 4, 6, 0, 7); ctx.fill();
          ctx.fillStyle = c.surface; ctx.font = `700 9px ${c.font}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText("!", X(a.i), pad.t - 4);
        });
        ctx.textAlign = "right"; ctx.textBaseline = "top"; ctx.font = `600 10px ${c.font}`;
        let x = w - pad.r;
        series.slice().reverse().forEach((s) => { ctx.fillStyle = c[s.col]; ctx.fillText(s.name, x, 8); x -= ctx.measureText(s.name).width + 10; });
        void label;
      });
    }
    const views = [
      chart(ui.lat, "latency", [{ name: "p50", col: "c1", get: (m) => m.p50 }, { name: "p95", col: "c2", get: (m) => m.p95 }, { name: "p99", col: "c4", get: (m) => m.p99, w: 1.5 }],
        { min: 4, fmt: (v) => v.toFixed(1) + "s", th: () => +ui.thP.value, marks: "p95" }),
      chart(ui.err, "errors", [{ name: "error %", col: "bad", get: (m) => m.err }], { min: 4, fmt: (v) => v.toFixed(0) + "%", th: () => +ui.thE.value, marks: "err" }),
      chart(ui.tok, "tokens", [{ name: "output tokens / request", col: "c3", get: (m) => m.tok }], { min: 400, fmt: (v) => Math.round(v) }),
      chart(ui.fb, "feedback", [{ name: "👎 share of rated replies", col: "c5", get: (m) => m.down }], { min: 12, fmt: (v) => v.toFixed(0) + "%" }),
    ];

    function render() {
      const A = alerts(hist, th());
      const falseN = A.filter((a) => !a.real).length;
      if (ui.alerts) {
        ui.alerts.replaceChildren(...A.slice(-6).reverse().map((a) => L.h("li", { class: a.real ? "fire" : "" },
          `${clock(a.t)} ${a.real ? "🔥 FIRING" : "🔔 false alarm"}: ${a.what === "p95" ? `p95 latency > ${th().p95} s` : `error rate > ${th().err}%`} for ${th().dur} min`)));
        if (!A.length) ui.alerts.append(L.h("li", { class: "ok" }, "✅ No alerts in the last 40 minutes."));
      }
      const last = hist[hist.length - 1] || {};
      const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
      set("md-now-p95", last.p95 ? last.p95.toFixed(1) + " s" : "–");
      set("md-now-err", last.err != null ? last.err.toFixed(1) + "%" : "–");
      set("md-false", String(falseN));
      $("md-false-stat").classList.toggle("bad", falseN > 0);
      // challenge 1: a provider slowdown in view, ≥15 normal minutes before it, no false alarms, caught within 4 minutes
      const startIdx = hist.findIndex((m) => m.t === lastProvider);
      let caughtIn = null;
      if (startIdx >= 0) {
        const real = A.find((a) => a.real && a.i >= startIdx && a.i < startIdx + INCIDENT_LEN);
        caughtIn = real ? real.i - startIdx + 1 : null;
        set("md-caught", caughtIn ? `after ${caughtIn} min` : (hist.length - startIdx >= INCIDENT_LEN ? "missed!" : "not yet…"));
        const enoughNormal = hist.slice(0, startIdx).filter((m) => !m.inc).length >= 15;
        L.challenge(ui.ch, enoughNormal && falseN === 0 && caughtIn !== null && caughtIn <= 4);
      } else set("md-caught", "inject a provider slowdown");
      views.forEach((v) => v.redraw());
    }
    function tick() { step(); render(); }
    function loop() { clearInterval(timer); if (playing) timer = setInterval(tick, 450); $("md-play").textContent = playing ? "Pause" : "Play"; }
    function inject(kind) {
      incident = kind; incStart = t;
      if (kind === "provider") lastProvider = t;
      if (!playing) { for (let i = 0; i < INCIDENT_LEN + 2; i++) step(); render(); }
    }
    $("md-inject").addEventListener("click", () => { mystery = null; $("md-diag-out").textContent = "–"; inject(ui.inc.value in CAUSES ? ui.inc.value : "provider"); });
    $("md-mystery").addEventListener("click", () => {
      const kinds = Object.keys(CAUSES);
      mystery = kinds[Math.floor(Math.random() * kinds.length)];
      $("md-diag-out").textContent = "a mystery incident has started: read the charts and the logs";
      inject(mystery);
    });
    document.querySelectorAll("#md-diag button[data-cause]").forEach((b) => b.addEventListener("click", () => {
      const out = $("md-diag-out");
      if (!mystery) { out.textContent = "press “Mystery incident” first"; return; }
      const ok = b.dataset.cause === mystery;
      out.textContent = ok ? `✓ Right: ${CAUSES[mystery].name}.` : "✗ Not that one. Look again: which charts moved, and what do the log lines say?";
      if (ok) L.challenge(ui.chd, true);
    }));
    [ui.thP, ui.thE, ui.dur].forEach((el) => el.addEventListener("input", render));
    $("md-play").addEventListener("click", () => { playing = !playing; loop(); });
    $("md-reset").addEventListener("click", () => {
      hist = []; t = 0; rand = L.rng(21); incident = null; lastProvider = -1; mystery = null;
      if (ui.logs) ui.logs.textContent = "";
      for (let i = 0; i < 24; i++) step(); render();
    });
    for (let i = 0; i < 24; i++) step();
    render(); loop();
    document.addEventListener("visibilitychange", () => { if (document.hidden) clearInterval(timer); else loop(); });
  }

  /* ===================== Viz 2: trace waterfall ===================== */
  const TRACES = {
    slow: {
      title: "“Can I return the phone I bought on Eid? The screen is cracked.”",
      spans: [
        { name: "POST /chat", depth: 0, s: 0, e: 6200, col: "muted", info: "The whole request. 6.2 s end to end: the user waited all of this." },
        { name: "embed_query", depth: 1, s: 20, e: 140, col: "c1", info: "Embedding API call for retrieval. 120 ms, 14 tokens." },
        { name: "vector_search", depth: 1, s: 140, e: 260, col: "c1", info: "Qdrant top-5 search over policy chunks. 120 ms." },
        { name: "llm.call #1 (plan)", depth: 1, s: 270, e: 1900, col: "c4", info: "model=claude-sonnet-5-5 · input_tokens=2,100 · output_tokens=180 · 1.63 s. Decides to look up the order." },
        { name: "tool: get_order_status", depth: 1, s: 1910, e: 4410, col: "c2", culprit: true, info: "Calls the shop's old order API: 2.5 s, 40% of the whole request, and it's not even the LLM! Fix: add an index or a cache to that API, or start this lookup in parallel with retrieval." },
        { name: "llm.call #2 (answer)", depth: 1, s: 4420, e: 6150, col: "c4", info: "model=claude-sonnet-5-5 · input_tokens=2,600 · output_tokens=310 · 1.73 s, time to first token 0.52 s." },
        { name: "guardrail_check", depth: 1, s: 6150, e: 6190, col: "c3", info: "Output check for personal data and policy. 40 ms." },
      ],
    },
    loop: {
      title: "“Show me phones under ৳20,000.”",
      spans: [
        { name: "POST /chat", depth: 0, s: 0, e: 11800, col: "muted", info: "11.8 s and about 21,000 tokens for one simple question." },
        { name: "llm.call #1", depth: 1, s: 10, e: 1500, col: "c4", info: "input_tokens=1,900 · output_tokens=90 · asks to search products." },
        { name: "tool: search_products(q='phone')", depth: 1, s: 1510, e: 1800, col: "c2", info: "Returns 40 phones as a big JSON list (3,000 tokens) with no price filter." },
        { name: "llm.call #2", depth: 1, s: 1810, e: 3800, col: "c4", info: "input_tokens=5,000 · output_tokens=95 · didn't see a price filter, so it searches again." },
        { name: "tool: search_products(q='phone')", depth: 1, s: 3810, e: 4100, col: "c2", culprit: true, info: "Same tool, same arguments, same 40 results. The agent is going round in circles: the tool has no max_price parameter. Fix: add max_price to the tool, and stop the loop when a call repeats." },
        { name: "llm.call #3", depth: 1, s: 4110, e: 6500, col: "c4", info: "input_tokens=8,100 · output_tokens=100 · history keeps growing." },
        { name: "tool: search_products(q='phone')", depth: 1, s: 6510, e: 6800, col: "c2", culprit: true, info: "A third identical call. Each repeat adds ~3,000 tokens to every later step." },
        { name: "llm.call #4 (answer)", depth: 1, s: 6810, e: 11750, col: "c4", info: "input_tokens=11,200 · output_tokens=420 · finally filters the list itself. 4.9 s." },
      ],
    },
  };
  const tr = { box: $("tr-box"), info: $("tr-info"), sel: $("tr-sel"), ch: $("ch-trace") };
  if (tr.box && tr.info && tr.sel) {
    const found = new Set();
    let picked = -1;
    function render() {
      const T = TRACES[tr.sel.value] || TRACES.slow, total = T.spans[0].e;
      $("tr-title").textContent = T.title;
      tr.box.replaceChildren(...T.spans.map((sp, i) => {
        const bar = L.h("span", { class: "bar", style: `left:${(100 * sp.s) / total}%;width:${Math.max(0.6, (100 * (sp.e - sp.s)) / total)}%;background:var(--${sp.col === "muted" ? "muted" : sp.col})` });
        return L.h("button", {
          type: "button", class: "span-row" + (i === picked ? " sel" : ""), "aria-label": `${sp.name}, ${(sp.e - sp.s) / 1000} seconds`,
          onclick: () => {
            picked = i;
            tr.info.replaceChildren(L.h("strong", {}, `${sp.name} · ${((sp.e - sp.s) / 1000).toFixed(2)} s`), L.h("br"), sp.info);
            if (sp.culprit) found.add(tr.sel.value);
            $("tr-found").textContent = `${found.size} / 2`;
            L.challenge(tr.ch, found.size >= 2);
            render();
          },
        }, L.h("span", { class: "lbl", style: `padding-left:${sp.depth * 12}px` }, sp.name), L.h("span", { class: "track" }, bar));
      }));
    }
    tr.sel.addEventListener("change", () => { picked = -1; tr.info.textContent = "Click a span to see its details."; render(); });
    render();
  }
})();
