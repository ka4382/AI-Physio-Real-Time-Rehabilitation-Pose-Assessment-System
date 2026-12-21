import io
import sqlite3
from contextlib import closing
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pypdf import PdfReader
from starlette.websockets import WebSocketDisconnect
from werkzeug.security import generate_password_hash

from backend.app.api import create_app
from backend.app.contracts import Start
from backend.app.settings import ROOT, Settings
from backend.app.store import Problem, Store
from scripts.check_migration import verify

ORIGIN = "http://127.0.0.1:8765"
SOCKET = "ws://127.0.0.1:8765"
HEADERS = {"origin": ORIGIN, "x-physio": "local"}
USER = {
    "email": "test@example.org",
    "name": "Test User",
    "password": "a test password",
    "dob": None,
}


def fresh(tmp_path):
    return Settings(tmp_path / "test.sqlite3", dist=tmp_path / "dist")


@pytest.fixture
def client(tmp_path):
    with TestClient(create_app(fresh(tmp_path)), base_url=ORIGIN, headers=HEADERS) as c:
        assert c.post("/api/bootstrap").json()["guest"]
        yield c


def sample(ex="squat", mode="demo"):
    return {
        "id": str(uuid4()),
        "mode": mode,
        "title": "Test run",
        "steps": [{"exercise": ex, "target": 3}],
    }


def test_profile(client):
    assert client.get("/api/health").json()["status"] == "ok"
    assert len(client.get("/api/exercises").json()) == 26
    assert client.post("/api/signup", json=USER).status_code == 201
    assert not client.get("/api/me").json()["guest"]
    assert "password_hash" not in client.get("/api/me").text
    assert client.put("/api/me", json={"name": "New", "height": 170}).json()["height"] == 170
    assert client.post("/api/logout").status_code == 200
    assert client.get("/api/me").status_code == 401
    credentials = {k: USER[k] for k in ("email", "password")}
    assert (
        client.post("/api/login", json=credentials | {"password": "incorrect"}).status_code == 401
    )
    assert client.post("/api/login", json=credentials).json()["name"] == "New"
    assert client.delete("/api/me").status_code == 422
    assert client.request("DELETE", "/api/me", json={"confirm": "DELETE"}).status_code == 200
    assert client.post("/api/login", json=credentials).status_code == 401


def test_validation(client):
    for step in (
        {"exercise": "invalid", "target": 1},
        {"exercise": "squat", "target": True},
        {"exercise": "squat", "target": 80},
        {"exercise": "squat", "target": 1, "sets": -1},
    ):
        assert client.post("/api/runs", json=sample() | {"steps": [step]}).status_code == 422
    assert (
        client.post("/api/signup", json=USER | {"dob": "bad", "password": "short"}).status_code
        == 422
    )
    assert client.put("/api/preferences", json={"favorites": ["invalid"]}).status_code == 422
    assert (
        client.put(
            "/api/preferences",
            json={"routines": [{"title": "Morning", "steps": sample()["steps"]}]},
        ).status_code
        == 200
    )
    assert client.get("/api/me").json()["preferences"]["routines"][0]["title"] == "Morning"
    assert client.post("/api/runs", content=b"x" * 150000).status_code == 413
    assert client.get("/api/runs?mode=both").status_code == 422
    assert (
        client.post(
            "/api/runs", json=sample(), headers={"Origin": "http://localhost:9999"}
        ).status_code
        == 403
    )
    assert client.get("/api/me", headers={"x-profile": "stale"}).status_code == 409
    assert client.get("/api/me", headers={"Host": "unknown.invalid"}).status_code == 400


def test_failed_store_operations_redact_details_and_release_the_socket(client, monkeypatch, caplog):
    item = sample()
    path = "/api/runs/" + item["id"]
    assert client.post("/api/runs", json=item).status_code == 201

    def failed(*args):
        raise RuntimeError("sensitive input " + USER["email"] + item["id"])

    with monkeypatch.context() as patch:
        patch.setattr(client.app.state.store, "load", failed)
        response = client.get(path)
        assert response.status_code == 500
        assert "sensitive input" not in response.text
        with client.websocket_connect(SOCKET + path + "/stream") as ws:
            with pytest.raises(WebSocketDisconnect) as failure:
                ws.receive_json()
            assert failure.value.code == 1011
    assert "request_failed" in caplog.text and "stream_failed" in caplog.text
    assert "sensitive input" not in caplog.text and USER["email"] not in caplog.text
    assert item["id"] not in caplog.text
    with client.websocket_connect(SOCKET + path + "/stream") as fresh:
        assert fresh.receive_json()["status"] == "setup"


