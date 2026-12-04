/* Step 1 of the AI Engineer Roadmap: Python. Lesson order = sidebar order. slug = file name (python/<slug>.html). */
window.COURSES = window.COURSES || {};
window.COURSES.python = {
  id: "python",
  step: 1,
  title: "Python",
  subtitle: "Python for AI",
  emoji: "🐍",
  accent: "#2f5fb3",
  topics: ["Functions", "classes", "async", "APIs with FastAPI"],
  blurb: "The language every AI engineer works in. Functions, classes, async code, and a real web API with FastAPI.",
  lessons: [
    { slug: "python-basics", emoji: "🧺", minutes: 10, title: "Python Basics for AI", summary: "Values, lists, dicts and loops: just what you need" },
    { slug: "functions", emoji: "🧩", minutes: 11, title: "Functions", summary: "Name a job once, reuse it everywhere" },
    { slug: "classes", emoji: "🏭", minutes: 12, title: "Classes & Objects", summary: "Blueprints, objects, dataclasses and Pydantic" },
    { slug: "async", emoji: "⚡", minutes: 12, title: "Async Python", summary: "Wait for many slow things at the same time" },
    { slug: "fastapi", emoji: "🌐", minutes: 13, title: "APIs with FastAPI", summary: "Turn your Python into a web service" },
    { slug: "numpy-pandas", emoji: "🐼", minutes: 11, title: "NumPy & pandas", summary: "Fast arrays and tables for real data" },
  ],
};
