/* Lesson: Temperature & Sampling.
   Uses the real tiny trigram model (tiny-lm.js) as the "real distribution".
   Viz 1: logits -> softmax with temperature, top-k, top-p; draw 1 or 100 samples with a seed.
   Viz 2: write 5 whole sentences at once and look for the variety / weirdness sweet spot. */
(function () {
  "use strict";
  const L = window.LearnAI, T = window.TinyLM;
  if (!L || !T) return;
  const get = (id) => document.getElementById(id);
  const set = (id, s) => { const el = get(id); if (el) el.textContent = s; };
  const pct = (v) => (v >= 0.995 ? "100%" : v >= 0.1 ? (v * 100).toFixed(0) + "%" : v >= 0.001 ? (v * 100).toFixed(1) + "%" : v > 0 ? "<0.1%" : "0%");
  const label = (w) => (w === "." ? "“.” (end)" : w);

  /* ===================== Viz 1: the distribution ===================== */
  const ui = {
    ctx: get("sm-ctx"), temp: get("sm-temp"), k: get("sm-k"), p: get("sm-p"), mode: get("sm-mode"), seed: get("sm-seed"),
    one: get("sm-one"), many: get("sm-many"), bars: get("sm-bars"), counts: get("sm-counts"), chal: get("ch-dist"),
  };
  const S = { counts: null, last: null, one: false, many: false, draws: 0 };
  const settings = () => ({ T: +ui.temp.value, k: +ui.k.value >= 50 ? Infinity : +ui.k.value, p: +ui.p.value, greedy: ui.mode.value === "greedy" });
  const dist = () => { const s = settings(); return T.reshape(T.nextProbs(T.model, T.tokenize(ui.ctx.value)), s.T, s.k, s.p); };
  const seedVal = () => Math.max(0, Math.floor(+ui.seed.value || 0));

  function render() {
    const d = dist(), show = d.slice(0, 12), max = Math.max(...show.map((x) => Math.max(x.p, x.pT)), 0.01);
    ui.bars.replaceChildren(...show.map((x) => {
      const n = S.counts ? S.counts.get(x.w) || 0 : null;
      return L.h("div", { class: "pbar" + (x.keep ? "" : " cut") + (S.last === x.w ? " hit" : ""), role: "listitem" },
        L.h("span", { class: "w" }, label(x.w)),
        L.h("span", { class: "track" }, L.h("span", { class: "fill", style: `width:${(100 * (x.keep ? x.p : x.pT) / max).toFixed(1)}%` })),
        L.h("span", { class: "pct" }, x.keep ? pct(x.p) : "cut"));
    }));
    const kept = d.filter((x) => x.keep).length;
    set("sm-kept", `${kept} of ${d.length}`);
    set("sm-top", `${label(d[0].w)} ${pct(d[0].p)}`);
    if (S.counts && ui.counts) {
      const arr = Array.from(S.counts).sort((a, b) => b[1] - a[1]);
      ui.counts.textContent = `100 draws (seed ${seedVal()}): ` + arr.map(([w, n]) => `${label(w)} ×${n}`).join(", ");
      set("sm-distinct", String(arr.length));
      set("sm-share", arr.length ? Math.round(arr[0][1]) + "%" : "–");
    } else if (ui.counts) {
      ui.counts.textContent = S.last ? `Drew: ${label(S.last)}` : "Press a draw button to sample.";
      set("sm-distinct", "–"); set("sm-share", "–");
    }
    set("sm-flags", `${S.one ? "✅" : "⬜"} one word only   ${S.many ? "✅" : "⬜"} 8+ different words`);
  }
  function drawMany() {
    const s = settings(), d = dist(), r = L.rng(seedVal() * 7919 + 1), m = new Map();
    for (let i = 0; i < 100; i++) { const x = T.pick(d, r, s.greedy); m.set(x.w, (m.get(x.w) || 0) + 1); }
    S.counts = m; S.last = null;
    if (!s.greedy && m.size === 1) S.one = true;
    if (m.size >= 8) S.many = true;
    if (S.one && S.many) L.challenge(ui.chal, true);
    render();
  }
  function drawOne() {
    const s = settings(), d = dist();
    S.draws++;
    const x = T.pick(d, L.rng(seedVal() * 7919 + 1 + S.draws), s.greedy);
    S.last = x.w; S.counts = null; render();
  }
  if (ui.bars && ui.temp && ui.k && ui.p && ui.mode && ui.seed && ui.ctx) {
    const changed = () => { S.counts = null; S.last = null; render(); };
    [ui.temp, ui.k, ui.p].forEach((el) => el.addEventListener("input", changed));
    [ui.mode, ui.ctx, ui.seed].forEach((el) => el.addEventListener("change", changed));
    ui.k.addEventListener("input", () => { const o = get("sm-k-out"); if (o) o.textContent = +ui.k.value >= 50 ? "off" : ui.k.value; });
    ui.one && ui.one.addEventListener("click", drawOne);
    ui.many && ui.many.addEventListener("click", drawMany);
    document.querySelectorAll("#sm-presets button[data-t]").forEach((b) => b.addEventListener("click", () => {
      ui.temp.value = b.dataset.t; ui.k.value = b.dataset.k; ui.p.value = b.dataset.p; ui.mode.value = "sample";
      [ui.temp, ui.k, ui.p].forEach((el) => el.dispatchEvent(new Event("input")));
    }));
    render();
  }

  /* ===================== Viz 2: whole sentences ===================== */
  const g = { start: get("sg-start"), temp: get("sg-temp"), p: get("sg-p"), seed: get("sg-seed"), go: get("sg-go"), list: get("sg-list"), chal: get("ch-sent") };
  function sentence(start, temp, topP, r) {
    const seq = T.tokenize(start), out = [];
    out.push(...seq.map((w) => ({ w, odd: false })));
    for (let i = 0; i < 24; i++) {
      const d = T.reshape(T.nextProbs(T.model, seq), temp, Infinity, topP);
      const x = T.pick(d, r, false);
      seq.push(x.w); out.push({ w: x.w, odd: x.p0 < 0.02 });
      if (x.w === T.END) break;
    }
    return out;
  }
  function write() {
    const temp = +g.temp.value, topP = +g.p.value, seed = Math.max(0, Math.floor(+g.seed.value || 0));
    const r = L.rng(seed * 104729 + 3);
    const sents = Array.from({ length: 5 }, () => sentence(g.start.value, temp, topP, r));
    const texts = sents.map((s) => s.map((x) => x.w).join(" ").replace(/ \./g, "."));
    const seen = new Set();
    let odd = 0;
    g.list.replaceChildren(...sents.map((s, i) => {
      const dup = seen.has(texts[i]); seen.add(texts[i]);
      const li = L.h("li", { class: dup ? "dup" : "" });
      s.forEach((x, j) => {
        if (x.odd) odd++;
        if (j && x.w !== ".") li.append(" ");
        li.append(x.odd ? L.h("span", { class: "odd", title: "The model gave this word under 2%" }, x.w) : x.w);
      });
      if (dup) li.append(L.h("small", {}, "  (repeat)"));
      return li;
    }));
    const distinct = new Set(texts).size;
    set("sg-distinct", `${distinct} / 5`);
    set("sg-odd", String(odd));
    const ds = get("sg-distinct-stat"), os = get("sg-odd-stat");
    if (ds) { ds.classList.toggle("good", distinct === 5); ds.classList.toggle("bad", distinct < 3); }
    if (os) { os.classList.toggle("good", odd === 0); os.classList.toggle("bad", odd > 0); }
    if (g.touched && distinct === 5 && odd === 0) L.challenge(g.chal, true);
  }
  if (g.list && g.temp && g.p && g.seed && g.start) {
    const act = () => { g.touched = true; write(); };
    g.go && g.go.addEventListener("click", act);
    [g.temp, g.p, g.seed, g.start].forEach((el) => el.addEventListener("change", act));
    write();
  }
})();
