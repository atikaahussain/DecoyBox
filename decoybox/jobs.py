# Starts scans from the dashboard and reports their live progress.
# Only one scan runs at a time, in a background thread; its state lives in memory.
# Package names and versions are checked here again, because browser checks are not security.
# A failed run is still saved, with a short reason that is safe to show in the browser.
# /api/status tells the dashboard whether Docker and the sandbox image are ready.
import logging
import re
import subprocess
import tempfile
import threading
import time
import uuid
from pathlib import Path
from urllib.error import HTTPError, URLError

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from . import downloader, report, sandbox
from .cli import analyse

SAMPLES = Path(__file__).resolve().parent.parent / "samples" / "dist"
NAME = re.compile(r"[A-Za-z0-9](?:[A-Za-z0-9._-]{0,98}[A-Za-z0-9])?")
VERSION = re.compile(r"[A-Za-z0-9][A-Za-z0-9.+!_-]{0,63}")

log = logging.getLogger("decoybox")
router = APIRouter(prefix="/api")
lock = threading.Lock()
job = None


class ScanRequest(BaseModel):
    name: str | None = None
    version: str | None = None
    sample: str | None = None


def samples():
    return sorted(p.name.removesuffix("-0.1.tar.gz") for p in SAMPLES.glob("*-0.1.tar.gz"))


def explain(error, stage):
    if isinstance(error, HTTPError):
        return ("Package or version not found on PyPI" if error.code == 404
                else f"PyPI returned an error (HTTP {error.code})")
    if isinstance(error, (URLError, TimeoutError)):
        return "Could not reach PyPI. Check the network connection."
    if isinstance(error, subprocess.TimeoutExpired):
        return "The sandbox run timed out"
    if isinstance(error, (FileNotFoundError, subprocess.CalledProcessError)) and stage == "sandbox":
        return ("The Docker sandbox could not start. Make sure Docker is running and the "
                "decoybox-sandbox image is built.")
    if isinstance(error, RuntimeError) and stage == "download":
        return str(error)
    return "Analysis failed unexpectedly. Details are in the server log."


def run_job(j):
    source = "sample" if j["sample"] else "pypi"
    try:
        with tempfile.TemporaryDirectory() as tmp:
            path = (SAMPLES / f"{j['name']}-0.1.tar.gz" if j["sample"]
                    else downloader.download(j["name"], j["version"], tmp))
            result = analyse(path, name=j["name"], version=j["version"],
                             on_stage=lambda s: j.update(stage=s))
        result["source"] = source
        j["verdict"] = result["verdict"]
        j["scan_id"] = report.save(result)
        j["state"] = "done"
    except Exception as e:
        log.exception("scan %s failed", j["id"])
        j["error"] = explain(e, j["stage"])
        j["scan_id"] = report.save({
            "package": f"{j['name']}-{j['version']}", "name": j["name"], "version": j["version"],
            "source": source, "verdict": "ERROR", "error": j["error"], "failed_stage": j["stage"]})
        j["state"] = "failed"
    j["finished"] = time.time()


@router.post("/scans", status_code=202)
def start_scan(req: ScanRequest):
    global job
    if req.sample:
        if req.sample not in samples():
            raise HTTPException(422, "Unknown sample")
        name, version = req.sample, "0.1"
    else:
        name, version = (req.name or "").strip(), (req.version or "").strip()
        if not NAME.fullmatch(name):
            raise HTTPException(422, "Enter a valid package name (letters, digits, . _ -)")
        if not VERSION.fullmatch(version):
            raise HTTPException(422, "Enter a valid version, for example 1.16.0")
    with lock:
        if job and job["state"] == "running":
            raise HTTPException(409, "A scan is already running. Wait for it to finish.")
        job = {"id": uuid.uuid4().hex[:8], "name": name, "version": version,
               "sample": bool(req.sample), "state": "running", "stage": "download",
               "started": time.time(), "finished": None, "scan_id": None,
               "verdict": None, "error": None}
        threading.Thread(target=run_job, args=(job,), daemon=True).start()
        return dict(job)


@router.get("/jobs/current")
def current_job():
    return dict(job) if job else None


@router.get("/status")
def status():
    try:
        ready = subprocess.run(["docker", "image", "inspect", sandbox.IMAGE],
                               capture_output=True, timeout=10).returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        ready = False
    return {"sandbox": ready, "samples": samples()}
