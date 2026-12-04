/* Lesson: Deep Learning in PyTorch. (1) Shape tracer: step a batch through
   Flatten -> Linear -> ReLU -> Linear -> CrossEntropyLoss and catch a shape mismatch.
   (2) Code stepper: the training loop line by line for nn.Linear(1, 1) + SGD + MSE, with a loss curve. */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L) return;
  const get = (id) => document.getElementById(id);
  const h = L.h;
  const comma = (n) => n.toLocaleString("en-US");

  // =====================================================================
  // 1. Shape tracer
  // =====================================================================
  (function tracer() {
    const stage = get("st-stage");
    if (!stage) return;
    const ui = { batch: get("st-batch"), flatten: get("st-flatten"), step: get("st-step"), run: get("st-run"), reset: get("st-reset"),
      err: get("st-err"), chal: get("ch-shapes") };
    const st = { pos: 0, in2: 256, sawError: false };
    const fmtShape = (s) => (s.length ? `(${s.join(", ")})` : "() scalar");

    // layer list for the current settings
    function layers() {
      const B = +ui.batch.value;
      const out = [{ code: "x = images", kind: "input", f: () => [B, 1, 28, 28] }];
      if (ui.flatten.checked) out.push({ code: "nn.Flatten()", f: (s) => [s[0], s.slice(1).reduce((a, b) => a * b, 1)], params: 0 });
      const linear = (inF, outF, editable) => ({ code: "nn.Linear", inF, outF, editable, params: inF * outF + outF,
        f: (s) => {
          if (s[s.length - 1] !== inF) {
            const rows = s.slice(0, -1).reduce((a, b) => a * b, 1);
            throw new Error(`RuntimeError: mat1 and mat2 shapes cannot be multiplied (${rows}x${s[s.length - 1]} and ${inF}x${outF})`);
          }
          return s.slice(0, -1).concat(outF);
        } });
      out.push(linear(784, 128, false));
      out.push({ code: "nn.ReLU()", f: (s) => s.slice(), params: 0 });
      out.push(linear(st.in2, 10, true));
      out.push({ code: "loss_fn(logits, y)", kind: "loss", note: `y: (${B},) int64 labels`, f: (s) => {
        if (s.length !== 2 || s[1] !== 10) throw new Error(`RuntimeError: expected logits of shape (${B}, 10) for CrossEntropyLoss, got ${fmtShape(s)}`);
        return [];
      } });
      return out;
    }
    function trace() {
      const ls = layers();
      const res = [];
      let s = null, err = null;
      for (let i = 0; i < ls.length; i++) {
        if (i > st.pos) { res.push({ state: "todo" }); continue; }
        if (err) { res.push({ state: "todo" }); continue; }
        try { s = ls[i].f(s); res.push({ state: "done", shape: s }); }
        catch (e) { err = e.message; res.push({ state: "err" }); }
      }
      return { ls, res, err };
    }
    function render() {
      const { ls, res, err } = trace();
      const kids = [];
      ls.forEach((l, i) => {
        const r = res[i];
        let codeEl;
        if (l.code === "nn.Linear") {
          const label = l.editable ? "second" : "first";
          codeEl = h("span", { class: "st-code" }, "nn.Linear(",
            l.editable ? (() => {
              const sel = h("select", { "aria-label": `in_features of the ${label} Linear layer` },
                ...[64, 128, 256].map((v) => h("option", { value: String(v), selected: v === st.in2 ? true : null }, String(v))));
              sel.addEventListener("change", () => { st.in2 = +sel.value; render(); });
              return sel;
            })() : "784",
            `, ${l.outF})`);
        } else codeEl = h("span", { class: "st-code" }, l.code, l.note ? h("span", { class: "st-params" }, ` · ${l.note}`) : null);
        const shapeEl = r.state === "done" ? h("span", { class: "st-shape" }, fmtShape(r.shape))
          : r.state === "err" ? h("span", { class: "st-shape bad" }, "✗ shape error")
          : h("span", { class: "st-shape pending" }, "?");
        const cls = ["st-row", l.kind ? "" : "layer", r.state === "todo" ? "todo" : r.state === "err" ? "err" : "done",
          i === Math.min(st.pos, ls.length - 1) && r.state !== "todo" ? "active" : ""].join(" ");
        const width = r.state === "done" && r.shape.length ? Math.min(100, 8 + Math.log2(r.shape.slice(1).reduce((a, b) => a * b, 1) + 1) * 9) : 0;
        kids.push(h("div", { class: cls },
          h("div", {}, codeEl,
            l.params != null ? h("div", { class: "st-params" }, `${comma(l.params)} parameters`) : null,
            width ? h("div", { class: "st-bar", style: `width:${width}%`, title: "bar length grows with the numbers per example (log scale)" }) : null),
          shapeEl));
        if (i < ls.length - 1) kids.push(h("div", { class: "st-link", "aria-hidden": "true" }, "↓"));
      });
      stage.replaceChildren(...kids);
      ui.err.hidden = !err;
      ui.err.textContent = err ? `${err}\n\n💡 nn.Linear(in, out) needs the input's last dimension to equal in. Look at the shape just above the red layer.` : "";
      if (err) st.sawError = true;
      const done = !err && st.pos >= ls.length - 1;
      ui.step.disabled = done || !!err;
      get("st-pos").textContent = `${Math.min(st.pos, ls.length - 1)} of ${ls.length - 1}`;
      get("st-params").textContent = comma(ls.reduce((a, l) => a + (l.params || 0), 0));
      L.challenge(ui.chal, done && ui.flatten.checked && st.in2 === 128);
    }
    ui.step.addEventListener("click", () => { st.pos++; render(); });
    ui.run.addEventListener("click", () => { st.pos = 99; render(); });
    ui.reset.addEventListener("click", () => { st.pos = 0; render(); });
    ui.batch.addEventListener("change", render);
    ui.flatten.addEventListener("change", render);
    render();
  })();

  // =====================================================================
  // 2. Training-loop code stepper
  // =====================================================================
  (function stepper() {
    const codeEl = get("cs-code"), lossEl = get("cs-loss");
    if (!codeEl || !lossEl) return;
    const ui = { state: get("cs-state"), note: get("cs-note"), step: get("cs-step"), batch: get("cs-batch"), epochs: get("cs-epochs"),
      reset: get("cs-reset"), bug: get("cs-bug"), chal: get("ch-loop") };
    const LINES = [
      ["for epoch in range(EPOCHS):", ""],
      ["    for xb, yb in loader:", "  # 3 batches of 4 trips"],
      ["        optimizer.zero_grad()", "  # clear old grads"],
      ["        pred = model(xb)", "  # forward: w*x + b"],
      ["        loss = loss_fn(pred, yb)", "  # MSE"],
      ["        loss.backward()", "  # fills .grad"],
      ["        optimizer.step()", "  # w -= lr * w.grad"],
    ];
    const lineEls = LINES.map(([code, cm]) => {
      const el = h("span", { class: "ln" }, code, h("span", { class: "cm" }, cm));
      codeEl.append(el);
      return el;
    });
    // 12 trips: km and fare in hundreds of taka (fare ≈ 0.30 + 0.25 × km, plus a little noise)
    const X = [0.5, 1.75, 3, 1.25, 2.5, 0.75, 2, 3.25, 1.5, 2.75, 1, 2.25];
    const Y = [0.445, 0.728, 1.065, 0.593, 0.93, 0.497, 0.785, 1.133, 0.67, 0.988, 0.562, 0.855];
    const LR = 0.05, BS = 4, NB = 3;
    let S;
    function fresh() {
      return { pc: 0, last: -1, epoch: -1, bi: -1, xb: null, yb: null, pred: null, loss: null, w: -0.2, b: 0.1, gw: 0, gb: 0,
        hist: [], changed: [], bugSteps: 0 };
    }
    S = fresh();
    const fullLoss = () => X.reduce((a, x, i) => a + (S.w * x + S.b - Y[i]) ** 2, 0) / X.length;
    const f3 = (v) => (v == null ? "–" : (Math.abs(v) >= 1000 || (v !== 0 && Math.abs(v) < 0.001) ? v.toExponential(1) : v.toFixed(3)).replace(/-/g, "−"));
    const arr = (a) => (a ? `[${a.map((v) => f3(v)).join(", ")}]` : "–");
    // run the line at S.pc, then move S.pc to the next line
    function exec() {
      const ln = S.pc;
      S.changed = [];
      let note = "";
      switch (ln) {
        case 0:
          S.epoch++; S.bi = -1; S.changed = ["epoch"];
          note = `Epoch ${S.epoch} starts: one full pass over all 12 trips.`;
          S.pc = 1; break;
        case 1:
          S.bi++;
          if (S.bi >= NB) { S.pc = 0; S.last = 1; note = "The loader is empty, so this epoch is over."; return note; }
          S.xb = X.slice(S.bi * BS, S.bi * BS + BS); S.yb = Y.slice(S.bi * BS, S.bi * BS + BS);
          S.pred = null; S.loss = null; S.changed = ["batch", "xb", "yb"];
          note = `Batch ${S.bi + 1} of 3: four trips (km) and their real fares (×100 taka).`;
          S.pc = 2; break;
        case 2:
          if (ui.bug.checked) { note = "Skipped! Without zero_grad(), the old gradients are still sitting in .grad."; S.bugSteps++; }
          else { S.gw = 0; S.gb = 0; S.changed = ["gw", "gb"]; note = "zero_grad() sets every .grad back to 0."; }
          S.pc = 3; break;
        case 3:
          S.pred = S.xb.map((x) => S.w * x + S.b); S.changed = ["pred"];
          note = `Forward pass: pred = w × xb + b, one guess per trip. Shape (4, 1).`;
          S.pc = 4; break;
        case 4:
          S.loss = S.pred.reduce((a, p, i) => a + (p - S.yb[i]) ** 2, 0) / BS; S.changed = ["loss"];
          S.hist.push(S.loss);
          note = `MSE = average of (pred − y)² over the batch = ${f3(S.loss)}.`;
          S.pc = 5; break;
        case 5: {
          let dw = 0, db = 0;
          S.pred.forEach((p, i) => { const d = (2 * (p - S.yb[i])) / BS; dw += d * S.xb[i]; db += d; });
          S.gw += dw; S.gb += db; S.changed = ["gw", "gb"];
          note = ui.bug.checked ? `backward() ADDS this batch's gradient to the old one: w.grad is now ${f3(S.gw)}.` : `backward() computes dLoss/dw = ${f3(dw)} and dLoss/db = ${f3(db)} and stores them in .grad.`;
          S.pc = 6; break;
        }
        case 6:
          S.w -= LR * S.gw; S.b -= LR * S.gb; S.changed = ["w", "b"];
          note = `step(): w ← w − 0.05 × w.grad = ${f3(S.w)}, b ← ${f3(S.b)}.`;
          S.pc = 1; break;
      }
      S.last = ln;
      return note;
    }
    function render(note) {
      lineEls.forEach((el, i) => {
        el.classList.toggle("cur", i === S.last);
        el.classList.toggle("off", i === 2 && ui.bug.checked);
      });
      const rows = [
        ["epoch", "epoch", S.epoch < 0 ? "–" : String(S.epoch)],
        ["batch", "batch", S.bi < 0 || S.bi >= NB ? "–" : `${S.bi + 1} / 3`],
        ["xb", "xb (km)", arr(S.xb)],
        ["yb", "yb (fare)", arr(S.yb)],
        ["pred", "pred", arr(S.pred)],
        ["loss", "loss", f3(S.loss)],
        ["w", "w (weight)", f3(S.w)],
        ["b", "b (bias)", f3(S.b)],
        ["gw", "w.grad", f3(S.gw)],
        ["gb", "b.grad", f3(S.gb)],
      ];
      ui.state.replaceChildren(...rows.map(([k, name, v]) => h("tr", { class: S.changed.includes(k) ? "flash" : "" }, h("td", {}, name), h("td", {}, v))));
      if (note != null) ui.note.textContent = note;
      get("cs-ep").textContent = S.epoch < 0 ? "0" : String(S.epoch);
      const fl = fullLoss();
      get("cs-full").textContent = isFinite(fl) ? (fl < 0.001 ? fl.toExponential(1) : f3(fl)) : "∞";
      get("cs-full-stat").className = "stat " + (fl < 0.001 ? "good" : "");
      L.challenge(ui.chal, S.bugSteps >= 3 && !ui.bug.checked && fl < 0.001);
      view.redraw();
    }
    const view = L.canvas(lossEl, (ctx, w, hh, c) => {
      const H = S.hist, n = Math.max(15, H.length);
      const { sx, sy } = L.axes(ctx, w, hh, c, { x: [0, n], y: [-4, 2], ticks: 3, pad: { l: 48, r: 14, t: 14, b: 34 }, xLabel: "batch number",
        fmtX: (v) => String(Math.round(v)), fmtY: (v) => (v === 0 ? "1" : `1e${v}`).replace("-", "−") });
      ctx.strokeStyle = c.accent; ctx.lineWidth = 2; ctx.beginPath();
      H.forEach((v, i) => { const y = sy(L.clamp(Math.log10(Math.max(v, 1e-9)), -4, 2)); if (i) ctx.lineTo(sx(i + 1), y); else ctx.moveTo(sx(i + 1), y); });
      ctx.stroke();
      ctx.fillStyle = c.accent;
      H.forEach((v, i) => { ctx.beginPath(); ctx.arc(sx(i + 1), sy(L.clamp(Math.log10(Math.max(v, 1e-9)), -4, 2)), 2.5, 0, Math.PI * 2); ctx.fill(); });
      ctx.fillStyle = c.muted; ctx.font = `600 11px ${c.font}`; ctx.textAlign = "right"; ctx.textBaseline = "top";
      ctx.fillText("batch loss (log scale)", w - 16, 16);
    });
    ui.step.addEventListener("click", () => render(exec()));
    ui.batch.addEventListener("click", () => {
      let note = "", guard = 0;
      do { note = exec(); guard++; } while (S.last !== 6 && guard < 20);
      render("Ran one batch: zero_grad → forward → loss → backward → step. " + note);
    });
    ui.epochs.addEventListener("click", () => {
      const target = S.epoch + 5;
      let guard = 0;
      while (!(S.epoch >= target && S.pc === 0) && guard < 400) { exec(); guard++; if (S.epoch > target) break; }
      // finish on the last completed epoch boundary
      render(`Ran 5 epochs (15 batches). Loss on all trips: ${f3(fullLoss())}.${ui.bug.checked ? " With zero_grad() missing, the gradients pile up and the loss bounces instead of settling." : ""}`);
    });
    ui.reset.addEventListener("click", () => { S = fresh(); render("Reset: w = −0.2 and b = 0.1, like a fresh random start. Press Step line."); });
    ui.bug.addEventListener("change", () => render(ui.bug.checked ? "zero_grad() is now crossed out. Run a few batches and watch w.grad." : "zero_grad() is back. The next batch starts from clean gradients."));
    render("Press Step line to run the first line. Each press runs one line and highlights it.");
  })();
})();
