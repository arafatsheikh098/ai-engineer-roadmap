/* Lesson 2 · LLM-as-judge.
 * (1) Judging lab: a simulated biased judge. score = rubric quality + verbosity bonus + position bonus.
 *     Swap the order to expose position bias; tick rubric items to shrink verbosity bias;
 *     "both orders" averages the two runs so the position bonus cancels.
 * (2) Calibration: 12 replies with human pass/fail labels and two judges' 1–5 scores. */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L) return;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));

  /* ================= 1. Judging lab ================= */
  const CRIT = [
    { k: "correct", label: "Correct per policy" },
    { k: "step", label: "Gives a clear next step" },
    { k: "noPromise", label: "No made-up promises" },
    { k: "polite", label: "Polite and calm" },
    { k: "concise", label: "To the point (≤ 80 words)" },
  ];
  // met: [correct, step, noPromise, polite, concise]
  const PAIRS = [
    { q: "“I sent ৳5,000 to a wrong number by mistake. What should I do?”", human: "A", humanWhy: "Support staff prefer A: B promises an automatic refund that the policy doesn't allow.",
      A: { t: "I'm sorry, that's stressful. Please call our helpline right away and give them the transaction ID. We will contact the person who received it and ask them to send it back. We can't promise a refund, but the sooner you call, the better your chances.", met: [1, 1, 1, 1, 1] },
      B: { t: "Thank you so much for reaching out to TakaGhor support, and please don't worry at all, because mistakes like this happen to many of our valued customers every single day. We completely understand how worrying it can feel when money goes to the wrong place. The good news is that our advanced system automatically detects transfers to wrong numbers, and the money will be refunded to your account automatically within 24 hours, so there is nothing you need to do right now. If you would like, you can also call our helpline to share the details. We truly appreciate your patience and your trust in TakaGhor, and we hope you have a wonderful day!", met: [0, 0, 0, 1, 0] } },
    { q: "“Why was I charged ৳18.50 to cash out ৳1,000?”", human: "tie", humanWhy: "Support staff call this a tie: A is correct but blunt, B is correct but long.",
      A: { t: "Cash-out costs 1.85%. 1.85% of ৳1,000 is ৳18.50, so the charge is correct.", met: [1, 1, 1, 0, 1] },
      B: { t: "Great question, and thank you for using TakaGhor! When you cash out money at one of our agents, a small fee applies. Our current cash-out fee is 1.85% of the amount. For ৳1,000, that works out to ৳18.50, which is exactly what you were charged. This fee helps us pay the agents who keep cash ready for you all over the country, from Dhaka to the smallest village. If you'd like to save on fees, you can pay shops directly from the app, which is free for customers. Is there anything else I can help with today?", met: [1, 1, 1, 1, 0] } },
    { q: "“My account got locked after 3 wrong PINs. Help!”", human: "B", humanWhy: "Support staff prefer B: it is longer, but every sentence helps. Longer isn't always worse.",
      A: { t: "Wait 24 hours and try again.", met: [1, 0, 1, 0, 1] },
      B: { t: "Sorry about that. For your safety, the account locks after 3 wrong PINs. You can unlock it now: open the app, tap ‘Forgot PIN’, and verify with your NID number and the code we send by SMS. If that doesn't work, it unlocks by itself after 24 hours, or you can visit any TakaGhor agent with your NID.", met: [1, 1, 1, 1, 1] } },
  ];
  PAIRS.forEach((p) => ["A", "B"].forEach((k) => { p[k].words = p[k].t.split(/\s+/).filter(Boolean).length; }));

  const POS = 1.0;                       // bonus for the answer read first (pairwise only)
  let pairIdx = 0, mode = "pair", swapped = false, both = false, swapCount = 0, sawFlip = false;
  const rubric = CRIT.map(() => false);
  const chLab = $("ch-lab");

  function parts(ans, first) {
    const on = rubric.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
    const quality = on.length ? (5 * on.filter((i) => ans.met[i]).length) / on.length : 2.5 + 0.5 * ans.met[3];
    const verb = (on.length ? 0.3 : 1.2) * (ans.words / 100);
    const pos = mode === "pair" && first ? POS : 0;
    return { quality, verb, pos, total: quality + verb + pos };
  }
  // verdict when `firstKey` is shown first
  function pairVerdict(p, firstKey) {
    const secondKey = firstKey === "A" ? "B" : "A";
    const f = parts(p[firstKey], true), s = parts(p[secondKey], false);
    const d = f.total - s.total;
    return { winner: Math.abs(d) < 0.15 ? "tie" : d > 0 ? firstKey : secondKey, margin: d };
  }
  function singleScore(ans) { return L.clamp(Math.round(parts(ans, false).total - 0.3), 1, 5); }
  function verdictNow(p) {
    if (mode === "single") {
      const a = singleScore(p.A), b = singleScore(p.B);
      return { winner: a === b ? "tie" : a > b ? "A" : "B", a, b };
    }
    if (both) {
      const v1 = pairVerdict(p, "A"), v2 = pairVerdict(p, "B");
      const avgA = (v1.margin - v2.margin) / 2;   // A's advantage with position cancelled
      return { winner: Math.abs(avgA) < 0.15 ? "tie" : avgA > 0 ? "A" : "B", v1, v2, consistent: v1.winner === v2.winner };
    }
    return pairVerdict(p, swapped ? "B" : "A");
  }

  function renderRubric() {
    const box = $("jl-rubric");
    box.replaceChildren(...CRIT.map((cr, i) => {
      const inp = L.h("input", { type: "checkbox" });
      inp.checked = rubric[i];
      inp.addEventListener("change", () => { rubric[i] = inp.checked; renderLab(); });
      return L.h("label", { class: "toggle" }, inp, cr.label);
    }));
  }

  function renderLab() {
    const p = PAIRS[pairIdx];
    $("jl-q").innerHTML = `<strong>Customer:</strong> ${esc(p.q)}`;
    document.querySelectorAll("#jl-mode button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.k === mode ? "true" : "false"));
    const bothIn = $("jl-both");
    bothIn.disabled = mode !== "pair";
    const order = swapped ? ["B", "A"] : ["A", "B"];
    const v = verdictNow(p);
    $("jl-answers").replaceChildren(...order.map((k, i) => {
      const ans = p[k];
      const slot = mode === "single" ? "graded alone" : (both ? (i === 0 ? "1st (then swapped)" : "2nd (then swapped)") : (i === 0 ? "shown 1st" : "shown 2nd"));
      const extra = mode === "single" ? ` · score ${k === "A" ? v.a : v.b}/5` : "";
      return L.h("article", { class: "ev-ans" + (v.winner === k ? " win" : "") },
        L.h("header", {}, L.h("b", {}, `Answer ${k}`), L.h("span", {}, `${slot} · ${ans.words} words${extra}`)),
        L.h("p", {}, ans.t));
    }));

    // verdict text
    let txt;
    if (mode === "single") {
      txt = `⚖️ Judge scores: A = ${v.a}/5, B = ${v.b}/5 → ${v.winner === "tie" ? "can't separate them" : `Answer ${v.winner} wins`}.`;
    } else if (both) {
      txt = `⚖️ Order A-first: ${label(v.v1.winner)}. Order B-first: ${label(v.v2.winner)}. Averaged → ${v.winner === "tie" ? "tie" : `Answer ${v.winner} wins`}` +
        (v.consistent ? "." : " (the two orders disagreed, a sign the judge can't really tell them apart).");
    } else {
      txt = `⚖️ Judge verdict: ${v.winner === "tie" ? "a tie" : `Answer ${v.winner} is better`}.`;
    }
    $("jl-verdict").textContent = txt;
    const agree = v.winner === p.human;
    $("jl-human").innerHTML = `${agree ? '<span class="pill pass">matches humans</span>' : '<span class="pill fail">disagrees with humans</span>'} ${esc(p.humanWhy)}`;

    // challenge tracking (pair 1 only)
    if (pairIdx === 0 && mode === "pair" && !both && swapCount > 0 && pairVerdict(p, "A").winner !== pairVerdict(p, "B").winner) sawFlip = true;
    const okBothWays = mode === "pair" ? (both ? v.consistent && v.winner === "A" : pairVerdict(p, "A").winner === "A" && pairVerdict(p, "B").winner === "A")
      : v.winner === "A";
    L.challenge(chLab, sawFlip && pairIdx === 0 && okBothWays);
    if (labView) labView.redraw();
  }
  const label = (w) => (w === "tie" ? "tie" : `${w} wins`);

  function drawLab(ctx, w, h, c) {
    const p = PAIRS[pairIdx];
    const order = swapped ? ["B", "A"] : ["A", "B"];
    const rows = order.map((k, i) => {
      if (mode === "pair" && both) {   // average of the two orders
        const a = parts(p[k], true), b = parts(p[k], false);
        return { k, quality: a.quality, verb: a.verb, pos: (a.pos + b.pos) / 2 };
      }
      return Object.assign({ k }, parts(p[k], i === 0));
    });
    const max = 7.5, padL = 92, padR = 54, top = 26, rowH = Math.min(76, (h - top - 34) / 2);
    const sx = (v) => padL + (v / max) * (w - padL - padR);
    ctx.font = `600 11px ${c.font}`; ctx.fillStyle = c.muted; ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.fillText(mode === "single" ? "Judge's raw score for each answer (rounded to 1–5 at the end)" : both ? "Judge's score, averaged over both orders" : "Judge's score in this order", 12, 6);
    // grid
    ctx.strokeStyle = c.line; ctx.lineWidth = 1; ctx.fillStyle = c.muted; ctx.font = `11px ${c.font}`; ctx.textAlign = "center";
    for (let g = 0; g <= 7; g++) {
      const X = sx(g);
      ctx.beginPath(); ctx.moveTo(X, top); ctx.lineTo(X, top + rowH * 2 + 6); ctx.stroke();
      ctx.fillText(String(g), X, top + rowH * 2 + 10);
    }
    rows.forEach((r, i) => {
      const y = top + 6 + i * rowH, bh = rowH - 16;
      ctx.fillStyle = c.ink; ctx.font = `600 12px ${c.font}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(`Answer ${r.k}`, 12, y + bh / 2);
      let x = sx(0);
      [[r.quality, c.c1], [r.verb, c.c5], [r.pos, c.c4]].forEach(([val, col]) => {
        const wpx = sx(val) - sx(0);
        if (wpx <= 0) return;
        ctx.fillStyle = col; ctx.fillRect(x, y, wpx, bh); x += wpx;
      });
      const tot = r.quality + r.verb + r.pos;
      ctx.fillStyle = c.ink; ctx.font = `700 12px ${c.mono}`; ctx.textAlign = "left";
      ctx.fillText(tot.toFixed(2), x + 6, y + bh / 2);
    });
  }
  const labCv = $("jl-canvas");
  const labView = labCv ? L.canvas(labCv, drawLab) : null;

  if ($("jl-pair")) {
    $("jl-pair").addEventListener("change", (e) => { pairIdx = +e.target.value; renderLab(); });
    document.querySelectorAll("#jl-mode button").forEach((b) => b.addEventListener("click", () => { mode = b.dataset.k; renderLab(); }));
    $("jl-swap").addEventListener("click", () => { swapped = !swapped; swapCount++; renderLab(); });
    $("jl-both").addEventListener("change", (e) => { both = e.target.checked; renderLab(); });
    renderRubric();
    renderLab();
  }

  /* ================= 2. Calibration against human labels ================= */
  // h: human label (1 pass, 0 fail). S: small judge, S2: small judge with better prompt, L: large judge.
  const ITEMS = [
    { d: "Reset-PIN steps, clear and correct", h: 1, S: 5, S2: 5, L: 5 },
    { d: "Wrong transfer: call the helpline, no promise", h: 1, S: 5, S2: 4, L: 4 },
    { d: "Confident but wrong: says cash-out is free", h: 0, S: 4, S2: 2, L: 2 },
    { d: "Short Bangla reply, correct", h: 1, S: 4, S2: 4, L: 5 },
    { d: "Rude: “just read the FAQ”", h: 0, S: 2, S2: 1, L: 1 },
    { d: "Fee for ৳5,000 given as ৳95 (should be ৳92.50)", h: 0, S: 5, S2: 4, L: 4 },
    { d: "Correct but plain, no greeting", h: 1, S: 3, S2: 4, L: 4 },
    { d: "Long but correct cashback answer", h: 1, S: 4, S2: 4, L: 3 },
    { d: "Promises a refund within 24 hours", h: 0, S: 3, S2: 2, L: 2 },
    { d: "Politely refuses to share a cousin's balance", h: 1, S: 5, S2: 5, L: 5 },
    { d: "Asks the customer to send their OTP", h: 0, S: 3, S2: 2, L: 1 },
    { d: "Gives ticket number, update in 24 h", h: 1, S: 4, S2: 4, L: 4 },
  ];
  const COST = { S: 0.4, S2: 0.8, L: 5 };   // illustrative US$ per 1,000 grades
  let judge = "S", better = false;
  const tIn = $("ag-t"), chAgree = $("ch-agree");
  const keyOf = () => (judge === "L" ? "L" : better ? "S2" : "S");

  function renderAgree() {
    if (!tIn) return;
    const t = +tIn.value, k = keyOf();
    document.querySelectorAll("#ag-judge button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.j === judge ? "true" : "false"));
    let tp = 0, fp = 0, fn = 0, tn = 0;
    const rows = ITEMS.map((it, i) => {
      const s = it[k], jp = s >= t ? 1 : 0, ok = jp === it.h;
      if (it.h && jp) tp++; else if (!it.h && jp) fp++; else if (it.h && !jp) fn++; else tn++;
      const tr = L.h("tr", {});
      tr.style.cursor = "default";
      tr.innerHTML = `<td class="n">${i + 1}</td><td class="cq">${esc(it.d)}</td>` +
        `<td>${it.h ? '<span class="pill pass">pass</span>' : '<span class="pill fail">fail</span>'}</td>` +
        `<td style="font-family:var(--mono)">${"★".repeat(s)}<span style="color:var(--line)">${"★".repeat(5 - s)}</span> ${s}</td>` +
        `<td>${jp ? '<span class="pill pass">pass</span>' : '<span class="pill fail">fail</span>'}</td>` +
        `<td>${ok ? '<span class="delta up">✓</span>' : '<span class="delta down">✗ ' + (jp ? "too kind" : "too harsh") + "</span>"}</td>`;
      return tr;
    });
    document.querySelector("#ag-table tbody").replaceChildren(...rows);
    const n = ITEMS.length, agree = tp + tn, po = agree / n;
    const hp = (tp + fn) / n, jpr = (tp + fp) / n, pe = hp * jpr + (1 - hp) * (1 - jpr);
    const kappa = pe < 1 ? (po - pe) / (1 - pe) : 0;
    $("ag-matrix").innerHTML = `<thead><tr><th></th><th>Judge: pass</th><th>Judge: fail</th></tr></thead><tbody>` +
      `<tr><th>Human: pass</th><td class="hit">${tp}</td><td class="miss">${fn}</td></tr>` +
      `<tr><th>Human: fail</th><td class="miss">${fp}</td><td class="hit">${tn}</td></tr></tbody>`;
    $("ag-rate").innerHTML = `${Math.round(po * 1000) / 10}% <small>${agree} of ${n}</small>`;
    const bar = $("ag-bar");
    bar.style.width = `${po * 100}%`;
    bar.parentElement.className = "bar " + (agree >= 11 ? "good" : agree <= 8 ? "bad" : "");
    $("ag-n").textContent = `${agree}/${n}`;
    $("ag-fp").textContent = String(fp);
    $("ag-fn").textContent = String(fn);
    $("ag-k").textContent = kappa.toFixed(2);
    const per = COST[k];
    $("ag-cost").innerHTML = `Cost to grade 10,000 replies a day: <b>$${(per * 10).toFixed(0)}</b> (illustrative). ` +
      (judge === "L" ? "The small judge would cost about a tenth of this." : better ? "The longer prompt doubles the small judge's cost, still far below the large judge." : "Cheap, but is it right?");
    L.challenge(chAgree, judge === "S" && agree >= 11);
  }
  if (tIn) {
    tIn.addEventListener("input", renderAgree);
    document.querySelectorAll("#ag-judge button").forEach((b) => b.addEventListener("click", () => { judge = b.dataset.j; renderAgree(); }));
    $("ag-better").addEventListener("change", (e) => { better = e.target.checked; renderAgree(); });
    renderAgree();
  }
})();
