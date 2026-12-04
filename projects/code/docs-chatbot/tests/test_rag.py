from app.embedder import HashingEmbedder
from app.llm import IDK, build_prompt, cited_numbers
from app.rag import RagPipeline

from .conftest import FakeClaude


def test_answers_a_handbook_question_with_a_citation(pipeline):
    result = pipeline.ask("How much is the library late fine per day?")
    assert result.grounded
    assert "10 taka" in result.answer
    assert result.citations[0].source == "04-library-and-hostel.md"


def test_says_i_dont_know_when_retrieval_is_weak(store):
    fake = FakeClaude()
    rag = RagPipeline(store, HashingEmbedder(), fake, top_k=4, min_score=0.35)
    result = rag.ask("Who won the cricket world cup in 2011?")
    assert result.answer == IDK and not result.grounded
    assert fake.calls == []            # the LLM was never called: no cost, no guessing


def test_model_can_also_say_i_dont_know(store):
    rag = RagPipeline(store, HashingEmbedder(), FakeClaude(reply=IDK), min_score=0.0)
    assert rag.ask("What is the hostel wifi password?").grounded is False


def test_only_cited_sources_are_returned(store):
    rag = RagPipeline(store, HashingEmbedder(), FakeClaude(reply="Rent is 2,500 taka [2]. See [9]."), min_score=0.0)
    result = rag.ask("hostel rent")
    assert [c.n for c in result.citations] == [2]     # [9] is out of range and ignored


def test_prompt_numbers_sources_and_cited_numbers_parses_them(store):
    prompt = build_prompt("q?", store.chunks[:2])
    assert '<source n="1"' in prompt and '<source n="2"' in prompt
    assert cited_numbers("A [2]. B [1, 3]. C [2].") == [2, 1, 3]


def test_claude_generator_sends_numbered_sources_and_reads_text_blocks(store):
    from types import SimpleNamespace as NS

    from app.llm import ClaudeGenerator

    calls = []

    def create(**kwargs):
        calls.append(kwargs)
        return NS(stop_reason="end_turn",
                  content=[NS(type="thinking", thinking=""), NS(type="text", text="Rent is 2,500 taka [1].")])

    gen = ClaudeGenerator("claude-haiku-5-5", client=NS(beta=NS(messages=NS(create=create))))
    assert gen.generate("hostel rent?", store.chunks[:2]) == "Rent is 2,500 taka [1]."
    assert '<source n="1"' in calls[0]["messages"][0]["content"]
    assert calls[0]["model"] == "claude-haiku-5-5"
