/* Lesson 5 · FastAPI. (1) A request simulator: method + path + body flow through
 * router -> validation -> handler -> response, with FastAPI-style 404/405/422 bodies.
 * (2) A mock of the generated /docs page, whose "Try it out" feeds the simulator. */
(function () {
  "use strict";
  const L = window.LearnAI, P = window.PyViz;
  if (!L || !P) return;
  const $ = (id) => document.getElementById(id);
  const h = L.h;
  if (!$("rq-code")) return;

  const MENU = {
    1: { id: 1, item: "tea", price: 10 },
    2: { id: 2, item: "singara", price: 5 },
    3: { id: 3, item: "puri", price: 4 },
    4: { id: 4, item: "lassi", price: 40 },
  };
  const ORDER_FIELDS = [
    { name: "item_id", type: "int", required: true },
    { name: "qty", type: "int", required: true, gt: 0, le: 20 },
  ];
  const STATUS = { 200: "OK", 201: "Created", 307: "Temporary Redirect", 404: "Not Found", 405: "Method Not Allowed", 422: "Unprocessable Entity" };
  let hint = "int";
  let view = null, nextOrder = 101;
  const seen = new Set();
  const chReq = $("ch-req"), chDocs = $("ch-docs");

  function source() {
    return [
      "from fastapi import FastAPI, HTTPException",
      "from pydantic import BaseModel, Field",
      "",
      'app = FastAPI(title="Tea Stall API")',
      'MENU = {1: {"id": 1, "item": "tea", "price": 10}, 2: {...singara, 5},',
      '        3: {...puri, 4}, 4: {...lassi, 40}}',
      "",
      "class OrderIn(BaseModel):",
      "    item_id: int",
      "    qty: int = Field(gt=0, le=20)",
      "",
      '@app.get("/")',
      "async def home():",
      '    return {"message": "Welcome to the tea stall API"}',
      "",
      '@app.get("/menu")',
      "async def list_menu(max_price: int | None = None):",
      "    items = list(MENU.values())",
      "    if max_price is not None:",
      '        items = [m for m in items if m["price"] <= max_price]',
      "    return items",
      "",
      '@app.get("/menu/{item_id}")',
      `async def get_item(item_id: ${hint}):`,
      "    if item_id not in MENU:",
      '        raise HTTPException(status_code=404, detail="Item not found")',
      "    return MENU[item_id]",
      "",
      '@app.post("/orders", status_code=201)',
      "async def create_order(order: OrderIn):",
      "    if order.item_id not in MENU:",
      '        raise HTTPException(status_code=404, detail="Item not found")',
      "    item = MENU[order.item_id]",
      '    return {"item": item["item"], "qty": order.qty, "total": item["price"] * order.qty}',
    ].join("\n");
  }
  const ROUTES = [
    { method: "GET", path: "/", lines: [12, 14], summary: "Home" },
    { method: "GET", path: "/menu", lines: [16, 21], summary: "List Menu", query: [{ name: "max_price", type: "integer | null", req: false }] },
    { method: "GET", path: "/menu/{item_id}", lines: [23, 27], summary: "Get Item", pathParam: "item_id" },
    { method: "POST", path: "/orders", lines: [29, 34], summary: "Create Order", body: true, status: 201 },
  ];
  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

  function render() { view = P.code($("rq-code"), source()); }

  // ---------- the simulated app ----------
  function matchPath(pattern, path) {
    const a = pattern.split("/"), b = path.split("/");
    if (a.length !== b.length) return null;
    const params = {};
    for (let i = 0; i < a.length; i++) {
      const m = a[i].match(/^\{(\w+)\}$/);
      if (m) { if (!b[i]) return null; params[m[1]] = decodeURIComponent(b[i]); } else if (a[i] !== b[i]) return null;
    }
    return params;
  }
  const intOk = (s) => /^\s*[+-]?\d+\s*$/.test(s);
  const err422 = (detail) => ({ status: 422, body: { detail } });

  function handle(method, rawPath, bodyText) {
    const trace = [];
    let [path, qs = ""] = rawPath.trim().split("?");
    if (!path.startsWith("/")) path = "/" + path;
    const query = new URLSearchParams(qs);
    trace.push(`${method} ${rawPath.trim() || "/"} arrives at uvicorn`);
    // router
    const hits = ROUTES.map((r) => ({ r, params: matchPath(r.path, path) })).filter((x) => x.params);
    if (!hits.length) {
      if (path.length > 1 && path.endsWith("/") && ROUTES.some((r) => matchPath(r.path, path.slice(0, -1)))) {
        trace.push(`no route for "${path}", but "${path.slice(0, -1)}" exists → redirect`);
        return { trace, failAt: 1, status: 307, body: null, headers: { location: path.slice(0, -1) + (qs ? "?" + qs : "") } };
      }
      trace.push(`no route matches ${path}`);
      return { trace, failAt: 1, status: 404, body: { detail: "Not Found" } };
    }
    const hit = hits.find((x) => x.r.method === method);
    if (!hit) {
      trace.push(`${path} exists, but only for ${hits.map((x) => x.r.method).join(", ")}`);
      return { trace, failAt: 1, status: 405, body: { detail: "Method Not Allowed" }, headers: { allow: hits.map((x) => x.r.method).join(", ") } };
    }
    const r = hit.r;
    trace.push(`matched ${r.method} ${r.path}`);
    // validation
    let args = {};
    if (r.pathParam) {
      const raw = hit.params[r.pathParam];
      if (hint === "int") {
        if (!intOk(raw)) {
          trace.push(`item_id = "${raw}" is not an int`);
          return { trace, route: r, failAt: 2, ...err422([{ type: "int_parsing", loc: ["path", "item_id"], msg: "Input should be a valid integer, unable to parse string as an integer", input: raw }]) };
        }
        args.item_id = parseInt(raw, 10);
        trace.push(`"${raw}" → item_id=${args.item_id} (int) ✓`);
      } else { args.item_id = raw; trace.push(`item_id = '${raw}' (str) ✓`); }
    }
    if (r.query) {
      const mp = query.get("max_price");
      if (mp !== null) {
        if (!intOk(mp)) {
          trace.push(`max_price = "${mp}" is not an int`);
          return { trace, route: r, failAt: 2, ...err422([{ type: "int_parsing", loc: ["query", "max_price"], msg: "Input should be a valid integer, unable to parse string as an integer", input: mp }]) };
        }
        args.max_price = parseInt(mp, 10);
        trace.push(`max_price=${args.max_price} (int) ✓`);
      } else { args.max_price = null; trace.push("max_price not given → None"); }
    }
    if (r.body) {
      const txt = (bodyText || "").trim();
      if (!txt) { trace.push("no body sent"); return { trace, route: r, failAt: 2, ...err422([{ type: "missing", loc: ["body"], msg: "Field required", input: null }]) }; }
      let data;
      try { data = JSON.parse(txt); } catch (e) {
        trace.push("body is not valid JSON");
        return { trace, route: r, failAt: 2, ...err422([{ type: "json_invalid", loc: ["body", 0], msg: "JSON decode error", input: {}, ctx: { error: "Expecting value" } }]) };
      }
      const v = P.validate(ORDER_FIELDS, data, ["body"]);
      if (!v.ok) { trace.push(`${v.errors.length} problem${v.errors.length > 1 ? "s" : ""} in the body`); return { trace, route: r, failAt: 2, ...err422(v.errors) }; }
      args.order = v.value;
      trace.push(`OrderIn(item_id=${v.value.item_id}, qty=${v.value.qty}) ✓`);
    }
    if (!r.pathParam && !r.query && !r.body) trace.push("no inputs to check ✓");
    // handler
    if (r.path === "/") { trace.push("home() ran"); return { trace, route: r, status: 200, body: { message: "Welcome to the tea stall API" } }; }
    if (r.path === "/menu") {
      let items = Object.values(MENU);
      if (args.max_price !== null) items = items.filter((m) => m.price <= args.max_price);
      trace.push(`list_menu(max_price=${P.repr(args.max_price)}) → ${items.length} item${items.length === 1 ? "" : "s"}`);
      return { trace, route: r, status: 200, body: items };
    }
    if (r.pathParam) {
      const found = typeof args.item_id === "number" ? MENU[args.item_id] : undefined;
      if (!found) {
        trace.push(`get_item(item_id=${P.repr(args.item_id)}): ${P.repr(args.item_id)} not in MENU → raise HTTPException(404)`);
        return { trace, route: r, failAt: 3, status: 404, body: { detail: "Item not found" }, strHint: hint === "str" };
      }
      trace.push(`get_item(item_id=${args.item_id}) returned MENU[${args.item_id}]`);
      return { trace, route: r, status: 200, body: found };
    }
    const o = args.order, it = MENU[o.item_id];
    if (!it) { trace.push(`create_order: item_id ${o.item_id} not in MENU → HTTPException(404)`); return { trace, route: r, failAt: 3, status: 404, body: { detail: "Item not found" } }; }
    trace.push(`create_order(...) → ${it.price} × ${o.qty} = ${it.price * o.qty}`);
    return { trace, route: r, status: 201, body: { item: it.item, qty: o.qty, total: it.price * o.qty } };
  }

  // ---------- painting ----------
  let timers = [];
  function send(fromDocs, instant) {
    const method = $("rq-method").value, rawPath = $("rq-path").value || "/";
    const bodyText = method === "POST" || method === "PUT" ? $("rq-body").value : "";
    const res = handle(method, rawPath, bodyText);
    // raw request
    const reqLines = [`${method} ${rawPath.trim() || "/"} HTTP/1.1`, "host: 127.0.0.1:8000"];
    if (bodyText.trim()) reqLines.push("content-type: application/json", "", bodyText.trim());
    $("rq-raw").textContent = reqLines.join("\n");
    // stages
    const stages = [0, 1, 2, 3, 4].map((i) => $("st-" + i));
    const notes = [res.trace[0], res.trace[1] || "–", "–", "–", "–"];
    const fail = res.failAt;
    if (fail === undefined || fail > 1) {
      notes[2] = res.trace.slice(2, fail === 2 ? undefined : -1).join("; ") || "–";
      if (fail === 2) notes[2] = res.trace.slice(2).join("; ");
      if (fail === undefined || fail === 3) notes[3] = res.trace[res.trace.length - 1];
    }
    notes[4] = `${res.status} ${STATUS[res.status]}`;
    const finalState = (i) => (fail !== undefined && i === fail ? "fail" : fail !== undefined && i > fail && i < 4 ? "skip" : "pass");
    stages.forEach((s, i) => { s.className = "stage"; s.querySelector(".st-note").textContent = "…"; });
    timers.forEach(clearTimeout); timers = [];
    const showStage = (i) => {
      stages[i].className = "stage " + (i === 4 ? (res.status < 300 ? "pass" : res.status < 400 ? "active" : "fail") : finalState(i));
      stages[i].querySelector(".st-note").textContent = finalState(i) === "skip" && i < 4 ? "skipped" : notes[i];
    };
    const fast = instant || L.reducedMotion();
    stages.forEach((_, i) => { if (fast) showStage(i); else timers.push(setTimeout(() => showStage(i), 180 * i)); });
    const finish = () => {
      $("rq-status").replaceChildren(h("span", { class: "status-badge status-" + String(res.status)[0] }, `${res.status} ${STATUS[res.status]}`));
      const head = [`HTTP/1.1 ${res.status} ${STATUS[res.status]}`];
      if (res.headers) Object.entries(res.headers).forEach(([k, v]) => head.push(`${k}: ${v}`));
      if (res.body !== null) head.push("content-type: application/json", "", JSON.stringify(res.body, null, 2));
      $("rq-resp").textContent = head.join("\n");
      seen.add(res.status);
      $("rq-seen").textContent = [...seen].sort().join(", ");
      L.challenge(chReq, [200, 201, 404, 422].every((c) => seen.has(c)));
      if (fromDocs && res.strHint && res.route && res.route.pathParam && /^\/menu\/\d+$/.test(rawPath.trim())) L.challenge(chDocs, true);
    };
    if (fast) finish(); else timers.push(setTimeout(finish, 180 * 5));
    view.clear();
    if (res.route) view.mark(range(res.route.lines[0], res.route.lines[1]), fail === 3 ? "err" : "ok");
    if (res.route && fail === 2) view.mark(res.route.lines[0] + 1, "err");
  }

  function setReq(method, path, body) {
    $("rq-method").value = method; $("rq-path").value = path;
    if (body !== undefined) $("rq-body").value = body;
    syncBody();
  }
  function syncBody() {
    const m = $("rq-method").value;
    $("rq-body").disabled = !(m === "POST" || m === "PUT");
  }
  const PRESETS = [
    ["GET", "/", null, "GET /"],
    ["GET", "/menu?max_price=6", null, "GET /menu?max_price=6"],
    ["GET", "/menu/2", null, "GET /menu/2"],
    ["GET", "/menu/9", null, "GET /menu/9"],
    ["GET", "/menu/tea", null, "GET /menu/tea"],
    ["POST", "/orders", '{"item_id": 2, "qty": 3}', "POST a good order"],
    ["POST", "/orders", '{"item_id": 2, "qty": 0}', "POST qty 0"],
    ["DELETE", "/menu/2", null, "DELETE /menu/2"],
    ["GET", "/nope", null, "GET /nope"],
  ];
  $("rq-presets").replaceChildren(...PRESETS.map(([m, p, b, label]) => h("button", {
    class: "chip-btn", type: "button", onclick() { setReq(m, p, b === null ? undefined : b); send(false); },
  }, label)));
  $("rq-send").addEventListener("click", () => send(false));
  $("rq-path").addEventListener("keydown", (e) => { if (e.key === "Enter") send(false); });
  $("rq-method").addEventListener("change", syncBody);

  /* ---------- 2. docs mock ---------- */
  function renderDocs() {
    const list = $("dc-list");
    const open = new Set([...list.querySelectorAll(".ep.open")].map((e) => e.dataset.key));
    if (!list.children.length) open.add("GET /menu/{item_id}");
    list.replaceChildren(...ROUTES.map((r) => {
      const key = `${r.method} ${r.path}`;
      const params = [];
      if (r.pathParam) params.push(["item_id", "path", hint === "int" ? "integer" : "string", "required"]);
      if (r.query) params.push(["max_price", "query", "integer | null", "optional"]);
      const tryPath = r.pathParam ? "/menu/2" : r.query ? "/menu?max_price=6" : r.path;
      const body = h("div", { class: "ep-body" },
        params.length ? h("div", { class: "table-wrap" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, "Parameter"), h("th", {}, "In"), h("th", {}, "Type"), h("th", {}, ""))),
          h("tbody", {}, params.map((p) => h("tr", {}, p.map((x) => h("td", {}, x))))))) : h("p", { style: "margin:6px 0;color:var(--muted)" }, "No parameters"),
        r.body ? h("p", { style: "margin:6px 0" }, "Request body (application/json): ", h("code", {}, "OrderIn { item_id: integer, qty: integer (> 0, ≤ 20) }")) : null,
        h("p", { style: "margin:6px 0" }, "Responses: ", h("code", {}, String(r.status || 200)), " Successful",
          r.pathParam || r.query || r.body ? [" · ", h("code", {}, "422"), " Validation Error"] : null),
        h("button", { class: "btn", type: "button", onclick() {
          setReq(r.method, tryPath, r.body ? '{"item_id": 2, "qty": 3}' : undefined);
          send(true);
          const fig = $("viz-req");
          if (fig && fig.scrollIntoView) fig.scrollIntoView({ behavior: L.reducedMotion() ? "auto" : "smooth", block: "start" });
        } }, "Try it out"));
      const ep = h("div", { class: "ep" + (open.has(key) ? " open" : ""), "data-key": key },
        h("button", { type: "button", "aria-expanded": open.has(key) ? "true" : "false", onclick(e) {
          const on = ep.classList.toggle("open"); e.currentTarget.setAttribute("aria-expanded", on ? "true" : "false");
        } }, h("span", { class: "m " + r.method }, r.method), h("span", { class: "p" }, r.path), h("span", { class: "s" }, r.summary)),
        body);
      return ep;
    }));
  }
  $("dc-hint").addEventListener("change", (e) => { hint = e.target.value; render(); renderDocs(); });

  render();
  renderDocs();
  syncBody();
  send(false, true);
})();
