/* AI Engineer Roadmap core runtime (window.LearnAI API kept from the LearnAI project) — shared by every page.
 *
 * Page contract (set on <body>):
 *   data-course="python" | "maths" | ... | "projects"   which module (omit on the landing page)
 *   data-page="landing" | "home" | "lesson" | "glossary"
 *   data-lesson="<slug>"              lesson pages only; must match the manifest
 *
 * Load order on a course page:
 *   <script src="manifest.js"></script>
 *   <script src="../assets/js/core.js"></script>
 *   <script src="js/<slug>.js" defer></script>      (lesson visuals)
 *
 * Public API: window.LearnAI — see the bottom of this file.
 */
(function () {
  "use strict";

  const script = document.currentScript;
  const ROOT = new URL("../../", script.src);           // site root (folder that holds index.html)
  const KEY = { progress: "aieng:progress", theme: "aieng:theme", mode: "aieng:mode", nav: "aieng:nav" };
  // Course path, in the order a learner should take them.
  const ORDER = [
    { id: "python", title: "Python", emoji: "🐍" },
    { id: "maths", title: "Maths", emoji: "🧮" },
    { id: "ml", title: "Machine Learning", emoji: "📈" },
    { id: "dl", title: "Deep Learning", emoji: "🧠" },
    { id: "llm", title: "LLMs", emoji: "💬" },
    { id: "rag", title: "RAG", emoji: "📚" },
    { id: "agents", title: "Agents", emoji: "🤖" },
    { id: "evals", title: "Evals & Guardrails", emoji: "🛡️" },
    { id: "prod", title: "Production", emoji: "🚀" },
    { id: "projects", title: "Projects", emoji: "🛠️" },
  ];
  const neighbour = (course, step) => ORDER[ORDER.findIndex((o) => o.id === course) + step];

  // ---------- storage ----------
  const store = {
    get(k, fallback) {
      try { const v = localStorage.getItem(k); return v == null ? fallback : JSON.parse(v); }
      catch { return fallback; }
    },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
  };

  const progress = {
    all() { return store.get(KEY.progress, {}); },
    isDone(course, slug) { return !!(this.all()[course] || {})[slug]; },
    set(course, slug, done) {
      const p = this.all();
      p[course] = p[course] || {};
      if (done) p[course][slug] = Date.now(); else delete p[course][slug];
      store.set(KEY.progress, p);
      document.dispatchEvent(new CustomEvent("progresschange", { detail: { course, slug, done } }));
    },
    count(course) {
      const c = window.COURSES && window.COURSES[course];
      if (!c) return { done: 0, total: 0 };
      const p = this.all()[course] || {};
      return { done: c.lessons.filter((l) => p[l.slug]).length, total: c.lessons.length };
    },
  };

  // ---------- theme & mode (applied immediately to avoid a flash) ----------
  const prefersDark = window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches;
  const theme = store.get(KEY.theme, prefersDark ? "dark" : "light");
  document.documentElement.dataset.theme = theme;

  function setTheme(t) {
    document.documentElement.dataset.theme = t;
    store.set(KEY.theme, t);
    document.dispatchEvent(new CustomEvent("themechange", { detail: { theme: t } }));
  }
  function setMode(m) {
    document.body.classList.toggle("mode-deep", m === "deep");
    store.set(KEY.mode, m);
    document.dispatchEvent(new CustomEvent("modechange", { detail: { mode: m } }));
  }

  // ---------- helpers ----------
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
  function h(tag, attrs = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "html") el.innerHTML = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid != null) el.append(kid);
    return el;
  }
  const url = (path) => new URL(path, ROOT).href;
  const lessonUrl = (course, slug) => url(`${course}/${slug}.html`);

  /** Read theme colors from CSS variables so canvas drawings match light/dark mode. */
  function colors() {
    const cs = getComputedStyle(document.body);
    const v = (n) => cs.getPropertyValue(n).trim();
    return {
      bg: v("--bg"), surface: v("--surface"), surface2: v("--surface-2"),
      ink: v("--ink"), ink2: v("--ink-2"), muted: v("--muted"), line: v("--line"),
      accent: v("--accent"), accentSoft: v("--accent-soft"),
      c1: v("--c1"), c2: v("--c2"), c3: v("--c3"), c4: v("--c4"), c5: v("--c5"),
      good: v("--good"), bad: v("--bad"),
      font: v("--font"), mono: v("--mono"),
      dark: document.documentElement.dataset.theme === "dark",
    };
  }

  /** Add alpha to any CSS color (hex or rgb). alpha in 0..1 */
  function alpha(color, a) {
    return `color-mix(in srgb, ${color} ${Math.round(a * 100)}%, transparent)`;
  }

  /**
   * Make a crisp, responsive canvas.
   *   const view = LearnAI.canvas(canvasEl, (ctx, w, h, c) => { ...draw... });
   *   view.redraw();  view.w / view.h  are CSS pixel sizes.
   * draw() is called on resize, theme change, and whenever you call redraw().
   * `c` is LearnAI.colors(). Coordinates are CSS pixels (DPR handled for you).
   */
  function canvas(el, draw) {
    const ctx = el.getContext("2d");
    const view = { el, ctx, w: 0, h: 0, draw, redraw };
    let raf = 0;
    function resize() {
      const r = el.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      view.w = Math.max(1, Math.round(r.width));
      view.h = Math.max(1, Math.round(r.height));
      el.width = Math.round(view.w * dpr);
      el.height = Math.round(view.h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paint();
    }
    function paint() {
      if (raf) cancelAnimationFrame(raf);   // paintNow() after redraw() must not paint twice
      raf = 0;
      ctx.save();
      ctx.clearRect(0, 0, view.w, view.h);
      const c = colors();
      ctx.font = `13px ${c.font}`;
      if (view.draw) view.draw(ctx, view.w, view.h, c);
      ctx.restore();
    }
    function redraw() { if (!raf) raf = requestAnimationFrame(paint); }
    view.paintNow = paint;
    new ResizeObserver(resize).observe(el);
    document.addEventListener("themechange", redraw);
    resize();
    return view;
  }

  /**
   * Pointer helper with CSS-pixel coordinates relative to the element.
   *   LearnAI.pointer(el, { down(p, e), move(p, e, isDown), up(p, e) })
   */
  function pointer(el, handlers) {
    let isDown = false;
    const pos = (e) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    el.addEventListener("pointerdown", (e) => {
      isDown = true; el.setPointerCapture(e.pointerId);
      handlers.down && handlers.down(pos(e), e);
    });
    el.addEventListener("pointermove", (e) => handlers.move && handlers.move(pos(e), e, isDown));
    const end = (e) => { if (!isDown) return; isDown = false; handlers.up && handlers.up(pos(e), e); };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("pointerleave", (e) => handlers.leave && handlers.leave(pos(e), e));
  }

  /** Seeded random generator (mulberry32) so demos are repeatable. rng() -> [0,1) ; rng.normal() */
  function rng(seed = 42) {
    let a = seed >>> 0;
    const r = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    r.normal = () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    r.range = (lo, hi) => lo + (hi - lo) * r();
    return r;
  }

  /** Linear scale: scale([d0,d1],[r0,r1]) -> fn, fn.invert */
  function scale(domain, range) {
    const [d0, d1] = domain, [r0, r1] = range;
    const f = (x) => r0 + ((x - d0) / (d1 - d0)) * (r1 - r0);
    f.invert = (y) => d0 + ((y - r0) / (r1 - r0)) * (d1 - d0);
    return f;
  }

  /** Draw simple axes with ticks. opts: {x:[min,max], y:[min,max], pad:{l,r,t,b}, xLabel, yLabel, ticks:5} -> {sx, sy, pad} */
  function axes(ctx, w, hgt, c, opts) {
    const pad = Object.assign({ l: 46, r: 16, t: 16, b: 40 }, opts.pad || {});
    const sx = scale(opts.x, [pad.l, w - pad.r]);
    const sy = scale(opts.y, [hgt - pad.b, pad.t]);
    const n = opts.ticks || 5;
    ctx.save();
    ctx.strokeStyle = c.line; ctx.fillStyle = c.muted; ctx.lineWidth = 1;
    ctx.font = `11px ${c.font}`;
    const fmt = opts.fmt || ((v) => (Math.abs(v) >= 100 ? v.toFixed(0) : +v.toFixed(2)));
    const fmtX = opts.fmtX || fmt, fmtY = opts.fmtY || fmt;
    for (let i = 0; i <= n; i++) {
      const xv = opts.x[0] + ((opts.x[1] - opts.x[0]) * i) / n;
      const yv = opts.y[0] + ((opts.y[1] - opts.y[0]) * i) / n;
      const X = sx(xv), Y = sy(yv);
      ctx.globalAlpha = 0.6;
      ctx.beginPath(); ctx.moveTo(X, pad.t); ctx.lineTo(X, hgt - pad.b); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(pad.l, Y); ctx.lineTo(w - pad.r, Y); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(fmtX(xv), X, hgt - pad.b + 6);
      ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(fmtY(yv), pad.l - 6, Y);
    }
    ctx.fillStyle = c.ink2; ctx.font = `12px ${c.font}`;
    if (opts.xLabel) { ctx.textAlign = "center"; ctx.textBaseline = "bottom"; ctx.fillText(opts.xLabel, (pad.l + w - pad.r) / 2, hgt - 4); }
    if (opts.yLabel) {
      ctx.translate(12, (pad.t + hgt - pad.b) / 2); ctx.rotate(-Math.PI / 2);
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(opts.yLabel, 0, 0);
    }
    ctx.restore();
    return { sx, sy, pad };
  }

  /** Mark a 🎯 challenge element solved (once). Returns true the first time it flips. */
  function challenge(el, solved) {
    if (!el || !solved || el.classList.contains("solved")) return false;
    el.classList.add("solved");
    return true;
  }

  /** Keep a range input's <output> in sync. digits from data-digits (default 0), suffix from data-suffix. */
  function syncRange(input) {
    const ctl = input.closest(".control");
    const out = ctl && ctl.querySelector("output");
    if (!out || out.hasAttribute("data-manual")) return;
    const d = +(input.dataset.digits || out.dataset.digits || 0);
    out.textContent = (+input.value).toFixed(d) + (out.dataset.suffix || "");
  }

  // ---------- page chrome ----------
  // Sidebar toggle: on wide screens ☰ hides/shows the sidebar (remembered); on phones it opens the drawer.
  const wide = () => window.matchMedia("(min-width: 901px)").matches;
  function syncNavBtn() {
    const b = $(".menu-btn");
    if (!b) return;
    const open = wide() ? !document.body.classList.contains("nav-hidden") : document.body.classList.contains("nav-open");
    b.setAttribute("aria-expanded", open ? "true" : "false");
    b.setAttribute("aria-label", open ? "Hide lesson list" : "Show lesson list");
    b.title = (open ? "Hide" : "Show") + " the lesson list";
  }
  function toggleNav() {
    if (wide()) store.set(KEY.nav, document.body.classList.toggle("nav-hidden") ? "hidden" : "shown");
    else document.body.classList.toggle("nav-open");
    syncNavBtn();
  }

  function buildTopbar(course) {
    const c = course && window.COURSES && window.COURSES[course];
    const mode = store.get(KEY.mode, "simple");
    const bar = h("header", { class: "topbar" },
      c ? h("button", { class: "icon-btn menu-btn", "aria-controls": "sidebar", onclick: toggleNav }, "☰") : null,
      h("a", { class: "brand", href: url("index.html") }, "AI ", h("span", {}, "Engineer")),
      c ? h("a", { class: "crumb", href: url(`${course}/index.html`), style: "text-decoration:none" }, "/ " + c.title) : null,
      h("div", { class: "spacer" }),
      c ? h("span", { class: "progress-pill", id: "progress-pill" }) : null,
      h("button", {
        class: "icon-btn", id: "mode-btn", "aria-pressed": mode === "deep" ? "true" : "false",
        title: "Simple mode hides the maths. Detailed mode shows extra depth.",
        onclick(e) {
          const deep = e.currentTarget.getAttribute("aria-pressed") !== "true";
          e.currentTarget.setAttribute("aria-pressed", deep ? "true" : "false");
          e.currentTarget.textContent = deep ? "🔬 Detailed" : "🌱 Simple";
          setMode(deep ? "deep" : "simple");
        },
      }, mode === "deep" ? "🔬 Detailed" : "🌱 Simple"),
      h("button", {
        class: "icon-btn", "aria-label": "Toggle dark mode",
        onclick: () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"),
      }, "◐"),
    );
    document.body.prepend(bar);
    if (c && store.get(KEY.nav, "shown") === "hidden") document.body.classList.add("nav-hidden");
    syncNavBtn();
    window.matchMedia("(min-width: 901px)").addEventListener("change", syncNavBtn);
    setMode(mode);
  }

  function renderProgressPill(course) {
    const pill = $("#progress-pill");
    if (!pill) return;
    const { done, total } = progress.count(course);
    pill.textContent = `${done}/${total} done`;
  }

  function buildSidebar(course, current) {
    const side = $("#sidebar");
    const c = window.COURSES[course];
    if (!side || !c) return;
    side.setAttribute("aria-label", "Lessons");
    side.replaceChildren(
      h("h4", {}, c.title),
      h("ol", {}, c.lessons.flatMap((l, i) => [
        l.track && l.track !== (c.lessons[i - 1] || {}).track ? h("li", { class: "track", "aria-hidden": "true" }, l.track) : null,
        h("li", { class: progress.isDone(course, l.slug) ? "done" : "" },
          h("a", { href: lessonUrl(course, l.slug), "aria-current": l.slug === current ? "page" : null },
            h("span", { class: "num" }, progress.isDone(course, l.slug) ? "✓" : String(i + 1)),
            h("span", {}, `${l.emoji} ${l.title}`)),
        )].filter(Boolean))),
      h("div", { class: "extras" },
        h("ol", {},
          h("li", {}, h("a", { href: url(`${course}/index.html`), "aria-current": document.body.dataset.page === "home" ? "page" : null }, h("span", { class: "num" }, "⌂"), h("span", {}, "Course home"))),
          h("li", {}, h("a", { href: url(`${course}/glossary.html`), "aria-current": document.body.dataset.page === "glossary" ? "page" : null }, h("span", { class: "num" }, "Aa"), h("span", {}, "Glossary"))),
          (() => {
            const nx = neighbour(course, 1), pv = neighbour(course, -1);
            return nx ? h("li", {}, h("a", { href: url(`${nx.id}/index.html`) }, h("span", { class: "num" }, "→"), h("span", {}, `Next: ${nx.title}`)))
              : pv ? h("li", {}, h("a", { href: url(`${pv.id}/index.html`) }, h("span", { class: "num" }, "←"), h("span", {}, `Back: ${pv.title}`))) : null;
          })(),
          h("li", {}, h("a", { href: url("index.html") }, h("span", { class: "num" }, "★"), h("span", {}, "Roadmap home"))),
        )),
    );
    // close mobile drawer when a link is chosen (bind once; the sidebar re-renders on progress changes)
    if (!side.dataset.wired) {
      side.dataset.wired = "1";
      side.addEventListener("click", (e) => { if (e.target.closest("a")) { document.body.classList.remove("nav-open"); syncNavBtn(); } });
    }
  }

  function buildLessonChrome(course, slug) {
    const c = window.COURSES[course];
    const idx = c.lessons.findIndex((l) => l.slug === slug);
    if (idx < 0) { console.warn(`[AIEng] lesson "${slug}" not in ${course} manifest`); return; }
    const l = c.lessons[idx];
    document.title = `${l.title} · ${c.title} · AI Engineer Roadmap`;

    const meta = $(".lesson-meta[data-auto]");
    if (meta) meta.replaceChildren(...[
      h("span", { class: "chip" }, `Lesson ${idx + 1} of ${c.lessons.length}`),
      h("span", { class: "chip" }, `⏱ ${l.minutes} min`),
      l.track ? h("span", { class: "chip" }, l.track) : null,
      l.level ? h("span", { class: "chip" }, l.level) : null,
    ].filter(Boolean));

    const main = $("main.lesson");
    const prev = c.lessons[idx - 1], next = c.lessons[idx + 1];
    const btn = h("button", { class: "btn complete-btn", "aria-pressed": progress.isDone(course, slug) ? "true" : "false" });
    const paint = () => { const d = progress.isDone(course, slug); btn.setAttribute("aria-pressed", d ? "true" : "false"); btn.textContent = d ? "✓ Lesson complete" : "Mark lesson complete"; };
    btn.addEventListener("click", () => { progress.set(course, slug, !progress.isDone(course, slug)); paint(); });
    paint();
    main.append(h("section", { class: "lesson-end" },
      btn,
      h("nav", { class: "pager", "aria-label": "Lesson navigation" },
        prev ? h("a", { class: "prev", href: lessonUrl(course, prev.slug), rel: "prev" }, h("small", {}, "← Previous"), `${prev.emoji} ${prev.title}`) : h("span"),
        next ? h("a", { class: "next", href: lessonUrl(course, next.slug), rel: "next" }, h("small", {}, "Next →"), `${next.emoji} ${next.title}`)
             : (() => {
                 const nx = neighbour(course, 1);
                 return nx ? h("a", { class: "next", href: url(`${nx.id}/index.html`) }, h("small", {}, "Course finished! Next →"), `Start ${nx.title} ${nx.emoji}`)
                           : h("a", { class: "next", href: url("index.html") }, h("small", {}, "All done! →"), "Back to the roadmap");
               })(),
      ),
    ));

    document.addEventListener("keydown", (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.target.closest("input, textarea, select, [contenteditable], canvas, button")) return;
      if (e.key === "ArrowLeft" && prev) location.href = lessonUrl(course, prev.slug);
      if (e.key === "ArrowRight" && next) location.href = lessonUrl(course, next.slug);
    });
  }

  function renderLessonList(course) {
    const list = $("#lesson-list");
    const c = window.COURSES[course];
    if (!list || !c) return;
    list.replaceChildren(...c.lessons.flatMap((l, i) => [
      l.track && l.track !== (c.lessons[i - 1] || {}).track ? h("li", { class: "track-head" }, h("h3", {}, l.track)) : null,
      h("li", {},
        h("a", { href: lessonUrl(course, l.slug) },
          h("span", { class: "emoji", "aria-hidden": "true" }, l.emoji),
          h("span", {}, h("strong", {}, `${i + 1}. ${l.title}`), h("small", {}, `${l.summary} · ${l.minutes} min`)),
          progress.isDone(course, l.slug) ? h("span", { class: "done-mark", "aria-label": "done" }, "✓") : null),
      )].filter(Boolean)));
  }

  function renderCourseCards() {
    const box = $("#courses");
    if (!box || !window.COURSES) return;
    box.replaceChildren(...Object.entries(window.COURSES).map(([id, c]) => {
      const { done, total } = progress.count(id);
      const firstTodo = c.lessons.find((l) => !progress.isDone(id, l.slug)) || c.lessons[0];
      return h("a", { class: "card", href: url(`${id}/index.html`), style: `--accent:${c.accent}` },
        h("span", { style: "font-size:2.2rem", "aria-hidden": "true" }, c.emoji),
        h("h2", {}, c.title),
        h("p", { style: "margin:0;color:var(--ink-2)" }, c.blurb),
        h("p", { style: "margin:6px 0 10px;font-size:.88rem;color:var(--muted)" },
          `${total} lessons · ~${c.lessons.reduce((s, l) => s + l.minutes, 0)} min · `,
          done ? `next up: ${firstTodo.title}` : "start from zero"),
        h("div", { class: "meter", role: "progressbar", "aria-valuenow": done, "aria-valuemin": 0, "aria-valuemax": total, "aria-label": `${done} of ${total} lessons done` },
          h("i", { style: `width:${total ? (100 * done) / total : 0}%;background:${c.accent}` })),
        h("small", { style: "color:var(--muted)" }, `${done}/${total} complete`),
      );
    }));
  }

  // ---------- content widgets ----------
  function wireQuizzes() {
    $$(".quiz").forEach((quiz) => {
      const qs = $$(".q", quiz);
      let score = 0, answered = 0;
      const scoreEl = $(".quiz-score", quiz);
      const paintScore = () => {
        if (!scoreEl) return;
        scoreEl.textContent = answered < qs.length
          ? `Score: ${score} / ${qs.length} (${qs.length - answered} left)`
          : score === qs.length ? `🎉 Perfect — ${score} / ${qs.length}!` : `Score: ${score} / ${qs.length}. Read the explanations, then hit "Try again".`;
      };
      qs.forEach((q) => {
        const right = +q.dataset.answer;
        const opts = $$("button.opt", q);
        opts.forEach((b, i) => {
          b.type = "button";
          b.addEventListener("click", () => {
            if (q.classList.contains("answered")) return;
            q.classList.add("answered");
            answered++;
            if (i === right) score++;
            opts.forEach((o, j) => { o.disabled = true; if (j === right) o.classList.add("right"); else if (j === i) o.classList.add("wrong"); });
            const ex = $(".explain", q);
            if (ex && !ex.dataset.prefixed) { ex.dataset.prefixed = "1"; ex.prepend(h("strong", {}, i === right ? "✅ Correct! " : "❌ Not quite. ")); }
            paintScore();
          });
        });
      });
      if (scoreEl) {
        paintScore();
        const reset = h("button", { class: "btn ghost", type: "button", onclick() {
          score = 0; answered = 0;
          qs.forEach((q) => { q.classList.remove("answered"); $$("button.opt", q).forEach((o) => { o.disabled = false; o.classList.remove("right", "wrong"); });
            const ex = $(".explain", q); if (ex && ex.dataset.prefixed) { ex.firstChild.remove(); delete ex.dataset.prefixed; } });
          paintScore();
        } }, "Try again");
        scoreEl.after(reset);
      }
    });
  }

  function wireTerms() {
    $$(".term[data-def]").forEach((t) => {
      if (t.querySelector(".tip-pop")) return;
      t.tabIndex = 0;
      t.setAttribute("role", "button");
      t.setAttribute("aria-label", `${t.textContent}: ${t.dataset.def}`);
      const pop = h("span", { class: "tip-pop", role: "tooltip", "aria-hidden": "true" }, t.dataset.def);
      t.append(pop);
      // keep the popup inside the viewport (it is centred on the word by default)
      const fit = () => {
        pop.style.setProperty("--tip-shift", "0px");
        const r = pop.getBoundingClientRect(), m = 8;
        let dx = 0;
        if (r.left < m) dx = m - r.left;
        else if (r.right > window.innerWidth - m) dx = window.innerWidth - m - r.right;
        pop.style.setProperty("--tip-shift", `${Math.round(dx)}px`);
      };
      t.addEventListener("mouseenter", fit);
      t.addEventListener("focus", fit);
      t.addEventListener("click", (e) => { e.stopPropagation(); $$(".term.open").forEach((o) => o !== t && o.classList.remove("open")); t.classList.toggle("open"); fit(); });
    });
    document.addEventListener("click", () => $$(".term.open").forEach((o) => o.classList.remove("open")));
  }

  function wireRanges() {
    $$('.control input[type="range"]').forEach((r) => { syncRange(r); r.addEventListener("input", () => syncRange(r)); });
  }

  // ---------- boot ----------
  function boot() {
    const course = document.body.dataset.course;
    const page = document.body.dataset.page;
    buildTopbar(course);
    if (course && window.COURSES && window.COURSES[course]) {
      buildSidebar(course, document.body.dataset.lesson);
      renderProgressPill(course);
      if (page === "lesson") buildLessonChrome(course, document.body.dataset.lesson);
      if (page === "home") renderLessonList(course);
      document.addEventListener("progresschange", () => {
        renderProgressPill(course);
        buildSidebar(course, document.body.dataset.lesson);
        if (page === "home") renderLessonList(course);
      });
    }
    if (page === "landing") renderCourseCards();
    wireQuizzes();
    wireTerms();
    wireRanges();
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") { document.body.classList.remove("nav-open"); syncNavBtn(); } });
  }

  window.LearnAI = {
    canvas, pointer, colors, alpha, rng, scale, axes, challenge, syncRange, order: ORDER,
    progress, setTheme, setMode, h, $, $$, url,
    clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
    lerp: (a, b, t) => a + (b - a) * t,
    sigmoid: (z) => 1 / (1 + Math.exp(-z)),
    /** Returns true when the user prefers less motion — skip or shorten animations. */
    reducedMotion: () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches,
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
