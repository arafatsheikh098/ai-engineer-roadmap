/* Lesson 1 · Python basics. (1) A tea-stall bill program you step through line by line,
 * with memory boxes for every name. (2) A list/dict explorer that evaluates common expressions. */
(function () {
  "use strict";
  const L = window.LearnAI, P = window.PyViz;
  if (!L || !P) return;
  const $ = (id) => document.getElementById(id);
  const h = L.h;

  /* ================= 1. tea-stall stepper ================= */
  (function tally() {
    const codeEl = $("tl-code");
    if (!codeEl) return;
    const PRICE = { tea: 10, singara: 5, puri: 4 };
    const STALL = "Rahim's Tea";
    let orders = ["tea", "tea", "singara"];
    let steps = [], at = 0, view = null;
    const ch = $("ch-tally");

    function source() {
      return [
        `stall = "${STALL}"`,
        `price = {"tea": 10, "singara": 5, "puri": 4}`,
        `orders = [${orders.map((o) => `"${o}"`).join(", ")}]`,
        `total = 0`,
        `for item in orders:`,
        `    total = total + price[item]`,
        `print(f"{stall}: {len(orders)} items, ৳{total}")`,
      ].join("\n");
    }

    // Build the full trace: each step = state AFTER running `line`.
    function trace() {
      const s = [];
      const mem = [];
      const set = (name, value, type) => {
        const i = mem.findIndex((m) => m.name === name);
        if (i >= 0) mem[i] = { name, value, type }; else mem.push({ name, value, type });
      };
      const snap = (line, changed, note, out) => s.push({ line, changed, note, out: out || [], mem: mem.map((m) => ({ ...m })) });
      snap(0, null, "Nothing has run yet. Press <strong>Step</strong> to run line 1.");
      set("stall", STALL, "str");
      snap(1, "stall", "Line 1 makes a <strong>str</strong> (text) and sticks the name <code>stall</code> on it.");
      set("price", PRICE, "dict");
      snap(2, "price", "Line 2 makes a <strong>dict</strong>: three keys, each with a price. <code>price[\"tea\"]</code> will give 10.");
      set("orders", orders.slice(), "list");
      snap(3, "orders", orders.length
        ? `Line 3 makes a <strong>list</strong> of ${orders.length} item${orders.length === 1 ? "" : "s"}. Index 0 is <code>"${orders[0]}"</code>.`
        : "Line 3 makes an <strong>empty list</strong>. The loop below will run zero times.");
      let total = 0;
      set("total", 0, "int");
      snap(4, "total", "Line 4 sets the running total to <code>0</code> (an <strong>int</strong>).");
      orders.forEach((item, k) => {
        set("item", item, "str");
        snap(5, "item", `Loop round ${k + 1} of ${orders.length}: the <code>for</code> line takes the next item, so <code>item = "${item}"</code>.`);
        const before = total;
        total += PRICE[item];
        set("total", total, "int");
        snap(6, "total", `Line 6: <code>total + price["${item}"]</code> = ${before} + ${PRICE[item]} = <strong>${total}</strong>. The name <code>total</code> now points at ${total}.`);
      });
      snap(5, null, orders.length ? "The <code>for</code> line finds no more items, so the loop ends and Python jumps past the indented block." : "The list is empty, so the loop body never runs.");
      const line = `${STALL}: ${orders.length} items, ৳${total}`;
      snap(7, null, `Line 7 fills the f-string's <code>{braces}</code> with the values and prints it. Done!`, [line]);
      s.total = total;
      return s;
    }

    function renderOrder() {
      const box = $("tl-order");
      box.replaceChildren(...(orders.length
        ? orders.map((o, i) => h("span", { class: "tag c1" }, `${i}: ${o}`))
        : [h("span", { class: "tag" }, "empty list")]));
      $("tl-add-tea").disabled = $("tl-add-singara").disabled = $("tl-add-puri").disabled = orders.length >= 9;
      $("tl-pop").disabled = orders.length === 0;
    }

    function rebuild() {
      view = P.code(codeEl, source());
      steps = trace();
      at = 0;
      renderOrder();
      paint();
    }

    function paint() {
      const st = steps[at];
      view.mark(st.line || null);
      const mem = $("tl-mem");
      mem.replaceChildren(...(st.mem.length ? st.mem.map((m) => h("div", { class: "mem-box" + (m.name === st.changed ? " changed" : "") },
        h("div", { class: "nm" }, m.name, h("span", { class: "ty" }, m.type)),
        h("div", { class: "val" }, P.repr(m.value)))) : [h("span", { class: "empty" }, "No names yet.")]));
      $("tl-note").innerHTML = st.note;
      const out = $("tl-out");
      out.replaceChildren(h("span", { class: "prompt" }, "$ python bill.py\n"), ...(st.out.length ? st.out.map((o) => o + "\n") : [h("span", { class: "dim" }, "(no output yet)")]));
      $("tl-count").textContent = `${at} / ${steps.length - 1}`;
      const t = st.mem.find((m) => m.name === "total");
      $("tl-total").textContent = t ? "৳" + t.value : "–";
      $("tl-back").disabled = at === 0;
      $("tl-step").disabled = $("tl-run").disabled = at === steps.length - 1;
      if (at === steps.length - 1) L.challenge(ch, steps.total === 50);
    }

    const on = (id, fn) => $(id).addEventListener("click", fn);
    on("tl-step", () => { at = Math.min(steps.length - 1, at + 1); paint(); });
    on("tl-back", () => { at = Math.max(0, at - 1); paint(); });
    on("tl-run", () => { at = steps.length - 1; paint(); });
    on("tl-reset", () => { at = 0; paint(); });
    ["tea", "singara", "puri"].forEach((k) => on("tl-add-" + k, () => { if (orders.length < 9) { orders.push(k); rebuild(); } }));
    on("tl-pop", () => { orders.pop(); rebuild(); });
    rebuild();
  })();

  /* ================= 2. list & dict explorer ================= */
  (function explorer() {
    const input = $("ex-input");
    if (!input) return;
    const RUNS = [45, 72, 88, 30, 61];
    const PLAYER = { name: "Mitu", team: "Chattogram", runs: 296, is_captain: false };
    const ch = $("ch-explore");
    P.code($("ex-code"), [
      "runs = [45, 72, 88, 30, 61]      # her last five innings",
      'player = {"name": "Mitu", "team": "Chattogram", "runs": 296, "is_captain": False}',
    ].join("\n"));
    const EXAMPLES = ["runs[0]", "runs[-1]", "runs[1:4]", "runs[::2]", "len(runs)", "sum(runs) / len(runs)", "max(runs)",
      "sorted(runs)", "[r for r in runs if r >= 50]", "[r * 2 for r in runs]", 'player["team"]', 'player.get("age", 0)', 'player["age"]', "runs[5]"];

    $("ex-chips").replaceChildren(...EXAMPLES.map((e) => h("button", { class: "chip-btn", type: "button", onclick() { input.value = e; run(); } }, e)));

    class PyErr extends Error {}
    const fail = (msg) => { throw new PyErr(msg); };
    const int = (s) => (s === undefined || s === "" ? null : parseInt(s, 10));

    function sliceIdx(n, a, b, s) {
      s = s == null ? 1 : s;
      if (s === 0) fail("ValueError: slice step cannot be zero");
      const out = [];
      if (s > 0) {
        const start = a == null ? 0 : a < 0 ? Math.max(0, a + n) : Math.min(a, n);
        const stop = b == null ? n : b < 0 ? Math.max(0, b + n) : Math.min(b, n);
        for (let i = start; i < stop; i += s) out.push(i);
      } else {
        const start = a == null ? n - 1 : a < 0 ? Math.max(-1, a + n) : Math.min(a, n - 1);
        const stop = b == null ? -1 : b < 0 ? Math.max(-1, b + n) : Math.min(b, n - 1);
        for (let i = start; i > stop; i += s) out.push(i);
      }
      return out;
    }
    const cmp = { ">": (a, b) => a > b, ">=": (a, b) => a >= b, "<": (a, b) => a < b, "<=": (a, b) => a <= b, "==": (a, b) => a === b, "!=": (a, b) => a !== b };
    const parseLit = (s) => {
      s = s.trim();
      if (/^-?\d+$/.test(s)) return parseInt(s, 10);
      if (/^-?\d*\.\d+$/.test(s)) return P.F(parseFloat(s));
      const m = s.match(/^(["'])(.*)\1$/);
      if (m) return m[2];
      if (s === "None") return null;
      if (s === "True") return true;
      if (s === "False") return false;
      fail(`NameError: this explorer only knows numbers and strings, not ${s}`);
    };

    // returns { value, cells:[indexes], keys:[keys], miss:key, kind }
    function evaluate(src) {
      const e = src.trim().replace(/\s+/g, " ");
      let m;
      if (!e) return { empty: true };
      if (e === "runs") return { value: RUNS, cells: RUNS.map((_, i) => i) };
      if (e === "player") return { value: PLAYER, keys: Object.keys(PLAYER) };
      if ((m = e.match(/^runs ?\[ ?(-?\d+) ?\]$/))) {
        let i = +m[1];
        const j = i < 0 ? i + RUNS.length : i;
        if (j < 0 || j >= RUNS.length) fail("IndexError: list index out of range");
        return { value: RUNS[j], cells: [j] };
      }
      if ((m = e.match(/^runs ?\[ ?(-?\d*) ?: ?(-?\d*) ?(?:: ?(-?\d*) ?)?\]$/))) {
        const idx = sliceIdx(RUNS.length, int(m[1]), int(m[2]), int(m[3]));
        return { value: idx.map((i) => RUNS[i]), cells: idx, kind: "slice" };
      }
      if ((m = e.match(/^(len|sum|max|min|sorted) ?\( ?runs ?\)$/))) {
        const f = m[1];
        const v = f === "len" ? RUNS.length : f === "sum" ? RUNS.reduce((a, b) => a + b, 0)
          : f === "max" ? Math.max(...RUNS) : f === "min" ? Math.min(...RUNS) : RUNS.slice().sort((a, b) => a - b);
        const cells = f === "max" || f === "min" ? [RUNS.indexOf(v)] : RUNS.map((_, i) => i);
        return { value: v, cells };
      }
      if (/^sum ?\( ?runs ?\) ?\/ ?len ?\( ?runs ?\)$/.test(e)) return { value: P.F(RUNS.reduce((a, b) => a + b, 0) / RUNS.length), cells: RUNS.map((_, i) => i) };
      if ((m = e.match(/^\[ ?(\w+) for (\w+) in runs(?: if (\w+) ?(>=|<=|==|!=|>|<) ?(-?\d+))? ?\]$/))) {
        const [, out, v, v2, op, n] = m;
        if (out !== v || (v2 && v2 !== v)) fail(`NameError: name '${out !== v ? out : v2}' is not defined`);
        const keep = RUNS.map((r, i) => (!op || cmp[op](r, +n) ? i : -1)).filter((i) => i >= 0);
        return { value: keep.map((i) => RUNS[i]), cells: keep };
      }
      if ((m = e.match(/^\[ ?(\w+) ?([*+\-]|\/\/|\/|%) ?(\d+) for (\w+) in runs ?\]$/))) {
        const [, a, op, n, v] = m;
        if (a !== v) fail(`NameError: name '${a}' is not defined`);
        const k = +n;
        if ((op === "/" || op === "//" || op === "%") && k === 0) fail("ZeroDivisionError: division by zero");
        const f = { "*": (x) => x * k, "+": (x) => x + k, "-": (x) => x - k, "/": (x) => P.F(x / k), "//": (x) => Math.floor(x / k), "%": (x) => ((x % k) + k) % k }[op];
        return { value: RUNS.map(f), cells: RUNS.map((_, i) => i) };
      }
      if ((m = e.match(/^player ?\[ ?(["'])(\w+)\1 ?\]$/))) {
        if (!(m[2] in PLAYER)) return { error: `KeyError: '${m[2]}'`, miss: m[2] };
        return { value: PLAYER[m[2]], keys: [m[2]] };
      }
      if ((m = e.match(/^player\.get ?\( ?(["'])(\w+)\1 ?(?:, ?(.+?))? ?\)$/))) {
        if (m[2] in PLAYER) return { value: PLAYER[m[2]], keys: [m[2]] };
        return { value: m[3] === undefined ? null : parseLit(m[3]), miss: m[2], soft: true };
      }
      if (/^len ?\( ?player ?\)$/.test(e)) return { value: Object.keys(PLAYER).length, keys: Object.keys(PLAYER) };
      if (/^player\.keys ?\( ?\)$/.test(e)) return { value: Object.keys(PLAYER), keys: Object.keys(PLAYER), raw: "dict_keys(" + P.repr(Object.keys(PLAYER)) + ")" };
      if ((m = e.match(/^(["'])(\w+)\1 in player$/))) return { value: m[2] in PLAYER, keys: m[2] in PLAYER ? [m[2]] : [] };
      if ((m = e.match(/^(-?\d+) in runs$/))) { const i = RUNS.indexOf(+m[1]); return { value: i >= 0, cells: i >= 0 ? [i] : [] }; }
      fail("This mini explorer knows indexes, slices, len/sum/max/min/sorted, simple list comprehensions and dict lookups. Try one of the example chips.");
    }

    function renderList(cells) {
      const set = new Set(cells || []);
      $("ex-cells").replaceChildren(...RUNS.map((v, i) => h("div", { class: "list-cell" + (set.has(i) ? " pick" : "") },
        h("span", { class: "ix" }, String(i)), h("span", { class: "box" }, String(v)), h("span", { class: "ix" }, String(i - RUNS.length)))));
    }
    function renderDict(keys, miss) {
      const set = new Set(keys || []);
      const rows = Object.entries(PLAYER).map(([k, v]) => h("tr", { class: set.has(k) ? "pick" : "" },
        h("td", {}, P.repr(k)), h("td", { style: "color:var(--muted)" }, "→"), h("td", {}, P.repr(v))));
      if (miss) rows.push(h("tr", { class: "miss" }, h("td", {}, P.repr(miss)), h("td", { style: "color:var(--muted)" }, "→"), h("td", {}, "(no such key)")));
      $("ex-dict").tBodies[0].replaceChildren(...rows);
    }

    function run() {
      const res = $("ex-result");
      res.classList.remove("err");
      let r;
      try { r = evaluate(input.value); } catch (err) {
        if (!(err instanceof PyErr)) throw err;
        res.classList.add("err");
        res.replaceChildren(h("span", { class: "lbl" }, "Error"), err.message);
        renderList([]); renderDict([]);
        return;
      }
      if (r.empty) { res.replaceChildren(h("span", { class: "lbl" }, "Result"), "–"); renderList([]); renderDict([]); return; }
      renderList(r.cells); renderDict(r.keys, r.miss);
      if (r.error) { res.classList.add("err"); res.replaceChildren(h("span", { class: "lbl" }, "Error"), r.error); return; }
      const text = r.raw || P.repr(r.value);
      res.replaceChildren(...[h("span", { class: "lbl" }, "Result"), text, r.soft ? h("span", { style: "color:var(--muted);font-family:var(--font);font-size:.85rem" }, "  (key missing, so .get returned the default)") : null].filter(Boolean));
      if (r.kind === "slice" && P.repr(r.value) === "[88, 30, 61]") {
        L.challenge(ch, true);
      }
    }
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") run(); });
    input.addEventListener("input", run);
    run();
  })();
})();
