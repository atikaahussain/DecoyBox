# DecoyBox (starter draft)

## Setup (Linux, or Windows with WSL2 + Docker Desktop; Python 3.12+)
    python -m pip install pytest
    python -m pytest -q                      # no Docker needed (runs only our own samples)
    docker build -t decoybox-sandbox -f docker/Dockerfile .
    python samples/build.py
    python -m decoybox.cli --file samples/dist/direct-0.1.tar.gz
    python -m decoybox.cli --name six --version 1.16.0
    python -m tests.evaluate

## Flow
cli -> downloader -> decoys -> static_scan + sandbox (runner + tripwire) -> detector -> report/SQLite

## Verdicts
BLOCK: a decoy was sent out. WARN: decoy file read, any network request, or static flag.
INCONCLUSIVE: did not install or import. ALLOW: ran, and nothing was observed (not proof of safety).

## Known limitations
- HTTPS content is not decrypted (CONNECT is logged, giving WARN). mitmproxy would be needed.
- Only traffic that uses the HTTP proxy is captured. Raw sockets and DNS fail or go unlogged.
- Environment variable reads are not observed, only the sending of their values.
- The package runs as the same user as the runner, so it could tamper with traces or results.
- Dependencies are not installed (--no-deps). Only module import is exercised, not functions.
- Reversed, encrypted, compressed or split secrets are missed, as are date triggers and sandbox checks.
- Docker is not a perfect security boundary. Do NOT test real malware. Use a VM if possible.

## TODO
- [ ] Web dashboard (FastAPI) reading decoybox.db
- [ ] HTML report
- [ ] Architecture document and security analysis
