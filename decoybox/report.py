# Decides the verdict for a scan and stores every scan in a local SQLite database.
# BLOCK: a fake credential left the sandbox. WARN: something suspicious, no theft proven.
# INCONCLUSIVE: the package never ran. ALLOW: nothing seen, which is not proof of safety.
# judge() also returns plain-language reasons that the dashboard shows under the verdict.
# to_text() is the command-line report; save() and connect() handle the database file.
import json
import sqlite3
import time
from pathlib import Path

DB = Path(__file__).resolve().parent.parent / "decoybox.db"


def judge(status, leaks, reads, events, static):
    reasons = []
    if leaks:
        names = ", ".join(sorted({l["decoy"] for l in leaks}))
        reasons.append({"level": "block", "text": f"Decoy credential sent out of the sandbox: {names}"})
    if reads:
        paths = ", ".join(r["path"] for r in reads)
        reasons.append({"level": "warn", "text": f"Decoy credential file opened: {paths}"})
    if events:
        text = f"{len(events)} outbound network request(s) attempted"
        https = sum(e["method"] == "CONNECT" for e in events)
        if https:
            text += f", {https} over HTTPS (content not visible)"
        reasons.append({"level": "warn", "text": text})
    if static["flagged"]:
        reasons.append({"level": "warn", "text": "Static scan found network access combined with "
                        "credential access or dynamic code in the same file"})
    if not status["installed"]:
        reasons.append({"level": "info", "text": "Package did not install, so its code was not exercised"})
    elif not status["imported"]:
        reasons.append({"level": "info", "text": "Package installed but could not be imported"})

    if leaks:
        return "BLOCK", reasons
    if reads or events or static["flagged"]:
        return "WARN", reasons
    if not (status["installed"] and status["imported"]):
        return "INCONCLUSIVE", reasons
    reasons.append({"level": "info", "text": "Installed and imported with no decoy access, network "
                    "request or static flag observed. This is not proof of safety."})
    return "ALLOW", reasons


def verdict(status, leaks, reads, events, static):
    return judge(status, leaks, reads, events, static)[0]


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


def connect(db=None):
    con = sqlite3.connect(db or DB)
    con.execute("CREATE TABLE IF NOT EXISTS scans (id INTEGER PRIMARY KEY, "
                "time REAL, package TEXT, verdict TEXT, report TEXT)")
    return con


def save(result, db=None):
    con = connect(db)
    with con:
        cur = con.execute("INSERT INTO scans (time, package, verdict, report) VALUES (?,?,?,?)",
                          (time.time(), result["package"], result["verdict"], json.dumps(result)))
    con.close()
    return cur.lastrowid
