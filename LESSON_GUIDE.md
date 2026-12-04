# Lesson guide: how every page in the AI Engineer Roadmap is built

This course follows the **LearnAI** house style (`../learnai`, live at https://arafatsheikh098.github.io/learnai/).
Read 2–3 LearnAI lessons before writing one here. Good models are:
`../learnai/ml/linear-regression.html` + `js/linear-regression.js`,
`../learnai/dl/attention.html` + `js/attention.js` and
`../learnai/arch/tokens-embeddings.html` + `js/tokens-embeddings.js`.

## Site layout

```
index.html                 roadmap landing page (10 steps)
assets/css/style.css       shared design system. Do NOT edit from a module.
assets/js/core.js          shared runtime (window.LearnAI). Do NOT edit from a module.
<module>/manifest.js       lesson list. Already written. Slugs and titles are fixed.
<module>/index.html        module home   (body data-page="home")
<module>/glossary.html     A–Z glossary  (body data-page="glossary")
<module>/<module>.css      module-only CSS additions (chat bubbles, token chips…)
<module>/<slug>.html       one lesson    (body data-page="lesson" data-lesson="<slug>")
<module>/js/<slug>.js      that lesson's interactive visuals
_template.html             lesson skeleton. Copy it, then replace MODULE and SLUG.
tools/check.py             headless smoke test. Run it before you finish.
```

Modules, in roadmap order: `python`, `maths`, `ml`, `dl`, `llm`, `rag`, `agents`, `evals`, `prod`, `projects`.
Link across modules with relative paths, for example `../rag/embeddings.html`.

## The audience and the voice

- **Smart beginners**, around age 15 and up, plus career-switchers who want to become AI engineers. Assume school maths only. Explain jargon the first time you use it.
- Plain, warm, direct English. Use short sentences and active voice. Don't hype, don't use "delve", "crucial", "unlock", "seamless" or "game-changer", and avoid em-dash chains.
- **Local, concrete examples**, as LearnAI does: rickshaw fares, mango ripeness, tea stalls, cricket, bKash payments, Dhaka traffic, Chattogram flats, flood season, a Daraz shop, a varsity admission test. Mix in global ones where natural.
- Be accurate. If you are not sure of a fact, a library API or a number, leave it out or check it. Mark illustrative numbers as illustrative ("example prices").

## Every lesson has the same shape (keep this order)

1. **TL;DR** (`p.tldr`) and **goals** (`div.goals`, 3–4 "You'll be able to" bullets)
2. **Think of it like…** (`.callout.analogy`): one concrete everyday story
3. **Play with it**: at least one `figure.viz` that really responds to the learner (sliders, drag, click, type, step through). It must include a 🎯 `.challenge` that the JS marks solved with `LearnAI.challenge(el, condition)`. Aim for 2 visuals in most lessons.
4. **How it works, step by step** (`ol.steps`), with `<span class="term" data-def="…">` hover terms for the key words
5. **Worked example** (`div.example`): small real numbers a learner can check by hand, or a short annotated code trace
6. **Common mix-up** (`.callout.myth`), **Detailed mode** (`div.deep`: maths, internals, edge cases) and **Where you meet this in real life** (`.callout.real`)
7. **For coders** (`details.code`): correct, runnable, modern Python (3.11+). Keep it short and commented.
8. **Quick check**: a `.quiz` with 4–5 questions. `data-answer` is the 0-based index of the right `button.opt`. Every question has an `.explain`. Vary the position of the right answer.
9. **Remember this** (`section.takeaways`): 3–5 bullets

The runtime adds the lesson meta chips, the "mark complete" button, prev/next links, quizzes, hover terms and range outputs. Don't hand-write those.

## Visuals: rules

- No libraries, no CDNs, no network calls, no build step. Use plain JS in an IIFE with `"use strict"`.
- Draw with `LearnAI.canvas(el, (ctx, w, h, c) => …)` and take colours **only** from `c` (`c.ink`, `c.muted`, `c.line`, `c.accent`, `c.c1`…`c.c5`, `c.good`, `c.bad`, `c.surface`, `c.surface2`) so dark mode works. Use `LearnAI.alpha(color, a)` for transparency. DOM-based visuals (chips, chat bubbles, tables, code with highlighted lines) are fine and often better for text-heavy topics. Style those with CSS variables in `<module>.css`.
- Other helpers: `LearnAI.pointer`, `LearnAI.axes`, `LearnAI.scale`, `LearnAI.rng(seed)` (repeatable randomness), `LearnAI.h` (DOM builder), `LearnAI.clamp`, `LearnAI.lerp`, `LearnAI.sigmoid`, `LearnAI.reducedMotion()`.
- Simulate things honestly. When a lesson is about an LLM, an API, Docker or the cloud, build a faithful **simulation** with canned or computed data (a fake tokenizer, a scripted agent trace, a request timeline, a cost calculator). Say in the caption that it's a simulation.
- Text-entry visuals (type a prompt, type a sentence) are encouraged. Always pre-fill a good example.
- Phones: nothing may scroll sideways at 390px. Use `.table-wrap` around tables and `overflow-x:auto` on code.
- Respect `prefers-reduced-motion` (shorten or skip animations).
- Each viz needs `aria-label` on canvases and keyboard-usable controls (buttons, inputs, selects).

## Module home page (`<module>/index.html`)

Copy the structure of `../learnai/ml/index.html`, with these changes:
- `body data-course="<module>" data-page="home"`, and load `manifest.js`, `../assets/js/core.js` and `<module>.css`.
- First line: `<emoji> Step N of 10 · X lessons · about Y hours`. Then `<h1>`, a lead paragraph, a "Who this is for" tldr, "What you'll be able to do" goals, a "How this module connects" callout (what came before, what comes next on the roadmap), `<ol id="lesson-list" class="lesson-list">` (the runtime fills it), and a closing `.callout.real` linking to the next module's `index.html`.
- The `<title>` is `<Module title> · AI Engineer Roadmap`.

## Glossary (`<module>/glossary.html`)

Copy `../learnai/ml/glossary.html` exactly, including its search `<script>`. Fill it with **every** term you marked `.term` in the module, A–Z, each with a 1–2 sentence plain definition and a link `→ Lesson N: Title`. Update the term count and the "Jump to" letters.

## Done means

- `node --check <module>/js/*.js` passes.
- `python3 tools/check.py <module> --shots` reports every page clean. Then **look** at the screenshots in `tools/shots/<module>/`, in both light and dark, and fix anything ugly, clipped, overlapping or empty.
- Click-test the main interaction of every viz, at least by reasoning through the code paths. The 🎯 challenge must be reachable.
- Never edit files outside your own module folder.
