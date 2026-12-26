# Refreshes web/src/check/known.json, the popular package names used to spot lookalike names.
# Run it now and then: python scripts/update_known.py
# PyPI names come from hugovk/top-pypi-packages, npm names from wooorm/npm-high-impact.
# It keeps the 5,000 most downloaded names of each registry, most popular first.
# Only names are stored, no code and no download numbers.
import json
import re
from pathlib import Path
from urllib.request import urlopen

PYPI = "https://hugovk.github.io/top-pypi-packages/top-pypi-packages.min.json"
NPM = "https://cdn.jsdelivr.net/npm/npm-high-impact/lib/top-download.js"
OUT = Path(__file__).resolve().parent.parent / "web" / "src" / "check" / "known.json"


def read(url):
    with urlopen(url, timeout=60) as r:
        return r.read().decode("utf-8")


pypi = [re.sub(r"[-_.]+", "-", row["project"]).lower() for row in json.loads(read(PYPI))["rows"]]
npm = re.findall(r"^\s*'([^']+)',?$", read(NPM), re.M)
if min(len(pypi), len(npm)) < 5000:
    raise SystemExit("A source returned too few names, so known.json was left unchanged")
OUT.write_text(json.dumps({"PyPI": pypi[:5000], "npm": npm[:5000]}, separators=(",", ":")), encoding="utf-8")
print(f"Wrote {OUT.name}: 5000 PyPI and 5000 npm names")
