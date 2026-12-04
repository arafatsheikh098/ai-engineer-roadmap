/* Python module helpers (window.PyViz), shared by the lesson scripts in python/js/.
 *   PyViz.hl(line)            -> HTML for one line of Python with simple syntax colours
 *   PyViz.code(el, src)       -> renders a numbered code view; returns { mark(lines, cls) }
 *   PyViz.repr(v)             -> Python-style repr of a JS value (PyViz.F(x) marks a float)
 *   PyViz.validate(fields, o) -> Pydantic-v2-style lax validation (simulated): { ok, value, errors }
 *   PyViz.errorText(model, errors) -> the text a pydantic ValidationError prints
 * Also colours every "For coders" code block on the page. */
(function () {
  "use strict";

  const KW = new Set(("False None True and as assert async await break class continue def del elif else except " +
    "finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case").split(" "));
  const BUILTIN = new Set(("print len range sum max min sorted round int float str bool list dict set tuple enumerate " +
    "zip isinstance type super open input abs any all map filter self").split(" "));
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));

  const TOKEN = /(#.*$)|([rRbBfF]{0,2}"(?:[^"\\]|\\.)*"|[rRbBfF]{0,2}'(?:[^'\\]|\\.)*')|(@[\w.]+)|(\b\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?\b)|([A-Za-z_]\w*)/g;

  /** Highlight one line of Python. */
  function hl(line) {
    let out = "", last = 0, prevWord = "";
    line.replace(TOKEN, (m, cm, str, dec, num, word, at) => {
      out += esc(line.slice(last, at));
      last = at + m.length;
      if (cm) out += `<span class="tk-cm">${esc(m)}</span>`;
      else if (str) out += `<span class="tk-str">${esc(m)}</span>`;
      else if (dec) out += `<span class="tk-dec">${esc(m)}</span>`;
      else if (num) out += `<span class="tk-num">${esc(m)}</span>`;
      else if (word) {
        if (prevWord === "def" || prevWord === "class") out += `<span class="tk-fn">${esc(m)}</span>`;
        else if (KW.has(m)) out += `<span class="tk-kw">${esc(m)}</span>`;
        else if (BUILTIN.has(m)) out += `<span class="tk-bi">${esc(m)}</span>`;
        else out += esc(m);
        prevWord = m;
        return m;
      }
      prevWord = "";
      return m;
    });
    return out + esc(line.slice(last));
  }

  /** Render numbered code into el. mark(lineNumbers (1-based, number or array), cls) highlights lines. */
  function code(el, src) {
    const lines = src.replace(/\n+$/, "").split("\n");
    const ol = document.createElement("ol");
    ol.className = "py-code";
    const lis = lines.map((ln) => {
      const li = document.createElement("li");
      li.innerHTML = hl(ln) || " ";
      ol.append(li);
      return li;
    });
    el.replaceChildren(ol);
    return {
      lis,
      mark(nums, cls = "cur") {
        lis.forEach((li) => li.classList.remove(cls));
        [].concat(nums == null ? [] : nums).forEach((n) => lis[n - 1] && lis[n - 1].classList.add(cls));
      },
      clear() { lis.forEach((li) => li.classList.remove("cur", "err", "ok", "dim")); },
    };
  }

  // ---------- Python-style repr ----------
  class PyFloat { constructor(v) { this.v = v; } }
  const F = (v) => new PyFloat(v);
  function fmtFloat(x) {
    if (!isFinite(x)) return x > 0 ? "inf" : x < 0 ? "-inf" : "nan";
    if (Number.isInteger(x)) return x.toFixed(1);
    return String(+x.toPrecision(15));
  }
  function strRepr(s) {
    const q = s.includes("'") && !s.includes('"') ? '"' : "'";
    return q + s.replace(/\\/g, "\\\\").replace(new RegExp(q, "g"), "\\" + q).replace(/\n/g, "\\n") + q;
  }
  function repr(v) {
    if (v === null || v === undefined) return "None";
    if (v === true) return "True";
    if (v === false) return "False";
    if (v instanceof PyFloat) return fmtFloat(v.v);
    if (typeof v === "number") return Number.isInteger(v) ? String(v) : fmtFloat(v);
    if (typeof v === "string") return strRepr(v);
    if (Array.isArray(v)) return "[" + v.map(repr).join(", ") + "]";
    if (typeof v === "object") return "{" + Object.entries(v).map(([k, x]) => strRepr(k) + ": " + repr(x)).join(", ") + "}";
    return String(v);
  }
  const num = (v) => (v instanceof PyFloat ? v.v : v);

  /** Python's round(): halves go to the even neighbour (banker's rounding). */
  function pyRound(x) {
    const r = Math.round(x);
    return Math.abs(x % 1) === 0.5 ? 2 * Math.round(x / 2) : r;
  }

  // ---------- simulated Pydantic v2 validation (lax mode, the main rules only) ----------
  const TRUE = ["1", "on", "t", "true", "y", "yes"], FALSE = ["0", "off", "f", "false", "n", "no"];
  function pyType(v) {
    if (v === null) return "NoneType";
    if (typeof v === "boolean") return "bool";
    if (typeof v === "number") return Number.isInteger(v) ? "int" : "float";
    if (typeof v === "string") return "str";
    if (Array.isArray(v)) return "list";
    return "dict";
  }
  function coerce(f, v) {
    const t = typeof v;
    if (f.type === "str") {
      if (t !== "string") return { err: ["string_type", "Input should be a valid string"] };
      if (f.min_length != null && v.length < f.min_length)
        return { err: ["string_too_short", `String should have at least ${f.min_length} character${f.min_length === 1 ? "" : "s"}`, { min_length: f.min_length }] };
      return { v };
    }
    if (f.type === "int") {
      let n;
      if (t === "boolean") n = v ? 1 : 0;
      else if (t === "number") {
        if (!Number.isInteger(v)) return { err: ["int_from_float", "Input should be a valid integer, got a number with a fractional part"] };
        n = v;
      } else if (t === "string") {
        if (!/^\s*[+-]?\d+\s*$/.test(v)) return { err: ["int_parsing", "Input should be a valid integer, unable to parse string as an integer"] };
        n = parseInt(v, 10);
      } else return { err: ["int_type", "Input should be a valid integer"] };
      return bounds(f, n);
    }
    if (f.type === "float") {
      let n;
      if (t === "number") n = v;
      else if (t === "boolean") n = v ? 1 : 0;
      else if (t === "string") {
        if (!/^\s*[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?\s*$/i.test(v)) return { err: ["float_parsing", "Input should be a valid number, unable to parse string as a number"] };
        n = parseFloat(v);
      } else return { err: ["float_type", "Input should be a valid number"] };
      const b = bounds(f, n);
      return b.err ? b : { v: F(n) };
    }
    if (f.type === "bool") {
      if (t === "boolean") return { v };
      if (t === "number" && (v === 0 || v === 1)) return { v: v === 1 };
      if (t === "string") {
        const s = v.trim().toLowerCase();
        if (TRUE.includes(s)) return { v: true };
        if (FALSE.includes(s)) return { v: false };
        return { err: ["bool_parsing", "Input should be a valid boolean, unable to interpret input"] };
      }
      return { err: ["bool_type", "Input should be a valid boolean"] };
    }
    return { v };
  }
  function bounds(f, n) {
    if (f.gt != null && !(n > f.gt)) return { err: ["greater_than", `Input should be greater than ${f.gt}`, { gt: f.gt }] };
    if (f.ge != null && !(n >= f.ge)) return { err: ["greater_than_equal", `Input should be greater than or equal to ${f.ge}`, { ge: f.ge }] };
    if (f.le != null && !(n <= f.le)) return { err: ["less_than_equal", `Input should be less than or equal to ${f.le}`, { le: f.le }] };
    if (f.lt != null && !(n < f.lt)) return { err: ["less_than", `Input should be less than ${f.lt}`, { lt: f.lt }] };
    return { v: n };
  }
  /** fields: [{name, type:'str'|'int'|'float'|'bool', required?, default?, gt, ge, le, lt, min_length}] */
  function validate(fields, obj, locPrefix = []) {
    const errors = [], value = {}, notes = {};
    if (obj === null || typeof obj !== "object" || Array.isArray(obj)) {
      errors.push({ type: "model_attributes_type", loc: locPrefix.slice(), msg: "Input should be a valid dictionary or object to extract fields from", input: obj });
      return { ok: false, errors, value: null, notes };
    }
    fields.forEach((f) => {
      if (!(f.name in obj)) {
        if (f.required) errors.push({ type: "missing", loc: [...locPrefix, f.name], msg: "Field required", input: obj });
        else { value[f.name] = f.default; notes[f.name] = "default"; }
        return;
      }
      const r = coerce(f, obj[f.name]);
      if (r.err) {
        const e = { type: r.err[0], loc: [...locPrefix, f.name], msg: r.err[1], input: obj[f.name] };
        if (r.err[2]) e.ctx = r.err[2];
        errors.push(e);
      } else {
        value[f.name] = r.v;
        const before = obj[f.name];
        notes[f.name] = pyType(before) === (f.type === "float" ? "float" : f.type) || (f.type === "float" && typeof before === "number") ? "ok" : "converted";
      }
    });
    return { ok: errors.length === 0, errors, value, notes };
  }
  function shortRepr(v, max = 46) {
    const s = repr(v);
    return s.length > max ? s.slice(0, max - 3) + "..." : s;
  }
  function errorText(model, errors) {
    const n = errors.length;
    const lines = [`${n} validation error${n === 1 ? "" : "s"} for ${model}`];
    errors.forEach((e) => {
      lines.push(e.loc.join("."));
      lines.push(`  ${e.msg} [type=${e.type}, input_value=${shortRepr(e.input)}, input_type=${pyType(e.input)}]`);
    });
    return lines.join("\n");
  }

  // colour the static "For coders" blocks
  function colourStatic() {
    document.querySelectorAll("details.code pre code, pre.py code").forEach((c) => {
      if (c.dataset.hl || c.closest("[data-nohl]")) return;
      c.dataset.hl = "1";
      c.innerHTML = c.textContent.split("\n").map(hl).join("\n");
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", colourStatic);
  else colourStatic();

  window.PyViz = { hl, esc, code, repr, F, PyFloat, num, fmtFloat, pyRound, pyType, validate, errorText, shortRepr };
})();
