"""Host side: start the tripwire and the sandbox on a Docker network with no internet."""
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


def _docker(*args, check=True, timeout=60):
    return subprocess.run(["docker", *args], check=check, timeout=timeout,
                          capture_output=True, text=True)


def run(package_path, decoys, wait=10):
    tag = uuid.uuid4().hex[:8]
    net, trip, box = f"db-net-{tag}", f"db-trip-{tag}", f"db-box-{tag}"
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        logs, pkg, home = tmp / "logs", tmp / "pkg", tmp / "home"
        for d in (logs, pkg, home):
            d.mkdir()
        logs.chmod(0o777)          # the container user must be able to write here
        decoy_mod.write_files(decoys, home)
        for p in [tmp, pkg, home, *home.rglob("*")]:
            p.chmod(0o755 if p.is_dir() else 0o644)
        shutil.copy(package_path, pkg / Path(package_path).name)
        (pkg / Path(package_path).name).chmod(0o644)
        try:
            # --internal means containers on this network cannot reach the internet.
            _docker("network", "create", "--internal", net)
            _docker("run", "-d", "--name", trip, "--network", net,
                    "--network-alias", "tripwire", "-v", f"{logs}:/logs",
                    IMAGE, "python", "/opt/tripwire.py", "/logs/events.jsonl")
            time.sleep(2)

            args = ["run", "--name", box, "--network", net,
                    "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
                    "--memory", "512m", "--cpus", "1", "--pids-limit", "128",
                    "-v", f"{pkg}:/pkg:ro"]
            for d in decoys:       # mount each decoy file into the fake home folder
                if d["kind"] == "file":
                    args += ["-v", f"{home / d['location']}:{HOME}/{d['location']}:ro"]
            env = decoy_mod.env_vars(decoys)
            env.update({k: "http://tripwire:8080" for k in
                        ("HTTP_PROXY", "HTTPS_PROXY", "http_proxy", "https_proxy")})
            env["DECOYBOX_LAB"] = "1"   # lets OUR test samples run (see samples/)
            for key, value in env.items():
                args += ["-e", f"{key}={value}"]
            args += [IMAGE, "python", "/opt/runner.py",
                     f"/pkg/{Path(package_path).name}", str(wait)]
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
