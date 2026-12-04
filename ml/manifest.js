/* Step 3 of the AI Engineer Roadmap: Machine Learning. Lesson order = sidebar order. slug = file name (ml/<slug>.html). */
window.COURSES = window.COURSES || {};
window.COURSES.ml = {
  id: "ml",
  step: 3,
  title: "Machine Learning",
  subtitle: "Classic machine learning",
  emoji: "📈",
  accent: "#0f8a7e",
  topics: ["Regression", "classification", "overfitting", "metrics"],
  blurb: "Teach a computer from examples. Predict numbers, sort things into classes, avoid overfitting and measure it properly.",
  lessons: [
    { slug: "what-is-ml", emoji: "🥭", minutes: 10, title: "What is Machine Learning?", summary: "Features, labels, training and testing" },
    { slug: "regression", emoji: "🛺", minutes: 12, title: "Regression", summary: "Predict a number by fitting a line" },
    { slug: "classification", emoji: "🎯", minutes: 12, title: "Classification", summary: "Predict a category with a probability" },
    { slug: "overfitting", emoji: "🧪", minutes: 11, title: "Overfitting & Underfitting", summary: "Memorising vs actually learning" },
    { slug: "metrics", emoji: "🩺", minutes: 13, title: "Metrics", summary: "Accuracy, precision, recall, F1 and MAE" },
  ],
};
