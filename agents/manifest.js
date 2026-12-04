/* Step 7 of the AI Engineer Roadmap: Agents. Lesson order = sidebar order. slug = file name (agents/<slug>.html). */
window.COURSES = window.COURSES || {};
window.COURSES.agents = {
  id: "agents",
  step: 7,
  title: "Agents",
  subtitle: "AI agents",
  emoji: "🤖",
  accent: "#c4501f",
  topics: ["Tool calling", "memory", "multi step workflows"],
  blurb: "LLMs that act. Give a model tools and memory, then let it work through multi-step tasks safely.",
  lessons: [
    { slug: "what-is-an-agent", emoji: "🔄", minutes: 10, title: "What is an Agent?", summary: "The think → act → observe loop" },
    { slug: "tool-calling", emoji: "🧰", minutes: 13, title: "Tool Calling", summary: "Letting a model use functions and APIs" },
    { slug: "memory", emoji: "🧠", minutes: 12, title: "Memory", summary: "Short-term, long-term and summarised memory" },
    { slug: "workflows", emoji: "🗺️", minutes: 13, title: "Multi-Step Workflows", summary: "Chains, routers, planners and orchestrators" },
    { slug: "mcp", emoji: "🔗", minutes: 11, title: "MCP: Model Context Protocol", summary: "One standard plug for tools and data" },
  ],
};
