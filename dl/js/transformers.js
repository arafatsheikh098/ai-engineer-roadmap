/* Lesson: Transformers & Attention. (1) hand-designed (illustrative) attention heads over one sentence:
   word chips + heatmap + score/softmax table, with a causal mask; (2) a clickable Transformer block
   with GPT-2 small shapes and parameter counts, plus a "find the part" quest. */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L) return;
  const get = (id) => document.getElementById(id);

  function rgbOf(col) {
    col = (col || "").trim();
    let m = /^#([0-9a-f]{3,8})$/i.exec(col);
    if (m) {
      let s = m[1];
      if (s.length < 6) s = s.split("").map((ch) => ch + ch).join("");
      const n = parseInt(s.slice(0, 6), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    m = /rgba?\(([^)]+)\)/i.exec(col);
    if (m) { const p = m[1].split(/[\s,/]+/).map(Number); return [p[0], p[1], p[2]]; }
    return null;
  }
  function mixCol(a, b, t) {
    const A = rgbOf(a), B = rgbOf(b);
    if (!A || !B) return t > 0.5 ? b : a;
    return `rgb(${Math.round(A[0] + (B[0] - A[0]) * t)},${Math.round(A[1] + (B[1] - A[1]) * t)},${Math.round(A[2] + (B[2] - A[2]) * t)})`;
  }

  // =====================================================================
  // 1. Attention heads
  // =====================================================================
  (function att() {
    const wordsEl = get("att-words"), mapEl = get("att-map");
    if (!wordsEl || !mapEl) return;
    const W = ["The", "rickshaw", "driver", "said", "he", "was", "late"];
    const n = W.length;
    const I = { the: 0, rickshaw: 1, driver: 2, said: 3, he: 4, was: 5, late: 6 };
    function head(h) {
      const S = Array.from({ length: n }, () => new Array(n).fill(0));
      const set = (q, k, v) => { S[I[q]][I[k]] = v; };
      if (h === 0) {            // pronouns and descriptions point at the right person
        for (let i = 0; i < n; i++) S[i][i] = 1.5;
        set("he", "driver", 3.4); set("he", "rickshaw", 1.2); set("he", "said", 0.6); set("he", "he", 0.8);
        set("was", "he", 2.2); set("was", "driver", 1.4);
        set("late", "he", 2.0); set("late", "driver", 1.8); set("late", "was", 1.0);
        set("said", "driver", 1.6); set("rickshaw", "driver", 0.8);
      } else if (h === 1) {     // mostly the previous word
        for (let i = 0; i < n; i++) { S[i][i] = 1.4; if (i > 0) S[i][i - 1] = 2.6; if (i > 1) S[i][i - 2] = 0.6; }
      } else {                  // who did what: verbs and their subjects
        for (let i = 0; i < n; i++) S[i][i] = 1.0;
        set("said", "driver", 2.4); set("said", "he", 1.2); set("said", "late", 0.8);
        set("driver", "said", 2.0); set("driver", "rickshaw", 1.8);
        set("rickshaw", "driver", 2.0); set("the", "rickshaw", 1.8);
        set("he", "was", 2.0); set("he", "late", 1.4);
        set("was", "late", 2.2); set("was", "he", 1.6);
        set("late", "was", 2.2); set("late", "he", 1.6); set("late", "said", 1.2);
      }
      return S;
    }
    const RAW = [0, 1, 2].map(head);
    function row(h, q, causal) {
      const s = RAW[h][q].map((v, j) => (causal && j > q ? -Infinity : v));
      const mx = Math.max(...s), e = s.map((v) => (v === -Infinity ? 0 : Math.exp(v - mx)));
      const sum = e.reduce((a, b) => a + b, 0);
      return { s, e: s.map((v) => (v === -Infinity ? 0 : Math.exp(v))), w: e.map((v) => v / sum) };
    }
    const st = { head: 2, q: I.said, causal: false, touched: false };
    const ui = { heads: get("att-heads"), causal: get("att-causal"), rows: get("att-rows"), chal: get("ch-att") };

    const chips = W.map((word, i) => {
      const b = L.h("button", { class: "att-word", type: "button", "aria-pressed": "false" }, word, L.h("span", { class: "pct" }));
      b.addEventListener("click", () => { st.q = i; st.touched = true; update(); });
      wordsEl.append(b);
      return b;
    });

    let geom = null;
    const view = L.canvas(mapEl, (ctx, w, h, c) => {
      const small = w < 520;
      ctx.font = `600 ${small ? 11 : 13}px ${c.font}`;
      const lab = Math.max(...W.map((t) => ctx.measureText(t).width)) + 12;
      const size = Math.min(w - lab - 24, h - lab - 20);
      const cell = size / n;
      const ox = Math.max(lab, (w - size + lab) / 2 - 10), oy = lab + 8;
      geom = { ox, oy, cell };
      for (let i = 0; i < n; i++) {
        const r = row(st.head, i, st.causal);
        for (let j = 0; j < n; j++) {
          const masked = st.causal && j > i;
          ctx.fillStyle = masked ? c.surface : mixCol(c.surface2, c.accent, Math.min(1, r.w[j] * 1.6));
          ctx.fillRect(ox + j * cell, oy + i * cell, cell - 2, cell - 2);
          if (masked) {
            ctx.strokeStyle = c.line; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(ox + j * cell + 4, oy + i * cell + 4); ctx.lineTo(ox + (j + 1) * cell - 6, oy + (i + 1) * cell - 6); ctx.stroke();
          } else if (cell >= 30) {
            ctx.fillStyle = r.w[j] > 0.42 ? c.surface : c.ink;
            ctx.font = `600 ${Math.min(12, cell * 0.3)}px ${c.mono}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillText(Math.round(r.w[j] * 100) + "%", ox + (j + 0.5) * cell - 1, oy + (i + 0.5) * cell - 1);
          }
        }
      }
      ctx.strokeStyle = c.c5; ctx.lineWidth = 3; ctx.strokeRect(ox - 2, oy + st.q * cell - 2, n * cell + 2, cell + 2);
      ctx.font = `600 ${small ? 11 : 13}px ${c.font}`;
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = i === st.q ? c.accent : c.ink2; ctx.textAlign = "right"; ctx.textBaseline = "middle";
        ctx.fillText(W[i], ox - 8, oy + (i + 0.5) * cell);
        ctx.save(); ctx.translate(ox + (i + 0.5) * cell, oy - 8); ctx.rotate(-Math.PI / 4);
        ctx.textAlign = "left"; ctx.fillStyle = c.ink2; ctx.fillText(W[i], 0, 0); ctx.restore();
      }
      ctx.fillStyle = c.muted; ctx.font = `600 ${small ? 10 : 11}px ${c.font}`; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText("row = word looking", 10, 8);
      ctx.fillText("column = word looked at", 10, 22);
    });
    L.pointer(mapEl, {
      down(p) {
        if (!geom) return;
        const i = Math.floor((p.y - geom.oy) / geom.cell);
        if (i >= 0 && i < n) { st.q = i; st.touched = true; update(); }
      },
    });

    function update() {
      const r = row(st.head, st.q, st.causal);
      chips.forEach((b, i) => {
        const masked = st.causal && i > st.q;
        b.style.setProperty("--w", String(Math.min(1, r.w[i] * 1.6)));
        b.classList.toggle("strong", r.w[i] * 1.6 > 0.6);
        b.classList.toggle("masked", masked);
        b.setAttribute("aria-pressed", String(i === st.q));
        const pct = b.querySelector(".pct");
        pct.textContent = masked ? "" : Math.round(r.w[i] * 100) + "%";
        pct.classList.toggle("me", i === st.q);
        b.setAttribute("aria-label", `${W[i]}: ${masked ? "hidden by the mask" : Math.round(r.w[i] * 100) + "% of the attention"}`);
      });
      const f = (v) => (v === -Infinity ? "−∞ (masked)" : v.toFixed(1));
      ui.rows.replaceChildren(...W.map((word, j) => L.h("tr", {},
        L.h("td", {}, j === st.q ? `${word} (itself)` : word),
        L.h("td", { class: "mono" }, f(r.s[j])),
        L.h("td", { class: "mono" }, r.s[j] === -Infinity ? "0" : r.e[j].toFixed(2)),
        L.h("td", { class: "mono" }, L.h("strong", {}, (r.w[j] * 100).toFixed(1) + "%")))));
      const top = r.w.map((v, j) => [v, j]).filter(([, j]) => j !== st.q).sort((a, b) => b[0] - a[0])[0];
      L.challenge(ui.chal, st.touched && st.q === I.he && top && top[1] === I.driver && top[0] > 0.5);
      view.redraw();
    }
    ui.heads.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-head]");
      if (!b) return;
      st.head = +b.dataset.head; st.touched = true;
      L.$$("button[data-head]", ui.heads).forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
      update();
    });
    ui.causal.addEventListener("change", () => { st.causal = ui.causal.checked; update(); });
    update();
  })();

  // =====================================================================
  // 2. Transformer block explorer
  // =====================================================================
  (function block() {
    const diag = get("tb-diagram"), info = get("tb-info"), quest = get("tb-quest");
    if (!diag || !info) return;
    const P = {
      tokens: { t: "Tokens in", d: "The text is split into tokens and each becomes an integer ID from the vocabulary. GPT-2 knows 50,257 different tokens.", shape: "(B, T) whole numbers", params: "0" },
      embed: { t: "Token embedding + position", d: "Each ID picks a row from a big table, giving a vector of 768 numbers. A second table adds a learned vector for each position (0, 1, 2…), so the model knows word order.", shape: "(B, T) → (B, T, 768)", params: "38,597,376 token + 786,432 position" },
      ln1: { t: "Layer norm", d: "Rescales each token's 768 numbers to mean 0 and spread 1, then applies a learned scale and shift. It keeps values in a healthy range so deep stacks train well.", shape: "(B, T, 768) → (B, T, 768)", params: "1,536" },
      attn: { t: "Masked multi-head self-attention", d: "The only place where tokens talk to each other. 12 heads each make queries, keys and values of size 64, score every earlier token, softmax and blend. The heads' outputs are joined and mixed by one more linear layer.", shape: "(B, T, 768) → 12 heads × (B, T, 64) → (B, T, 768)", params: "2,362,368 (Q, K, V and output projections)" },
      add1: { t: "Residual add", d: "Adds the block's input back to the attention output: x + attention(LN(x)). Nothing to learn. It gives the gradient a straight path backwards and lets each block make a small edit instead of rebuilding everything.", shape: "(B, T, 768) + (B, T, 768)", params: "0" },
      ln2: { t: "Layer norm", d: "The same idea as before, with its own learned scale and shift, so the MLP gets well-scaled input.", shape: "(B, T, 768) → (B, T, 768)", params: "1,536" },
      mlp: { t: "MLP (feed-forward)", d: "A two-layer network from lesson 1, applied to each token on its own: widen to 3,072 numbers, GELU, shrink back to 768. Much of a model's stored knowledge is thought to live in these weights.", shape: "(B, T, 768) → (B, T, 3072) → (B, T, 768)", params: "4,722,432 (two-thirds of the block)" },
      add2: { t: "Residual add", d: "Adds the input back again: x + MLP(LN(x)). The output has the same shape as the input, which is why blocks can be stacked 12, 48 or 100+ times.", shape: "(B, T, 768) + (B, T, 768)", params: "0" },
      lnf: { t: "Final layer norm", d: "One last normalisation after the final block.", shape: "(B, T, 768) → (B, T, 768)", params: "1,536" },
      unembed: { t: "Linear → vocabulary scores", d: "Turns each position's vector into one score (a logit) for every token in the vocabulary. GPT-2 reuses the token-embedding table here (weight tying), so this costs no extra parameters.", shape: "(B, T, 768) → (B, T, 50257)", params: "0 extra (shared with the embedding)" },
      softmax: { t: "Softmax → next-token probabilities", d: "Turns the scores at each position into probabilities for the next token. During generation only the last position is used: pick a token, append it, run again. The LLM module starts here.", shape: "(B, T, 50257) → probabilities summing to 1", params: "0" },
    };
    const QUESTS = [
      { q: "Which part lets tokens share information with each other?", ok: ["attn"] },
      { q: "Which part holds about two-thirds of each block's weights?", ok: ["mlp"] },
      { q: "Where does the model learn about word order?", ok: ["embed"] },
      { q: "Which part gives gradients a straight path back through the block, with nothing to learn?", ok: ["add1", "add2"] },
    ];
    let qi = 0, sel = "tokens";
    const parts = L.$$("button[data-part]", diag);
    function paintQuest(msg) {
      quest.innerHTML = qi < QUESTS.length
        ? `<b>Question ${qi + 1} of ${QUESTS.length}:</b> ${QUESTS[qi].q}${msg ? " " + msg : ""}`
        : `<b>All four answered.</b> Attention mixes tokens, the MLP holds most weights, positions carry order, and residual adds carry gradients. ${msg || ""}`;
    }
    function show(id) {
      const p = P[id];
      sel = id;
      parts.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.part === id)));
      info.replaceChildren(
        L.h("h4", {}, p.t),
        L.h("p", {}, p.d),
        L.h("p", {}, L.h("strong", {}, "Shape: ")),
        L.h("code", { class: "shape" }, p.shape),
        L.h("p", {}, L.h("strong", {}, "Learnable parameters: "), p.params));
    }
    diag.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-part]");
      if (!b) return;
      const id = b.dataset.part;
      show(id);
      if (qi >= QUESTS.length) return;
      parts.forEach((x) => x.classList.remove("wrongpick", "right"));
      if (QUESTS[qi].ok.includes(id)) {
        b.classList.add("right");
        qi++;
        paintQuest("✅ Correct!");
        L.challenge(get("ch-block"), qi >= QUESTS.length);
      } else {
        b.classList.add("wrongpick");
        paintQuest("Not that one. Read its description, then try another part.");
      }
    });
    show(sel);
    parts.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.part === sel)));
    paintQuest("");
  })();
})();
