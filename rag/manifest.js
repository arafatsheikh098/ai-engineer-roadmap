/* Step 6 of the AI Engineer Roadmap: RAG. Lesson order = sidebar order. slug = file name (rag/<slug>.html). */
window.COURSES = window.COURSES || {};
window.COURSES.rag = {
  id: "rag",
  step: 6,
  title: "RAG",
  subtitle: "Retrieval-augmented generation",
  emoji: "📚",
  accent: "#2b7a3d",
  topics: ["Embeddings", "chunking", "vector databases", "retrieval"],
  blurb: "Give an LLM your own documents. Embed, chunk, store and retrieve, so answers are grounded and cited.",
  lessons: [
    { slug: "why-rag", emoji: "📖", minutes: 10, title: "Why RAG?", summary: "Open-book exams for language models" },
    { slug: "embeddings", emoji: "🗺️", minutes: 12, title: "Embeddings", summary: "Meaning as a point in space" },
    { slug: "chunking", emoji: "✂️", minutes: 11, title: "Chunking", summary: "Cutting documents into useful pieces" },
    { slug: "vector-databases", emoji: "🗄️", minutes: 12, title: "Vector Databases", summary: "Finding the nearest meaning, fast" },
    { slug: "retrieval", emoji: "🎣", minutes: 13, title: "Retrieval & Grounded Answers", summary: "Hybrid search, reranking and citations" },
  ],
};
