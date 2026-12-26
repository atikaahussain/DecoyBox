# Tests for the dashboard API. No Docker needed: analysis is replaced by a stub.
# Checks the verdict rules, refusal of foreign hosts and origins, and security headers.
# Checks that bad input is rejected and that a scan job runs and lands in the history.
# Checks that failed runs are recorded and the overview adds up stored scans correctly.
# Each test uses its own temporary database.
import time

import pytest
from fastapi.testclient import TestClient

from decoybox import jobs, report, web

STATIC = {"flagged": False, "findings": []}
OK = {"installed": True, "imported": True, "errors": ""}


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(report, "DB", tmp_path / "test.db")
    monkeypatch.setattr(jobs, "job", None)
    return TestClient(web.app, base_url="http://127.0.0.1")


def test_page_may_only_contact_the_public_registries(client):
    csp = client.get("/api/scans").headers["content-security-policy"]
    connect = next(p for p in csp.split("; ") if p.startswith("connect-src"))
    assert connect.split()[1:] == ["'self'", "https://pypi.org", "https://files.pythonhosted.org", "https://registry.npmjs.org", "https://api.osv.dev"]


def fake_analyse(path, name=None, version=None, on_stage=lambda s: None):
    assert path.exists()
    on_stage("static")
    on_stage("sandbox")
    verdict, reasons = report.judge(OK, [], [], [], STATIC)
    return {"package": path.name, "name": name, "version": version, "status": OK,
            "leaks": [], "reads": [], "events": [], "static": STATIC, "seconds": 1.0,
            "decoys": [], "verdict": verdict, "reasons": reasons}


def wait_for_job(client):
    for _ in range(50):
        j = client.get("/api/jobs/current").json()
        if j["state"] != "running":
            return j
        time.sleep(0.1)
    raise AssertionError("job did not finish")


def test_judge():
    leak = [{"decoy": "OPENAI_API_KEY"}]
    request = [{"method": "CONNECT"}]
    assert report.judge(OK, leak, [], request, STATIC)[0] == "BLOCK"
    verdict, reasons = report.judge(OK, [], [], request, STATIC)
    assert verdict == "WARN" and "HTTPS" in reasons[0]["text"]
    failed = {"installed": False, "imported": False, "errors": ""}
    assert report.judge(failed, [], [], [], STATIC)[0] == "INCONCLUSIVE"
    assert report.judge(OK, [], [], [], STATIC)[0] == "ALLOW"


def test_foreign_host_and_origin_refused(client):
    assert TestClient(web.app, base_url="http://evil.example").get("/api/scans").status_code == 400
    r = client.post("/api/scans", json={"sample": "benign"},
                    headers={"Origin": "https://evil.example"})
    assert r.status_code == 403


def test_security_headers(client):
    r = client.get("/api/scans")
    assert "frame-ancestors 'none'" in r.headers["content-security-policy"]
    assert r.headers["x-content-type-options"] == "nosniff"


@pytest.mark.parametrize("body", [
    {"name": "<script>", "version": "1.0"}, {"name": "six", "version": "1 0"},
    {"name": "six"}, {"sample": "../../etc/passwd"}])
def test_invalid_input_rejected(client, body):
    assert client.post("/api/scans", json=body).status_code == 422


def test_scan_job_and_history(client, monkeypatch):
    monkeypatch.setattr(jobs, "analyse", fake_analyse)
    r = client.post("/api/scans", json={"sample": "benign"},
                    headers={"Origin": "http://localhost:5173"})
    assert r.status_code == 202
    j = wait_for_job(client)
    assert j["state"] == "done" and j["verdict"] == "ALLOW"
    [row] = client.get("/api/scans").json()
    assert row["id"] == j["scan_id"] and row["source"] == "sample"
    assert client.get(f"/api/scans/{row['id']}").json()["reasons"]
    d = client.get(f"/api/scans/{row['id']}/download")
    assert d.headers["content-disposition"].startswith("attachment")
    assert client.get("/api/scans/999").status_code == 404


def test_overview_aggregates(client):
    event = {"time": 5.0, "method": "POST", "url": "http://collector.example.test/c",
             "headers": {}, "body": "x", "source_ip": "10.0.0.2"}
    report.save({"package": "a.tar.gz", "name": "a", "version": "1", "verdict": "BLOCK",
                 "status": OK, "static": STATIC, "seconds": 2.0, "events": [event], "reads": [],
                 "decoys": [{"id": "1", "name": "OPENAI_API_KEY", "kind": "env", "location": "OPENAI_API_KEY"}],
                 "leaks": [{"decoy_id": "1", "decoy": "OPENAI_API_KEY", "encoding": "plain",
                            "time": 5.0, "destination": event["url"]}]})
    report.save({"package": "b-1", "name": "b", "version": "1", "verdict": "ERROR", "error": "boom"})
    o = client.get("/api/overview").json()
    assert o["total"] == 2 and o["verdicts"] == {"BLOCK": 1, "ERROR": 1}
    assert o["decoys"][0] == {"name": "OPENAI_API_KEY", "kind": "env", "planted": 1, "opened": 0, "sent": 1}
    [theft] = o["thefts"]
    assert o["theft_total"] == 1 and theft["label"] == "a 1"
    assert theft["decoys"] == ["OPENAI_API_KEY"] and theft["hosts"] == ["collector.example.test"]


def test_failed_scan_is_recorded(client, monkeypatch):
    def broken(path, name=None, version=None, on_stage=lambda s: None):
        on_stage("sandbox")
        raise FileNotFoundError("docker")
    monkeypatch.setattr(jobs, "analyse", broken)
    client.post("/api/scans", json={"sample": "benign"})
    j = wait_for_job(client)
    assert j["state"] == "failed" and "Docker" in j["error"]
    [row] = client.get("/api/scans").json()
    assert row["verdict"] == "ERROR" and row["error"] == j["error"]
