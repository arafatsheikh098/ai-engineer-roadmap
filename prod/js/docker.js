/* Lesson 1 · Docker. (1) A Dockerfile stepper: each line adds a layer; change one thing and
 * predict which layer rebuilds first. (2) An image-size builder: base image, .dockerignore,
 * pip cache, and whether the API key ends up inside. All numbers are illustrative. */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L) return;
  const $ = (id) => document.getElementById(id);

  /* ===================== Viz 1: Dockerfile stepper ===================== */
  // dep = which project changes invalidate this step (its inputs changed)
  const STEPS = {
    good: [
      { id: "from", kw: "FROM", rest: " python:3.12-slim", fs: true, size: 125, t: 12, dep: ["base"] },
      { id: "env", kw: "ENV", rest: " PYTHONUNBUFFERED=1", t: 0 },
      { id: "workdir", kw: "WORKDIR", rest: " /app", t: 0.1 },
      { id: "adduser", kw: "RUN", rest: " useradd --create-home appuser", fs: true, size: 0.3, t: 1.2 },
      { id: "copyreq", kw: "COPY", rest: " requirements.txt .", fs: true, size: 0.01, t: 0.1, dep: ["reqs"] },
      { id: "pip", kw: "RUN", rest: " pip install --no-cache-dir -r requirements.txt", fs: true, size: 210, t: 48 },
      { id: "copyapp", kw: "COPY", rest: " app/ ./app/", fs: true, size: 0.3, t: 0.2, dep: ["code"] },
      { id: "user", kw: "USER", rest: " appuser", t: 0 },
      { id: "expose", kw: "EXPOSE", rest: " 8000", t: 0 },
      { id: "cmd", kw: "CMD", rest: ' ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]', t: 0, dep: ["cmd"] },
    ],
    bad: [
      { id: "from", kw: "FROM", rest: " python:3.12-slim", fs: true, size: 125, t: 12, dep: ["base"] },
      { id: "env", kw: "ENV", rest: " PYTHONUNBUFFERED=1", t: 0 },
      { id: "workdir", kw: "WORKDIR", rest: " /app", t: 0.1 },
      { id: "adduser", kw: "RUN", rest: " useradd --create-home appuser", fs: true, size: 0.3, t: 1.2 },
      { id: "copyall", kw: "COPY", rest: " . .", fs: true, size: 0.35, t: 0.2, dep: ["code", "reqs", "readme"] },
      { id: "pip", kw: "RUN", rest: " pip install --no-cache-dir -r requirements.txt", fs: true, size: 210, t: 48 },
      { id: "user", kw: "USER", rest: " appuser", t: 0 },
      { id: "expose", kw: "EXPOSE", rest: " 8000", t: 0 },
      { id: "cmd", kw: "CMD", rest: ' ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]', t: 0, dep: ["cmd"] },
    ],
  };

  const ui = { lines: $("df-lines"), stack: $("df-stack"), order: $("df-order"), change: $("df-change"), ch: $("ch-df") };
  if (ui.lines && ui.stack) {
    const S = { order: "good", built: 0, status: [], guess: null, busy: false, timer: 0, score: new Set(), py: "3.12", workers: false, lastTime: 0 };
    const steps = () => STEPS[S.order];
    const lineText = (st) => {
      if (st.id === "from") return ` python:${S.py}-slim`;
      if (st.id === "cmd" && S.workers) return ' ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2"]';
      return st.rest;
    };
    const firstAffected = (change) => steps().findIndex((st) => (st.dep || []).includes(change));
    const fmtSize = (mb) => (mb >= 1000 ? (mb / 1000).toFixed(2) + " GB" : mb >= 1 ? Math.round(mb) + " MB" : mb > 0 ? "<1 MB" : "0 MB");
    const fmtT = (s) => (s < 1 ? s.toFixed(1) + " s" : s < 10 ? s.toFixed(1) + " s" : Math.round(s) + " s");

    function resetAll() {
      clearTimeout(S.timer); S.busy = false;
      S.built = 0; S.status = steps().map(() => "todo"); S.guess = null; S.lastTime = 0;
      $("df-res").textContent = "–"; $("df-time").textContent = "–";
      const rs = $("df-res-stat"); rs.classList.remove("good", "bad");
      render();
    }

    function render(flashIdx) {
      const st = steps();
      ui.lines.replaceChildren(...st.map((s, i) => {
        const b = L.h("button", {
          type: "button",
          class: "df-line" + (S.status[i] === "todo" ? " todo" : "") + (i === flashIdx ? " cur" : "") + (S.guess === i ? " pick" : ""),
          "aria-label": `Line ${i + 1}: ${s.kw}${lineText(s)}. Click to guess this is the first line to rebuild.`,
          onclick: () => { S.guess = i; render(); },
        }, L.h("span", { class: "ln" }, String(i + 1)), L.h("code", {}, L.h("span", { class: "kw" }, s.kw), lineText(s)),
          S.status[i] === "cached" ? L.h("span", { class: "tag good" }, "cached")
            : S.status[i] === "rebuilt" ? L.h("span", { class: "tag bad" }, "re-ran")
            : S.status[i] === "built" ? L.h("span", { class: "tag info" }, "built") : L.h("span"));
        return b;
      }));
      ui.stack.replaceChildren(...st.map((s, i) => {
        if (S.status[i] === "todo") return null;
        const cls = ["layer", s.fs ? "fs" : "meta", (s.size || 0) >= 200 ? "huge" : (s.size || 0) >= 100 ? "big" : "",
          S.status[i] === "cached" ? "cached" : S.status[i] === "rebuilt" ? "rebuilt" : "", i === flashIdx ? "flash" : ""].join(" ");
        return L.h("div", { class: cls },
          L.h("span", { class: "nm" }, s.kw + lineText(s)),
          L.h("span", { class: "sz" }, s.fs ? fmtSize(s.size) : "setting"));
      }).filter(Boolean));
      if (!S.built) ui.stack.append(L.h("p", { class: "note", style: "margin:auto 0" }, "No layers yet. Press “Build next line”."));
      $("df-built").textContent = `${S.built} / ${st.length}`;
      const size = st.reduce((a, s, i) => a + (S.status[i] !== "todo" && s.fs ? s.size : 0), 0);
      $("df-size").textContent = S.built ? fmtSize(size) : "–";
      $("df-guess").textContent = S.guess === null ? "click a line" : S.guess === -1 ? "nothing rebuilds" : `line ${S.guess + 1} (${st[S.guess].kw})`;
      $("df-score").textContent = `${Math.min(3, S.score.size)} / 3`;
    }

    function buildNext() {
      if (S.busy || S.built >= steps().length) return;
      const i = S.built;
      S.status[i] = "built"; S.built++;
      S.lastTime = (i === 0 ? 0 : S.lastTime) + steps()[i].t;
      $("df-time").textContent = fmtT(S.lastTime) + (S.built < steps().length ? " so far" : "");
      render(i);
    }
    function buildAll() {
      if (S.busy) return;
      if (S.built >= steps().length) return;
      if (L.reducedMotion()) { while (S.built < steps().length) buildNext(); return; }
      S.busy = true;
      const tick = () => {
        S.busy = false; buildNext();
        if (S.built < steps().length) { S.busy = true; S.timer = setTimeout(tick, 170); }
      };
      tick();
    }

    function rebuild() {
      if (S.busy) return;
      const res = $("df-res"), rs = $("df-res-stat");
      if (S.built < steps().length) { res.textContent = "build the whole image first"; rs.classList.remove("good"); rs.classList.add("bad"); return; }
      const change = ui.change.value;
      const first = firstAffected(change);
      // apply the visible change to the Dockerfile text
      if (change === "base") S.py = S.py === "3.12" ? "3.13" : "3.12";
      if (change === "cmd") S.workers = !S.workers;
      const st = steps();
      const reran = first < 0 ? 0 : st.length - first;
      const time = first < 0 ? 0.3 : st.slice(first).reduce((a, s) => a + s.t, 0) + 0.3;
      const guessed = S.guess;
      const finish = () => {
        S.busy = false; S.lastTime = time;
        $("df-time").textContent = fmtT(time);
        const ts = $("df-time-stat"); ts.classList.toggle("bad", time > 20); ts.classList.toggle("good", time < 2);
        let msg = `${reran} of ${st.length} steps re-ran (${fmtT(time)})`;
        rs.classList.remove("good", "bad");
        if (guessed === null) msg += " · click a line first to score a guess";
        else if (guessed === first) { msg += " · ✓ your guess was right"; rs.classList.add("good"); S.score.add(change); }
        else { msg += ` · ✗ first re-run was ${first < 0 ? "nothing" : "line " + (first + 1)}`; rs.classList.add("bad"); }
        res.textContent = msg;
        S.guess = null;
        render();
        L.challenge(ui.ch, S.score.size >= 3);
      };
      S.status = st.map(() => "todo");
      if (L.reducedMotion()) { S.status = st.map((_, i) => (first >= 0 && i >= first ? "rebuilt" : "cached")); S.built = st.length; finish(); return; }
      S.busy = true; S.built = 0;
      let i = 0;
      const tick = () => {
        S.status[i] = first >= 0 && i >= first ? "rebuilt" : "cached";
        S.built = i + 1;
        render(i);
        i++;
        if (i < st.length) S.timer = setTimeout(tick, S.status[i - 1] === "rebuilt" && st[i - 1].t > 5 ? 600 : 110);
        else S.timer = setTimeout(finish, 150);
      };
      tick();
    }

    $("df-step").addEventListener("click", buildNext);
    $("df-all").addEventListener("click", buildAll);
    $("df-reset").addEventListener("click", () => { S.py = "3.12"; S.workers = false; resetAll(); });
    $("df-rebuild").addEventListener("click", rebuild);
    $("df-none").addEventListener("click", () => { S.guess = -1; render(); });
    ui.order.addEventListener("change", () => { S.order = ui.order.value === "bad" ? "bad" : "good"; resetAll(); });
    ui.change.addEventListener("change", () => { S.guess = null; render(); });
    resetAll();
  }

  /* ===================== Viz 2: what's inside the image ===================== */
  const sz = { cv: $("sz-canvas"), base: $("sz-base"), ch: $("ch-size") };
  if (sz.cv && sz.base) {
    const boxes = ["venv", "git", "data", "env", "cache"].map((k) => [k, $("sz-" + k)]);
    let touched = false;
    const BASE = { full: 1010, slim: 125 };
    function parts() {
      const on = (k) => { const b = boxes.find((x) => x[0] === k)[1]; return b && b.checked; };
      const base = sz.base.value === "full" ? "full" : "slim";
      const img = [
        { k: "base", label: `base image (${base === "full" ? "python:3.12" : "slim"})`, mb: BASE[base], col: "c1" },
        { k: "deps", label: "installed packages", mb: 210, col: "c4" },
      ];
      if (!on("cache")) img.push({ k: "cache", label: "pip download cache", mb: 40, col: "c5" });
      img.push({ k: "code", label: "your code", mb: 0.4, col: "c3" });
      const junk = [];
      if (!on("venv")) junk.push({ k: "venv", label: ".venv/", mb: 420, col: "c2" });
      if (!on("data")) junk.push({ k: "data", label: "data/ PDFs", mb: 300, col: "c2" });
      if (!on("git")) junk.push({ k: "git", label: ".git/", mb: 60, col: "muted" });
      if (!on("env")) junk.push({ k: "env", label: ".env 🔑", mb: 0.001, col: "bad" });
      return { img: img.concat(junk), ctx: [{ k: "code", label: "code", mb: 0.4, col: "c3" }].concat(junk), secret: !on("env") };
    }
    const sum = (a) => a.reduce((s, p) => s + p.mb, 0);
    const fmt = (mb) => (mb >= 1000 ? (mb / 1000).toFixed(2) + " GB" : mb >= 1 ? Math.round(mb) + " MB" : "<1 MB");

    const view = L.canvas(sz.cv, (ctx, w, h, c) => {
      const P = parts();
      const padL = w < 460 ? 12 : 120, padR = 14, max = 2100;
      const X = L.scale([0, max], [padL, w - padR]);
      const rows = [["Image", P.img, h * 0.22], ["Build context", P.ctx, h * 0.62]];
      ctx.font = `12px ${c.font}`;
      rows.forEach(([name, segs, y]) => {
        const bh = Math.min(46, h * 0.2);
        ctx.fillStyle = c.ink2; ctx.textBaseline = "bottom"; ctx.textAlign = "left";
        ctx.font = `600 12px ${c.font}`;
        if (padL > 20) { ctx.textBaseline = "middle"; ctx.fillText(name, 8, y + bh / 2); }
        else ctx.fillText(name + ": " + fmt(sum(segs)), padL, y - 3);
        ctx.fillStyle = c.surface2; ctx.fillRect(padL, y, w - padL - padR, bh);
        let x0 = 0;
        segs.forEach((s) => {
          const xa = X(x0), xb = Math.max(X(x0 + s.mb), xa + (s.k === "env" ? 5 : 1.5));
          ctx.fillStyle = s.k === "env" ? c.bad : L.alpha(c[s.col] || c.muted, s.k === "venv" || s.k === "data" ? 0.55 : 0.85);
          ctx.fillRect(xa, y, xb - xa, bh);
          ctx.strokeStyle = c.surface; ctx.lineWidth = 1.5; ctx.strokeRect(xa, y, xb - xa, bh);
          const lab = s.label;
          ctx.font = `11px ${c.font}`;
          if (xb - xa > ctx.measureText(lab).width + 10) {
            ctx.fillStyle = c.ink; ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillText(lab, (xa + xb) / 2, y + bh / 2);
          }
          x0 += s.mb;
        });
        if (P.secret && segs.some((s) => s.k === "env")) {
          const seg = segs.reduce((acc, s) => { if (s.k === "env") acc.x = X(acc.t); acc.t += s.mb; return acc; }, { t: 0, x: 0 });
          ctx.fillStyle = c.bad; ctx.font = `700 11px ${c.font}`; ctx.textAlign = seg.x > w - 110 ? "right" : "left"; ctx.textBaseline = "top";
          ctx.fillText("🔑 API key!", seg.x + (seg.x > w - 110 ? -2 : 7), y + bh + 3);
        }
      });
      // 450 MB target on the image row
      const tx = X(450);
      ctx.strokeStyle = c.good; ctx.setLineDash([5, 4]); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(tx, rows[0][2] - 8); ctx.lineTo(tx, rows[0][2] + Math.min(46, h * 0.2) + 8); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = c.good; ctx.font = `600 11px ${c.font}`; ctx.textAlign = "left"; ctx.textBaseline = "bottom";
      ctx.fillText("450 MB target", tx + 4, rows[0][2] - 2);
      // axis ticks
      ctx.fillStyle = c.muted; ctx.font = `10px ${c.font}`; ctx.textAlign = "center"; ctx.textBaseline = "top";
      for (let v = 0; v <= 2000; v += 500) { if (w < 460 && v % 1000) continue; ctx.fillText(v ? v / 1000 + " GB" : "0", X(v), h - 16); }
    });

    function update() {
      const P = parts(), img = sum(P.img), ctxMb = sum(P.ctx);
      $("sz-total").textContent = fmt(img);
      $("sz-ctx").textContent = fmt(ctxMb);
      $("sz-secret").textContent = P.secret ? "YES, leaked" : "no";
      $("sz-pull").textContent = "≈ " + Math.max(1, Math.round(img / 50)) + " s";
      const ts = $("sz-total-stat"); ts.classList.toggle("good", img < 450); ts.classList.toggle("bad", img >= 450);
      const ss = $("sz-secret-stat"); ss.classList.toggle("bad", P.secret); ss.classList.toggle("good", !P.secret);
      if (touched) L.challenge(sz.ch, img < 450 && !P.secret);
      view.redraw();
    }
    sz.base.addEventListener("change", () => { touched = true; update(); });
    boxes.forEach(([, b]) => b && b.addEventListener("change", () => { touched = true; update(); }));
    update();
  }
})();
