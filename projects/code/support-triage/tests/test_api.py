from fastapi.testclient import TestClient

from app.main import create_app
from app.service import TriageService
from app.triage import RuleTriager


def client():
    return TestClient(create_app(TriageService(RuleTriager())))


def test_triage_endpoint_health_and_metrics():
    with client() as c:
        assert c.get("/health").json() == {"status": "ok", "backend": "rules", "cache_items": 0}
        res = c.post("/triage", json={"text": "My parcel hasn't arrived, call 01712345678"},
                     headers={"x-request-id": "abc123"})
        body = res.json()
        assert res.status_code == 200 and body["request_id"] == "abc123"
        assert body["category"] == "delivery" and "pii_redacted:phone" in body["flags"]
        assert c.get("/metrics").json()["requests"] == 1


def test_schema_checks_reject_bad_input():
    with client() as c:
        assert c.post("/triage", json={"text": "hi"}).status_code == 422          # too short
        assert c.post("/triage", json={"text": "x" * 5000}).status_code == 422    # too long
        assert c.post("/triage", json={}).status_code == 422
