"""Tests for the assistant API using the offline mock provider."""

from __future__ import annotations

import os

os.environ["AI_PROVIDER"] = "mock"

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

client = TestClient(app)


def test_health():
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


def test_config_reports_mock():
    resp = client.get("/api/config")
    assert resp.status_code == 200
    body = resp.json()
    assert body["is_mock"] is True
    assert "polish" in body["actions"]
    assert len(body["actions"]) == 8


def test_process_actions():
    for action in [
        "polish",
        "rewrite",
        "translate",
        "summarize",
        "continue",
        "proofread",
        "excel_formula",
        "ppt_outline",
    ]:
        resp = client.post(
            "/api/process",
            json={"action": action, "text": "今天天气很好,我们去公园。"},
        )
        assert resp.status_code == 200, (action, resp.text)
        body = resp.json()
        assert body["action"] == action
        assert body["result"]
        assert body["provider"] == "mock"


def test_process_rejects_empty_text():
    resp = client.post("/api/process", json={"action": "polish", "text": ""})
    assert resp.status_code == 422


def test_process_rejects_unknown_action():
    resp = client.post("/api/process", json={"action": "nope", "text": "hi"})
    assert resp.status_code == 422


def test_chat():
    resp = client.post(
        "/api/chat",
        json={"messages": [{"role": "user", "content": "你好"}]},
    )
    assert resp.status_code == 200
    assert resp.json()["reply"]


def test_translate_with_target_lang():
    resp = client.post(
        "/api/process",
        json={
            "action": "translate",
            "text": "你好世界",
            "options": {"target_lang": "English"},
        },
    )
    assert resp.status_code == 200
    assert resp.json()["result"]
