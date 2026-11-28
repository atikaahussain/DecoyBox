# Read-only API for the dashboard: scan history, one full report, a JSON download, the overview.
# Everything comes from the SQLite history written by report.save().
# Stored scans never change, so each one is parsed once and kept as a small in-memory digest.
# The overview adds every digest up: verdicts, decoys taken, hosts contacted, recent activity.
# Nothing here starts work or changes data; scans are started in web.py.
import json
from urllib.parse import urlsplit

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from . import report

router = APIRouter(prefix="/api")
_digests = {}


def host_of(url):
    return (urlsplit(url).hostname if "://" in url else url.rsplit(":", 1)[0]) or url


def _digest(r):
    return {"name": r.get("name"), "version": r.get("version"), "source": r.get("source"),
            "seconds": r.get("seconds"), "error": r.get("error"), "decoys": r.get("decoys", []),
            "leaks": r.get("leaks", []), "reads": r.get("reads", []),
            "events": [{"time": e["time"], "url": e["url"]} for e in r.get("events", [])],
            "static_flagged": r.get("static", {}).get("flagged", False),
            "reason": (r.get("reasons") or [{"text": ""}])[0]["text"]}


def _rows(order="DESC", limit=-1):
    con = report.connect()
    rows = con.execute(f"SELECT id, time, package, verdict FROM scans ORDER BY id {order} LIMIT ?",
                       (limit,)).fetchall()
    key = str(report.DB)
    missing = [r[0] for r in rows if (key, r[0]) not in _digests]
    for i in range(0, len(missing), 500):
        part = missing[i:i + 500]
        sql = f"SELECT id, report FROM scans WHERE id IN ({','.join('?' * len(part))})"
        for id, data in con.execute(sql, part):
            _digests[(key, id)] = _digest(json.loads(data))
    con.close()
    return [(id, t, pkg, verdict, _digests[(key, id)]) for id, t, pkg, verdict in rows]


def _fetch(scan_id):
    con = report.connect()
    row = con.execute("SELECT id, time, report FROM scans WHERE id = ?", (scan_id,)).fetchone()
    con.close()
    if not row:
        raise HTTPException(404, "Scan not found")
    return {**json.loads(row[2]), "id": row[0], "time": row[1]}


@router.get("/scans")
def list_scans():
    return [{"id": id, "time": t, "package": pkg, "verdict": verdict, "name": d["name"],
             "version": d["version"], "source": d["source"], "leaks": len(d["leaks"]),
             "reads": len(d["reads"]), "requests": len(d["events"]),
             "static_flagged": d["static_flagged"], "seconds": d["seconds"], "error": d["error"]}
            for id, t, pkg, verdict, d in _rows(limit=500)]


@router.get("/scans/{scan_id}")
def get_scan(scan_id: int):
    return _fetch(scan_id)


@router.get("/scans/{scan_id}/download")
def download_scan(scan_id: int):
    scan = _fetch(scan_id)
    return Response(json.dumps(scan, indent=2), media_type="application/json", headers={
        "Content-Disposition": f'attachment; filename="decoybox-scan-{scan["id"]}.json"'})


@router.get("/overview")
def overview():
    rows = _rows(order="ASC")
    verdicts, decoys, hosts, paths, activity, timeline = {}, {}, {}, {}, [], []

    def decoy(name, kind):
        return decoys.setdefault(name, {"name": name, "kind": kind, "planted": 0, "opened": 0, "sent": 0})

    for id, t, pkg, verdict, d in rows:
        label = f"{d['name']} {d['version']}" if d["name"] else pkg
        verdicts[verdict] = verdicts.get(verdict, 0) + 1
        timeline.append({"id": id, "time": t, "verdict": verdict, "seconds": d["seconds"], "label": label})
        leaked = {(l["time"], l["destination"]) for l in d["leaks"]}
        for x in d["decoys"]:
            decoy(x["name"], x["kind"])["planted"] += 1
        for x in d["reads"]:
            decoy(x["decoy"], "file")["opened"] += 1
        for l in d["leaks"]:
            decoy(l["decoy"], "env")["sent"] += 1
            activity.append({"scan_id": id, "time": l["time"], "kind": "leak", "label": label,
                             "text": f"{l['decoy']} sent to {host_of(l['destination'])}"})
        for e in d["events"]:
            host, leak = host_of(e["url"]), (e["time"], e["url"]) in leaked
            for item in (hosts.setdefault(host, {"host": host, "requests": 0, "leaks": 0}),
                         paths.setdefault((label, host), {"label": label, "host": host, "requests": 0, "leaks": 0})):
                item["requests"] += 1
                item["leaks"] += leak
        if verdict == "ERROR":
            text = d["error"] or "Analysis failed"
        elif d["leaks"]:
            continue
        else:
            text = "Nothing observed during the run" if verdict == "ALLOW" else (d["reason"] or verdict.title())
        activity.append({"scan_id": id, "time": t, "kind": verdict.lower(), "label": label, "text": text})

    return {"total": len(rows), "verdicts": verdicts,
            "decoys": sorted(decoys.values(), key=lambda x: (-x["sent"], -x["opened"], x["name"])),
            "hosts": sorted(hosts.values(), key=lambda h: (-h["leaks"], -h["requests"], h["host"])),
            "paths": list(paths.values()), "timeline": timeline[-60:],
            "activity": sorted(activity, key=lambda a: -a["time"])[:12]}
