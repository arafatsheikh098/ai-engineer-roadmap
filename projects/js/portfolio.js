/* Next steps · Ship your portfolio.
 * Viz: tick README sections, see a live README.md preview and a simulated "skim score".
 * Weights are illustrative, not a real hiring formula. */
(function () {
  "use strict";
  const L = window.LearnAI;
  if (!L) return;
  const $ = (id) => document.getElementById(id);
  const h = L.h;

  const PARTS = [
    { id: "pitch", label: "One-line pitch", pts: 15, on: true,
      md: "# DocsChat\nAsk questions about your university's notice PDFs and get answers with page citations." },
    { id: "demo", label: "Demo GIF or live link", pts: 20,
      md: "![demo](demo.gif)  ·  Live: https://docschat.example.app" },
    { id: "run", label: "How to run it", pts: 15,
      md: "## Run it\n    pip install -r requirements.txt\n    cp .env.example .env   # add your API key\n    uvicorn app:app" },
    { id: "arch", label: "How it works (diagram)", pts: 10,
      md: "## How it works\nPDF → chunks → embeddings → vector DB → retrieve top 4 → LLM → cited answer" },
    { id: "evals", label: "Eval results with numbers", pts: 20,
      md: "## Results\n50-question eval set: 46/50 correct with the right citation (92%)." },
    { id: "cost", label: "Cost and latency", pts: 10,
      md: "## Cost & speed\n≈ $1.40 per 1,000 questions (example prices) · p95 latency 1.8 s" },
    { id: "limits", label: "Limitations & next steps", pts: 10,
      md: "## Limitations\nScanned PDFs with no text layer are skipped. Next: add OCR." },
    { id: "libs", label: "Every library I used", pts: -5, on: true,
      md: "## Tech\nPython, FastAPI, uvicorn, pydantic, httpx, NumPy, pandas, pytest, python-dotenv, tqdm, rich, …" },
  ];

  const box = $("readme-parts");
  if (!box) return;
  const inputs = PARTS.map((p) => {
    const input = h("input", { type: "checkbox", id: "part-" + p.id });
    input.checked = !!p.on;
    input.addEventListener("change", update);
    box.appendChild(h("label", { class: "control inline", for: "part-" + p.id }, input, h("span", {}, p.label)));
    return input;
  });

  function verdict(score) {
    if (score >= 90) return "keeps reading ✓";
    if (score >= 60) return "skims, might return";
    if (score >= 30) return "unsure what it does";
    return "closes the tab";
  }

  function update() {
    const chosen = PARTS.filter((_, i) => inputs[i].checked);
    const score = L.clamp(chosen.reduce((s, p) => s + p.pts, 0), 0, 100);
    $("skim-score").textContent = score + " / 100";
    $("skim-count").textContent = String(chosen.length);
    $("skim-verdict").textContent = verdict(score);
    $("skim-bar").style.width = score + "%";
    $("readme-preview").textContent = chosen.length
      ? chosen.map((p) => p.md).join("\n\n")
      : "(empty README: GitHub shows only a file list)";
    L.challenge($("ch-readme"), score >= 90);
  }

  update();
})();
