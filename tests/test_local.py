"""Tests that need no Docker: detector, tripwire and static scanner."""
import json
import os
import subprocess
import sys
import tarfile
import threading
from pathlib import Path

import pytest

from decoybox import decoys, detector, static_scan, tripwire

ROOT = Path(__file__).parent.parent
DIST = ROOT / "samples" / "dist"


@pytest.fixture(scope="module", autouse=True)
def built():
    subprocess.run([sys.executable, str(ROOT / "samples" / "build.py")], check=True)


# Only OUR OWN harmless samples are run here. Never do this with a PyPI package.
@pytest.mark.parametrize("name,expected", [
    ("direct", True), ("b64", True), ("filesteal", True), ("delayed", True),
    ("hidden", True), ("reversed", False), ("datebomb", False), ("benign", False)])
def test_sample(tmp_path, name, expected):
    items = decoys.generate()
    decoys.write_files(items, tmp_path / "home")
    with tarfile.open(DIST / f"{name}-0.1.tar.gz") as t:
        t.extractall(tmp_path, filter="data")
    log = tmp_path / "events.jsonl"
    server = tripwire.make_server(log, "127.0.0.1", 0)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    proxy = f"http://127.0.0.1:{server.server_port}"
    env = {**decoys.env_vars(items), "HOME": str(tmp_path / "home"),
           "PATH": os.environ["PATH"], "DECOYBOX_LAB": "1",
           "http_proxy": proxy, "PYTHONPATH": str(tmp_path / f"{name}-0.1")}
    if "SYSTEMROOT" in os.environ:
        env["SYSTEMROOT"] = os.environ["SYSTEMROOT"]
    try:
        subprocess.run([sys.executable, "-c", f"import sample_{name}, time; time.sleep(7)"],
                       env=env, check=True, timeout=30)
    finally:
        server.shutdown()
        server.server_close()
    events = [json.loads(l) for l in log.read_text().splitlines()] if log.exists() else []
    assert bool(detector.find_leaks(events, items)) == expected


def test_file_read_parser():
    items = decoys.generate()
    ok = '7 openat(AT_FDCWD, "/home/victim/.netrc", O_RDONLY) = 3'
    failed = '7 openat(AT_FDCWD, "/home/victim/.ssh/id_rsa", O_RDONLY) = -1 ENOENT'
    found = detector.find_file_reads(ok + "\n" + failed, items, "/home/victim")
    assert [x["path"] for x in found] == [".netrc"]


def test_static_baseline():
    assert not static_scan.scan(DIST / "hidden-0.1.tar.gz")["flagged"]
    assert static_scan.scan(DIST / "direct-0.1.tar.gz")["flagged"]
    assert static_scan.scan(DIST / "installtime-0.1.tar.gz")["flagged"]
