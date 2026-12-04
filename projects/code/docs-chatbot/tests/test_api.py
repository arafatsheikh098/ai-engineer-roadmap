from fastapi.testclient import TestClient

from app.main import create_app


def test_health_and_ask(pipeline):
    with TestClient(create_app(pipeline)) as client:      # `with` runs the startup code
        assert client.get("/health").json()["status"] == "ok"
        res = client.post("/ask", json={"question": "When does the library open on Friday?"})
        assert res.status_code == 200
        body = res.json()
        assert "3:00 pm" in body["answer"] and body["citations"]


def test_rejects_empty_questions(pipeline):
    with TestClient(create_app(pipeline)) as client:
        assert client.post("/ask", json={"question": ""}).status_code == 422
