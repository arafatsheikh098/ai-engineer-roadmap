/* Step 9 of the AI Engineer Roadmap: Production. Lesson order = sidebar order. slug = file name (prod/<slug>.html). */
window.COURSES = window.COURSES || {};
window.COURSES.prod = {
  id: "prod",
  step: 9,
  title: "Production",
  subtitle: "Shipping to production",
  emoji: "🚀",
  accent: "#475f7a",
  topics: ["Docker", "cloud", "caching", "cost", "monitoring"],
  blurb: "Take an AI app from your laptop to real users: containers, cloud, caching, cost control and monitoring.",
  lessons: [
    { slug: "docker", emoji: "🐳", minutes: 12, title: "Docker", summary: "Package your app so it runs anywhere" },
    { slug: "cloud", emoji: "☁️", minutes: 12, title: "Cloud Deployment", summary: "Servers, serverless, scaling and secrets" },
    { slug: "caching", emoji: "♻️", minutes: 11, title: "Caching", summary: "Never pay twice for the same answer" },
    { slug: "cost", emoji: "💸", minutes: 11, title: "Cost Control", summary: "Token maths, model routing and budgets" },
    { slug: "monitoring", emoji: "📡", minutes: 12, title: "Monitoring", summary: "Logs, traces, latency and user feedback" },
  ],
};