def test_full_socket_lifecycle_and_reports(client):
    item = sample()
    path = "/api/runs/" + item["id"]
    for _ in range(2):
        assert client.post("/api/runs", json=item).status_code == 201
    assert len(client.get("/api/runs?mode=demo&include_open=true").json()) == 1
    assert client.post("/api/runs", json=item | {"title": "different"}).status_code == 409
    with client.websocket_connect(SOCKET + path + "/stream") as ws:
        assert ws.receive_json()["status"] == "setup"
        with client.websocket_connect(SOCKET + path + "/stream") as other:
            with pytest.raises(WebSocketDisconnect) as failure:
                other.receive_json()
            assert failure.value.code == 4409
        assert client.request("DELETE", path, json={"confirm": "DELETE"}).status_code == 409
        ws.send_json({"kind": "frame", "seq": 1, "points": [None] * 34})
        assert ws.receive_json()["kind"] == "error"
        ws.send_json({"kind": "frame", "seq": 1})
        snap = ws.receive_json()
        assert snap["event"]["tracking"] == "tracking"
        ws.send_json({"kind": "end", "seq": 1})
        assert ws.receive_json()["kind"] == "ignored"
    with client.websocket_connect(SOCKET + path + "/stream") as ws:
        assert ws.receive_json()["status"] == "setup"
        ws.send_json({"kind": "end", "seq": 1})
        assert ws.receive_json()["status"] == "finished"
    assert client.get("/api/runs?mode=camera").json() == []
    assert len(client.get("/api/runs?mode=demo").json()) == 1
    report = client.get(path + "/export/pdf")
    assert "SIMULATED SESSION" in PdfReader(io.BytesIO(report.content)).pages[0].extract_text()
    assert "Squat" in client.get(path + "/export/csv").text
    assert "Squat" in client.get("/api/export/csv?mode=demo").text
    assert len(client.get("/api/export/json").json()["sessions"]) == 1
    assert client.request("DELETE", path, json={"confirm": "DELETE"}).status_code == 200
    assert client.get(path).status_code == 404


def test_session_isolation(client):
    item = sample()
    client.post("/api/runs", json=item)
    path = "/api/runs/" + item["id"]
    with (
        pytest.raises(WebSocketDisconnect),
        client.websocket_connect(
            SOCKET + path + "/stream", headers={"Origin": "http://localhost:9876"}
        ),
    ):
        pass
    client.cookies.clear()
    assert client.get(path).status_code == 401
    client.post("/api/bootstrap")
    assert client.get(path).status_code == 404
    assert client.get(path + "/export/pdf").status_code == 404
    assert client.request("DELETE", path, json={"confirm": "DELETE"}).status_code == 404
    assert not client.get("/api/runs?mode=demo&include_open=true").json()
    with (
        client.websocket_connect(SOCKET + path + "/stream") as ws,
        pytest.raises(WebSocketDisconnect),
    ):
        ws.receive_json()


def test_stale_writes(tmp_path):
    db = Store(fresh(tmp_path))
    owner, _ = db.guest()
    first = db.create(owner, Start(**sample()))
    duplicate = db.load(owner, str(first.id))
    db.save(owner, first)
    with pytest.raises(Problem):
        db.save(owner, duplicate)
    db.close()


def test_original_rows_and_login(tmp_path):
    source = tmp_path / "legacy.db"
    with closing(sqlite3.connect(source)) as db:
        schema = ROOT / "backend" / "migrations" / "sql" / "0001_legacy.sql"
        db.executescript(schema.read_text(encoding="utf-8"))
        db.execute(
            "INSERT INTO users(name,email,password_hash) VALUES (?,?,?)",
            ("Existing", USER["email"], generate_password_hash(USER["password"])),
        )
        db.execute("""INSERT INTO sessions(session_id,user_id,exercise_type,total_reps,correct_reps,ended_at)
                         VALUES('a',1,'squat',2,1,CURRENT_TIMESTAMP)""")
        db.execute(
            "INSERT INTO rep_events(session_id,rep_number,is_correct) VALUES ('a',1,1),('orphan',2,0)"
        )
        db.commit()
    verify(source)
    with TestClient(
        create_app(Settings(tmp_path / "new.db", source)), base_url=ORIGIN, headers=HEADERS
    ) as c:
        c.post("/api/bootstrap")
        assert not c.get("/api/runs").json()
        creds = {k: USER[k] for k in ("email", "password")}
        assert c.post("/api/login", json=creds).json()["name"] == "Existing"
        assert c.get("/api/runs").json()[0]["reps"] == 2
        assert len(c.get("/api/runs/legacy-a").json()["parts"][0]["events"]) == 1
        assert (
            c.request("DELETE", "/api/runs/legacy-a", json={"confirm": "DELETE"}).status_code == 200
        )
        assert not c.get("/api/runs").json()
    with closing(sqlite3.connect(source)) as db:
        assert db.execute("SELECT COUNT(*) FROM sessions").fetchone()[0] == 1


def test_migration_rejects_conflicts_and_schema(tmp_path):
    bad = tmp_path / "bad.db"
    with closing(sqlite3.connect(bad)) as db:
        db.execute("CREATE TABLE users(bad TEXT)")
    with pytest.raises(ValueError):
        Store(Settings(bad, bad))
    with pytest.raises(ValueError):
        Store(Settings(tmp_path / "new.db", bad))
