# Looks for the planted decoys in what the sandbox recorded.
# find_leaks searches every captured request: URL, headers and body.
# It also tries simple decodings (URL, base64, hex), so lightly hidden secrets are still found.
# find_file_reads checks the strace log for successful opens of the decoy files.
# Reversed, encrypted or split secrets are not detected; that is a known limit.
import base64
import binascii
import json
import re
from urllib.parse import unquote_plus


def _views(text):
    yield "plain", text
    url_decoded = unquote_plus(text)
    yield "url-encoded", url_decoded
    for source in (text, url_decoded):
        for chunk in re.findall(r"[A-Za-z0-9+/_-]{16,}={0,2}", source):
            for part in {chunk, *chunk.split("/")}:
                data = part.rstrip("=").replace("-", "+").replace("_", "/")
                try:
                    raw = base64.b64decode(data + "=" * (-len(data) % 4))
                    yield "base64", raw.decode("latin-1")
                except (binascii.Error, ValueError):
                    pass
        for chunk in re.findall(r"(?:[0-9a-fA-F]{2}){16,}", source):
            yield "hex", bytes.fromhex(chunk).decode("latin-1")


def find_leaks(events, decoys):
    leaks = []
    for event in events:
        text = "\n".join([event["url"], json.dumps(event["headers"]), event["body"]])
        found = {}
        for encoding, view in _views(text):
            for d in decoys:
                if d["secret"] in view:
                    found.setdefault(d["id"], (d, encoding))
        for d, encoding in found.values():
            leaks.append({"decoy_id": d["id"], "decoy": d["name"], "encoding": encoding,
                          "time": event["time"], "destination": event["url"]})
    return leaks


def find_file_reads(trace_text, decoys, home):
    reads = []
    for d in decoys:
        if d["kind"] != "file":
            continue
        pattern = re.escape(f'"{home}/{d["location"]}"') + r".*\)\s+=\s+\d+"
        if re.search(pattern, trace_text):
            reads.append({"decoy_id": d["id"], "decoy": d["name"], "path": d["location"]})
    return reads
