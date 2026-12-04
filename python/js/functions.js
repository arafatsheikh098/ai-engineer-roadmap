/* Lesson 2 · Functions. (1) A fare "function machine": arguments -> parameters -> body -> return.
 * (2) A call-stack stepper for fare() -> subtotal() -> per_km(). */
(function () {
  "use strict";
  const L = window.LearnAI, P = window.PyViz;
  if (!L || !P) return;
  const $ = (id) => document.getElementById(id);
  const h = L.h;

  /* ================= 1. function machine ================= */
  (function machine() {
    const kmIn = $("fm-km");
    if (!kmIn) return;
    const ch = $("ch-machine");
    P.code($("fm-code"), [
      "def fare(km: float, base: int = 30, per_km: int = 20, surge: float = 1.0) -> int:",
      '    """Rickshaw fare in taka (example rates)."""',
      "    return round((base + per_km * km) * surge)",
    ].join("\n"));
    const ids = { base: ["fm-base-on", "fm-base"], per_km: ["fm-per-on", "fm-per"], surge: ["fm-surge-on", "fm-surge"] };
    const DEF = { base: 30, per_km: 20, surge: 1.0 };
    const parts = ["fm-in", "fm-body", "fm-outp"].map($);
    let timers = [];

    const numTxt = (v, isFloat) => (isFloat ? P.fmtFloat(v) : String(v));

    function update(fromUser) {
      const km = +kmIn.value;
      const kmFloat = !Number.isInteger(km);
      const passed = {};
      Object.entries(ids).forEach(([k, [cb, sel]]) => { if ($(cb).checked) passed[k] = +$(sel).value; $(sel).disabled = !$(cb).checked; });
      const v = { base: passed.base ?? DEF.base, per_km: passed.per_km ?? DEF.per_km, surge: passed.surge ?? DEF.surge };

      // the call as you'd type it
      const args = [numTxt(km, kmFloat)];
      Object.keys(passed).forEach((k) => args.push(`${k}=${k === "surge" ? P.fmtFloat(passed[k]) : passed[k]}`));
      $("fm-call").innerHTML = P.hl(`fare(${args.join(", ")})`);

      // parameters
      const row = (name, val, src, cls) => h("div", { class: "param" }, h("b", {}, name), " = " + val, h("span", { class: "tag " + cls }, src));
      $("fm-params").replaceChildren(
        row("km", numTxt(km, kmFloat), "positional", "c1"),
        ...["base", "per_km", "surge"].map((k) => row(k, k === "surge" ? P.fmtFloat(v[k]) : String(v[k]), k in passed ? "keyword" : "default", k in passed ? "c2" : "")));

      // body, substituted
      const mult = v.per_km * km, inner = v.base + mult, raw = inner * v.surge;
      const out = P.pyRound(raw);
      const innerFloat = kmFloat;
      $("fm-lines").replaceChildren(
        h("div", {}, `round((${v.base} + ${v.per_km} * ${numTxt(km, kmFloat)}) * ${P.fmtFloat(v.surge)})`),
        h("div", {}, `round(${numTxt(inner, innerFloat)} * ${P.fmtFloat(v.surge)})`),
        h("div", {}, `round(${P.fmtFloat(raw)})`),
        h("div", {}, h("strong", {}, String(out))));
      $("fm-out").replaceChildren("৳" + out, h("small", {}, "an int, handed back to the caller"));

      // flow animation
      timers.forEach(clearTimeout); timers = [];
      parts.forEach((p) => p.classList.remove("glow"));
      if (fromUser && !L.reducedMotion()) {
        parts.forEach((p, i) => {
          timers.push(setTimeout(() => { parts.forEach((q) => q.classList.remove("glow")); p.classList.add("glow"); }, i * 260));
        });
        timers.push(setTimeout(() => parts.forEach((q) => q.classList.remove("glow")), 3 * 260 + 500));
      }
      if (fromUser) L.challenge(ch, out === 120 && "surge" in passed && passed.surge > 1);
    }
    kmIn.addEventListener("input", () => update(true));
    Object.values(ids).flat().forEach((id) => $(id).addEventListener("change", () => update(true)));
    update(false);
  })();

  /* ================= 2. call stack stepper ================= */
  (function stack() {
    const codeEl = $("cs-code");
    if (!codeEl) return;
    const ch = $("ch-stack");
    let steps = [], at = 0, view = null, firstReturnStep = -1;

    function build() {
      const km = +$("cs-km").value, surge = +$("cs-surge").value;
      const sTxt = P.fmtFloat(surge);
      view = P.code(codeEl, [
        "def per_km(km, rate=20):",
        "    return km * rate",
        "",
        "def subtotal(km, base=30):",
        "    return base + per_km(km)",
        "",
        "def fare(km, surge=1.0):",
        "    cost = subtotal(km) * surge",
        "    return round(cost)",
        "",
        `total = fare(${km}, surge=${sTxt})`,
        "print(total)",
      ].join("\n"));
      const pk = km * 20, sub = 30 + pk, cost = sub * surge, fin = P.pyRound(cost);
      const M = { fn: "<module>", locals: [], status: "running", module: true };
      const F = (locals, status) => ({ fn: "fare", locals, status });
      const S = (locals, status) => ({ fn: "subtotal", locals, status });
      const K = (locals, status) => ({ fn: "per_km", locals, status });
      const fArgs = [["km", km], ["surge", P.F(surge)]];
      const sArgs = [["km", km], ["base", 30]];
      const kArgs = [["km", km], ["rate", 20]];
      const wait = (who) => `waiting for ${who}`;
      const mod = (st, loc) => ({ ...M, status: st, locals: loc || [] });
      steps = [
        { line: 11, frames: [mod("running")], note: `The program starts at the bottom. Line 11 is about to call <code>fare(${km}, surge=${sTxt})</code>. The defs above only stored the recipes.` },
        { line: 7, frames: [mod(wait("fare")), F(fArgs, "running")], note: `<strong>Push!</strong> A new frame for <code>fare</code>. Its parameters become local variables: <code>km=${km}</code> (positional), <code>surge=${sTxt}</code> (keyword).` },
        { line: 4, frames: [mod(wait("fare")), F(fArgs, wait("subtotal")), S(sArgs, "running")], note: `Line 8 needs <code>subtotal(km)</code> before it can multiply, so <code>fare</code> pauses and a <code>subtotal</code> frame goes on top. <code>base</code> takes its default, 30.` },
        { line: 1, frames: [mod(wait("fare")), F(fArgs, wait("subtotal")), S(sArgs, wait("per_km")), K(kArgs, "running")], note: `Line 5 needs <code>per_km(km)</code>, so <code>subtotal</code> pauses too. Now three function frames are stacked.` },
        { line: 2, frames: [mod(wait("fare")), F(fArgs, wait("subtotal")), S(sArgs, wait("per_km")), K(kArgs, `returns ${pk}`)], ret: "per_km", note: `<code>per_km</code> works out ${km} × 20 = <strong>${pk}</strong> and <strong>returns</strong> it. It's the last one called and the first one to finish.` },
        { line: 5, frames: [mod(wait("fare")), F(fArgs, wait("subtotal")), S(sArgs, `returns ${sub}`)], note: `<strong>Pop!</strong> The per_km frame is gone, and so are its locals. <code>subtotal</code> resumes: 30 + ${pk} = <strong>${sub}</strong>, and returns it.` },
        { line: 8, frames: [mod(wait("fare")), F([...fArgs, ["cost", P.F(cost)]], "running")], note: `Pop! Back in <code>fare</code>: <code>cost = ${sub} * ${sTxt}</code> = ${P.fmtFloat(cost)}. A new local, <code>cost</code>, appears in fare's frame.` },
        { line: 9, frames: [mod(wait("fare")), F([...fArgs, ["cost", P.F(cost)]], `returns ${fin}`)], note: `<code>round(${P.fmtFloat(cost)})</code> is ${fin}. <code>fare</code> returns it.` },
        { line: 11, frames: [mod("running", [["total", fin]])], note: `Pop! Only the module level is left. The returned value gets the name <code>total</code>. Every local (<code>km</code>, <code>cost</code>, <code>rate</code>…) is gone.` },
        { line: 12, frames: [mod("running", [["total", fin]])], out: String(fin), note: `<code>print(total)</code> shows <strong>${fin}</strong>. The stack is back to the bottom: done.` },
      ];
      firstReturnStep = steps.findIndex((s) => s.ret);
      at = 0;
      paint();
    }

    function paint() {
      const st = steps[at];
      view.mark(st.line);
      const frames = st.frames.slice().reverse();
      $("cs-stack").replaceChildren(...frames.map((f, i) => h("div", {
        class: "frame" + (f.module ? " module" : "") + (i === 0 ? " top" : "") + (/^returns/.test(f.status) ? " ret" : ""),
      },
      h("div", { class: "fhead" }, h("span", {}, f.module ? "<module>" : `${f.fn}()`),
        h("span", { class: "tag " + (/^returns/.test(f.status) ? "good" : f.status === "running" ? "c1" : "") }, f.status)),
      h("div", { class: "locals" }, f.locals.length ? f.locals.map(([k, v]) => `${k}=${P.repr(v)}`).join("  ") : "(no locals yet)"))),
      h("div", { class: "floor" }, "bottom of the stack"));
      $("cs-note").innerHTML = st.note;
      const out = $("cs-out");
      out.replaceChildren(h("span", { class: "prompt" }, "$ python fare.py\n"), st.out ? st.out : h("span", { class: "dim" }, "(no output yet)"));
      $("cs-count").textContent = `${at} / ${steps.length - 1}`;
      $("cs-depth").textContent = String(st.frames.length);
      $("cs-back").disabled = at === 0;
      $("cs-step").disabled = at === steps.length - 1;
      if (at === firstReturnStep) {
        const g = $("cs-guess").value;
        if (g === "per_km") L.challenge(ch, true);
        else if (!ch.classList.contains("solved")) {
          $("cs-note").innerHTML += g
            ? ` <em>You predicted <code>${g}</code>. Not this time: press Reset, change your pick, and try again.</em>`
            : " <em>Pick a prediction above, press Reset and step again to score the challenge.</em>";
        }
      }
    }

    $("cs-step").addEventListener("click", () => { at = Math.min(steps.length - 1, at + 1); paint(); });
    $("cs-back").addEventListener("click", () => { at = Math.max(0, at - 1); paint(); });
    $("cs-reset").addEventListener("click", () => { at = 0; paint(); });
    $("cs-km").addEventListener("change", build);
    $("cs-surge").addEventListener("change", build);
    $("cs-guess").addEventListener("change", paint);
    build();
  })();
})();
