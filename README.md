<img src="docs/logo.svg" width="72" alt="DecoyBox logo">

# DecoyBox

Checks Python and npm packages for known malware, invented names and risky new releases, before you install them.

[![CI](https://github.com/atikaahussain/DecoyBox/actions/workflows/ci.yml/badge.svg)](https://github.com/atikaahussain/DecoyBox/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/python-3.12%2B-3776AB)
![Node](https://img.shields.io/badge/node-20%2B-339933)
![Docker](https://img.shields.io/badge/docker-optional-2496ED)

In 2026, trusted packages such as axios, lightning, agent-framework and pymilvus were hijacked to steal credentials, and AI assistants keep suggesting package names that do not exist. DecoyBox answers one question before you run an install command: is this safe enough to go ahead?

It has three tools, and two of them need nothing but a browser:

| | Check | Compare | Sandbox |
|---|---|---|---|
| What it does | Looks packages up in public records | Reads two releases and shows what the new one can do that the old one could not | Runs one package among fake credentials and watches for theft |
| Covers | PyPI and npm, a whole project at once | PyPI and npm, one package at a time | PyPI, one version at a time |
| Needs | A browser | A browser | Docker |
| Takes | Seconds | Seconds, longer for large packages | About 16 s |

## Check

Paste a `requirements.txt`, `pyproject.toml`, `uv.lock`, `poetry.lock`, `package.json` or `package-lock.json`, or an install command such as `pip install` or `npm install`.

| Result | Meaning |
|---|---|
| Do not install | This exact version is reported as malware |
| Look first | The name does not exist or is almost identical to a popular one, the release is under 7 days old or withdrawn, or it has known vulnerabilities |
| Not checked | A source could not be reached, so nothing is claimed |
| No known problem | Nothing on record. This is not proof of safety |

Where it can, it suggests a version that is over a week old with no malware report. Malware and vulnerability records come from [OSV.dev](https://osv.dev), release dates from PyPI and npm. The lookups run in your browser: only package names and versions are sent, and the pasted file never leaves it.

## Compare

Most attacks arrive as an update to a package you already trust. Type a name and Compare downloads the newest release and the one before it, checks both against the registry's checksum, and reads them in the browser. Nothing is installed or run.

It points out, with the exact new lines:

- new dependencies, install scripts, start-up hooks and compiled files
- code that now reads places where credentials are kept, or builds code while running
- network access, other programs or environment variables, when the older release had none

The Stay safe page shows how to set a 7-day waiting period in npm, pip, uv and pnpm, and what to do after installing a bad version.

A plain-language overview of the project is in [`docs/report.html`](docs/report.html). Download it and open it in a browser.

## How the sandbox works

1. **Download.** The package is fetched straight from PyPI and checked against its published SHA-256. It never runs on your machine.
2. **Static scan.** The source is read, not executed, and checked for risky combinations such as network access next to credential names or `exec`.
3. **Plant decoys.** Seven fake credentials are created for each run: four environment variables and three files such as `~/.aws/credentials`. Each value is random and traceable.
4. **Sandbox run.** The package is installed and imported in a container with no internet access and no extra privileges. All web traffic goes to a tripwire proxy that logs it, and `strace` records every file the package opens.
5. **Detect.** Captured requests are searched for the decoys, including URL-encoded, base64 and hex forms.
6. **Verdict.** The result and its reasons are saved to a local SQLite history.

| Verdict | Meaning |
|---|---|
| Blocked | A decoy credential left the sandbox |
| Suspicious | A decoy file was opened, a request was made, or the static scan flagged the code |
| Clean | Nothing suspicious was observed. This is not proof of safety |
| Inconclusive | The package did not install or import |

## Requirements

- Python 3.12 or later
- Node.js 20 or later (for the dashboard)
- Docker, for the sandbox only. On Windows, use Docker Desktop with WSL2

## Getting started

```bash
python -m pip install -r requirements.txt
docker build -t decoybox-sandbox -f docker/Dockerfile .   # sandbox only
```

### Dashboard

```bash
cd web && npm install && npm run build && cd ..
python -m uvicorn decoybox.web:app --host 127.0.0.1 --port 8000
```

Open http://127.0.0.1:8000. **Check packages** is the front page, **Compare releases** sits next to it, and **Dashboard** and **All scans** hold the sandbox results.

For frontend development, keep the server running and use `npm run dev` inside `web/`.

### Command line

```bash
python -m decoybox.cli --name six --version 1.16.0
python -m decoybox.cli --file samples/dist/direct-0.1.tar.gz
```

## Hosting it

The demo build is a static site that needs no server or Docker. Check, Compare and Stay safe work fully; the dashboard shows recorded scans.

```bash
python scripts/export_demo.py     # export the local scan history to web/src/demo.json
cd web && npm run build:demo      # static site in web/dist
```

To host it on Vercel, import the repository. `vercel.json` already sets the build command, output folder and security headers.

## Testing

```bash
python -m pytest -q          # sandbox engine and API, no Docker needed
npm --prefix web test        # Check and Compare, no network needed; Node.js 22.18 or later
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

The two attacks that are not caught use a reversed secret and a far-future date trigger. They are included on purpose to show the method's limits, and both are still marked Suspicious.

## Project structure

```
decoybox/   analysis engine and dashboard API
docker/     sandbox image and in-container runner
web/        React dashboard, built on shadcn/ui components (web/src/components/ui)
samples/    harmless test packages
tests/      unit tests, API tests and the evaluation
docs/       project report and logo
scripts/    demo data export and popular-name list
```

## Security

- The dashboard only listens on `127.0.0.1`, rejects requests from other origins, and sends a strict Content-Security-Policy.
- The page can only contact its own server, PyPI, its file host, npm and OSV.dev.
- Captured data is always shown as plain text, never rendered as HTML.
- Downloads are capped at 50 MB, and leftover sandbox containers are removed when the server starts.

## Limitations

**Check**

- It only knows what has been reported. A new attack shows as a recent release at most.
- Malware reports can be wrong, so every finding links to its record.
- It checks the packages you paste. Paste a lock file to include their dependencies. Names and dates are checked for the first 150 packages, malware reports for all.

**Compare**

- It searches text, so code that hides its purpose well enough can get past it.
- Compiled files cannot be read, and in minified files only abilities new to the package are reported.
- Releases over 25 MB are refused, and so are versions the registry has already removed.

**Sandbox**

- HTTPS contents are not decrypted. Only the destination is logged.
- Only traffic that goes through the HTTP proxy is captured. Raw sockets and DNS are not.
- Reading an environment variable is not observable, only sending its value.
- Dependencies are not installed, and only import is exercised.
- Reversed, encrypted or split secrets, date triggers and sandbox detection can evade it.
- Docker is not a perfect security boundary. Do not test real malware outside a virtual machine.
