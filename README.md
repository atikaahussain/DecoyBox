<img src="docs/logo.svg" width="56" alt="DecoyBox logo">

# DecoyBox

DecoyBox helps you decide whether to install a Python or npm package. Check public advisories, compare what changed between releases, or investigate what a Python package did during a local sandbox run.

[![CI](https://github.com/atikaahussain/DecoyBox/actions/workflows/ci.yml/badge.svg)](https://github.com/atikaahussain/DecoyBox/actions/workflows/ci.yml)

[Try the demo](#try-the-demo) · [Run locally](#run-locally) · [How it works](#how-it-works) · [Tests and evaluation](#tests-and-evaluation)

## What you can do

| Tool | Use it to | Runs in |
| --- | --- | --- |
| **Check packages** | Check package names, install commands, manifests, and lockfiles for known malware, reported vulnerabilities, and risky releases. | Browser · PyPI and npm |
| **Compare releases** | See changed files and review new behavior such as install scripts, credential access, or network calls. | Browser · PyPI and npm |
| **Sandbox** | Run one Python release with fake credentials and inspect its verdict, network attempts, and code findings. | Local Docker container · PyPI |
| **Stay safe** | Set a minimum release age in npm, pip, uv, or pnpm and find steps to take after a bad install. | Browser |

## Try the demo

The demo includes recorded sandbox scans. It only needs Node.js 22.18 or later.

```sh
npm --prefix web ci
npm --prefix web run dev -- --mode demo
```

Open [DecoyBox](http://127.0.0.1:5173/). For a short walkthrough:

1. Open [All scans](http://127.0.0.1:5173/#/scans) and select **Blocked**.
2. Open [scan #9](http://127.0.0.1:5173/#/scan/9). The verdict explains why the sandbox flagged the run. **Credentials** shows that the same fake credential was transmitted twice, and **Network** shows the corresponding requests.
3. Use the **All scans** breadcrumb to return to the list. The verdict filter, search, and sort are preserved.

![Recorded DecoyBox report showing a blocked verdict, key findings, and the fake credential's two transmissions](docs/blocked-scan.jpg)

## Run locally

You’ll need Python 3.12+ and Node.js 22.18+. Add Docker if you want to run new sandbox scans. On Windows, use Docker Desktop with WSL 2.

From the repository root, with a Python virtual environment active:

```sh
python -m pip install -r requirements.txt
npm --prefix web ci
npm --prefix web run build
python -m uvicorn decoybox.web:app --host 127.0.0.1 --port 8000
```

Open [the local app](http://127.0.0.1:8000/). To enable **New scan**, build the sandbox image from the repository root while Docker is running:

```sh
docker build -t decoybox-sandbox -f docker/Dockerfile .
```

You can also scan a Python release from the command line:

```sh
python -m decoybox.cli --name six --version 1.16.0
```

### Frontend development and hosting

- **Live development** — Run the Python API on port 8000 and `npm --prefix web run dev`. Vite forwards API requests to the local server.
- **Static hosting** — Run `npm --prefix web run build:demo` and serve `web/dist`. The repository includes [Vercel configuration](vercel.json) for this build. Demo mode uses recorded scans, and the browser-based Check and Compare tools still query their public sources.

## How it works

**Check packages** parses the input in your browser. The manifest stays there, and lookups use package details from the input. It combines registry metadata with [OSV](https://osv.dev/) records and shows warnings for issues such as lookalike names, newly published releases, or known vulnerabilities. A lockfile includes the exact versions it records.

**Compare releases** downloads the two selected distributions, verifies them against checksums published by the registry, and reads them in the browser. Findings link back to the changed lines where available. The comparison does not install or run the packages.

**Sandbox** downloads a selected Python distribution and checks it against the registry checksum. DecoyBox inspects the source, then installs and imports the package in a container with fake credentials. It records file access and traffic routed through its proxy, looks for transmitted decoy values, and stores the report in local SQLite history.

| Sandbox verdict | What it means |
| --- | --- |
| **Blocked** | The scan detected a fake credential in a captured outbound request. |
| **Suspicious** | The scan observed another signal, such as a credential file read, a network attempt, or flagged code. |
| **Clean** | The scan observed no suspicious activity during the run. |
| **Inconclusive** | The package could not be installed or imported. |
| **Failed** | The scan itself did not complete. |

## Limits and safe use

A clean scan or an empty advisory result is **not proof that a package is safe**.

- **Check** depends on registry metadata and reported issues. For large inputs, it checks name and release details for the first 150 packages and looks up malware reports across the full list.
- **Compare** examines package contents. Obfuscated or compiled behavior can escape the checks, and unavailable or oversized releases can’t be compared.
- **Sandbox** exercises install and import paths without installing dependencies. It can miss delayed behavior, traffic outside the HTTP proxy, and transformed decoy values. It does not decrypt HTTPS.
- The local server is intended for loopback use. Treat Docker as one layer of isolation and use the recorded demo or the project's built-in test samples for walkthroughs.

## Tests and evaluation

```sh
python -m pytest -q
npm --prefix web test
npm --prefix web run build
npm --prefix web run build:demo
```

These checks run without Docker. A separate 16-run evaluation detected transmitted decoys in **6 of 8 simulated theft samples**. The static scan flagged **7 of 8**, and all **8 comparison packages** received a clean verdict in those runs. Mean runtime was **16.3 seconds**. The sample is small and describes those runs only. [Evaluation data](results.csv) · [Project report](docs/report.html)

## Repository structure

| Path | Purpose |
| --- | --- |
| [`decoybox/`](decoybox/) | Analysis engine, CLI, and FastAPI server |
| [`docker/`](docker/) | Sandbox image and container runner |
| [`web/`](web/) | React UI, browser-based Check and Compare, and recorded demo data |
| [`samples/`](samples/) | Built-in fixtures for testing detection |
| [`tests/`](tests/) | Python tests and sandbox evaluation |
| [`scripts/`](scripts/) | Demo export and supporting scripts |
| [`docs/`](docs/) | Project report and documentation assets |
