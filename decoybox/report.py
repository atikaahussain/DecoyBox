"""Verdict logic, text report and SQLite history."""
import json
import sqlite3
import time


def verdict(status, leaks, reads, events, static):
    if leaks:
        return "BLOCK"                      # strong evidence: a decoy left the sandbox
    if reads or events or static["flagged"]:
        return "WARN"                       # suspicious, but theft not proven
    if not (status["installed"] and status["imported"]):
        return "INCONCLUSIVE"               # it did not run, so we cannot call it safe
    return "ALLOW"


def to_text(r):
    out = [f"DecoyBox report: {r['package']}", f"Verdict: {r['verdict']}",
           f"Installed: {r['status']['installed']}  Imported: {r['status']['imported']}",
           f"Time: {r['seconds']:.1f}s", "", "Decoys sent out:"]
    for l in r["leaks"]:
        when = time.strftime("%Y-%m-%d %H:%M:%S", time.localtime(l["time"]))
        out.append(f"  {l['decoy']} (id {l['decoy_id']}, {l['encoding']}) at {when}"
                   f" -> {l['destination'][:100]!r}")
    if r["leaks"]:
        out.append("  MITRE ATT&CK: credential access (T1552.001 if from files),"
                   " exfiltration (T1041/T1048), delivery T1195.001")
    else:
        out.append("  none observed")
    out += ["", "Decoy files read:"]
    out += [f"  {x['path']}" for x in r["reads"]] or ["  none observed"]
    out += ["", "Network requests:"]
    out += [f"  {e['method']} {e['url'][:100]!r}" for e in r["events"]] or ["  none observed"]
    out += ["", f"Static baseline flagged: {r['static']['flagged']}"]
    out += [f"  {f['file']}:{f['line']} {f['rule']}" for f in r["static"]["findings"][:20]]
    if r["status"]["errors"]:
        out += ["", "Errors:", r["status"]["errors"]]
    return "\n".join(out)


def save(result, db="decoybox.db"):
    con = sqlite3.connect(db)
    with con:
        con.execute("CREATE TABLE IF NOT EXISTS scans (id INTEGER PRIMARY KEY, "
                    "time REAL, package TEXT, verdict TEXT, report TEXT)")
        con.execute("INSERT INTO scans (time, package, verdict, report) VALUES (?,?,?,?)",
                    (time.time(), result["package"], result["verdict"], json.dumps(result)))
    con.close()
