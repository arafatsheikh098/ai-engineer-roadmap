# AI Engineer Roadmap: from Python to shipping real AI apps, by playing with every idea

### 🌐 Live: **https://arafatsheikh098.github.io/ai-engineer-roadmap/**

Free · no sign-up · works offline · **10 steps, 50 lessons, about 11 hours** of reading and playing.

A free, interactive course built in the same style as [LearnAI](https://arafatsheikh098.github.io/learnai/). Each lesson comes with:

- **plain words** that a 15-year-old can follow,
- **an everyday example** (rickshaw fares, tea stalls, bKash, cricket, Eid sale day),
- **a live visual** to drag, click, type into and break, with a 🎯 challenge,
- **a worked example** with numbers or a code trace you can check by hand,
- **real Python** (FastAPI, NumPy, scikit-learn, PyTorch, LLM SDKs),
- **a quiz** that explains every answer.

Plain HTML, CSS and JavaScript. No frameworks, no build step, no CDNs, no tracking.

## Where to start

| If you… | Start here |
|---|---|
| are new to coding | [Step 1: Python](https://arafatsheikh098.github.io/ai-engineer-roadmap/python/) and go in order |
| already code in Python | [Step 2: Maths](https://arafatsheikh098.github.io/ai-engineer-roadmap/maths/) for the ideas ML is built on |
| know ML basics and want to build with LLMs | [Step 5: LLMs](https://arafatsheikh098.github.io/ai-engineer-roadmap/llm/) |
| already build LLM apps | [Step 8: Evals & Guardrails](https://arafatsheikh098.github.io/ai-engineer-roadmap/evals/) and [Step 9: Production](https://arafatsheikh098.github.io/ai-engineer-roadmap/prod/) |
| want a portfolio | [Step 10: Projects](https://arafatsheikh098.github.io/ai-engineer-roadmap/projects/) |

## The roadmap

Click a step to open it on the live site.

| Step | Module | Lessons |
|---|---|---|
| 1 | 🐍 [**Python**](https://arafatsheikh098.github.io/ai-engineer-roadmap/python/) | Python basics · Functions · Classes & objects (dataclasses, Pydantic) · Async Python · APIs with FastAPI · NumPy & pandas |
| 2 | 🧮 [**Maths**](https://arafatsheikh098.github.io/ai-engineer-roadmap/maths/), just enough | Vectors · Dot product & similarity · Matrices · Probability · Gradients |
| 3 | 📈 [**Machine Learning**](https://arafatsheikh098.github.io/ai-engineer-roadmap/ml/) | What is ML? · Regression · Classification · Overfitting & underfitting · Metrics |
| 4 | 🧠 [**Deep Learning**](https://arafatsheikh098.github.io/ai-engineer-roadmap/dl/) | Neural networks · Backpropagation · Training a network · Transformers & attention · Deep learning in PyTorch |
| 5 | 💬 [**LLMs**](https://arafatsheikh098.github.io/ai-engineer-roadmap/llm/) | How LLMs work · Tokens · Context windows · Temperature & sampling · Prompting · Model APIs |
| 6 | 📚 [**RAG**](https://arafatsheikh098.github.io/ai-engineer-roadmap/rag/) | Why RAG? · Embeddings · Chunking · Vector databases · Retrieval & grounded answers |
| 7 | 🤖 [**Agents**](https://arafatsheikh098.github.io/ai-engineer-roadmap/agents/) | What is an agent? · Tool calling · Memory · Multi-step workflows · MCP |
| 8 | 🛡️ [**Evals & Guardrails**](https://arafatsheikh098.github.io/ai-engineer-roadmap/evals/) | Test every prompt · LLM-as-judge · Guardrails · Prompt injection |
| 9 | 🚀 [**Production**](https://arafatsheikh098.github.io/ai-engineer-roadmap/prod/) | Docker · Cloud deployment · Caching · Cost control · Monitoring |
| 10 | 🛠️ [**Projects**](https://arafatsheikh098.github.io/ai-engineer-roadmap/projects/) | Chat with your documents (RAG) · A tool-using agent · A production AI service · Ship your portfolio |

The 10 steps and their core topics follow the "AI Engineer Roadmap" (Python → Maths → ML → DL → LLMs → RAG → Agents → Evals & Guardrails → Production → Projects). I added a few lessons where they fill a real gap: Python basics and NumPy/pandas, "how LLMs work" and sampling, "why RAG", the agent loop and MCP, LLM-as-judge and prompt injection, and a portfolio lesson.

## Build the projects

Step 10 comes with **runnable starter code** in [`projects/code/`](projects/code). Each project has its own README, `requirements.txt`, tests and a Dockerfile.

| Project | What you build | Code |
|---|---|---|
| Chat with your documents | A RAG app (FastAPI, embeddings, cited answers, "I don't know" when unsure) | [`docs-chatbot/`](projects/code/docs-chatbot) |
| A tool-using agent | An assistant that plans and calls real tools | [`agent-assistant/`](projects/code/agent-assistant) |
| A production AI service | Support-ticket triage with evals, guardrails and Docker Compose | [`support-triage/`](projects/code/support-triage) |

Typical setup (Python 3.11+; see each project's README for the exact run commands and API keys):

```sh
cd projects/code/docs-chatbot
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
```

## Learning helpers

- **🌱 Simple / 🔬 Detailed toggle**: Simple mode keeps the maths hidden. Detailed mode shows the formulas and internals.
- **Hover definitions** on every dotted word, plus a searchable A–Z **glossary** for each step.
- **Clickable roadmap**: the home page roadmap animates step by step, and every topic chip opens the lesson that teaches it.
- **Progress tracking**: lessons get a ✓ when finished, saved in your browser (localStorage, nothing is sent anywhere).
- **Hide the sidebar**: click ☰ at the top left to give the lesson the full width, and click again to bring the lesson list back. Your choice is remembered.
- Dark mode, keyboard navigation (<kbd>←</kbd> <kbd>→</kbd>), mobile layout and reduced-motion support.

## Run locally

```sh
git clone https://github.com/arafatsheikh098/ai-engineer-roadmap.git
cd ai-engineer-roadmap
./serve.sh          # http://localhost:4800/   (./serve.sh 8080 for another port)
```

`serve.sh` is a tiny Python server that sends `Cache-Control: no-store`, so a normal refresh always shows your latest edits. Any static server works too.

## Deploy

The live site is served by **GitHub Pages** from the `main` branch (root folder). Every push to `main` goes live within about a minute. All links are relative, so the site also works from any other static host or sub-folder.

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
tools/links.py           finds broken internal links
```

### Adding a lesson
1. Add an entry to `<module>/manifest.js`.
2. Copy `_template.html` to `<module>/<slug>.html`, then replace `MODULE` and `SLUG`.
3. Put the visual in `<module>/js/<slug>.js`. Use `LearnAI.canvas()` and draw only with the colours it passes in, so dark mode keeps working.
4. Run `python3 tools/check.py <module> --shots` and look at the screenshots in `tools/shots/`.
5. Run `python3 tools/links.py` to catch broken links.

The checker needs `pip install playwright`. It uses Playwright's Chromium if that is installed, or your Google Chrome if not.

## Feedback

Found a mistake or a confusing explanation? [Open an issue](https://github.com/arafatsheikh098/ai-engineer-roadmap/issues).

## License

MIT
