# Command-line entry point and the full analysis pipeline.
# Usage: python -m decoybox.cli --file pkg.tar.gz   or   --name six --version 1.16.0
# analyse() plants fresh decoys, runs the static scan, runs the sandbox, then looks for theft.
# The web dashboard calls analyse() too, so both produce exactly the same report.
# Each result is saved to the scan history and printed as a plain-text report.
import argparse
import tempfile
import time
from pathlib import Path

from . import decoys, detector, downloader, report, sandbox, static_scan


def analyse(path, wait=10, name=None, version=None, on_stage=lambda stage: None):
    start = time.time()
    items = decoys.generate()
    on_stage("static")
    static = static_scan.scan(path)
    on_stage("sandbox")
    run = sandbox.run(path, items, wait)
    on_stage("detect")
    leaks = detector.find_leaks(run["events"], items)
    reads = detector.find_file_reads(run["trace"], items, sandbox.HOME)
    result = {"package": Path(path).name, "name": name, "version": version, "wait": wait,
              "status": run["status"], "leaks": leaks, "reads": reads, "events": run["events"],
              "static": static, "seconds": time.time() - start,
              "decoys": [{k: d[k] for k in ("id", "name", "kind", "location")} for d in items]}
    result["verdict"], result["reasons"] = report.judge(run["status"], leaks, reads,
                                                        run["events"], static)
    return result


def main():
    p = argparse.ArgumentParser(description="DecoyBox package analyser")
    p.add_argument("--file")
    p.add_argument("--name")
    p.add_argument("--version")
    p.add_argument("--wait", type=int, default=10, help="seconds to wait after import")
    a = p.parse_args()
    if not a.file and not (a.name and a.version):
        p.error("give --file, or both --name and --version")
    with tempfile.TemporaryDirectory() as tmp:
        path = a.file or downloader.download(a.name, a.version, tmp)
        result = analyse(path, a.wait, a.name, a.version)
    result["source"] = "pypi" if a.name else "file"
    report.save(result)
    print(report.to_text(result))


if __name__ == "__main__":
    main()
