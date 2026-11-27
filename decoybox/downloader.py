"""Downloads a package file straight from PyPI. Deliberately does NOT use pip,
because pip can run a source package's code on your own machine."""
import hashlib
import json
from pathlib import Path
from urllib.parse import quote
from urllib.request import urlopen


def download(name, version, dest):
    url = f"https://pypi.org/pypi/{quote(name, safe='')}/{quote(version, safe='')}/json"
    with urlopen(url, timeout=30) as r:
        files = json.load(r)["urls"]
    pure = [f for f in files if f["filename"].endswith("-none-any.whl")]
    sdist = [f for f in files if f["packagetype"] == "sdist"]
    if not (pure or sdist):
        raise RuntimeError("No pure-Python wheel or source package for this version")
    chosen = (pure or sdist)[0]
    with urlopen(chosen["url"], timeout=60) as r:
        data = r.read()
    if hashlib.sha256(data).hexdigest() != chosen["digests"]["sha256"]:
        raise RuntimeError("SHA-256 mismatch")
    path = Path(dest) / Path(chosen["filename"]).name
    path.write_bytes(data)
    return path
