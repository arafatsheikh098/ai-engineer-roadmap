/* Step 10 of the AI Engineer Roadmap: Projects. Lesson order = sidebar order. slug = file name (projects/<slug>.html). */
window.COURSES = window.COURSES || {};
window.COURSES.projects = {
  id: "projects",
  step: 10,
  title: "Projects",
  subtitle: "Build three real AI apps",
  emoji: "🛠️",
  accent: "#0e7490",
  topics: ["Build three real AI apps"],
  blurb: "Put the whole roadmap together. Build, evaluate and ship three portfolio projects, step by step.",
  lessons: [
    { track: "Project 1", slug: "docs-chatbot", emoji: "📄", minutes: 30, title: "Chat With Your Documents", summary: "A RAG app with FastAPI, embeddings and citations" },
    { track: "Project 2", slug: "agent-assistant", emoji: "🧳", minutes: 30, title: "A Tool-Using Agent", summary: "An assistant that plans and calls real tools" },
    { track: "Project 3", slug: "support-triage", emoji: "🎫", minutes: 30, title: "A Production AI Service", summary: "Classify and answer tickets, with evals, guardrails and Docker" },
    { track: "Next steps", slug: "portfolio", emoji: "🏁", minutes: 12, title: "Ship Your Portfolio", summary: "README, demo, write-up and what to learn next" },
  ],
};
