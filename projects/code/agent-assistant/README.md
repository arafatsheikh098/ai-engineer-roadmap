# A tool-using trip agent (Project 2)

A terminal assistant that plans trips and expenses in Bangladesh. It decides which tools to call, reads the results, and keeps going until it can answer. It has the four guard rails every real agent needs:

| Guard rail | Where | Why |
|------------|-------|-----|
| **Step limit** (`max_steps`) | `agent/loop.py` | The loop always ends, even if the model keeps asking for tools. |
| **Logging** of every step | `TripAgent._log` | One JSON line per model call and tool call: what ran, how long, how many tokens. |
| **Memory** | `TripAgent.messages` | The whole conversation is resent each turn, so "book that bus" works. |
| **Human confirmation** | `Tool.needs_confirmation` | `book_bus_seat` only runs after a person types `yes`. |

All tools are **safe and local**. They read made-up data from `agent/data/`: example exchange rates, a pretend bus timetable and canned weather. Nothing is bought and nothing touches the internet except the call to Claude.

Guided lesson: `projects/agent-assistant.html` in the AI Engineer Roadmap.

## The loop in 12 lines

```python
messages.append({"role": "user", "content": question})
for step in range(max_steps):
    response = client.beta.messages.create(model=..., tools=TOOL_SPECS, messages=messages, ...)
    messages.append({"role": "assistant", "content": response.content})   # keep tool_use blocks
    tool_calls = [b for b in response.content if b.type == "tool_use"]
    if not tool_calls:
        return final_text(response)                                         # done
    results = [run_tool_with_confirmation(b) for b in tool_calls]           # may ask the human
    messages.append({"role": "user", "content": results})                   # all results, one message
return "I stopped after max_steps."
```

## Setup

```bash
cd agent-assistant
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                   # then add your ANTHROPIC_API_KEY
```

## Run

```bash
python -m agent.cli             # chat
python -m agent.cli --verbose   # also print every step as a JSON log line
```

Try:

> Plan a 2-day Sylhet trip for 3 friends from Dhaka. Our budget is ৳6000 each. What's the weather, and what is the total budget in USD? Then book the cheapest morning bus.

Type `new` to clear the memory and `quit` to leave.

## Test (no API key needed)

```bash
pytest -q
```

`tests/fakes.py` is a scripted stand-in for the Anthropic client. The tests check that tools run, results go back with the right ids, the step limit ends the loop, a declined booking changes nothing, tool errors reach the model as `is_error` results, and memory carries over.

## Docker

```bash
docker build -t trip-agent .
docker run --rm -it --env-file .env trip-agent          # chat
docker run --rm trip-agent pytest -q                     # offline tests
```

## Notes on the Claude API calls

- Tools use `strict: true`, so the model's tool inputs always match the schema.
- `output_config={"effort": "medium"}` sets how hard the model thinks per step.
- `fallbacks="default"` (beta `server-side-fallback-2026-07-01`) retries a safety-classifier decline on Anthropic's recommended fallback model. A request that is still declined comes back with `stop_reason == "refusal"`, which the loop handles.
- The SDK also has a beta **tool runner** (`client.beta.messages.tool_runner`) that writes this loop for you, and Anthropic offers **Managed Agents**, where Anthropic hosts the loop and a sandbox. We write the loop by hand here because seeing every step is the point of the lesson.

## Limits and next steps

- Memory grows forever. For long chats, summarise old turns (Agents: Memory) or start a new conversation.
- The confirmation prompt trusts whoever is at the keyboard. A web version needs logins and an audit log.
- Add a `remember_preference` tool that saves facts ("I'm vegetarian") to a JSON file: long-term memory.
- Swap the canned data for real APIs only when every tool has timeouts, error handling and rate limits.
