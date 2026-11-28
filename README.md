<img src="docs/logo.svg" width="72" alt="DecoyBox logo">

# DecoyBox

Detects Python packages that try to steal credentials, before you install them.

[![CI](https://github.com/atikaahussain/DecoyBox/actions/workflows/ci.yml/badge.svg)](https://github.com/atikaahussain/DecoyBox/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/python-3.12%2B-3776AB)
![Node](https://img.shields.io/badge/node-20%2B-339933)
![Docker](https://img.shields.io/badge/docker-required-2496ED)

DecoyBox runs a package inside a sealed Docker sandbox that is seeded with fake credentials, then watches whether the package opens them or tries to send them out. Every run produces a verdict with the evidence behind it.

A plain-language overview of the project is in [`docs/report.html`](docs/report.html). Download it and open it in a browser.

## How it works

1. **Download.** The package is fetched straight from PyPI and checked against its published SHA-256. It never runs on your machine.
2. **Static scan.** The source is read, not executed, and checked for risky combinations such as network access next to credential names or `exec`.
3. **Plant decoys.** Seven fake credentials are created for each run: four environment variables and three files such as `~/.aws/credentials`. Each value is random and traceable.
4. **Sandbox run.** The package is installed and imported in a container with no internet access and no extra privileges. All web traffic goes to a tripwire proxy that logs it, and `strace` records every file the package opens.
5. **Detect.** Captured requests are searched for the decoys, including URL-encoded, base64 and hex forms.
6. **Verdict.** The result and its reasons are saved to a local SQLite history.

| Verdict | Meaning |
|---|---|
| Block | A decoy credential left the sandbox |
| Warn | A decoy file was opened, a request was made, or the static scan flagged the code |
| Allow | Nothing suspicious was observed. This is not proof of safety |
| Inconclusive | The package did not install or import |

## Requirements

- Python 3.12 or later
- Node.js 20 or later (for the dashboard)
- Docker. On Windows, use Docker Desktop with WSL2

## Getting started

```bash
python -m pip install -r requirements.txt
docker build -t decoybox-sandbox -f docker/Dockerfile .
```

### Dashboard

```bash
cd web && npm install && npm run build && cd ..
python -m uvicorn decoybox.web:app --host 127.0.0.1 --port 8000
```

Open http://127.0.0.1:8000. The dashboard has three views:

- **Overview:** totals, outbound paths and recent activity
- **Scans:** a searchable history of every scan
- **Report:** the full evidence for one scan

For frontend development, keep the server running and use `npm run dev` inside `web/`.

### Command line

```bash
python -m decoybox.cli --name six --version 1.16.0
python -m decoybox.cli --file samples/dist/direct-0.1.tar.gz
```

## Read-only demo

The dashboard has a demo build that shows real scan results without a server or Docker, for public hosting.

```bash
python scripts/export_demo.py     # export the local scan history to web/src/demo.json
cd web && npm run build:demo      # static site in web/dist, scanning switched off
```

To host it on Vercel, import the repository. `vercel.json` already sets the build command, output folder and security headers.

## Testing

```bash
python -m pytest -q          # no Docker needed
python -m tests.evaluate     # real sandbox runs; needs Docker and internet
```

`samples/build.py` builds nine harmless packages that imitate real stealing techniques. They only act inside the sandbox, and they send data to a reserved `.test` domain that does not exist.

## Results

Sixteen sandbox runs, from `results.csv`:

| Measure | Result |
|---|---|
| Attack samples caught sending a secret | 6 of 8 |
| Popular PyPI packages wrongly flagged | 0 of 8 |
| Attack samples flagged by the static scan | 7 of 8 |
| Average time per scan | 16 s |

The two attacks that are not caught use a reversed secret and a far-future date trigger. They are included on purpose to show the method's limits, and both still receive Warn.

## Project structure

```
decoybox/   analysis engine and dashboard API
docker/     sandbox image and in-container runner
web/        React dashboard
samples/    harmless test packages
tests/      unit tests, API tests and the evaluation
docs/       project report and logo
scripts/    demo data export
```

## Security

- The dashboard only listens on `127.0.0.1`, rejects requests from other origins, and sends a strict Content-Security-Policy.
- Captured data is always shown as plain text, never rendered as HTML.
- Downloads are capped at 50 MB, and leftover sandbox containers are removed when the server starts.

## Limitations

- HTTPS contents are not decrypted. Only the destination is logged.
- Only traffic that goes through the HTTP proxy is captured. Raw sockets and DNS are not.
- Reading an environment variable is not observable, only sending its value.
- Dependencies are not installed, and only import is exercised.
- Reversed, encrypted or split secrets, date triggers and sandbox detection can evade it.
- Docker is not a perfect security boundary. Do not test real malware outside a virtual machine.
