"""Usage:
  python -m decoybox.cli --file samples/dist/direct-0.1.tar.gz
  python -m decoybox.cli --name six --version 1.16.0
"""
import argparse
import tempfile
import time
from pathlib import Path

from . import decoys, detector, downloader, report, sandbox, static_scan


def analyse(path, wait=10):
    start = time.time()
    items = decoys.generate()
    static = static_scan.scan(path)
    run = sandbox.run(path, items, wait)
    leaks = detector.find_leaks(run["events"], items)
    reads = detector.find_file_reads(run["trace"], items, sandbox.HOME)
    result = {"package": Path(path).name, "status": run["status"], "leaks": leaks,
              "reads": reads, "events": run["events"], "static": static,
              "seconds": time.time() - start}
    result["verdict"] = report.verdict(run["status"], leaks, reads, run["events"], static)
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
        result = analyse(path, a.wait)
    report.save(result)
    print(report.to_text(result))


if __name__ == "__main__":
    main()
