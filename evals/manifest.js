/* Step 8 of the AI Engineer Roadmap: Evals & Guardrails. Lesson order = sidebar order. slug = file name (evals/<slug>.html). */
window.COURSES = window.COURSES || {};
window.COURSES.evals = {
  id: "evals",
  step: 8,
  title: "Evals & Guardrails",
  subtitle: "Evals & guardrails",
  emoji: "🛡️",
  accent: "#b03a3a",
  topics: ["Test every prompt", "block bad answers"],
  blurb: "Test every prompt and block bad answers. Build eval sets, use LLM judges, and defend against misuse.",
  lessons: [
    { slug: "why-evals", emoji: "🧪", minutes: 11, title: "Test Every Prompt", summary: "Eval sets, regressions and pass rates" },
    { slug: "llm-as-judge", emoji: "⚖️", minutes: 12, title: "LLM-as-Judge", summary: "Rubrics, grading and checking the grader" },
    { slug: "guardrails", emoji: "🚧", minutes: 12, title: "Guardrails", summary: "Block bad answers before users see them" },
    { slug: "prompt-injection", emoji: "🕳️", minutes: 12, title: "Prompt Injection", summary: "When the data tries to give orders" },
  ],
};
