/* Lesson 4 · Cost control. (1) A monthly-bill calculator with model tiers, routing, caching,
 * batching and agent steps, plus a simulated quality score. (2) A month of spend with a
 * runaway agent loop: alerts and a daily cap. All prices are EXAMPLE prices. */
(function () {
  "use strict";

  /* PURE-START */
  // Example prices in $ per million tokens. Not real prices: check your provider's pricing page.
  const TIERS = {
    small: { name: "Small", pin: 0.2, pout: 1.0, easy: 92, hard: 58 },
    medium: { name: "Medium", pin: 1.5, pout: 7.5, easy: 95, hard: 84 },
    large: { name: "Large", pin: 5.0, pout: 25.0, easy: 97, hard: 93 },
  };
  const EASY = 0.55;          // share of questions that are easy (simulated)
  const BATCH_SHARE = 0.15;   // non-urgent jobs that can wait for the batch API
  const BATCH_DISCOUNT = 0.5; // example: batch jobs cost half
  const USERS = 4000;         // monthly active users

  const callCost = (t, tin, tout) => (tin * t.pin + tout * t.pout) / 1e6;

  /** p = {req, tin, tout, calls, tier, route (0..1), cache (0..1), batch (bool)} */
  function bill(p) {
    const T = TIERS[p.tier], S = TIERS.small;
    const r = p.tier === "small" ? 0 : p.route;
    const perCallIn = (r * p.tin * S.pin + (1 - r) * p.tin * T.pin) / 1e6;
    const perCallOut = (r * p.tout * S.pout + (1 - r) * p.tout * T.pout) / 1e6;
    const factor = p.req * 30 * p.calls * (1 - p.cache) * (p.batch ? 1 - BATCH_SHARE * BATCH_DISCOUNT : 1);
    const input = perCallIn * factor, output = perCallOut * factor;
    // quality: easiest questions go to the small model first
    let q;
    if (r <= EASY) q = r * S.easy + (EASY - r) * T.easy + (1 - EASY) * T.hard;
    else q = EASY * S.easy + (r - EASY) * S.hard + (1 - r) * T.hard;
    if (p.tin < 800) q -= (800 - p.tin) / 50;          // trimmed away useful context
    if (p.tout < 250) q -= (250 - p.tout) / 12;        // answers cut off by max_tokens
    if (p.calls < 2) q -= 3;                           // no self-check step
    if (p.cache > 0.3) q -= (p.cache - 0.3) * 20;      // aggressive semantic cache: some wrong hits
    return { input, output, total: input + output, quality: q, perRequest: (input + output) / (p.req * 30), perUser: (input + output) / USERS };
  }

  /** A month of hourly spend. o = {alertPct, cap, bug}. Normal budget $80/day. */
  function month(o) {
    const NORMAL = 80, BUG_PER_H = 120, FIX_H = 2;
    let s = 7;
    const rand = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    const shape = [0.3, 0.2, 0.2, 0.2, 0.2, 0.3, 0.5, 0.8, 1.0, 1.2, 1.3, 1.3, 1.3, 1.2, 1.2, 1.2, 1.3, 1.4, 1.6, 1.8, 1.9, 1.7, 1.2, 0.7];
    const sh = shape.reduce((a, b) => a + b, 0) / 24;
    const days = [], alerts = [];
    let bugOn = false, fixAt = Infinity, roll = [], firing = false, blocked = 0, total = 0;
    for (let d = 0; d < 30; d++) {
      const sale = d >= 19 && d <= 21;
      const day = { d: d + 1, normal: 0, bug: 0, blocked: 0, sale, alert: false, falseAlarm: false };
      let spent = 0;
      for (let h = 0; h < 24; h++) {
        const t = d * 24 + h;
        if (o.bug && d === 11 && h === 10) bugOn = true;
        if (t >= fixAt) bugOn = false;
        let legit = (NORMAL / 24) * (shape[h] / sh) * (sale ? 1.6 : 1) * (0.8 + 0.4 * rand());
        let bug = bugOn ? BUG_PER_H : 0;
        if (o.cap > 0) {
          const room = Math.max(0, o.cap - spent);
          const okLegit = Math.min(legit, room);
          day.blocked += legit - okLegit; blocked += legit - okLegit; legit = okLegit;
          bug = Math.min(bug, Math.max(0, room - legit));
        }
        spent += legit + bug; day.normal += legit; day.bug += bug;
        roll.push(legit + bug); if (roll.length > 24) roll.shift();
        const last24 = roll.reduce((a, b) => a + b, 0);
        const over = last24 > (o.alertPct / 100) * NORMAL;
        if (!over) firing = false;
        if (over && !firing) {                      // one alert per incident, until spend drops back
          firing = true;
          const real = bugOn;
          alerts.push({ t, real });
          if (real) { day.alert = true; if (fixAt === Infinity) fixAt = t + FIX_H; } else day.falseAlarm = true;
        }
      }
      total += spent;
      days.push(day);
    }
    const bugCost = days.reduce((a, d) => a + d.bug, 0);
    return { days, alerts, total, blocked, bugCost, falseAlarms: alerts.filter((a) => !a.real).length, caught: alerts.some((a) => a.real) };
  }
  const API = { bill, month, TIERS };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  /* PURE-END */

  if (typeof window === "undefined") return;
  const L = window.LearnAI;
  if (!L) return;
  const $ = (id) => document.getElementById(id);
  const money = (x) => "$" + Math.round(x).toLocaleString("en-US");

  /* ===================== Viz 1: monthly bill calculator ===================== */
  const ui = { cv: $("bc-canvas"), tier: $("bc-tier"), batch: $("bc-batch"), ch: $("ch-bc") };
  const ids = ["req", "tin", "tout", "calls", "route", "cache"];
  const inp = {}; ids.forEach((k) => { inp[k] = $("bc-" + k); });
  const BUDGET = 3000, MIN_Q = 88;
  const START = { req: 20000, tin: 1500, tout: 400, calls: 2, tier: "large", route: 0, cache: 0, batch: false };
  if (ui.cv && ui.tier && ids.every((k) => inp[k])) {
    let touched = false;
    const params = () => ({
      req: +inp.req.value, tin: +inp.tin.value, tout: +inp.tout.value, calls: +inp.calls.value,
      tier: ui.tier.value in TIERS ? ui.tier.value : "large", route: +inp.route.value / 100, cache: +inp.cache.value / 100, batch: ui.batch.checked,
    });
    const view = L.canvas(ui.cv, (ctx, w, h, c) => {
      const a = bill(START), b = bill(params());
      const narrow = w < 460;
      const padL = narrow ? 12 : 120, padR = 16, top = 34;
      const max = Math.max(a.total, b.total, BUDGET) * 1.08;
      const X = L.scale([0, max], [padL, w - padR]);
      const rows = [["Starting setup", a], ["Your setup", b]];
      const bh = Math.min(44, (h - top - 50) / 3);
      rows.forEach(([name, r], i) => {
        const y = top + 14 + i * (bh + (narrow ? 34 : 26));
        ctx.font = `600 12px ${c.font}`; ctx.fillStyle = c.ink2;
        if (narrow) { ctx.textAlign = "left"; ctx.textBaseline = "bottom"; ctx.fillText(`${name}: ${money(r.total)}/month`, padL, y - 3); }
        else { ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(name, padL - 10, y + bh / 2); }
        ctx.fillStyle = c.surface2; ctx.fillRect(padL, y, w - padL - padR, bh);
        ctx.fillStyle = L.alpha(c.c1, 0.85); ctx.fillRect(padL, y, X(r.input) - padL, bh);
        ctx.fillStyle = L.alpha(c.c2, 0.85); ctx.fillRect(X(r.input), y, X(r.total) - X(r.input), bh);
        ctx.font = `11px ${c.font}`; ctx.fillStyle = c.ink; ctx.textBaseline = "middle"; ctx.textAlign = "center";
        if (X(r.input) - padL > 70) ctx.fillText("input " + money(r.input), (padL + X(r.input)) / 2, y + bh / 2);
        if (X(r.total) - X(r.input) > 70) ctx.fillText("output " + money(r.output), (X(r.input) + X(r.total)) / 2, y + bh / 2);
        if (!narrow) { ctx.textAlign = "left"; ctx.font = `600 12px ${c.font}`; ctx.fillStyle = c.ink; const tx = X(r.total) + 6; if (tx < w - 70) ctx.fillText(money(r.total), tx, y + bh / 2); }
      });
      const bx = X(BUDGET);
      ctx.strokeStyle = c.good; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(bx, top - 4); ctx.lineTo(bx, h - 24); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = c.good; ctx.font = `600 11px ${c.font}`; ctx.textBaseline = "bottom";
      ctx.textAlign = bx > w - 120 ? "right" : "left";
      ctx.fillText(`budget ${money(BUDGET)}/month`, bx + (bx > w - 120 ? -4 : 4), top - 6);
      ctx.fillStyle = c.muted; ctx.font = `10px ${c.font}`; ctx.textAlign = "left"; ctx.textBaseline = "bottom";
      ctx.fillText("monthly bill · blue = input tokens · orange = output tokens · example prices", padL, h - 4);
    });
    function update() {
      const p = params(), r = bill(p);
      const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
      set("bc-total", money(r.total) + "/month");
      set("bc-q", r.quality.toFixed(1));
      set("bc-perreq", "$" + r.perRequest.toFixed(4));
      set("bc-peruser", "$" + r.perUser.toFixed(2) + "/month");
      set("bc-day", money(r.total / 30) + "/day");
      const t = $("bc-total-stat"); t.classList.toggle("good", r.total <= BUDGET); t.classList.toggle("bad", r.total > BUDGET);
      const q = $("bc-q-stat"); q.classList.toggle("good", r.quality >= MIN_Q); q.classList.toggle("bad", r.quality < MIN_Q);
      inp.route.disabled = p.tier === "small";
      const T = TIERS[p.tier];
      set("bc-rx", `1 call to ${T.name}: ${p.tin.toLocaleString()} in × $${T.pin}/M + ${p.tout} out × $${T.pout}/M = $${callCost(T, p.tin, p.tout).toFixed(5)}`);
      if (touched) L.challenge(ui.ch, r.total <= BUDGET && r.quality >= MIN_Q && p.req >= START.req);
      view.redraw();
    }
    ids.forEach((k) => inp[k].addEventListener("input", () => { touched = true; update(); }));
    ui.tier.addEventListener("change", () => { touched = true; update(); });
    ui.batch.addEventListener("change", () => { touched = true; update(); });
    $("bc-reset").addEventListener("click", () => {
      Object.entries(START).forEach(([k, v]) => { if (inp[k]) { inp[k].value = k === "route" || k === "cache" ? v * 100 : v; L.syncRange(inp[k]); } });
      ui.tier.value = START.tier; ui.batch.checked = START.batch; update();
    });
    update();
  }

  /* ===================== Viz 2: a month of spend, alerts and caps ===================== */
  const mb = { cv: $("mb-canvas"), alert: $("mb-alert"), cap: $("mb-cap"), bug: $("mb-bug"), ch: $("ch-mb") };
  if (mb.cv && mb.alert && mb.cap) {
    let bug = false, touched = false;
    const opts = () => ({ alertPct: +mb.alert.value, cap: +mb.cap.value, bug });
    const view = L.canvas(mb.cv, (ctx, w, h, c) => {
      const R = month(opts());
      const pad = { l: 46, r: 46, t: 40, b: 34 };
      const maxDay = Math.max(200, ...R.days.map((d) => d.normal + d.bug)) * 1.1;
      const maxCum = Math.max(4000, R.total * 1.05);
      const X = (d) => pad.l + ((w - pad.l - pad.r) * (d - 0.5)) / 30;
      const bw = Math.max(3, ((w - pad.l - pad.r) / 30) * 0.7);
      const Yd = L.scale([0, maxDay], [h - pad.b, pad.t]), Yc = L.scale([0, maxCum], [h - pad.b, pad.t]);
      ctx.strokeStyle = c.line; ctx.lineWidth = 1; ctx.font = `10px ${c.font}`;
      for (let i = 0; i <= 4; i++) {
        const y = pad.t + ((h - pad.t - pad.b) * i) / 4;
        ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke(); ctx.globalAlpha = 1;
        ctx.fillStyle = c.muted; ctx.textAlign = "right"; ctx.textBaseline = "middle";
        ctx.fillText("$" + Math.round(Yd.invert(y)), pad.l - 5, y);
        ctx.fillStyle = c.c4; ctx.textAlign = "left";
        ctx.fillText("$" + (Yc.invert(y) / 1000).toFixed(1) + "k", w - pad.r + 5, y);
      }
      R.days.forEach((d) => {
        const x = X(d.d) - bw / 2;
        ctx.fillStyle = d.sale ? c.c5 : L.alpha(c.c1, 0.8);
        ctx.fillRect(x, Yd(d.normal), bw, Yd(0) - Yd(d.normal));
        if (d.bug > 0) { ctx.fillStyle = c.bad; ctx.fillRect(x, Yd(d.normal + d.bug), bw, Yd(d.normal) - Yd(d.normal + d.bug)); }
        if (d.blocked > 0.5) { ctx.strokeStyle = c.bad; ctx.lineWidth = 1.5; ctx.setLineDash([2, 2]); ctx.strokeRect(x, Yd(d.normal + d.bug + d.blocked), bw, Yd(d.normal + d.bug) - Yd(d.normal + d.bug + d.blocked)); ctx.setLineDash([]); }
        const mark = (col) => {
          const y = Math.max(pad.t - 6, Yd(d.normal + d.bug + d.blocked) - 9);
          ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X(d.d), y, 6, 0, 7); ctx.fill();
          ctx.fillStyle = c.surface; ctx.font = `700 9px ${c.font}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("!", X(d.d), y);
        };
        if (d.alert) mark(c.good); else if (d.falseAlarm) mark(c.c5);
      });
      // cap line
      if (+mb.cap.value > 0) {
        ctx.strokeStyle = c.c2; ctx.setLineDash([3, 3]); ctx.lineWidth = 1.2; const y = Yd(+mb.cap.value);
        ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = c.c2; ctx.font = `600 10px ${c.font}`; ctx.textAlign = "left"; ctx.textBaseline = "bottom"; ctx.fillText("daily cap", pad.l + 4, y - 2);
      }
      // cumulative spend + budget
      let cum = 0;
      ctx.strokeStyle = c.c4; ctx.lineWidth = 2.5; ctx.beginPath();
      R.days.forEach((d, i) => { cum += d.normal + d.bug; const x = X(d.d) + bw / 2, y = Yc(cum); if (i) ctx.lineTo(x, y); else ctx.moveTo(X(d.d) - bw / 2, Yc(0)), ctx.lineTo(x, y); });
      ctx.stroke();
      const by = Yc(BUDGET);
      ctx.strokeStyle = c.c4; ctx.setLineDash([6, 4]); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(pad.l, by); ctx.lineTo(w - pad.r, by); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = c.c4; ctx.font = `600 11px ${c.font}`; ctx.textAlign = "right"; ctx.textBaseline = "bottom";
      ctx.fillText("monthly budget $3,000", w - pad.r - 2, by - 3);
      ctx.fillStyle = c.muted; ctx.font = `10px ${c.font}`; ctx.textAlign = "center"; ctx.textBaseline = "top";
      [1, 5, 10, 15, 20, 25, 30].forEach((d) => ctx.fillText("day " + d, X(d), h - pad.b + 6));
      ctx.textAlign = "left"; ctx.textBaseline = "bottom"; ctx.font = `600 11px ${c.font}`;
      ctx.fillStyle = c.c1; ctx.fillText("daily spend", pad.l, 18);
      ctx.fillStyle = c.c4; ctx.fillText("running total", pad.l + 84, 18);
    });
    function update() {
      const R = month(opts());
      const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
      set("mb-cap-out", +mb.cap.value > 0 ? "$" + mb.cap.value + "/day" : "off");
      set("mb-total", money(R.total));
      set("mb-bugcost", bug ? money(R.bugCost) : "no bug");
      set("mb-false", String(R.falseAlarms));
      set("mb-blocked", money(R.blocked));
      set("mb-caught", !bug ? "–" : R.caught ? `yes, day ${Math.floor(R.alerts.find((a) => a.real).t / 24) + 1} at ${R.alerts.find((a) => a.real).t % 24}:00` : "never (found on the invoice)");
      const t = $("mb-total-stat"); t.classList.toggle("good", R.total <= BUDGET); t.classList.toggle("bad", R.total > BUDGET);
      $("mb-false-stat").classList.toggle("bad", R.falseAlarms > 0);
      $("mb-blocked-stat").classList.toggle("bad", R.blocked > 0.5);
      mb.bug.textContent = bug ? "Remove the bug" : "🐛 Inject agent-loop bug on day 12";
      mb.bug.setAttribute("aria-pressed", bug ? "true" : "false");
      if (touched) L.challenge(mb.ch, bug && R.total <= BUDGET && R.falseAlarms === 0 && R.blocked < 0.5);
      view.redraw();
    }
    [mb.alert, mb.cap].forEach((el) => el.addEventListener("input", () => { touched = true; update(); }));
    mb.bug.addEventListener("click", () => { bug = !bug; touched = true; update(); });
    update();
  }
})();
