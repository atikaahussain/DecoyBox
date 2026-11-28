# Runs one package inside Docker, on a private network with no internet access.
# A second container, the tripwire, poses as every website and logs each request it receives.
# Fake credential files are mounted read-only; fake env vars go in through a private env file.
# The package container has no extra privileges and limited memory, CPU and processes.
# Everything it creates is labelled, so cleanup() can remove leftovers from an interrupted run.
import json
import shutil
import subprocess
import tempfile
import time
import uuid
from pathlib import Path

from . import decoys as decoy_mod

IMAGE = "decoybox-sandbox"
HOME = "/home/victim"
PROXY = "http://tripwire:8080"
LABEL = "decoybox.sandbox"


def _docker(*args, check=True, timeout=60):
    return subprocess.run(["docker", *args], check=check, timeout=timeout,
                          capture_output=True, text=True)


def cleanup():
    for ids, remove in ((("container", "ls", "-aq"), ("rm", "-f")), (("network", "ls", "-q"), ("network", "rm"))):
        found = _docker(*ids, "--filter", f"label={LABEL}", check=False).stdout.split()
        if found:
            _docker(*remove, *found, check=False)


def _env_file(decoys, folder):
    env = decoy_mod.env_vars(decoys)
    env.update({k: PROXY for k in ("HTTP_PROXY", "HTTPS_PROXY", "http_proxy", "https_proxy")})
    env["DECOYBOX_LAB"] = "1"
    path = folder / "env"
    path.write_text("".join(f"{k}={v}\n" for k, v in env.items()))
    path.chmod(0o600)
    return path


def run(package_path, decoys, wait=10):
    tag = uuid.uuid4().hex[:8]
    net, trip, box = f"db-net-{tag}", f"db-trip-{tag}", f"db-box-{tag}"
    name = Path(package_path).name
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        logs, pkg, home, private = tmp / "logs", tmp / "pkg", tmp / "home", tmp / "private"
        for d in (logs, pkg, home, private):
            d.mkdir()
        logs.chmod(0o777)
        decoy_mod.write_files(decoys, home)
        for p in [tmp, pkg, home, *home.rglob("*")]:
            p.chmod(0o755 if p.is_dir() else 0o644)
        shutil.copy(package_path, pkg / name)
        (pkg / name).chmod(0o644)
        env_file = _env_file(decoys, private)
        try:
            _docker("network", "create", "--internal", "--label", LABEL, net)
            _docker("run", "-d", "--name", trip, "--network", net, "--label", LABEL,
                    "--network-alias", "tripwire", "-v", f"{logs}:/logs",
                    IMAGE, "python", "/opt/tripwire.py", "/logs/events.jsonl")
            time.sleep(2)
            args = ["run", "--name", box, "--network", net, "--label", LABEL, "--env-file", str(env_file),
                    "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
                    "--memory", "512m", "--cpus", "1", "--pids-limit", "128",
                    "-v", f"{pkg}:/pkg:ro"]
            for d in decoys:
                if d["kind"] == "file":
                    args += ["-v", f"{home / d['location']}:{HOME}/{d['location']}:ro"]
            args += [IMAGE, "python", "/opt/runner.py", f"/pkg/{name}", str(wait)]
            proc = _docker(*args, check=False, timeout=240 + wait)

            result = {"status": {"installed": False, "imported": False,
                                 "errors": proc.stderr[-1500:]}, "trace": ""}
            for line in proc.stdout.splitlines():
                if line.startswith("RESULT:"):
                    result = json.loads(line[7:])
            log = logs / "events.jsonl"
            result["events"] = ([json.loads(l) for l in log.read_text().splitlines()]
                                if log.exists() else [])
            return result
        finally:
            _docker("rm", "-f", box, trip, check=False)
            _docker("network", "rm", net, check=False)
