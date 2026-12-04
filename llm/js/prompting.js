/* Lesson: Prompting.
   Viz 1: a prompt builder. Each ingredient (role, context, examples, format, constraints) changes the
          assembled prompt and a hand-written simulated reply, scored against a checklist.
   Viz 2: "fix this bad prompt": pick the edits that fix real problems, avoid the decoys. */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L) return;
  const get = (id) => document.getElementById(id);
  const set = (id, s) => { const el = get(id); if (el) el.textContent = s; };
  const est = (s) => Math.ceil(s.length / 4);
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  /* ===================== Viz 1: prompt builder ===================== */
  const REVIEW = "Ordered 5 kg Himsagar, order RM-5120. It arrived on 2 June but 6 mangoes were squashed. I'm writing on 4 June. Can I get my money back??";
  const ROLE = {
    none: "",
    generic: "You are a helpful assistant.",
    specific: "You are the customer-care assistant for Rahim's Mango Shop, an online mango seller in Rajshahi. You reply to customer reviews on the shop's behalf.",
  };
  const CONTEXT = {
    none: "",
    vague: "Follow our refund policy.",
    full: "<policy>\nDamaged fruit: refund or replacement if reported within 3 days of delivery, with a photo.\nRefunds are sent by bKash within 2 working days.\n</policy>",
  };
  const EX1 = "<example>\n<review>Langra was too ripe, 2 kg went soft. Order RM-4410.</review>\n<reply>{\"sentiment\": \"negative\", \"issue\": \"overripe fruit\", \"eligible\": true, \"reply\": \"Thank you for telling us! We're sorry your Langra arrived too soft. Please send us a photo and we'll refund you by bKash. – Rahim's Mango Shop\"}</reply>\n</example>";
  const EX2 = "<example>\n<review>Best mangoes I've had this year! Order RM-4388.</review>\n<reply>{\"sentiment\": \"positive\", \"issue\": \"none\", \"eligible\": false, \"reply\": \"Thank you for telling us! We're so happy you enjoyed them. – Rahim's Mango Shop\"}</reply>\n</example>";
  const EX3 = "<example>\n<review>Delivery took 6 days to Khulna, but the fruit was fine. Order RM-4391.</review>\n<reply>{\"sentiment\": \"mixed\", \"issue\": \"slow delivery\", \"eligible\": false, \"reply\": \"Thank you for telling us! We're sorry it took so long; we're speaking to our courier. – Rahim's Mango Shop\"}</reply>\n</example>";
  const EXAMPLES = { none: "", one: "<examples>\n" + EX1 + "\n</examples>", three: "<examples>\n" + [EX1, EX2, EX3].join("\n") + "\n</examples>" };
  const FORMAT = {
    none: "",
    json: "Reply in JSON.",
    exact: "Output only a JSON object with these keys: \"sentiment\" (positive, negative or mixed), \"issue\" (a few words), \"eligible\" (true or false: does the refund policy apply?) and \"reply\" (the message to the customer).",
  };
  const CONSTRAINTS = {
    none: "",
    short: "Keep it short.",
    specific: "The reply must be under 60 words, polite and in English. If you need information you don't have, ask for it instead of guessing.",
  };
  const b = { role: get("pb-role"), context: get("pb-context"), examples: get("pb-examples"), format: get("pb-format"), constraints: get("pb-constraints"), view: get("pb-prompt"), reply: get("pb-reply"), checks: get("pb-checks"), chal: get("ch-build") };
  const BUDGET = 260;
  let touched = false;

  function state() { return { role: b.role.value, context: b.context.value, examples: b.examples.value, format: b.format.value, constraints: b.constraints.value }; }
  function assemble(s) {
    const user = [CONTEXT[s.context], EXAMPLES[s.examples], "<review>\n" + REVIEW + "\n</review>", "Write a reply to this review.", FORMAT[s.format], CONSTRAINTS[s.constraints]].filter(Boolean).join("\n\n");
    return { system: ROLE[s.role], user };
  }
  function simulate(s) {
    const styled = s.examples !== "none";
    const jsonKeys = s.format === "exact" || (s.format === "json" && styled);
    const short = s.constraints === "specific";
    let open = styled ? "Thank you for telling us! " : "";
    let body;
    if (s.role === "specific") body = "We're so sorry 6 of your Himsagar mangoes arrived squashed.";
    else if (s.role === "generic") body = "I'm sorry to hear your mangoes were damaged.";
    else body = "Sorry to hear that!";
    let policy;
    if (s.context === "full") policy = short || styled
      ? " You told us within 3 days, so you're covered. Please send a photo of the damaged mangoes and we'll refund you by bKash within 2 working days."
      : " Since you reported it within 3 days of delivery, you qualify for a refund or replacement under our damaged-fruit policy. Once we receive a photo of the damaged mangoes we will process your refund, which will reach your bKash account within 2 working days.";
    else if (s.context === "vague") policy = " As per our refund policy, we will look into your request and get back to you.";
    else policy = s.role === "specific" ? " We'll send you a full refund right away, plus a free 2 kg box with your next order!" : " You should contact the seller and ask about their refund policy.";
    let fluff = "";
    if (!short && s.constraints !== "short") fluff = s.role === "specific"
      ? " At Rahim's Mango Shop we take great pride in our hand-picked fruit from the finest orchards of Rajshahi, and customer happiness is at the heart of everything we do. We truly value your feedback and hope to serve you again this season."
      : " Damaged deliveries can be really frustrating, and it's always worth keeping your receipt and taking photos when something arrives in poor condition. Many online shops are happy to help.";
    if (short && s.context !== "full") policy += " Could you tell me which mangoes were affected and send a photo?";
    const sign = styled ? " – Rahim's Mango Shop" : "";
    const reply = (open + body + policy + fluff + sign).trim();
    const eligible = s.context === "full" ? "true" : s.context === "vague" ? "\"unknown\"" : (s.role === "specific" ? "true" : "\"unknown\"");
    let text;
    if (jsonKeys) text = `{\n  "sentiment": "negative",\n  "issue": "squashed mangoes",\n  "eligible": ${eligible},\n  "reply": ${JSON.stringify(reply)}\n}`;
    else if (s.format === "json") text = `Sure! Here is the JSON:\n{\n  "response": ${JSON.stringify(reply)},\n  "refund": "maybe"\n}`;
    else text = reply;
    const words = reply.split(/\s+/).length;
    const checks = [
      ["Speaks for Rahim's Mango Shop", s.role === "specific"],
      ["Uses the real refund rule (3 days, photo, bKash)", s.context === "full"],
      ["Only JSON, with the 4 keys your code expects", jsonKeys],
      ["Matches the shop's house style (greeting and sign-off)", styled],
      ["Short and polite: reply under 60 words", short && words < 60],
      ["Promises nothing the policy doesn't allow", s.context === "full" || (s.role !== "specific" && s.context !== "none")],
    ];
    return { text, json: jsonKeys || s.format === "json", checks, words };
  }
  function renderBuilder() {
    const s = state(), P = assemble(s), R = simulate(s);
    const tok = est(P.system) + est(P.user);
    // prompt view with light highlighting of tags
    let html = "";
    if (P.system) html += `<span class="role">system:</span> ${esc(P.system)}\n\n`;
    html += `<span class="role">user:</span>\n` + esc(P.user);
    html = html.replace(/&lt;(\/?)(policy|examples|example|review|reply)&gt;/g, '<span class="tag">&lt;$1$2&gt;</span>');
    b.view.innerHTML = html;
    b.reply.textContent = R.text;
    b.reply.classList.toggle("json", R.json);
    b.checks.replaceChildren(...R.checks.map(([t, ok]) => L.h("li", { class: ok ? "ok" : "" }, t)));
    const passed = R.checks.filter((c) => c[1]).length;
    set("pb-score", `${passed} / ${R.checks.length}`);
    set("pb-tok", `${tok}`);
    const ts = get("pb-tok-stat");
    if (ts) { ts.classList.toggle("bad", tok > BUDGET); ts.classList.toggle("good", tok <= BUDGET); }
    if (touched && passed === R.checks.length && tok <= BUDGET) L.challenge(b.chal, true);
  }
  if (b.role && b.context && b.examples && b.format && b.constraints && b.view) {
    [b.role, b.context, b.examples, b.format, b.constraints].forEach((el) => el.addEventListener("change", () => { touched = true; renderBuilder(); }));
    renderBuilder();
  }

  /* ===================== Viz 2: fix this bad prompt ===================== */
  const SCEN = {
    post: {
      bad: "write about our mangoes make it good",
      problems: ["No purpose or audience: what is it, and who reads it?", "No facts, so the model will invent prices and claims", "No length or call to action", "No tone guidance"],
      fixes: [
        { t: "It's a Facebook post announcing this week's Himsagar and Langra, for families in Dhaka.", fixes: [0] },
        { t: "Facts: Himsagar 140 taka/kg, Langra 120 taka/kg, delivery anywhere in Dhaka in 2 days.", fixes: [1] },
        { t: "Under 80 words, ending with one call to action: \"Order on our page\".", fixes: [2] },
        { t: "Warm and simple, like a neighbour talking. No health claims.", fixes: [3] },
        { t: "MAKE IT REALLY REALLY GOOD!!!", decoy: "Shouting adds no information. The model still doesn't know what 'good' means here." },
        { t: "You are the world's greatest copywriter with 50 years of experience.", decoy: "Flattery doesn't supply facts, audience or length. A specific role helps; a boast doesn't." },
        { t: "Please please please do your best.", decoy: "Politeness is fine, but begging adds no instructions." },
        { t: "Don't make any mistakes.", decoy: "Without the facts, the model can't avoid 'mistakes' in prices it has to invent." },
      ],
    },
    notes: {
      bad: "summarise this\n\n[3 pages of school committee meeting notes]",
      problems: ["Who the summary is for, and what they need", "What to keep: decisions, owners and deadlines", "No format or length", "Nothing about missing information"],
      fixes: [
        { t: "The summary is for parents who missed the meeting and need to know what changes for their children.", fixes: [0] },
        { t: "Keep only decisions, who will do each task, and deadlines. Skip the discussion.", fixes: [1] },
        { t: "Format: a bullet list of at most 6 items, each under 20 words.", fixes: [2] },
        { t: "If a task has no owner or deadline in the notes, write \"owner: not decided\". Don't guess.", fixes: [3] },
        { t: "Be very smart about it.", decoy: "Vague praise. The model needs to know what matters to the reader." },
        { t: "Think really hard!!!", decoy: "Asking for effort without saying what to look for doesn't help much." },
        { t: "Make it perfect.", decoy: "'Perfect' for whom? Define the reader and the format instead." },
        { t: "Summarise it well, please.", decoy: "This repeats the original vague request." },
      ],
    },
  };
  const f = { scen: get("fx-scen"), cards: get("fx-cards"), view: get("fx-prompt"), probs: get("fx-problems"), msg: get("fx-msg"), chal: get("ch-fix") };
  const F = { picked: new Set(), order: [] };
  function cur() { return SCEN[f.scen ? f.scen.value : "post"] || SCEN.post; }
  function renderFix() {
    const S = cur();
    f.cards.replaceChildren(...S.fixes.map((x, i) => {
      const btn = L.h("button", { class: "fix" + (x.decoy ? " decoy" : ""), type: "button", "aria-pressed": String(F.picked.has(i)) }, x.t);
      btn.addEventListener("click", () => {
        if (F.picked.has(i)) F.picked.delete(i); else F.picked.add(i);
        if (f.msg) f.msg.textContent = F.picked.has(i) && x.decoy ? "✗ " + x.decoy : "";
        renderFix();
      });
      return btn;
    }));
    const picked = Array.from(F.picked).sort((a, b2) => a - b2);
    let html = `<span class="noise">${esc(S.bad.split("\n")[0])}</span>`;
    if (S.bad.includes("\n")) html += "\n" + esc(S.bad.split("\n").slice(1).join("\n"));
    picked.forEach((i) => { const x = S.fixes[i]; html += "\n" + (x.decoy ? `<span class="noise">${esc(x.t)}</span>` : `<span class="add">${esc(x.t)}</span>`); });
    f.view.innerHTML = html;
    const solved = new Set(picked.flatMap((i) => S.fixes[i].fixes || []));
    const decoys = picked.filter((i) => S.fixes[i].decoy).length;
    f.probs.replaceChildren(...S.problems.map((p, i) => L.h("li", { class: solved.has(i) ? "ok" : "" }, p)));
    set("fx-solved", `${solved.size} / ${S.problems.length}`);
    set("fx-decoys", String(decoys));
    const ds = get("fx-decoys-stat"); if (ds) ds.classList.toggle("bad", decoys > 0);
    if (solved.size === S.problems.length && decoys === 0) L.challenge(f.chal, true);
  }
  if (f.cards && f.view && f.probs) {
    f.scen && f.scen.addEventListener("change", () => { F.picked.clear(); if (f.msg) f.msg.textContent = ""; renderFix(); });
    renderFix();
  }
})();
