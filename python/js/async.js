/* Lesson 4 · Async. (1) A simulated race: N API calls made one by one vs with asyncio.gather and a
 * Semaphore, against a pretend API that allows 5 calls at once (429 + retry beyond that).
 * (2) An event-loop stepper for three coroutines that await asyncio.sleep. */
(function () {
  "use strict";
  const L = window.LearnAI, P = window.PyViz;
  if (!L || !P) return;
  const $ = (id) => document.getElementById(id);
  const h = L.h;

  /* PURE-START: the race simulation */
  const LIMIT = 5, FAIL = 0.25, BACKOFF = 1.0;
  const R = L.rng(7);
  const JITTER = Array.from({ length: 12 }, () => 0.8 + 0.4 * R());

  function simSync(lats) {
    let t = 0;
    return { segs: lats.map((d, i) => { const s = { task: i, t0: t, t1: t + d, kind: "ok" }; t += d; return s; }), end: t };
  }
  function simAsync(lats, sem) {
    const segs = [], events = [], queue = lats.map((_, i) => i);
    let active = 0, slots = sem, errors = 0, end = 0, peak = 0, guard = 0;
    function attempt(task, time) {
      if (active >= LIMIT) {
        errors++;
        segs.push({ task, t0: time, t1: time + FAIL, kind: "429" });
        segs.push({ task, t0: time + FAIL, t1: time + FAIL + BACKOFF, kind: "wait" });
        events.push({ time: time + FAIL + BACKOFF, type: "retry", task });
      } else {
        active++; peak = Math.max(peak, active);
        segs.push({ task, t0: time, t1: time + lats[task], kind: "ok" });
        events.push({ time: time + lats[task], type: "done", task });
      }
    }
    while (slots > 0 && queue.length) { slots--; attempt(queue.shift(), 0); }
    while (events.length && guard++ < 5000) {
      events.sort((a, b) => a.time - b.time || (a.type === "done" ? -1 : 1));
      const e = events.shift();
      end = Math.max(end, e.time);
      if (e.type === "done") {
        active--; slots++;
        if (queue.length) { slots--; attempt(queue.shift(), e.time); }
      } else attempt(e.task, e.time);
    }
    return { segs, end, errors, peak };
  }
  /* PURE-END */

  /* ================= 1. race canvas ================= */
  (function race() {
    const cv = $("race-canvas");
    if (!cv) return;
    const nIn = $("race-n"), latIn = $("race-lat"), semIn = $("race-sem"), ch = $("ch-race");
    let sim = null, play = Infinity, anim = 0;

    function compute() {
      const n = +nIn.value, lat = +latIn.value, sem = +semIn.value;
      const lats = JITTER.slice(0, n).map((j) => +(lat * j).toFixed(2));
      sim = { n, sem, sync: simSync(lats), async: simAsync(lats, sem) };
      const s = sim.sync.end, a = sim.async.end, sp = s / a;
      $("race-sync").textContent = s.toFixed(1) + " s";
      $("race-async").textContent = a.toFixed(1) + " s";
      $("race-speed").textContent = sp.toFixed(1) + "×";
      $("race-err").textContent = String(sim.async.errors);
      $("race-err-stat").classList.toggle("bad", sim.async.errors > 0);
      $("race-err-stat").classList.toggle("good", sim.async.errors === 0);
      $("race-speed-stat").classList.toggle("good", sp >= 4);
      return { n, errors: sim.async.errors, sp };
    }

    function draw(ctx, w, ht, c) {
      if (!sim) return;
      const narrow = w < 520;
      const padL = narrow ? 38 : 56, padR = 14, padT = 8, padB = 34;
      const n = sim.n, gapHead = 24;
      const usable = ht - padT - padB - 2 * gapHead - 10;
      const row = Math.min(28, usable / (2 * n));
      const maxT = Math.max(sim.sync.end, sim.async.end) * 1.02;
      const sx = L.scale([0, maxT], [padL, w - padR]);
      // grid + axis
      ctx.font = `11px ${c.font}`; ctx.fillStyle = c.muted; ctx.strokeStyle = c.line; ctx.lineWidth = 1;
      const step = maxT > 24 ? 5 : maxT > 10 ? 2 : maxT > 4 ? 1 : 0.5;
      const yAxis = ht - padB;
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      for (let t = 0; t <= maxT; t += step) {
        const X = sx(t);
        ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.moveTo(X, padT); ctx.lineTo(X, yAxis); ctx.stroke(); ctx.globalAlpha = 1;
        ctx.fillText(`${+t.toFixed(1)} s`, X, yAxis + 6);
      }
      const panel = (title, top, sres, color) => {
        ctx.font = `600 12px ${c.font}`; ctx.fillStyle = c.ink; ctx.textAlign = "left"; ctx.textBaseline = "middle";
        ctx.fillText(title, padL, top + 10);
        const y0 = top + gapHead;
        ctx.font = `11px ${c.font}`;
        for (let i = 0; i < n; i++) {
          ctx.fillStyle = c.muted; ctx.textAlign = "right";
          if (row >= 11 || i % 2 === 0) ctx.fillText(narrow ? `${i + 1}` : `call ${i + 1}`, padL - 6, y0 + i * row + row / 2);
        }
        sres.segs.forEach((s) => {
          if (s.t0 >= play) return;
          const x0 = sx(s.t0), x1 = sx(Math.min(s.t1, play));
          const y = y0 + s.task * row + 2, hh = Math.max(3, row - 4);
          ctx.fillStyle = s.kind === "ok" ? color : s.kind === "429" ? c.bad : L.alpha(c.muted, 0.35);
          ctx.fillRect(x0, y, Math.max(1, x1 - x0), hh);
          if (s.kind === "429" && row >= 12 && x1 - x0 > 1) {
            ctx.fillStyle = c.bad; ctx.textAlign = "left"; ctx.font = `600 10px ${c.font}`;
            ctx.fillText("429", x1 + 3, y + hh / 2); ctx.font = `11px ${c.font}`;
          }
        });
        // finish line
        const endX = sx(sres.end);
        if (play >= sres.end) {
          ctx.strokeStyle = color; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(endX, y0 - 4); ctx.lineTo(endX, y0 + n * row + 2); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = color; ctx.font = `700 12px ${c.font}`;
          const label = `done at ${sres.end.toFixed(1)} s`;
          const tw = ctx.measureText(label).width;
          ctx.textAlign = narrow || endX + 6 + tw > w - padR ? "right" : "left";
          if (narrow) { ctx.fillText(label, w - padR, top + 10); return y0 + n * row; }
          ctx.fillText(label, ctx.textAlign === "right" ? endX - 6 : endX + 6, top + 10);
        }
        return y0 + n * row;
      };
      const bottom1 = panel("1-by-1: each call blocks until it returns", padT, sim.sync, c.c1);
      panel(`asyncio.gather + Semaphore(${sim.sem})`, bottom1 + 10, sim.async, c.c3);
      // playhead
      if (play < Infinity) {
        ctx.strokeStyle = c.c2; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(sx(play), padT); ctx.lineTo(sx(play), yAxis); ctx.stroke();
      }
    }
    const view = L.canvas(cv, draw);

    function update(fromUser) {
      cancelAnimationFrame(anim); play = Infinity;
      const r = compute();
      view.redraw();
      if (fromUser) L.challenge(ch, r.n === 10 && r.errors === 0 && r.sp >= 4);
    }
    [nIn, latIn, semIn].forEach((el) => el.addEventListener("input", () => update(true)));
    $("race-go").addEventListener("click", () => {
      compute();
      cancelAnimationFrame(anim);
      if (L.reducedMotion()) { play = Infinity; view.redraw(); return; }
      const total = Math.max(sim.sync.end, sim.async.end), dur = Math.min(5000, 1200 + total * 350), t0 = performance.now();
      const tick = (now) => {
        const f = Math.min(1, (now - t0) / dur);
        play = f * total;
        if (f >= 1) play = Infinity;
        view.redraw();
        if (f < 1) anim = requestAnimationFrame(tick);
      };
      anim = requestAnimationFrame(tick);
    });
    update(false);
  })();

  /* ================= 2. event loop stepper ================= */
  (function loop() {
    const codeEl = $("el-code");
    if (!codeEl) return;
    const ch = $("ch-loop");
    let steps = [], at = 0, view = null;

    function build() {
      const secs = { A: +$("el-a").value, B: +$("el-b").value, C: +$("el-c").value };
      view = P.code(codeEl, [
        "import asyncio",
        "",
        "async def ask_llm(name, secs):",
        '    print(f"{name}: sent")',
        "    await asyncio.sleep(secs)  # the network wait",
        '    print(f"{name}: got reply")',
        "    return name",
        "",
        "async def main():",
        "    results = await asyncio.gather(",
        `        ask_llm("A", ${secs.A}),`,
        `        ask_llm("B", ${secs.B}),`,
        `        ask_llm("C", ${secs.C}),`,
        "    )",
        "    print(results)",
        "",
        "asyncio.run(main())",
      ].join("\n"));
      const names = ["A", "B", "C"];
      const S = { run: null, ready: [], wait: [], done: [], clock: 0, out: [] };
      steps = [];
      const snap = (lines, note) => steps.push({ lines, note, run: S.run, ready: S.ready.slice(), wait: S.wait.map((x) => ({ ...x })), done: S.done.slice(), clock: S.clock, out: S.out.slice() });

      S.run = "main()";
      snap(17, "<code>asyncio.run(main())</code> starts the event loop and runs <code>main</code>.");
      S.run = null; S.ready = names.slice(); S.wait = [{ n: "main()", why: "until gather is done" }];
      snap([10, 11, 12, 13, 14], "<code>gather</code> wraps the three coroutines as tasks and puts them in the ready queue. <code>main</code> hits <code>await</code>, so it steps aside and waits for all three.");
      names.forEach((n) => {
        S.ready.shift(); S.run = n; S.out.push(`${n}: sent`);
        S.wait.push({ n, until: secs[n] });
        snap([4, 5], `The loop runs <strong>${n}</strong>. It prints, then reaches <code>await asyncio.sleep(${secs[n]})</code>, so it parks itself until the clock says ${secs[n]} s and hands control back.`);
        S.run = null;
      });
      // wake in time order (ties: in the order they started waiting)
      const order = names.map((n, i) => ({ n, t: secs[n], i })).sort((a, b) => a.t - b.t || a.i - b.i);
      order.forEach(({ n, t }) => {
        const jumped = t > S.clock;
        S.clock = t;
        S.wait = S.wait.filter((x) => x.n !== n);
        S.run = n; S.out.push(`${n}: got reply`); S.done.push(n);
        snap([6, 7], `${jumped ? `Nothing is ready, so the loop sleeps until the next timer: the clock jumps to <strong>${t} s</strong>. ` : "Same moment: "}<strong>${n}</strong> wakes, prints and returns <code>'${n}'</code>.`);
        S.run = null;
      });
      S.wait = []; S.run = "main()";
      const res = "['A', 'B', 'C']";
      S.out.push(res);
      snap(15, `All three are done, so <code>main</code> is ready again. <code>gather</code> hands back the results <strong>in the order they were passed in</strong>: ${res}, even though they finished as ${order.map((o) => o.n).join(", ")}.`);
      S.run = null; S.done.push("main()");
      const sum = secs.A + secs.B + secs.C, mx = Math.max(secs.A, secs.B, secs.C);
      snap(17, `<code>asyncio.run</code> returns. The whole program took about <strong>${mx} s</strong> on the clock; one by one it would take ${secs.A} + ${secs.B} + ${secs.C} = ${sum} s.`);
      at = 0; paint();
    }

    function chips(list, cls, sub) {
      return list.length ? list.map((x) => h("span", { class: "task-chip " + cls }, typeof x === "string" ? x : x.n, sub ? h("small", {}, sub(x)) : null))
        : [h("span", { style: "color:var(--muted);font-size:.8rem" }, "–")];
    }
    function paint() {
      const st = steps[at];
      view.mark(st.lines);
      $("el-clock").textContent = `${st.clock} s`;
      $("el-run").replaceChildren(...chips(st.run ? [st.run] : [], "run"));
      $("el-ready").replaceChildren(...chips(st.ready, ""));
      $("el-wait").replaceChildren(...chips(st.wait, "", (x) => (x.until != null ? `wakes at ${x.until} s` : x.why)));
      $("el-done").replaceChildren(...chips(st.done, "done", (x) => (x === "main()" ? "finished" : `returned '${x}'`)));
      $("el-note").innerHTML = st.note;
      $("el-out").replaceChildren(h("span", { class: "prompt" }, "$ python agents.py\n"), ...(st.out.length ? st.out.map((o) => o + "\n") : [h("span", { class: "dim" }, "(no output yet)")]));
      $("el-count").textContent = `${at} / ${steps.length - 1}`;
      $("el-back").disabled = at === 0;
      $("el-step").disabled = at === steps.length - 1;
      if (at >= steps.length - 2) {
        const g = $("el-guess").value;
        if (g === "passed") L.challenge(ch, true);
        else if (!ch.classList.contains("solved")) $("el-note").innerHTML += g ? " <em>Not what you predicted. Change your pick and step again.</em>" : " <em>Make a prediction above to score the challenge.</em>";
      }
    }
    $("el-step").addEventListener("click", () => { at = Math.min(steps.length - 1, at + 1); paint(); });
    $("el-back").addEventListener("click", () => { at = Math.max(0, at - 1); paint(); });
    $("el-reset").addEventListener("click", () => { at = 0; paint(); });
    ["el-a", "el-b", "el-c"].forEach((id) => $(id).addEventListener("change", build));
    $("el-guess").addEventListener("change", paint);
    build();
  })();
})();
