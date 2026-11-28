# Exports the local scan history into web/src/demo.json for the hosted read-only demo.
# Run it after scanning a few packages: python scripts/export_demo.py
# It reuses the dashboard's own API functions, so the demo shows exactly what the app would.
# The fake credentials inside captured requests are worthless decoys, so they are safe to publish.
# Then build the demo with: cd web && npm run build:demo
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from decoybox import views  # noqa: E402

scans = views.list_scans()
data = {"scans": scans, "reports": {str(s["id"]): views.get_scan(s["id"]) for s in scans},
        "overview": views.overview()}
out = ROOT / "web" / "src" / "demo.json"
out.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
print(f"Wrote {len(scans)} scans to {out.relative_to(ROOT)}")
