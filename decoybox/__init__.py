# DecoyBox: detects Python packages that try to steal credentials.
# It plants fake credentials in a sealed Docker sandbox and watches what the package does.
# cli.py runs one analysis; web.py, jobs.py and views.py serve the local dashboard.
# decoys, sandbox, tripwire and detector do the catching; report decides the verdict.
# This file only marks the folder as a Python package.
