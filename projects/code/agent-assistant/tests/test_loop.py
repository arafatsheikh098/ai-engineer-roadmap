import json

from agent.loop import TripAgent

from .fakes import FakeClient, reply, text, tool


def test_runs_tools_then_returns_the_final_answer():
    client = FakeClient([
        reply(text("Checking."), tool("t1", "get_weather", city="Sylhet"),
              tool("t2", "convert_currency", amount=18000, from_currency="BDT", to_currency="USD")),
        reply(text("Light rain on Friday. ৳18,000 is about $150 at example rates.")),
    ])
    agent = TripAgent(client=client)
    answer = agent.ask("Weather in Sylhet, and 18000 taka in USD?")
    assert "$150" in answer
    # both tool results go back together in ONE user message, matched by id
    results = client.requests[1]["messages"][-1]["content"]
    assert [r["tool_use_id"] for r in results] == ["t1", "t2"]
    assert json.loads(results[1]["content"])["result"] == 150.0
    assert [e["kind"] for e in agent.trace] == ["user", "model", "tool", "tool", "model"]


def test_max_steps_always_ends_the_loop():
    looping = [reply(tool(f"t{i}", "get_weather", city="Dhaka")) for i in range(3)]
    agent = TripAgent(client=FakeClient(looping), max_steps=3)
    answer = agent.ask("weather?")
    assert "stopped after 3 steps" in answer
    assert agent.messages[-1]["role"] == "assistant"          # history stays valid for the next turn


def test_booking_needs_a_human_yes():
    script = [reply(tool("b1", "book_bus_seat", bus_id="PX-101", passengers=3, lead_passenger="Rafi")),
              reply(text("Okay, I didn't book it."))]
    agent = TripAgent(client=FakeClient(script), confirm=lambda name, args: False)
    agent.ask("book it")
    assert agent.trace[2]["status"] == "declined"
    assert agent.registry["find_buses"].fn("Dhaka", "Sylhet")["buses"][0]["seats_left"] == 9   # unchanged

    script = [reply(tool("b1", "book_bus_seat", bus_id="PX-101", passengers=3, lead_passenger="Rafi")),
              reply(text("Booked."))]
    asked = []
    agent = TripAgent(client=FakeClient(script), confirm=lambda name, args: asked.append(args) or True)
    agent.ask("book it")
    assert asked == [{"bus_id": "PX-101", "passengers": 3, "lead_passenger": "Rafi"}]
    assert agent.trace[2]["status"] == "ok"


def test_tool_errors_are_sent_back_not_raised():
    client = FakeClient([reply(tool("t1", "get_weather", city="Atlantis")), reply(text("Sorry, no forecast."))])
    TripAgent(client=client).ask("weather in Atlantis")
    result = client.requests[1]["messages"][-1]["content"][0]
    assert result["is_error"] is True and "No forecast" in result["content"]


def test_memory_carries_over_between_questions():
    client = FakeClient([reply(text("Hi Rafi!")), reply(text("Your name is Rafi."))])
    agent = TripAgent(client=client)
    agent.ask("My name is Rafi.")
    agent.ask("What's my name?")
    sent = client.requests[1]["messages"]
    assert [m["role"] for m in sent] == ["user", "assistant", "user"]
    assert sent[0]["content"] == "My name is Rafi."


def test_request_uses_strict_tools_and_the_configured_model():
    client = FakeClient([reply(text("ok"))])
    TripAgent(client=client, model="claude-haiku-5-5").ask("hi")
    req = client.requests[0]
    assert req["model"] == "claude-haiku-5-5"
    assert all(t["strict"] for t in req["tools"])
