# AI Engineer Roadmap: from Python to shipping real AI apps, by playing with every idea

A free, interactive course in **10 steps**, built in the same style as [LearnAI](https://arafatsheikh098.github.io/learnai/). Each lesson comes with:

- **plain words** that a 15-year-old can follow,
- **an everyday example** (rickshaw fares, tea stalls, bKash, cricket, Eid sale day),
- **a live visual** to drag, click, type into and break, with a 🎯 challenge,
- **a worked example** with numbers or a code trace you can check by hand,
- **real Python** (FastAPI, NumPy, scikit-learn, PyTorch, LLM SDKs),
- **a quiz** that explains every answer.

Plain HTML, CSS and JavaScript. No frameworks, no build step, no CDNs. It works offline and runs on GitHub Pages as-is.

## The roadmap

| Step | Module | Lessons |
|---|---|---|
| 1 | 🐍 **Python** | Python basics · Functions · Classes & objects (dataclasses, Pydantic) · Async Python · APIs with FastAPI · NumPy & pandas |
| 2 | 🧮 **Maths**, just enough | Vectors · Dot product & similarity · Matrices · Probability · Gradients |
| 3 | 📈 **Machine Learning** | What is ML? · Regression · Classification · Overfitting & underfitting · Metrics |
| 4 | 🧠 **Deep Learning** | Neural networks · Backpropagation · Training a network · Transformers & attention · Deep learning in PyTorch |
| 5 | 💬 **LLMs** | How LLMs work · Tokens · Context windows · Temperature & sampling · Prompting · Model APIs |
| 6 | 📚 **RAG** | Why RAG? · Embeddings · Chunking · Vector databases · Retrieval & grounded answers |
| 7 | 🤖 **Agents** | What is an agent? · Tool calling · Memory · Multi-step workflows · MCP |
| 8 | 🛡️ **Evals & Guardrails** | Test every prompt · LLM-as-judge · Guardrails · Prompt injection |
| 9 | 🚀 **Production** | Docker · Cloud deployment · Caching · Cost control · Monitoring |
| 10 | 🛠️ **Projects** | Chat with your documents (RAG) · A tool-using agent · A production AI service · Ship your portfolio |

The 10 steps and their core topics follow the "AI Engineer Roadmap" (Python → Maths → ML → DL → LLMs → RAG → Agents → Evals & Guardrails → Production → Projects). I added a few lessons where they fill a real gap: Python basics and NumPy/pandas, "how LLMs work" and sampling, "why RAG", the agent loop and MCP, LLM-as-judge and prompt injection, and a portfolio lesson.

The three projects in step 10 come with **runnable starter code** in `projects/code/`.

## Learning helpers

- **🌱 Simple / 🔬 Detailed toggle**: Simple mode keeps the maths hidden. Detailed mode shows the formulas and internals.
- **Hover definitions** on every dotted word, plus a searchable **glossary** for each step.
- **Progress tracking**: lessons get a ✓ when finished, saved in your browser (localStorage).
- **An animated roadmap** on the home page, and a full path view with your progress per step.
- Dark mode, keyboard navigation (<kbd>←</kbd> <kbd>→</kbd>), mobile layout and reduced-motion support.

## Run locally

```sh
./serve.sh          # http://localhost:4800/
```

(It is just `python3 -m http.server 4800`. Any static server works, and opening `index.html` directly works too.)

## Project layout

```
index.html               roadmap landing page
assets/css/style.css     design system (callouts, viz frames, quiz, themes, one accent per step)
assets/css/landing.css   landing page only
assets/js/core.js        runtime: nav, progress, quiz, tooltips, canvas helpers (window.LearnAI)
assets/js/landing.js     animated roadmap + full path
python/ maths/ ml/ dl/ llm/ rag/ agents/ evals/ prod/ projects/
  manifest.js            lesson list (order, titles, minutes)
  index.html             step home
  glossary.html          searchable A–Z glossary
  <slug>.html            lesson page
  js/<slug>.js           that lesson's interactive visuals
  <module>.css           step-only styles
projects/code/           runnable starter code for the three projects
_template.html           skeleton for new lessons
LESSON_GUIDE.md          how lessons are written (voice, structure, visual rules)
tools/check.py           headless smoke test (JS errors, phone overflow, quiz keys, sections)
```

### Adding a lesson
1. Add an entry to `<module>/manifest.js`.
2. Copy `_template.html` to `<module>/<slug>.html`, then replace `MODULE` and `SLUG`.
3. Put the visual in `<module>/js/<slug>.js`. Use `LearnAI.canvas()` and draw only with the colours it passes in, so dark mode keeps working.
4. Run `python3 tools/check.py <module> --shots` and look at the screenshots in `tools/shots/`.

The checker needs `pip install playwright`. It uses Playwright's Chromium if that is installed, or your Google Chrome if not.

## License

MIT
