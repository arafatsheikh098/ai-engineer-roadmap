/* Step 2 of the AI Engineer Roadmap: Maths. Lesson order = sidebar order. slug = file name (maths/<slug>.html). */
window.COURSES = window.COURSES || {};
window.COURSES.maths = {
  id: "maths",
  step: 2,
  title: "Maths",
  subtitle: "Maths, just enough",
  emoji: "🧮",
  accent: "#b06a12",
  topics: ["Vectors", "matrices", "probability", "gradients"],
  blurb: "Only the maths AI really uses. Vectors, matrices, probability and gradients, shown as pictures before formulas.",
  lessons: [
    { slug: "vectors", emoji: "➡️", minutes: 11, title: "Vectors", summary: "Lists of numbers with a direction and a length" },
    { slug: "dot-product", emoji: "🧭", minutes: 11, title: "Dot Product & Similarity", summary: "How AI measures how alike two things are" },
    { slug: "matrices", emoji: "🔢", minutes: 12, title: "Matrices", summary: "A grid of numbers that transforms space" },
    { slug: "probability", emoji: "🎲", minutes: 12, title: "Probability", summary: "Chance, distributions, Bayes and softmax" },
    { slug: "gradients", emoji: "⛰️", minutes: 12, title: "Gradients", summary: "Slopes that tell a model which way to improve" },
  ],
};
