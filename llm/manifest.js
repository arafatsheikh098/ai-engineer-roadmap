/* Step 5 of the AI Engineer Roadmap: LLMs. Lesson order = sidebar order. slug = file name (llm/<slug>.html). */
window.COURSES = window.COURSES || {};
window.COURSES.llm = {
  id: "llm",
  step: 5,
  title: "LLMs",
  subtitle: "Large language models",
  emoji: "💬",
  accent: "#c43d6b",
  topics: ["Tokens", "context windows", "prompting", "model APIs"],
  blurb: "How chatbots like ChatGPT and Claude work, and how to use them well: tokens, context, prompting and APIs.",
  lessons: [
    { slug: "how-llms-work", emoji: "🔮", minutes: 11, title: "How LLMs Work", summary: "Next-token prediction, pre-training and tuning" },
    { slug: "tokens", emoji: "🔤", minutes: 11, title: "Tokens", summary: "How text becomes numbers, and why it costs money" },
    { slug: "context-windows", emoji: "🪟", minutes: 11, title: "Context Windows", summary: "The model's short-term memory and its limits" },
    { slug: "sampling", emoji: "🌡️", minutes: 10, title: "Temperature & Sampling", summary: "Why the same prompt gives different answers" },
    { slug: "prompting", emoji: "✍️", minutes: 13, title: "Prompting", summary: "Clear instructions, examples and structure" },
    { slug: "model-apis", emoji: "🔌", minutes: 13, title: "Model APIs", summary: "Calling an LLM from code: messages, streaming, JSON" },
  ],
};
