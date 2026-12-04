/* Lesson 3 · Caching. (1) A stream of shop questions hits an exact cache and a semantic cache
 * (toy embedding: bag of word-meanings); a threshold slider trades hit rate against wrong answers.
 * (2) Provider prompt caching for a long, repeated prefix, on a one-hour request timeline. */
(function () {
  "use strict";

  /* PURE-START */
  const STOP = new Set("a an the is are do does i my me you your can to in for of with on there it be will how what when where which any by at this that am take come".split(" "));
  // Toy "embedding": each word maps to a meaning; similar words share one. Weights say how much a meaning matters.
  const CONCEPT = {
    long: "time", days: "time", day: "time", time: "time", soon: "time", quickly: "time", fast: "time",
    delivery: "deliver", deliver: "deliver", shipping: "deliver", ship: "deliver", arrive: "deliver", reach: "deliver",
    dhaka: "dhaka", inside: "inside", chattogram: "ctg", chittagong: "ctg", sylhet: "sylhet",
    return: "return", returns: "return", returning: "return", send: "return", back: "return", policy: "policy", rules: "policy",
    product: "item", item: "item", items: "item", things: "item", phone: "phone", phones: "phone", mobile: "phone",
    pay: "pay", payment: "pay", accept: "pay", paying: "pay", bkash: "bkash", nagad: "nagad", card: "card",
    cash: "cash", cod: "cash",
    eid: "eid", sale: "sale", offer: "sale", offers: "sale", deal: "sale", deals: "sale", discount: "discount", discounts: "discount",
    order: "order", parcel: "order", package: "order", track: "where", tracking: "where", status: "where", where: "where",
    refund: "refund", money: "refund", warranty: "warranty", guarantee: "warranty",
    available: "avail", have: "avail", get: "avail", allowed: "avail", possible: "avail", option: "avail",
  };
  const WEIGHT = { dhaka: 0.7, ctg: 0.7, sylhet: 0.7, bkash: 0.7, nagad: 0.7, card: 0.7, inside: 0.3, avail: 0.4, item: 0.6, time: 0.9, policy: 0.7 };
  const ANSWER = {
    dhk: "Inside Dhaka: 1–2 days.", ctg: "Chattogram: 2–3 days.", syl: "Sylhet: 3–4 days.",
    ret: "Unused items can be returned within 7 days.", bkash: "Yes, bKash is accepted.", nagad: "Yes, Nagad is accepted.",
    card: "Yes, Visa and Mastercard.", cod: "Yes, cash on delivery everywhere.", eid: "Up to 30% off during the Eid sale.",
    refund: "Refunds take 5–7 working days.", warr: "Phones have a 1-year warranty.", track: "Your order #… is out for delivery.",
  };
  // [question, intent, personal?] in arrival order
  const STREAM = [
    ["How long does delivery take in Dhaka?", "dhk"], ["What is your return policy?", "ret"], ["Can I pay with bKash?", "bkash"],
    ["how long does delivery take in dhaka?", "dhk"], ["Where is my order?", "track", 1], ["Is there an Eid sale discount?", "eid"],
    ["How many days for delivery inside Dhaka?", "dhk"], ["Do you accept bKash payment?", "bkash"], ["How long does delivery take in Chattogram?", "ctg"],
    ["Can I return a product?", "ret"], ["Do you have cash on delivery?", "cod"], ["Where is my order?", "track", 1],
    ["What discounts are there for Eid?", "eid"], ["Can I pay with Nagad?", "nagad"], ["How long does a refund take?", "refund"],
    ["What is your return policy?", "ret"], ["Is cash on delivery available?", "cod"], ["Delivery time in Dhaka?", "dhk"],
    ["Do phones come with a warranty?", "warr"], ["Track my order", "track", 1], ["Is bKash payment available?", "bkash"],
    ["When will I get my refund money?", "refund"], ["Eid offer discount?", "eid"], ["How do I return an item?", "ret"],
    ["Can I pay by card?", "card"], ["How long does delivery take in Sylhet?", "syl"], ["Is there an Eid sale discount?", "eid"],
    ["Do you accept Nagad payment?", "nagad"], ["Where is my parcel?", "track", 1], ["Delivery time in Chattogram?", "ctg"],
    ["Is there a warranty on mobile phones?", "warr"], ["Can I pay with bKash?", "bkash"],
  ];
  function embed(q) {
    const v = {};
    q.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w)).forEach((w) => {
      const c = CONCEPT[w] || "w:" + w; v[c] = (v[c] || 0) + (WEIGHT[c] || 1);
    });
    return v;
  }
  function cosine(a, b) {
    let d = 0, na = 0, nb = 0;
    for (const k in a) { na += a[k] * a[k]; if (b[k]) d += a[k] * b[k]; }
    for (const k in b) nb += b[k] * b[k];
    return na && nb ? d / Math.sqrt(na * nb) : 0;
  }
  const normalize = (q) => q.toLowerCase().trim().replace(/\s+/g, " ").replace(/[?.!]+$/, "");
  const EMB = STREAM.map((s) => embed(s[0]));
  /** Run the first n questions through the caches. Returns per-question events and totals. */
  function runStream(th, skipPersonal, n) {
    const cache = [], ev = [];
    const tot = { exact: 0, sem: 0, wrong: 0, leak: 0, miss: 0, n: 0 };
    for (let i = 0; i < Math.min(n, STREAM.length); i++) {
      const [q, intent, pers] = STREAM[i];
      tot.n++;
      if (pers && skipPersonal) { tot.miss++; ev.push({ i, kind: "skip" }); continue; }
      const key = normalize(q);
      const ex = cache.find((c) => c.key === key);
      if (ex) { tot.exact++; if (pers) { tot.leak++; tot.wrong++; } ev.push({ i, kind: "exact", from: ex.i, wrong: !!pers }); continue; }
      let best = null, bs = -1;
      cache.forEach((c) => { const s = cosine(EMB[i], EMB[c.i]); if (s > bs) { bs = s; best = c; } });
      if (best && bs >= th - 1e-9) {
        const wrong = best.intent !== intent || !!pers;
        tot.sem++; if (wrong) tot.wrong++; if (pers) tot.leak++;
        ev.push({ i, kind: "sem", from: best.i, sim: bs, wrong });
        continue;
      }
      tot.miss++; cache.push({ i, key, intent });
      ev.push({ i, kind: "miss", sim: best ? bs : null, from: best ? best.i : null });
    }
    tot.hits = tot.exact + tot.sem;
    tot.hitRate = tot.n ? tot.hits / tot.n : 0;
    return { ev, tot };
  }

  /* Provider prompt caching on a 60-minute timeline. Example prices per million tokens. */
  const PP = { input: 3, output: 15, write5: 1.25, write60: 2, read: 0.1, q: 150, out: 250 };
  function promptTimeline(prefix, perHour, ttlMin, stamp, seed) {
    // request times: deterministic jittered gaps averaging 60/perHour minutes
    let r = seed >>> 0 || 1;
    const rand = () => { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; return r / 4294967296; };
    const times = [];
    let t = rand() * (60 / perHour);
    while (t < 60) { times.push(t); t += (60 / perHour) * (0.35 + 1.3 * rand()); }
    let expires = -1;
    const writeMult = ttlMin > 5 ? PP.write60 : PP.write5;
    const reqs = times.map((tm) => {
      const hit = !stamp && tm <= expires;          // a timestamp makes every prefix new, so it never matches
      if (!stamp) expires = tm + ttlMin;            // a write or a read (re)starts the timer
      const prefixCost = (prefix * PP.input * (hit ? PP.read : writeMult)) / 1e6;
      const cost = prefixCost + (PP.q * PP.input + PP.out * PP.output) / 1e6;
      const ttft = 0.35 + (hit ? 0 : prefix / 12000);   // illustrative: reading a long prompt takes time
      return { t: tm, hit, cost, ttft };
    });
    const base = ((prefix + PP.q) * PP.input + PP.out * PP.output) / 1e6;  // same request with no caching at all
    const n = reqs.length || 1;
    const avg = reqs.reduce((s, q) => s + q.cost, 0) / n;
    return { reqs, base, avg, saving: 1 - avg / base, hitRate: reqs.filter((q) => q.hit).length / n, ttft: reqs.reduce((s, q) => s + q.ttft, 0) / n };
  }
  const API = { runStream, promptTimeline, STREAM, ANSWER };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  /* PURE-END */

  if (typeof window === "undefined") return;
  const L = window.LearnAI;
  if (!L) return;
  const $ = (id) => document.getElementById(id);

  /* ===================== Viz 1: exact + semantic cache ===================== */
  const ui = { cv: $("sc-canvas"), th: $("sc-th"), pers: $("sc-pers"), feed: $("sc-feed"), ch: $("ch-sc") };
  if (ui.cv && ui.th && ui.feed) {
    let pos = 0, timer = 0, touched = false;
    const LLM_COST = 0.004, LLM_S = 2.1, SEM_S = 0.06, EX_S = 0.005;   // example cost per LLM call and latencies
    const sweep = () => {
      const out = [];
      for (let k = 50; k <= 100; k++) { const r = runStream(k / 100, ui.pers.checked, STREAM.length); out.push({ th: k / 100, hit: r.tot.hitRate, wrong: r.tot.wrong / r.tot.n }); }
      return out;
    };
    let SW = sweep();
    const view = L.canvas(ui.cv, (ctx, w, h, c) => {
      const narrow = w < 460;
      const ax = L.axes(ctx, w, h, c, { x: [0.5, 1], y: [0, 80], pad: { l: narrow ? 40 : 48, r: 14, t: 26, b: 40 }, ticks: 5,
        xLabel: "similarity threshold", yLabel: "% of all questions", fmtX: (v) => v.toFixed(1), fmtY: (v) => Math.round(v) });
      const line = (key, col) => {
        ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.beginPath();
        SW.forEach((d, i) => { const X = ax.sx(d.th), Y = ax.sy(d[key] * 100); if (i) { ctx.lineTo(X, ax.sy(SW[i - 1][key] * 100)); ctx.lineTo(X, Y); } else ctx.moveTo(X, Y); });
        ctx.stroke();
      };
      line("hit", c.c1); line("wrong", c.bad);
      const th = +ui.th.value, X = ax.sx(th);
      ctx.strokeStyle = c.ink; ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(X, 22); ctx.lineTo(X, h - 40); ctx.stroke(); ctx.setLineDash([]);
      const cur = runStream(th, ui.pers.checked, STREAM.length).tot;
      [[cur.hitRate, c.c1], [cur.wrong / cur.n, c.bad]].forEach(([v, col]) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X, ax.sy(v * 100), 5, 0, 7); ctx.fill(); });
      ctx.font = `600 12px ${c.font}`; ctx.textBaseline = "middle"; ctx.textAlign = "left";
      ctx.fillStyle = c.c1; ctx.fillRect(ax.pad.l + 4, 10, 14, 3); ctx.fillText("hit rate", ax.pad.l + 22, 12);
      ctx.fillStyle = c.bad; ctx.fillRect(ax.pad.l + 90, 10, 14, 3); ctx.fillText("wrong answers served", ax.pad.l + 108, 12);
    });

    function sourceText(i) { return `“${STREAM[i][0]}”`; }
    function render() {
      const th = +ui.th.value;
      const { ev, tot } = runStream(th, ui.pers.checked, pos);
      ui.feed.replaceChildren(...ev.slice().reverse().map((e, k) => {
        const q = STREAM[e.i][0];
        let tag, why;
        if (e.kind === "skip") { tag = L.h("span", { class: "tag purple" }, "personal → LLM"); why = "Never cached: the answer is different for every user."; }
        else if (e.kind === "exact") { tag = L.h("span", { class: "tag " + (e.wrong ? "bad" : "good") }, e.wrong ? "exact hit ✗ LEAK" : "exact hit"); why = e.wrong ? `Served another customer's order status! Same text as ${sourceText(e.from)}.` : `Same text (after lower-casing) as ${sourceText(e.from)}.`; }
        else if (e.kind === "sem") { tag = L.h("span", { class: "tag " + (e.wrong ? "bad" : "good") }, e.wrong ? "semantic hit ✗ WRONG" : "semantic hit"); why = `Similarity ${e.sim.toFixed(2)} to ${sourceText(e.from)}` + (e.wrong ? ` → replied “${ANSWER[STREAM[e.from][1]]}”` : ""); }
        else { tag = L.h("span", { class: "tag muted" }, "miss → LLM"); why = e.sim == null ? "Cache empty. Called the LLM and saved the answer." : `Closest was ${e.sim.toFixed(2)}, below ${th.toFixed(2)}. Called the LLM and saved the answer.`; }
        return L.h("li", { class: k === 0 ? "new" : "" }, tag, L.h("span", { class: "qt" }, q), L.h("span", { class: "why" }, why));
      }));
      if (!pos) ui.feed.append(L.h("li", {}, L.h("span", { class: "tag muted" }, "ready"), L.h("span", { class: "qt" }, "Press Play to send questions in."), L.h("span", { class: "why" }, `${STREAM.length} questions from shoppers on Eid sale day.`)));
      const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
      const calls = tot.miss;
      set("sc-pos", `${pos} / ${STREAM.length}`);
      set("sc-hit", tot.n ? Math.round(tot.hitRate * 100) + "%" : "–");
      set("sc-wrong", String(tot.wrong));
      set("sc-leak", String(tot.leak));
      set("sc-save", tot.n ? `$${((tot.hits * LLM_COST * 100000) / tot.n).toFixed(0)} per 100k questions` : "–");
      const lat = tot.n ? (tot.miss * LLM_S + tot.exact * EX_S + tot.sem * SEM_S) / tot.n : 0;
      set("sc-lat", tot.n ? lat.toFixed(2) + " s" : "–");
      set("sc-calls", `${calls} of ${tot.n}`);
      $("sc-wrong-stat").classList.toggle("bad", tot.wrong > 0); $("sc-wrong-stat").classList.toggle("good", tot.n > 0 && tot.wrong === 0);
      $("sc-leak-stat").classList.toggle("bad", tot.leak > 0);
      $("sc-hit-stat").classList.toggle("good", tot.hits >= 14);
      if (touched && pos >= STREAM.length) L.challenge(ui.ch, tot.hits >= 14 && tot.wrong === 0 && tot.leak === 0);
      view.redraw();
    }
    function stop() { clearInterval(timer); timer = 0; $("sc-play").textContent = "Play ▸"; }
    function play() {
      if (timer) { stop(); return; }
      if (pos >= STREAM.length) pos = 0;
      if (L.reducedMotion()) { pos = STREAM.length; render(); return; }
      $("sc-play").textContent = "Pause";
      timer = setInterval(() => { pos++; render(); if (pos >= STREAM.length) stop(); }, 420);
    }
    $("sc-play").addEventListener("click", play);
    $("sc-step").addEventListener("click", () => { stop(); if (pos < STREAM.length) pos++; render(); });
    $("sc-all").addEventListener("click", () => { stop(); pos = STREAM.length; render(); });
    $("sc-reset").addEventListener("click", () => { stop(); pos = 0; render(); });
    ui.th.addEventListener("input", () => { touched = true; render(); });
    ui.pers.addEventListener("change", () => { touched = true; SW = sweep(); render(); });
    render();
  }

  /* ===================== Viz 2: provider prompt caching ===================== */
  const pc = { cv: $("pc-canvas"), prefix: $("pc-prefix"), rate: $("pc-rate"), ttl: $("pc-ttl"), stamp: $("pc-stamp"), ch: $("ch-pc") };
  if (pc.cv && pc.prefix) {
    let touched = false;
    const state = () => promptTimeline(+pc.prefix.value, +pc.rate.value, pc.ttl.value === "60" ? 60 : 5, pc.stamp.checked, 11);
    const view = L.canvas(pc.cv, (ctx, w, h, c) => {
      const R = state(), ttl = pc.ttl.value === "60" ? 60 : 5;
      const padL = 14, padR = 14, X = L.scale([0, 60], [padL, w - padR]);
      const yBar = 46, yTick = 98;
      ctx.font = `600 11px ${c.font}`; ctx.fillStyle = c.ink2; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText(pc.stamp.checked ? "cached prefix: none (the timestamp changes every request)" : `cached prefix lifetime (TTL ${ttl} min, refreshed on every hit)`, padL, 14);
      // cache lifetimes
      if (!pc.stamp.checked) {
        let start = null, end = -1;
        const segs = [];
        R.reqs.forEach((q) => { if (q.t > end) { if (start !== null) segs.push([start, end]); start = q.t; } end = q.t + ttl; });
        if (start !== null) segs.push([start, end]);
        segs.forEach(([a, b]) => {
          ctx.fillStyle = L.alpha(c.c3, 0.25); ctx.fillRect(X(a), yBar, Math.max(2, X(Math.min(60, b)) - X(a)), 20);
          ctx.strokeStyle = c.c3; ctx.lineWidth = 1; ctx.strokeRect(X(a), yBar, Math.max(2, X(Math.min(60, b)) - X(a)), 20);
        });
      }
      // axis
      ctx.strokeStyle = c.line; ctx.beginPath(); ctx.moveTo(padL, yTick + 34); ctx.lineTo(w - padR, yTick + 34); ctx.stroke();
      ctx.fillStyle = c.muted; ctx.font = `10px ${c.font}`; ctx.textAlign = "center";
      for (let m = 0; m <= 60; m += 10) ctx.fillText(m + " min", Math.min(w - 26, Math.max(18, X(m))), yTick + 40);
      // requests
      R.reqs.forEach((q) => {
        const x = X(q.t);
        ctx.fillStyle = q.hit ? c.good : c.c2;
        ctx.fillRect(x - 2.5, yTick, 5, 30);
      });
      ctx.font = `600 11px ${c.font}`; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillStyle = c.good; ctx.fillText("■ cache read (cheap)", padL, h - 22);
      ctx.fillStyle = c.c2; ctx.fillText(pc.stamp.checked ? "■ full price + write fee" : "■ cache write (a bit dearer)", padL + 150, h - 22);
    });
    function update() {
      const R = state();
      const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
      set("pc-n", String(R.reqs.length));
      set("pc-hit", Math.round(R.hitRate * 100) + "%");
      set("pc-cost", `$${(R.avg * 1000).toFixed(2)} vs $${(R.base * 1000).toFixed(2)}`);
      set("pc-save", (R.saving >= 0 ? "" : "+") + Math.round(Math.abs(R.saving) * 100) + "%" + (R.saving >= 0 ? " cheaper" : " MORE"));
      set("pc-ttft", R.ttft.toFixed(2) + " s");
      const s = $("pc-save-stat"); s.classList.toggle("good", R.saving >= 0.5); s.classList.toggle("bad", R.saving < 0);
      if (touched) L.challenge(pc.ch, +pc.rate.value <= 10 && R.saving >= 0.5);
      view.redraw();
    }
    [pc.prefix, pc.rate].forEach((el) => el.addEventListener("input", () => { touched = true; update(); }));
    [pc.ttl, pc.stamp].forEach((el) => el.addEventListener("change", () => { touched = true; update(); }));
    update();
  }
})();
