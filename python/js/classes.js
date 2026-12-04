/* Lesson 3 · Classes. (1) A Wallet blueprint you build objects from and call methods on.
 * (2) A simulated Pydantic v2 validator for an LLM's JSON reply. */
(function () {
  "use strict";
  const L = window.LearnAI, P = window.PyViz;
  if (!L || !P) return;
  const $ = (id) => document.getElementById(id);
  const h = L.h;

  /* ================= 1. wallet factory ================= */
  (function factory() {
    const codeEl = $("wf-code");
    if (!codeEl) return;
    const ch = $("ch-factory");
    const view = P.code(codeEl, [
      "class Wallet:",
      '    """A tiny mobile-money wallet."""',
      "    def __init__(self, owner: str, balance: int = 0):",
      "        self.owner = owner",
      "        self.balance = balance",
      "",
      "    def send(self, amount: int) -> None:",
      "        if amount > self.balance:",
      '            raise ValueError("Not enough balance")',
      "        self.balance -= amount",
      "",
      "    def receive(self, amount: int) -> None:",
      "        self.balance += amount",
      "",
      "    def send_to(self, other: \"Wallet\", amount: int) -> None:",
      "        self.send(amount)",
      "        other.receive(amount)",
    ].join("\n"));
    const MAX = 4;
    let objs = [], log = [], changed = new Set(), viaMethod = false;

    function addLog(code, result, cls) {
      log.push([code, result, cls]);
      if (log.length > 7) log.shift();
    }
    function create(owner, bal, silent) {
      const name = "w" + (objs.length + 1);
      objs.push({ name, owner, balance: bal });
      changed = new Set([name]);
      view.clear(); view.mark([3, 4, 5], "ok");
      if (!silent) addLog(`${name} = Wallet(${P.repr(owner)}, ${bal})`, `__init__ ran with self = ${name}`, "dim");
    }
    function reset() {
      objs = []; log = []; viaMethod = false;
      create("Mitu", 500, true);
      addLog('w1 = Wallet("Mitu", 500)', "__init__ ran with self = w1", "dim");
      paint();
    }

    function paint() {
      $("wf-objects").replaceChildren(...objs.map((o) => h("div", { class: "obj-card" + (changed.has(o.name) ? " changed" : "") },
        h("div", { class: "oh" }, h("b", {}, o.name), h("span", { style: "color:var(--muted)" }, "Wallet object")),
        h("div", { class: "attrs" },
          h("div", {}, h("span", {}, "owner"), h("span", {}, P.repr(o.owner))),
          h("div", {}, h("span", {}, "balance"), h("span", {}, String(o.balance)))))));
      const who = $("wf-who"), other = $("wf-other");
      const keepW = who.value, keepO = other.value;
      who.replaceChildren(...objs.map((o) => h("option", { value: o.name }, `${o.name} (${o.owner})`)));
      other.replaceChildren(...objs.map((o) => h("option", { value: o.name }, `${o.name} (${o.owner})`)));
      if (objs.some((o) => o.name === keepW)) who.value = keepW;
      if (objs.some((o) => o.name === keepO)) other.value = keepO;
      else if (objs.length > 1) other.value = objs.find((o) => o.name !== who.value).name;
      $("wf-other-wrap").style.display = $("wf-method").value === "send_to" ? "" : "none";
      $("wf-create").disabled = objs.length >= MAX;
      $("wf-call").disabled = objs.length === 0;
      const out = $("wf-log");
      out.replaceChildren(...log.flatMap(([c, r, cls]) => [h("span", { class: "prompt" }, ">>> "), c + "\n", r ? h("span", { class: cls || "" }, r + "\n") : null].filter(Boolean)));
      const at300 = objs.filter((o) => o.balance === 300).length;
      L.challenge(ch, viaMethod && at300 >= 2);
    }

    $("wf-create").addEventListener("click", () => {
      if (objs.length >= MAX) return;
      const owner = ($("wf-owner").value || "").trim() || "Anon";
      const bal = Math.max(0, Math.round(+$("wf-bal").value || 0));
      create(owner, bal);
      $("wf-owner").value = ["Rafi", "Nila", "Tanvir", "Sumi"][objs.length % 4];
      paint();
    });
    $("wf-method").addEventListener("change", paint);
    $("wf-who").addEventListener("change", paint);
    $("wf-reset").addEventListener("click", reset);
    $("wf-call").addEventListener("click", () => {
      const me = objs.find((o) => o.name === $("wf-who").value);
      if (!me) return;
      const m = $("wf-method").value;
      const amt = Math.max(1, Math.round(+$("wf-amt").value || 0));
      view.clear(); changed = new Set();
      if (m === "receive") {
        me.balance += amt; changed.add(me.name);
        view.mark([12, 13], "ok");
        addLog(`${me.name}.receive(${amt})`, `self = ${me.name}; balance is now ${me.balance}`, "ok");
        viaMethod = true;
      } else if (m === "send") {
        if (amt > me.balance) {
          view.mark([7, 8], "ok"); view.mark(9, "err");
          addLog(`${me.name}.send(${amt})`, `ValueError: Not enough balance  (${amt} > ${me.balance}, nothing changed)`, "err");
        } else {
          me.balance -= amt; changed.add(me.name); view.mark([7, 8, 10], "ok");
          addLog(`${me.name}.send(${amt})`, `self = ${me.name}; balance is now ${me.balance}`, "ok");
          viaMethod = true;
        }
      } else {
        const other = objs.find((o) => o.name === $("wf-other").value);
        if (!other) { addLog(`${me.name}.send_to(?, ${amt})`, "Create a second wallet first.", "err"); paint(); return; }
        if (amt > me.balance) {
          view.mark([15, 16, 7, 8], "ok"); view.mark(9, "err");
          addLog(`${me.name}.send_to(${other.name}, ${amt})`, `ValueError: Not enough balance  (raised inside self.send, so other.receive never ran)`, "err");
        } else {
          me.balance -= amt; other.balance += amt; changed = new Set([me.name, other.name]);
          view.mark([15, 16, 17, 7, 8, 10, 12, 13], "ok");
          addLog(`${me.name}.send_to(${other.name}, ${amt})`,
            other === me ? `self and other are both ${me.name}: money left and came back (${me.balance})`
              : `self = ${me.name}, other = ${other.name}; balances ${me.balance} and ${other.balance}`, "ok");
          viaMethod = true;
        }
      }
      paint();
    });
    reset();
  })();

  /* ================= 2. Pydantic validator ================= */
  (function validator() {
    const ta = $("pv-json");
    if (!ta) return;
    const ch = $("ch-validate");
    P.code($("pv-code"), [
      "from pydantic import BaseModel, Field",
      "",
      "class Order(BaseModel):",
      "    customer: str = Field(min_length=2)",
      "    item: str",
      "    quantity: int = Field(gt=0, le=20)",
      "    price: float = Field(gt=0)",
      "    express: bool = False",
    ].join("\n"));
    const FIELDS = [
      { name: "customer", type: "str", required: true, min_length: 2, rule: "str, at least 2 chars" },
      { name: "item", type: "str", required: true, rule: "str" },
      { name: "quantity", type: "int", required: true, gt: 0, le: 20, rule: "int, 1 to 20" },
      { name: "price", type: "float", required: true, gt: 0, rule: "float > 0" },
      { name: "express", type: "bool", required: false, default: false, rule: "bool, default False" },
    ];
    const START = `{\n  "customer": "M",\n  "quantity": "three",\n  "price": "5",\n  "express": "yes"\n}`;
    const PRESETS = {
      "LLM reply (broken)": START,
      "Perfect order": `{\n  "customer": "Mitu",\n  "item": "singara",\n  "quantity": 4,\n  "price": 5.0,\n  "express": false\n}`,
      "Too many": `{\n  "customer": "Rafi",\n  "item": "tea",\n  "quantity": 50,\n  "price": 10\n}`,
      "Wrong types": `{\n  "customer": 42,\n  "item": "puri",\n  "quantity": 2.5,\n  "price": "cheap",\n  "express": "maybe"\n}`,
      "Not JSON": `{ customer: 'Mitu', item: 'tea' }`,
    };
    $("pv-presets").replaceChildren(...Object.entries(PRESETS).map(([k, v]) =>
      h("button", { class: "chip-btn", type: "button", onclick() { ta.value = v; run(false); } }, k)));
    ta.value = START;

    function run(typed) {
      const tbody = $("pv-fields").tBodies[0];
      const out = $("pv-out");
      let data;
      try { data = JSON.parse(ta.value); } catch (e) {
        tbody.replaceChildren(h("tr", { class: "bad" }, h("td", { colspan: "3", class: "msg" }, "The text isn't valid JSON, so no field can be checked. (JSON needs double quotes around keys and strings.)")));
        out.replaceChildren(h("span", { class: "prompt" }, ">>> "), "Order.model_validate_json(text)\n",
          h("span", { class: "err" }, `ValidationError: 1 validation error for Order\n  Invalid JSON: ${e.message} [type=json_invalid]`));
        return;
      }
      const r = P.validate(FIELDS, data);
      const errBy = {};
      r.errors.forEach((e) => { errBy[e.loc[0]] = e; });
      if (r.value === null) {
        tbody.replaceChildren(h("tr", { class: "bad" }, h("td", { colspan: "3", class: "msg" }, "The top level must be a JSON object { … }.")));
      } else {
        tbody.replaceChildren(...FIELDS.map((f) => {
          const has = f.name in data, e = errBy[f.name];
          const input = has ? P.shortRepr(data[f.name], 24) : "(missing)";
          let res;
          if (e) res = h("span", { style: "color:var(--bad)" }, "✗ " + e.msg);
          else if (r.notes[f.name] === "default") res = h("span", { style: "color:var(--muted)" }, `default → ${P.repr(f.default)}`);
          else res = h("span", {}, h("span", { style: "color:var(--good)" }, "✓ "), P.repr(r.value[f.name]), r.notes[f.name] === "converted" ? h("span", { class: "tag c4", style: "margin-left:6px" }, "converted") : null);
          return h("tr", { class: e ? "bad" : "" }, h("td", {}, h("div", {}, f.name), h("small", { style: "color:var(--muted);font-family:var(--font)" }, f.rule)), h("td", {}, input), h("td", { class: "msg" }, res));
        }));
      }
      if (r.ok) {
        const parts = FIELDS.map((f) => `${f.name}=${P.repr(r.value[f.name])}`);
        out.replaceChildren(h("span", { class: "prompt" }, ">>> "), "order = Order.model_validate_json(text)\n",
          h("span", { class: "prompt" }, ">>> "), "order\n", h("span", { class: "ok" }, `Order(${parts.join(", ")})`));
        L.challenge(ch, typed === true && ta.value !== START);
      } else {
        out.replaceChildren(h("span", { class: "prompt" }, ">>> "), "Order.model_validate_json(text)\n",
          h("span", { class: "err" }, "ValidationError: " + P.errorText("Order", r.errors)));
      }
    }
    ta.addEventListener("input", () => run(true));
    run(false);
  })();
})();
