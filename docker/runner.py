"""Runs INSIDE the sandbox: install the package, import it, wait, save the status."""
import json
import subprocess
import sys
import time
from importlib.metadata import distributions
from pathlib import Path

package, wait = sys.argv[1], int(sys.argv[2])
site = "/tmp/site"


def traced(label, cmd, env_extra=None):
    """Run a command under strace so that file opens are logged."""
    import os
    full = ["strace", "-f", "-e", "trace=open,openat,openat2", "-s", "300",
            "-o", f"/tmp/{label}.trace", *cmd]
    try:
        p = subprocess.run(full, timeout=90, capture_output=True, text=True,
                           env={**os.environ, **(env_extra or {})})
        return p.returncode == 0, p.stderr[-1500:]
    except subprocess.TimeoutExpired:
        return False, "timeout"


status = {"installed": False, "imported": False, "errors": ""}
status["installed"], err = traced("install", [
    sys.executable, "-m", "pip", "install", "--no-deps", "--no-index",
    "--no-build-isolation", "--no-cache-dir", "--disable-pip-version-check",
    "--target", site, package])
status["errors"] += "" if status["installed"] else err

if status["installed"]:
    modules = set()
    for dist in distributions(path=[site]):
        for f in dist.files or []:
            top = f.parts[0]
            if len(f.parts) > 1 and top.isidentifier() and f.name == "__init__.py":
                modules.add(top)
            elif len(f.parts) == 1 and f.suffix == ".py":
                modules.add(f.stem)
    # Sleep inside the same process so that background threads get time to run.
    code = ("import importlib,sys,time\n"
            "for m in sys.argv[2:]: importlib.import_module(m)\n"
            "time.sleep(int(sys.argv[1]))")
    if modules:
        status["imported"], err = traced(
            "import", [sys.executable, "-c", code, str(wait), *sorted(modules)],
            {"PYTHONPATH": site})
        status["errors"] += "" if status["imported"] else err

# Hand results to the host through stdout (last line).
traces = "".join(p.read_text(errors="replace") for p in Path("/tmp").glob("*.trace"))
lines = [l for l in traces.splitlines() if "/home/victim/" in l]
print("RESULT:" + json.dumps({"status": status, "trace": "\n".join(lines)}))
