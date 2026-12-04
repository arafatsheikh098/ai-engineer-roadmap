/* Lesson 2 · Cloud deployment. (1) A traffic simulator: always-on VMs vs autoscaled containers
 * vs serverless functions, with an Eid-sale spike, queueing, cold starts and example prices.
 * (2) A rolling deploy with health checks, where a broken release is (or isn't) stopped. */
(function () {
  "use strict";

  /* PURE-START: simulation (no DOM). One tick = 10 simulated seconds. */
  const CAP = 12;            // requests/second one instance can handle (illustrative)
  const BOOT = 2;            // ticks for a new container to pull its image and start (20 s)
  const TARGET = 0.6;        // autoscaler aims for 60% busy
  const COOL = 6;            // ticks of low load before scaling down (60 s)
  const PRICE = { vm: 0.06, ctr: 0.08, fn: 0.0000125 };   // $/instance-hour, $/instance-hour, $/request (example prices)
  const LLM = 1.6;           // seconds the hosted LLM takes (p50 floor)
  const SPIKE = { up: 6, hold: 24, down: 12, mult: 8 };

  function spikeMult(k) {      // k = ticks since the spike started
    if (k < 0) return 1;
    const { up, hold, down, mult } = SPIKE;
    if (k < up) return 1 + (mult - 1) * (k + 1) / up;
    if (k < up + hold) return mult;
    if (k < up + hold + down) return 1 + (mult - 1) * (1 - (k - up - hold + 1) / down);
    return 1;
  }
  const spikeLen = () => SPIKE.up + SPIKE.hold + SPIKE.down;

  function newState() {
    return { t: 0, q: 0, ready: 1, starting: [], low: 0, warm: [], spikeAt: -999, drops: 0, cost: 0, hist: [], spike: null, last: null };
  }

  /** Advance one tick. p = {mode, base, vms, min, max}; noise in [-1,1]. Returns the tick record. */
  function step(S, p, noise) {
    const k = S.t - S.spikeAt;
    const wave = k >= 0 && k < spikeLen() ? 0 : 0.2 * Math.sin((2 * Math.PI * S.t) / 90);   // a spike swamps the daily wave
    const r = Math.max(0.2, p.base * (1 + wave + 0.06 * noise) * spikeMult(k));
    let inst = 0, starting = 0, cold = 0, costRate = 0, wait = 0, dropped = 0;
    if (p.mode === "fn") {
      inst = Math.ceil(r / CAP);
      const warm = S.warm.length ? Math.max(...S.warm) : 0;
      cold = inst > warm ? (inst - warm) / inst : 0;
      S.warm.push(inst); if (S.warm.length > 30) S.warm.shift();      // idle functions stay warm ~5 min
      S.q = 0;
      costRate = r * 3600 * PRICE.fn;                                   // $/hour at this request rate
    } else {
      if (p.mode === "vm") { S.ready = p.vms; S.starting = []; }
      else {
        // containers finishing their boot join the pool
        S.starting = S.starting.map((x) => x - 1);
        S.ready += S.starting.filter((x) => x <= 0).length;
        S.starting = S.starting.filter((x) => x > 0);
        const desired = Math.max(p.min, Math.min(p.max, Math.ceil(r / (CAP * TARGET))));
        const have = S.ready + S.starting.length;
        if (desired > have) for (let i = 0; i < desired - have; i++) S.starting.push(BOOT);
        if (desired < S.ready) { S.low++; if (S.low >= COOL) { S.ready = Math.max(desired, p.min); S.low = 0; } } else S.low = 0;
        if (S.ready < 1 && !S.starting.length) S.starting.push(BOOT);
      }
      inst = S.ready; starting = S.starting.length;
      const capT = inst * CAP * 10, arr = r * 10;
      const total = S.q + arr;
      const served = Math.min(total, capT);
      S.q = total - served;
      const maxQ = 30 * inst * CAP;                                     // requests waiting > 30 s time out
      if (S.q > maxQ) { dropped = S.q - maxQ; S.q = maxQ; }
      if (inst === 0) { dropped += S.q; S.q = 0; }
      wait = inst ? S.q / (inst * CAP) : 0;
      costRate = (inst + starting) * (p.mode === "vm" ? PRICE.vm : PRICE.ctr);
    }
    const util = p.mode === "fn" ? 0.5 : Math.min(1, r / Math.max(1e-9, inst * CAP));
    const busy = util > 0.8 ? (util - 0.8) * 5 : 0;                     // a nearly-full server gets sluggish
    const p50 = LLM + wait * 0.6 + busy * 0.4;
    const p95 = LLM + 1.0 + wait + busy + (cold >= 0.05 ? 3 : 0);
    S.drops += dropped;
    S.cost += costRate / 360;
    const rec = { t: S.t, r, inst, starting, wait, p50, p95, dropped, costRate, cold, inSpike: k >= 0 && k < spikeLen() };
    S.hist.push(rec); if (S.hist.length > 120) S.hist.shift();
    // challenge bookkeeping for the current spike
    if (S.spike && !S.spike.done) {
      const sp = S.spike;
      if (p.mode !== sp.mode) sp.mixed = true;
      sp.drops += dropped; sp.maxP95 = Math.max(sp.maxP95, p95); sp.peak = Math.max(sp.peak, r);
      if (k >= spikeLen() + 4) sp.done = true;
    }
    S.t++;
    S.last = rec;
    return rec;
  }
  function startSpike(S, p) {
    const quiet = S.last ? S.last.costRate : 0;
    S.spikeAt = S.t;
    S.spike = { mode: p.mode, drops: 0, maxP95: 0, peak: 0, quiet, done: false, mixed: false };
  }
  /** Verdict for a finished spike: survived, and cheaper in quiet hours than a VM fleet sized for the peak. */
  function verdict(sp) {
    const peakVMs = Math.ceil(sp.peak / CAP);
    const ref = peakVMs * PRICE.vm;
    return { ok: sp.mode !== "vm" && !sp.mixed && sp.drops < 0.5 && sp.maxP95 <= 5 && sp.quiet < ref - 1e-9, peakVMs, ref };
  }
  const SIM = { step, newState, startSpike, verdict, spikeLen, CAP, PRICE };
  if (typeof module !== "undefined" && module.exports) module.exports = SIM;
  /* PURE-END */

  if (typeof window === "undefined") return;
  const L = window.LearnAI;
  if (!L) return;
  const $ = (id) => document.getElementById(id);

  /* ===================== Viz 1: traffic simulator ===================== */
  const ui = { cv: $("tr-canvas"), mode: $("tr-mode"), base: $("tr-base"), vms: $("tr-vms"), min: $("tr-min"), max: $("tr-max"), ch: $("ch-tr") };
  if (ui.cv && ui.mode) {
    let S = SIM.newState(), rand = L.rng(7), playing = !L.reducedMotion(), timer = 0, lastVerdict = null;
    const params = () => ({
      mode: ui.mode.value, base: +ui.base.value, vms: +ui.vms.value,
      min: Math.min(+ui.min.value, +ui.max.value), max: Math.max(+ui.min.value, +ui.max.value),
    });
    function syncDisabled() {
      const m = ui.mode.value;
      ui.vms.disabled = m !== "vm";
      ui.min.disabled = ui.max.disabled = m !== "ctr";
      [ui.vms, ui.min, ui.max].forEach((el) => { const c = el.closest(".control"); if (c) c.style.opacity = el.disabled ? 0.45 : 1; });
    }
    const money = (x) => (x < 1 ? "$" + x.toFixed(3) : "$" + x.toFixed(2));

    const view = L.canvas(ui.cv, (ctx, w, h, c) => {
      const H = S.hist, N = 120;
      const padL = 44, padR = 12, gap = 26;
      const topH = Math.round((h - gap - 34) * 0.56), botH = h - gap - 34 - topH;
      const y0 = 22, y1 = y0 + topH + gap;
      const X = (i) => padL + ((w - padL - padR) * (i + (N - H.length))) / (N - 1);
      const maxR = Math.max(20, ...H.map((d) => Math.max(d.r, (d.inst || 0) * CAP))) * 1.1;
      const maxP = Math.max(8, ...H.map((d) => d.p95)) * 1.1;
      const Yr = L.scale([0, maxR], [y0 + topH, y0]), Yp = L.scale([0, maxP], [y1 + botH, y1]);
      // frames + grid
      ctx.strokeStyle = c.line; ctx.lineWidth = 1; ctx.font = `10px ${c.font}`; ctx.fillStyle = c.muted;
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      [[Yr, maxR, y0, topH], [Yp, maxP, y1, botH]].forEach(([Y, mx]) => {
        for (let i = 0; i <= 3; i++) {
          const v = (mx / 1.1) * (i / 3), yy = Y(v);
          ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(w - padR, yy); ctx.stroke(); ctx.globalAlpha = 1;
          ctx.fillText(v >= 10 ? Math.round(v) : v.toFixed(1), padL - 5, yy);
        }
      });
      // spike shading
      H.forEach((d, i) => { if (d.inSpike) { ctx.fillStyle = L.alpha(c.c5, 0.13); ctx.fillRect(X(i) - 3, y0, 6.5, h - y0 - 30); } });
      // capacity (step) + traffic (area)
      if (H.length > 1) {
        if (ui.mode.value !== "fn") {
          ctx.strokeStyle = c.c3; ctx.lineWidth = 2; ctx.beginPath();
          H.forEach((d, i) => { const yy = Yr(d.inst * CAP); if (i) { ctx.lineTo(X(i), Yr(H[i - 1].inst * CAP)); ctx.lineTo(X(i), yy); } else ctx.moveTo(X(i), yy); });
          ctx.stroke();
        }
        ctx.beginPath(); ctx.moveTo(X(0), Yr(0));
        H.forEach((d, i) => ctx.lineTo(X(i), Yr(d.r)));
        ctx.lineTo(X(H.length - 1), Yr(0)); ctx.closePath();
        ctx.fillStyle = L.alpha(c.c1, 0.18); ctx.fill();
        ctx.strokeStyle = c.c1; ctx.lineWidth = 2; ctx.beginPath();
        H.forEach((d, i) => (i ? ctx.lineTo(X(i), Yr(d.r)) : ctx.moveTo(X(i), Yr(d.r)))); ctx.stroke();
        // dropped requests markers
        H.forEach((d, i) => { if (d.dropped > 0.5) { ctx.fillStyle = c.bad; ctx.fillRect(X(i) - 2, y0 + topH - 6, 4, 6); } });
        // p95 latency
        const slo = Yp(5);
        ctx.strokeStyle = c.bad; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(padL, slo); ctx.lineTo(w - padR, slo); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = c.bad; ctx.textAlign = "right"; ctx.textBaseline = "bottom"; ctx.font = `600 10px ${c.font}`;
        ctx.fillText("5 s target", w - padR, slo - 2);
        ctx.strokeStyle = c.c2; ctx.lineWidth = 2; ctx.beginPath();
        H.forEach((d, i) => (i ? ctx.lineTo(X(i), Yp(d.p95)) : ctx.moveTo(X(i), Yp(d.p95)))); ctx.stroke();
        H.forEach((d, i) => { if (d.cold >= 0.05) { ctx.fillStyle = c.c4; ctx.beginPath(); ctx.arc(X(i), Yp(d.p95), 3, 0, 7); ctx.fill(); } });
      }
      // titles
      ctx.font = `600 11px ${c.font}`; ctx.textAlign = "left"; ctx.textBaseline = "bottom";
      ctx.fillStyle = c.c1; ctx.fillText("requests / s", padL, y0 - 4);
      if (ui.mode.value !== "fn") { ctx.fillStyle = c.c3; ctx.fillText("capacity", padL + 82, y0 - 4); }
      ctx.fillStyle = c.c2; ctx.fillText("p95 latency (s)", padL, y1 - 4);
      ctx.fillStyle = c.muted; ctx.font = `10px ${c.font}`; ctx.textAlign = "center"; ctx.textBaseline = "top";
      ctx.fillText("← last 20 simulated minutes · now →", (padL + w - padR) / 2, h - 14);
    });

    function readout() {
      const d = S.last; if (!d) return;
      const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
      set("tr-rate", d.r.toFixed(1) + " req/s");
      set("tr-inst", ui.mode.value === "fn" ? `${d.inst} running${d.cold >= 0.05 ? " (cold starts!)" : ""}` : `${d.inst}${d.starting ? ` (+${d.starting} starting)` : ""}`);
      set("tr-p95", d.p95.toFixed(1) + " s");
      set("tr-drops", Math.round(S.drops).toLocaleString());
      set("tr-cost", money(d.costRate) + "/hour");
      set("tr-month", "≈ $" + Math.round(d.costRate * 720).toLocaleString());
      const ps = $("tr-p95-stat"); ps.classList.toggle("bad", d.p95 > 5); ps.classList.toggle("good", d.p95 <= 5);
      const ds = $("tr-drops-stat"); ds.classList.toggle("bad", S.drops >= 0.5);
      if (S.spike && S.spike.done && S.spike !== lastVerdict) {
        lastVerdict = S.spike;
        const v = SIM.verdict(S.spike), sp = S.spike;
        const bits = [
          sp.drops < 0.5 ? "✓ no dropped requests" : `✗ ${Math.round(sp.drops)} dropped`,
          sp.maxP95 <= 5 ? `✓ p95 peak ${sp.maxP95.toFixed(1)} s` : `✗ p95 peak ${sp.maxP95.toFixed(1)} s`,
          sp.quiet < v.ref ? `✓ quiet-hour cost ${money(sp.quiet)}/h < ${v.peakVMs} peak VMs ${money(v.ref)}/h` : `✗ quiet-hour cost ${money(sp.quiet)}/h ≥ ${v.peakVMs} peak VMs ${money(v.ref)}/h`,
        ];
        if (sp.mixed) bits.push("✗ you changed the setup mid-spike");
        if (sp.mode === "vm") bits.push("(always-on VMs are the baseline: now try autoscaling or serverless)");
        set("tr-verdict", bits.join(" · "));
        const vs = $("tr-verdict-stat"); vs.classList.toggle("good", v.ok); vs.classList.toggle("bad", !v.ok);
        L.challenge(ui.ch, v.ok);
      }
    }
    function tick() { SIM.step(S, params(), rand() * 2 - 1); readout(); view.redraw(); }
    function loop() { clearInterval(timer); if (playing) timer = setInterval(tick, 160); $("tr-play").textContent = playing ? "Pause" : "Play"; }
    function reset() { S = SIM.newState(); rand = L.rng(7); lastVerdict = null; for (let i = 0; i < 40; i++) SIM.step(S, params(), rand() * 2 - 1); $("tr-verdict").textContent = "press the spike button"; $("tr-verdict-stat").classList.remove("good", "bad"); readout(); view.redraw(); }

    ui.mode.addEventListener("change", () => { syncDisabled(); S.q = 0; view.redraw(); });
    [ui.base, ui.vms, ui.min, ui.max].forEach((el) => el.addEventListener("input", () => { if (!playing) tick(); }));
    $("tr-play").addEventListener("click", () => { playing = !playing; loop(); });
    $("tr-step").addEventListener("click", () => { playing = false; loop(); for (let i = 0; i < 6; i++) tick(); });
    $("tr-spike").addEventListener("click", () => {
      SIM.startSpike(S, params()); $("tr-verdict").textContent = "spike in progress…"; $("tr-verdict-stat").classList.remove("good", "bad");
      if (!playing) { for (let i = 0; i < SIM.spikeLen() + 6; i++) tick(); }
    });
    $("tr-reset").addEventListener("click", reset);
    syncDisabled(); reset(); loop();
    document.addEventListener("visibilitychange", () => { if (document.hidden) clearInterval(timer); else loop(); });
  }

  /* ===================== Viz 2: rolling deploy with health checks ===================== */
  const dp = { fleet: $("dp-fleet"), log: $("dp-log"), hc: $("dp-hc"), ch: $("ch-dp") };
  if (dp.fleet && dp.log) {
    let F, errors, served, busy = false, timer = 0, triedBroken = false, rnd = L.rng(3);
    const delay = () => (L.reducedMotion() ? 120 : 650);
    function init() {
      clearTimeout(timer); busy = false;
      F = [1, 2, 3, 4].map((i) => ({ id: "web-" + i, ver: "v1", state: "ok", broken: false }));
      errors = 0; served = 0; triedBroken = false;
      dp.log.replaceChildren(); log("4 instances of v1 serving traffic behind the load balancer.");
      paint();
    }
    function log(msg, cls) { dp.log.append(L.h("li", { class: cls || "" }, msg)); dp.log.scrollTop = dp.log.scrollHeight; }
    function paint() {
      dp.fleet.replaceChildren(...F.map((x) => L.h("div", {
        class: `box ${x.ver === "v1" ? "v1" : "v2"} ${x.state === "starting" ? "starting" : x.state === "sick" ? "sick" : x.state === "gone" ? "off" : "ok"}`,
      }, L.h("b", {}, x.id), L.h("small", {}, `${x.ver}${x.broken ? " (no API key)" : ""}`),
        L.h("small", {}, x.state === "starting" ? "starting…" : x.state === "sick" ? (dp.hc.checked ? "failed /health" : "serving errors!") : x.state === "gone" ? "removed" : "in traffic ✓"))));
      const live = F.filter((x) => x.state === "ok" || (x.state === "sick" && !dp.hc.checked));
      $("dp-served").textContent = served.toLocaleString();
      $("dp-err").textContent = errors.toLocaleString();
      $("dp-mix").textContent = ["v1", "v2"].map((v) => `${live.filter((x) => x.ver === v).length}× ${v}`).join(" · ");
      const es = $("dp-err-stat"); es.classList.toggle("bad", errors > 0); es.classList.toggle("good", errors === 0 && served > 0);
    }
    // traffic: 40 requests per beat spread over instances that the load balancer sends traffic to
    function traffic() {
      const live = F.filter((x) => x.state === "ok" || (x.state === "sick" && !dp.hc.checked));
      for (let i = 0; i < 40; i++) {
        const x = live[Math.floor(rnd() * live.length)];
        if (!x) continue;
        served++;
        if (x.broken) errors++;
      }
    }
    function deploy(broken) {
      if (busy) return;
      busy = true;
      if (broken) triedBroken = true;
      const startErr = errors;
      const hc = dp.hc.checked;
      log(`▶ Rolling deploy of v2${broken ? " (forgot to add ANTHROPIC_API_KEY to the new release's secrets)" : ""}, health checks ${hc ? "ON" : "OFF"}.`);
      // remove leftovers from an earlier failed rollout
      F = F.filter((x) => x.state !== "gone" && x.state !== "sick");
      while (F.length < 4) F.push({ id: "web-" + (F.length + 1), ver: "v1", state: "ok", broken: false });
      let idx = 0;
      const beat = (fn) => { traffic(); paint(); timer = setTimeout(fn, delay()); };
      const next = () => {
        const old = F.findIndex((x) => x.ver === "v1" && x.state === "ok");
        if (old < 0 || idx >= 4) return done(true);
        idx++;
        const nid = "web-" + (5 + Math.floor(rnd() * 90));
        const nw = { id: nid, ver: "v2", state: "starting", broken };
        F.push(nw); log(`Starting ${nid} (v2)…`);
        beat(() => {
          if (hc) {
            if (broken) {
              nw.state = "sick";
              log(`GET /health on ${nid} → 503 "missing ANTHROPIC_API_KEY" (3 tries)`, "bad");
              beat(() => {
                nw.state = "gone";
                log(`Rollout stopped and rolled back. ${nid} never got user traffic. v1 keeps serving.`, "good");
                F = F.filter((x) => x !== nw);
                done(false, startErr);
              });
              return;
            }
            nw.state = "ok"; log(`GET /health on ${nid} → 200 OK. Added to the load balancer.`, "good");
          } else {
            nw.state = broken ? "sick" : "ok";
            log(broken ? `${nid} added to traffic with no health check… users get 500 errors!` : `${nid} added to traffic (no check, but it happens to work).`, broken ? "bad" : "");
          }
          beat(() => {
            F[old].state = "gone"; log(`Draining and removing ${F[old].id} (v1).`);
            beat(() => { F = F.filter((x) => x.state !== "gone"); next(); });
          });
        });
      };
      next();
    }
    function done(finished, startErr) {
      busy = false; traffic(); paint();
      if (finished) log(`Rollout finished: ${F.filter((x) => x.ver === "v2").length} instances on v2.`, errors ? "bad" : "good");
      if (startErr !== undefined && errors === startErr) log("Nobody saw an error. That's what health checks are for.", "good");
      const allGoodV2 = F.length === 4 && F.every((x) => x.ver === "v2" && !x.broken && x.state === "ok");
      L.challenge(dp.ch, triedBroken && errors === 0 && allGoodV2);
    }
    $("dp-good").addEventListener("click", () => deploy(false));
    $("dp-bad").addEventListener("click", () => deploy(true));
    $("dp-reset").addEventListener("click", init);
    dp.hc.addEventListener("change", paint);
    init();
  }
})();
