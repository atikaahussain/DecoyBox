"""Runs every package in the list and prints the numbers for your report. Needs Docker."""
import csv
import tempfile

from decoybox import downloader
from decoybox.cli import analyse

SAMPLES = ["direct", "b64", "filesteal", "delayed", "installtime", "hidden",
           "reversed", "datebomb"]
# Intended to be pure-Python packages with no required dependencies.
BENIGN = [("six", "1.16.0"), ("idna", "3.7"), ("certifi", "2024.2.2"),
          ("toml", "0.10.2"), ("pyparsing", "3.1.2"), ("tabulate", "0.9.0"),
          ("packaging", "24.0"), ("sortedcontainers", "2.4.0")]

rows = []


def record(label, malicious, path):
    r = analyse(path)
    rows.append({"package": label, "malicious": malicious, "verdict": r["verdict"],
                 "sandbox_detected": bool(r["leaks"]),
                 "static_detected": r["static"]["flagged"],
                 "ran_ok": r["status"]["installed"] and r["status"]["imported"],
                 "seconds": round(r["seconds"], 1)})
    print(rows[-1])


for name in SAMPLES:
    record(name, True, f"samples/dist/{name}-0.1.tar.gz")
for name, version in BENIGN:
    with tempfile.TemporaryDirectory() as tmp:
        record(name, False, downloader.download(name, version, tmp))

with open("results.csv", "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=rows[0].keys())
    w.writeheader()
    w.writerows(rows)

bad = [r for r in rows if r["malicious"]]
good = [r for r in rows if not r["malicious"] and r["ran_ok"]]
for method in ("sandbox_detected", "static_detected"):
    print(f"{method}: detection {sum(r[method] for r in bad)}/{len(bad)}, "
          f"false positives {sum(r[method] for r in good)}/{len(good)}")
print("Runs that failed (check these):", [r["package"] for r in rows if not r["ran_ok"]])
print(f"Benign packages blocked or warned: "
      f"{sum(r['verdict'] in ('BLOCK', 'WARN') for r in good)}/{len(good)}")
print(f"Average time: {sum(r['seconds'] for r in rows) / len(rows):.1f}s")
