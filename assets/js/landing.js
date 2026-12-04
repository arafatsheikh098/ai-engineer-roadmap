/* Landing page: the animated roadmap in the hero, the full roadmap path
 * (built from the 10 module manifests) and scroll reveals. */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L || !window.COURSES) return;
  const { h } = L;

  // Modules in roadmap order (core.js owns the order).
  const steps = L.order.map((o) => window.COURSES[o.id]).filter(Boolean);
  const pad2 = (n) => String(n).padStart(2, "0");
  const totalMin = (c) => c.lessons.reduce((s, l) => s + l.minutes, 0);

  // Each topic chip links to the lesson that teaches it (best match on slug, title, then summary).
  // A step with a single broad topic links to its module home instead.
  const STOP = new Set(["and", "the", "with", "in", "of", "a", "to", "every", "real", "three"]);
  const words = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").split(" ").filter((w) => w.length > 2 && !STOP.has(w));
  const stem = (w) => w.replace(/s$/, "");
  function topicHref(c, t) {
    let best = null, bestScore = 0;
    if (c.topics.length > 1) {
      const tw = words(t);
      const score = (text, wt) => wt * tw.filter((w) => words(text).some((x) => x.startsWith(stem(w)) || w.startsWith(stem(x)))).length;
      for (const l of c.lessons) {
        const sc = (l.title.toLowerCase().includes(t.toLowerCase()) ? 20 : 0) + score(l.slug, 3) + score(l.title, 2) + score(l.summary, 1);
        if (sc > bestScore) { best = l.slug; bestScore = sc; }
      }
    }
    return L.url(`${c.id}/${best || "index"}.html`);
  }
  const chip = (c, t) => h("a", { href: topicHref(c, t) }, t);

  // ---------- stats ----------
  const lessons = steps.reduce((s, c) => s + c.lessons.length, 0);
  const mins = steps.reduce((s, c) => s + totalMin(c), 0);
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set("stat-lessons", lessons);
  set("stat-hours", Math.round(mins / 60));

  // ======================================================================
  // 1. Hero: the roadmap, one step at a time
  // ======================================================================
  const list = document.getElementById("rm-list");
  const bar = document.getElementById("rm-bar");
  const count = document.getElementById("rm-count");
  const playBtn = document.getElementById("rm-play");
  const STEP_MS = 3600;          // time on each step
  const CHIP_MS = 420;           // time between topic chips
  let cur = 0, t0 = performance.now(), playing = !L.reducedMotion(), hover = false;

  const segs = steps.map(() => h("i"));
  bar.replaceChildren(...segs);

  const items = steps.map((c, i) => {
    const chips = c.topics.map((t) => chip(c, t));
    const li = h("li", { style: `--step:var(--sb-${c.id});--step-ink:var(--sb-${c.id})` },
      h("span", { class: "rm-num", "aria-hidden": "true" }, String(i + 1)),
      h("button", { type: "button", class: "rm-row", "aria-label": `Step ${i + 1}: ${c.title}. Show topics.`, onclick: () => go(i, true) },
        h("b", {}, c.title), h("small", {}, `${c.topics.length} topic${c.topics.length > 1 ? "s" : ""}`)),
      h("div", { class: "rm-card" },
        h("div", { class: "k" }, `STEP ${pad2(i + 1)}`),
        h("h3", {}, c.title),
        h("div", { class: "rm-chips" }, chips),
        h("a", { class: "go", href: L.url(`${c.id}/index.html`) },
          `Open step ${i + 1} →`, h("small", {}, `${c.lessons.length} lessons · ~${totalMin(c)} min`))),
    );
    li._chips = chips;
    return li;
  });
  list.replaceChildren(...items);

  function paint(now) {
    const el = now - t0;
    items.forEach((li, i) => {
      li.className = i < cur ? "past" : i === cur ? "now" : "";
      const num = li.querySelector(".rm-num");
      num.textContent = i < cur ? "✓" : String(i + 1);
    });
    const shown = playing ? Math.min(items[cur]._chips.length, 1 + Math.floor(el / CHIP_MS)) : items[cur]._chips.length;
    const revealing = playing && el < items[cur]._chips.length * CHIP_MS;
    items[cur]._chips.forEach((s, k) => {
      s.classList.toggle("in", k < shown);
      s.classList.toggle("latest", revealing && k === shown - 1);   // highlight only while chips are appearing
    });
    segs.forEach((s, i) => {
      s.className = i < cur ? "done" : i === cur ? "on" : "";
      if (i === cur) s.style.setProperty("--fill", `${playing ? Math.min(100, (100 * el) / STEP_MS) : 100}%`);
    });
    count.textContent = `${pad2(cur + 1)} / ${pad2(steps.length)}`;
  }

  function go(i, user) {
    items[cur]._chips.forEach((s) => s.classList.remove("latest"));   // clear the step we leave
    cur = (i + steps.length) % steps.length;
    t0 = performance.now();
    if (user) setPlaying(false);
    paint(t0);
  }

  function setPlaying(on) {
    playing = on;
    playBtn.setAttribute("aria-pressed", on ? "true" : "false");
    playBtn.textContent = on ? "⏸ Pause" : "▶ Play";
    t0 = performance.now();
    if (on) requestAnimationFrame(tick);
    paint(t0);
  }
  playBtn.addEventListener("click", () => setPlaying(!playing));

  const rm = document.getElementById("rm");
  rm.addEventListener("pointerenter", () => { hover = true; });
  rm.addEventListener("pointerleave", () => { hover = false; });

  let visible = true;
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; }).observe(rm);

  function tick(now) {
    if (!playing) return;
    if (hover || !visible || document.hidden) {        // freeze in place while paused by hover/scroll
      t0 = now - Math.min(now - t0, STEP_MS - 1);
    } else if (now - t0 >= STEP_MS) {
      cur = (cur + 1) % steps.length;
      t0 = now;
    }
    paint(now);
    requestAnimationFrame(tick);
  }
  setPlaying(playing);

  // ======================================================================
  // 2. The full roadmap path
  // ======================================================================
  const path = document.getElementById("path");
  function renderPath() {
    const openIds = new Set(Array.from(path.querySelectorAll("details[open]")).map((d) => d.dataset.id));
    path.replaceChildren(...steps.map((c, i) => {
      const { done, total } = L.progress.count(c.id);
      const next = c.lessons.find((l) => !L.progress.isDone(c.id, l.slug));
      return h("li", { style: `--step:var(--s-${c.id})` },
        h("div", { class: "badge-n", "aria-hidden": "true" }, c.emoji, h("small", {}, pad2(i + 1))),
        h("div", {},
          h("h3", {}, h("a", { href: L.url(`${c.id}/index.html`) }, `Step ${i + 1} · ${c.title}`)),
          h("p", { class: "sub" }, c.blurb),
          h("div", { class: "chips" }, c.topics.map((t) => chip(c, t))),
          h("details", { "data-id": c.id, open: openIds.has(c.id) || null },
            h("summary", {},
              `${total} lessons · ~${totalMin(c)} min`,
              h("span", { class: "meter", role: "progressbar", "aria-valuenow": done, "aria-valuemin": 0, "aria-valuemax": total, "aria-label": `${done} of ${total} lessons done in ${c.title}` },
                h("i", { style: `width:${total ? (100 * done) / total : 0}%` })),
              h("span", { style: "font-weight:600;color:var(--muted)" }, done === total && total ? "✓ complete" : done ? `${done}/${total} · next: ${next.title}` : "not started")),
            h("ol", { class: "lessons" }, c.lessons.map((l, k) =>
              h("li", {}, h("a", { href: L.url(`${c.id}/${l.slug}.html`) },
                h("span", { "aria-hidden": "true" }, l.emoji),
                h("span", {}, `${k + 1}. ${l.title}`, h("br"), h("small", {}, `${l.summary} · ${l.minutes} min`)),
                L.progress.isDone(c.id, l.slug) ? h("span", { class: "ck", "aria-label": "done" }, "✓") : null)))),
          ),
        ),
      );
    }));
  }
  renderPath();
  document.addEventListener("progresschange", renderPath);
  window.addEventListener("storage", renderPath);

  // ======================================================================
  // 3. Reveal sections on scroll
  // ======================================================================
  const reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && !L.reducedMotion()) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
    reveals.forEach((r) => io.observe(r));
  } else reveals.forEach((r) => r.classList.add("in"));
})();
