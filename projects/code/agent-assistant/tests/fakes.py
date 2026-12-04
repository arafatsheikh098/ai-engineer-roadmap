"""A scripted stand-in for the Anthropic client, so the loop can be tested offline."""
from types import SimpleNamespace as NS


def text(t):
    return NS(type="text", text=t)


def tool(id_, name, **inp):
    return NS(type="tool_use", id=id_, name=name, input=inp)


def reply(*blocks, stop=None):
    has_tool = any(b.type == "tool_use" for b in blocks)
    return NS(content=list(blocks), stop_reason=stop or ("tool_use" if has_tool else "end_turn"),
              usage=NS(input_tokens=100, output_tokens=20))


class FakeClient:
    """client.beta.messages.create(...) returns the next scripted reply and records the request."""

    def __init__(self, replies):
        self.replies = list(replies)
        self.requests = []
        self.beta = NS(messages=NS(create=self._create))

    def _create(self, **kwargs):
        # copy the list: the agent keeps appending to the same one
        self.requests.append({**kwargs, "messages": list(kwargs["messages"])})
        if not self.replies:
            raise AssertionError("the agent called the model more times than scripted")
        return self.replies.pop(0)
