/* Lesson 6 · NumPy & pandas. (1) Loop vs vectorised race with an illustrative cost model.
 * (2) A broadcasting shape visualiser. (3) A small DataFrame you filter, sort and group. */
(function () {
  "use strict";
  const L = window.LearnAI, P = window.PyViz;
  if (!L || !P) return;
  const $ = (id) => document.getElementById(id);
  const h = L.h;

  /* ================= 1. speed race ================= */
  (function speed() {
    const cv = $("sp-canvas");
    if (!cv) return;
    const nIn = $("sp-n"), ch = $("ch-speed");
    const LOOP_NS = 50, NP_FIXED = 1000, NP_NS = 0.5, CELLS = 40;
    let prog = { loop: 1, np: 1 }, anim = 0;

    const sizeOf = () => Math.max(1, Math.round(Math.pow(10, +nIn.value)));
    const fmtT = (ns) => (ns < 1e3 ? `${ns.toFixed(0)} ns` : ns < 1e6 ? `${(ns / 1e3).toFixed(1)} µs` : ns < 1e9 ? `${(ns / 1e6).toFixed(1)} ms` : `${(ns / 1e9).toFixed(2)} s`);
    function times() { const n = sizeOf(); return { n, loop: LOOP_NS * n, np: NP_FIXED + NP_NS * n }; }

    function draw(ctx, w, ht, c) {
      const t = times();
      const padL = w < 460 ? 12 : 16, padR = 12;
      const lanes = [
        { key: "loop", title: "Python for-loop: one element at a time", color: c.c2, time: t.loop, chunk: 1 },
        { key: "np", title: "NumPy: start-up, then whole blocks at once", color: c.c3, time: t.np, chunk: 8 },
      ];
      const laneH = (ht - 20) / 2;
      lanes.forEach((ln, k) => {
        const y = 10 + k * laneH;
        ctx.fillStyle = c.ink; ctx.font = `600 12px ${c.font}`; ctx.textAlign = "left"; ctx.textBaseline = "top";
        ctx.fillText(ln.title, padL, y);
        ctx.fillStyle = c.muted; ctx.font = `12px ${c.font}`; ctx.textAlign = "right";
        ctx.fillText(fmtT(ln.time), w - padR, y);
        const cols = w < 460 ? 20 : CELLS, rows = CELLS / cols;
        const gap = 3, cw = (w - padL - padR - gap * (cols - 1)) / cols, chh = Math.min(22, (laneH - 34 - gap * (rows - 1)) / rows);
        const p = prog[ln.key];
        let filled;
        if (ln.key === "np") {
          const startup = NP_FIXED / ln.time;
          filled = p <= startup ? 0 : Math.ceil(((p - startup) / (1 - startup)) * CELLS / ln.chunk) * ln.chunk;
          if (p > 0 && p < 1 && p <= startup) {
            ctx.fillStyle = c.muted; ctx.textAlign = "left"; ctx.font = `11px ${c.font}`;
            ctx.fillText("starting up…", padL, y + 18);
          }
        } else filled = Math.floor(p * CELLS);
        filled = Math.min(CELLS, p >= 1 ? CELLS : filled);
        for (let i = 0; i < CELLS; i++) {
          const cx = padL + (i % cols) * (cw + gap), cy = y + 32 + Math.floor(i / cols) * (chh + gap);
          ctx.fillStyle = i < filled ? ln.color : L.alpha(c.muted, 0.18);
          ctx.fillRect(cx, cy, cw, chh);
        }
      });
    }
    const view = L.canvas(cv, draw);

    function update(fromUser) {
      cancelAnimationFrame(anim); prog = { loop: 1, np: 1 };
      const t = times();
      $("sp-n-out").textContent = t.n.toLocaleString("en-US");
      $("sp-loop").textContent = fmtT(t.loop);
      $("sp-np").textContent = fmtT(t.np);
      const r = t.loop / t.np;
      $("sp-ratio").textContent = r >= 1 ? `${r >= 10 ? r.toFixed(0) : r.toFixed(1)}× faster` : `${(1 / r).toFixed(1)}× slower`;
      $("sp-ratio-stat").classList.toggle("good", r >= 1);
      $("sp-ratio-stat").classList.toggle("bad", r < 1);
      view.redraw();
      if (fromUser) L.challenge(ch, r < 1);
    }
    nIn.addEventListener("input", () => update(true));
    $("sp-go").addEventListener("click", () => {
      update(false);
      if (L.reducedMotion()) return;
      const t = times(), slow = Math.max(t.loop, t.np), dur = 3000, t0 = performance.now();
      const tick = (now) => {
        const real = Math.min(1, (now - t0) / dur) * slow;
        prog = { loop: Math.min(1, real / t.loop), np: Math.min(1, real / t.np) };
        view.redraw();
        if (real < slow) anim = requestAnimationFrame(tick);
      };
      prog = { loop: 0, np: 0 };
      anim = requestAnimationFrame(tick);
    });
    update(false);
  })();

  /* ================= 2. broadcasting ================= */
  (function bcast() {
    const row = $("bc-row");
    if (!row) return;
    const ch = $("ch-bcast");
    const ids = ["bc-ar", "bc-ac", "bc-br", "bc-bc"];
    const shapeTxt = (s) => (s.length === 1 ? `(${s[0]},)` : `(${s.join(", ")})`);

    function grid(shape, at, vals, cls, stretchR, stretchC) {
      // shape: original [r, c] (r = 1 for 1-D); at: displayed [R, C]
      const [R, C] = at;
      const g = h("div", { class: "bc-grid", style: `grid-template-columns:repeat(${C}, auto)` });
      for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) {
        const oi = shape[0] === 1 ? 0 : i, oj = shape[1] === 1 ? 0 : j;
        const ghost = (stretchR && i > 0) || (stretchC && j > 0);
        g.append(h("div", { class: "bc-cell " + cls + (ghost ? " ghost" : "") }, String(vals(oi, oj))));
      }
      return g;
    }

    function update(fromUser) {
      const ar = +$("bc-ar").value, ac = +$("bc-ac").value, br = +$("bc-br").value, bc = +$("bc-bc").value;
      const A = ar ? [ar, ac] : [ac], B = br ? [br, bc] : [bc];
      const pa = A.length === 1 ? [1, A[0]] : A, pb = B.length === 1 ? [1, B[0]] : B;
      const nd = Math.max(A.length, B.length);
      const aVal = (i, j) => (i + 1) * 10 + j + 1, bVal = (i, j) => (i * pb[1] + j + 1) * 100;
      const res = [], checks = [];
      let ok = true, aStr = false, bStr = false;
      const sA = [false, false], sB = [false, false];
      for (let d = 0; d < 2; d++) {
        const a = pa[d], b = pb[d];
        const realA = d === 1 || A.length === 2, realB = d === 1 || B.length === 2;
        if (a === b) { res.push(a); checks.push(["✓", "equal"]); }
        else if (a === 1) { res.push(b); sA[d] = true; aStr = true; checks.push(["✓", realA ? "A's 1 stretches" : "A padded with 1, stretches"]); }
        else if (b === 1) { res.push(a); sB[d] = true; bStr = true; checks.push(["✓", realB ? "B's 1 stretches" : "B padded with 1, stretches"]); }
        else { ok = false; res.push(null); checks.push(["✗", `${a} vs ${b}`]); }
      }
      const resShape = nd === 1 ? [res[1]] : res;
      const code = $("bc-code");
      if (ok) code.innerHTML = P.hl(`A.shape = ${shapeTxt(A)}; B.shape = ${shapeTxt(B)}   # (A + B).shape → ${shapeTxt(resShape)}`);
      else code.innerHTML = `<span style="color:var(--bad)">ValueError: operands could not be broadcast together with shapes ${shapeTxt(A).replace(/ /g, "")} ${shapeTxt(B).replace(/ /g, "")}</span>`;
      const block = (cap, el) => h("div", { class: "bc-block" }, h("div", { class: "cap" }, cap), el);
      if (ok) {
        const at = [res[0], res[1]];
        row.replaceChildren(
          block(`A ${shapeTxt(A)}`, grid(pa, at, aVal, "", sA[0], sA[1])),
          h("span", { class: "bc-op" }, "+"),
          block(`B ${shapeTxt(B)}`, grid(pb, at, bVal, "b", sB[0], sB[1])),
          h("span", { class: "bc-op" }, "="),
          block(`result ${shapeTxt(resShape)}`, grid(at, at, (i, j) => aVal(pa[0] === 1 ? 0 : i, pa[1] === 1 ? 0 : j) + bVal(pb[0] === 1 ? 0 : i, pb[1] === 1 ? 0 : j), "r", false, false)));
      } else {
        row.replaceChildren(
          block(`A ${shapeTxt(A)}`, grid(pa, pa, aVal, "", false, false)),
          h("span", { class: "bc-op" }, "+"),
          block(`B ${shapeTxt(B)}`, grid(pb, pb, bVal, "b", false, false)),
          h("span", { class: "bc-op", style: "color:var(--bad)" }, "= ✗"));
      }
      const dimCell = (s, d) => (s.length === 2 ? String(s[d]) : d === 1 ? String(s[0]) : "–");
      $("bc-rule").replaceChildren(
        h("thead", {}, h("tr", {}, h("th", {}, ""), h("th", {}, "rows"), h("th", {}, "cols"))),
        h("tbody", {},
          h("tr", {}, h("td", {}, "A"), h("td", {}, dimCell(A, 0)), h("td", {}, dimCell(A, 1))),
          h("tr", {}, h("td", {}, "B"), h("td", {}, dimCell(B, 0)), h("td", {}, dimCell(B, 1))),
          h("tr", {}, h("td", {}, "check"), ...checks.map(([m, t]) => h("td", { style: `color:var(${m === "✓" ? "--good" : "--bad"})` }, `${m} ${t}`))),
          h("tr", {}, h("td", {}, "result"), h("td", {}, ok ? (nd === 1 ? "–" : String(res[0])) : "✗"), h("td", {}, ok ? String(res[1]) : "✗"))));
      if (fromUser) L.challenge(ch, ok && aStr && bStr);
    }
    ids.forEach((id) => $(id).addEventListener("change", () => update(true)));
    update(false);
  })();

  /* ================= 3. DataFrame ================= */
  (function frame() {
    const table = $("df-table");
    if (!table) return;
    const ch = $("ch-df");
    const COLS = ["order_id", "city", "category", "price", "qty", "status"];
    const RAW = [
      [1001, "Dhaka", "Electronics", 2500, 1, "delivered"],
      [1002, "Chattogram", "Fashion", 850, 2, "delivered"],
      [1003, "Dhaka", "Grocery", 320, 5, "delivered"],
      [1004, "Sylhet", "Electronics", 1200, 1, "delivered"],
      [1005, "Khulna", "Books", 450, 3, "returned"],
      [1006, "Chattogram", "Electronics", 3200, 1, "delivered"],
      [1007, "Dhaka", "Fashion", 1500, 2, "cancelled"],
      [1008, "Sylhet", "Books", 450, 2, "delivered"],
      [1009, "Khulna", "Grocery", 280, 6, "delivered"],
      [1010, "Chattogram", "Grocery", 300, 4, "delivered"],
      [1011, "Dhaka", "Books", 600, 1, "returned"],
      [1012, "Khulna", "Electronics", 2200, 1, "delivered"],
      [1013, "Sylhet", "Fashion", 950, 1, "cancelled"],
      [1014, "Dhaka", "Electronics", 1800, 1, "delivered"],
    ];
    const ROWS = RAW.map((r, i) => { const o = { idx: i }; COLS.forEach((c, k) => { o[c] = r[k]; }); o.revenue = o.price * o.qty; return o; });
    let added = false;
    const NUM = new Set(["order_id", "price", "qty", "revenue"]);
    const fmt = (v) => (typeof v === "number" ? (Number.isInteger(v) ? String(v) : v.toFixed(1)) : v);

    function update(fromUser) {
      const city = $("df-city").value, status = $("df-status").value, min = +$("df-min").value;
      const sort = $("df-sort").value, group = $("df-group").value, agg = $("df-agg").value;
      $("df-agg").disabled = !group;
      const code = ['df = pd.read_csv("orders.csv")'];
      if (added) code.push('df["revenue"] = df["price"] * df["qty"]');
      const conds = [];
      if (city) conds.push(`(df["city"] == "${city}")`);
      if (status) conds.push(`(df["status"] == "${status}")`);
      if (min) conds.push(`(df["price"] >= ${min})`);
      let expr = conds.length ? `df[${conds.join(" & ")}]` : "df";
      let rows = ROWS.filter((r) => (!city || r.city === city) && (!status || r.status === status) && r.price >= min);
      let error = null;
      const needsRev = (group && agg === "rev-sum") || (!group && sort === "revenue");
      if (needsRev && !added) error = "KeyError: 'revenue'";

      let head = [], body = [], topKey = null, countTxt;
      if (group) {
        const col = agg === "rev-sum" ? '["revenue"].sum()' : agg === "price-mean" ? '["price"].mean()' : ".size()";
        code.push(`${expr}.groupby("${group}")${col}.sort_values(ascending=False)`);
        if (!error) {
          const m = new Map();
          rows.forEach((r) => { const k = r[group]; if (!m.has(k)) m.set(k, []); m.get(k).push(r); });
          const out = [...m].map(([k, rs]) => [k, agg === "rev-sum" ? rs.reduce((s, r) => s + r.revenue, 0)
            : agg === "price-mean" ? rs.reduce((s, r) => s + r.price, 0) / rs.length : rs.length]).sort((a, b) => b[1] - a[1]);
          const valName = agg === "rev-sum" ? "revenue" : agg === "price-mean" ? "price" : "size";
          head = [[group, ""], [valName, "n"]];
          body = out.map(([k, v], i) => ({ cells: [[k, ""], [fmt(v), "n"]], top: i === 0 }));
          topKey = out.length ? out[0][0] : null;
          countTxt = `${out.length} group${out.length === 1 ? "" : "s"} from ${rows.length} rows`;
        }
      } else {
        if (sort) { expr += `.sort_values("${sort}", ascending=False)`; rows = rows.slice().sort((a, b) => b[sort] - a[sort]); }
        code.push(expr === "df" ? "df" : expr);
        if (!error) {
          const cols = added ? [...COLS, "revenue"] : COLS;
          head = [["", "idx"], ...cols.map((c) => [c, NUM.has(c) ? "n" : ""])];
          body = rows.map((r) => ({ cells: [[r.idx, "idx"], ...cols.map((c) => [fmt(r[c]), NUM.has(c) ? "n" : ""])] }));
          countTxt = `${rows.length} of ${ROWS.length}`;
        }
      }
      const cv = P.code($("df-code"), code.join("\n"));
      if (error) cv.mark(code.length, "err"); else cv.mark(code.length, "cur");
      if (error) {
        table.replaceChildren(h("tbody", {}, h("tr", {}, h("td", { style: "color:var(--bad);white-space:normal" }, `${error}: there is no revenue column yet. Press "+ add revenue column" first.`))));
        $("df-rows").textContent = "–";
      } else {
        table.replaceChildren(
          h("thead", {}, h("tr", {}, head.map(([t, cls]) => h("th", { class: cls === "n" ? "n" : "" }, t)))),
          h("tbody", {}, body.length ? body.map((r) => h("tr", { class: r.top ? "top" : "" }, r.cells.map(([v, cls]) => h("td", { class: cls }, String(v)))))
            : h("tr", {}, h("td", { colspan: String(head.length) }, "Empty DataFrame: no rows match."))));
        $("df-rows").textContent = countTxt;
      }
      const solved = added && status === "delivered" && !city && !min && group === "city" && agg === "rev-sum";
      $("df-msg").textContent = error ? "KeyError" : solved ? `${topKey} wins` : group ? "sorted high → low" : "–";
      $("df-msg-stat").classList.toggle("bad", !!error);
      if (fromUser && solved && L.challenge(ch, true)) {
        ch.append(h("span", {}, ` Answer: ${topKey}, ৳6,100. Without the "delivered" filter Dhaka would look best, because of its big cancelled order.`));
      }
    }
    ["df-city", "df-status", "df-min", "df-sort", "df-group", "df-agg"].forEach((id) => $(id).addEventListener("change", () => update(true)));
    $("df-add").addEventListener("click", (e) => {
      added = !added;
      e.currentTarget.setAttribute("aria-pressed", added ? "true" : "false");
      e.currentTarget.textContent = added ? "✓ revenue column added" : "+ add revenue column";
      update(true);
    });
    update(false);
  })();
})();
