/* Step 4 of the AI Engineer Roadmap: Deep Learning. Lesson order = sidebar order. slug = file name (dl/<slug>.html). */
window.COURSES = window.COURSES || {};
window.COURSES.dl = {
  id: "dl",
  step: 4,
  title: "Deep Learning",
  subtitle: "Neural networks in PyTorch",
  emoji: "🧠",
  accent: "#6d4fd6",
  topics: ["Neural networks", "backprop", "transformers", "in PyTorch"],
  blurb: "Stack simple neurons into networks, train them with backprop, and meet the Transformer, all in PyTorch.",
  lessons: [
    { slug: "neural-networks", emoji: "🕸️", minutes: 12, title: "Neural Networks", summary: "Neurons, layers and activations" },
    { slug: "backprop", emoji: "🔁", minutes: 13, title: "Backpropagation", summary: "How a network learns from its mistakes" },
    { slug: "training", emoji: "🏋️", minutes: 12, title: "Training a Network", summary: "Loss, batches, epochs and optimizers" },
    { slug: "transformers", emoji: "🔦", minutes: 14, title: "Transformers & Attention", summary: "The architecture behind every LLM" },
    { slug: "pytorch", emoji: "🔥", minutes: 13, title: "Deep Learning in PyTorch", summary: "Tensors, autograd and a real training loop" },
  ],
};
