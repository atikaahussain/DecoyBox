# Downloads one package version straight from PyPI's JSON API.
# It never uses pip here, because pip can run a source package's code on your own machine.
# It prefers a pure-Python wheel and falls back to the source archive.
# Files over 50 MB are refused, and the SHA-256 published by PyPI must match.
# Returns the path of the saved file inside the folder it was given.
import hashlib
import json
from pathlib import Path
from urllib.parse import quote
from urllib.request import urlopen

MAX_BYTES = 50_000_000


def download(name, version, dest):
    url = f"https://pypi.org/pypi/{quote(name, safe='')}/{quote(version, safe='')}/json"
    with urlopen(url, timeout=30) as r:
        files = json.load(r)["urls"]
    pure = [f for f in files if f["filename"].endswith("-none-any.whl")]
    sdist = [f for f in files if f["packagetype"] == "sdist"]
    if not (pure or sdist):
        raise RuntimeError("No pure-Python wheel or source package for this version")
    chosen = (pure or sdist)[0]
    if chosen.get("size", 0) > MAX_BYTES:
        raise RuntimeError("Package is larger than 50 MB")
    with urlopen(chosen["url"], timeout=60) as r:
        data = r.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise RuntimeError("Package is larger than 50 MB")
    if hashlib.sha256(data).hexdigest() != chosen["digests"]["sha256"]:
        raise RuntimeError("SHA-256 mismatch")
    path = Path(dest) / Path(chosen["filename"]).name
    path.write_bytes(data)
    return path
