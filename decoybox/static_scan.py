# Static scan: reads the package's Python code without ever running it.
# Four simple rules: network imports, environment access, secret-looking strings, exec/eval.
# A file is flagged only when risky rules appear together (network plus secrets or exec).
# Archives are read in memory and never extracted; .py files over 1 MB are skipped.
# It is a baseline only: code that builds names at run time can slip past it.
import ast
import tarfile
import zipfile

NETWORK = {"socket", "urllib.request", "http.client", "requests", "httpx"}
SECRET_HINTS = (".aws/credentials", ".netrc", "id_rsa", "API_KEY", "SECRET", "DATABASE_URL")
MAX_FILE = 1_000_000


def _sources(archive):
    if zipfile.is_zipfile(archive):
        with zipfile.ZipFile(archive) as z:
            for info in z.infolist():
                if info.filename.endswith(".py") and info.file_size <= MAX_FILE:
                    yield info.filename, z.read(info)
    else:
        with tarfile.open(archive) as t:
            for member in t.getmembers():
                if member.isfile() and member.name.endswith(".py") and member.size <= MAX_FILE:
                    yield member.name, t.extractfile(member).read()


def _rules(tree):
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            if any(a.name in NETWORK for a in node.names):
                yield "network", node.lineno
        elif isinstance(node, ast.ImportFrom):
            full = {node.module} | {f"{node.module}.{a.name}" for a in node.names}
            if full & NETWORK:
                yield "network", node.lineno
        elif isinstance(node, ast.Attribute):
            if node.attr in ("environ", "getenv") and getattr(node.value, "id", "") == "os":
                yield "env-access", node.lineno
        elif isinstance(node, ast.Constant) and isinstance(node.value, str):
            if any(h in node.value for h in SECRET_HINTS):
                yield "secret-reference", node.lineno
        elif isinstance(node, ast.Call):
            if getattr(node.func, "id", "") in ("exec", "eval"):
                yield "dynamic-code", node.lineno


def scan(archive):
    findings, flagged = [], False
    for name, source in _sources(archive):
        try:
            tree = ast.parse(source)
        except (SyntaxError, ValueError, RecursionError):
            continue
        hits = list(_rules(tree))
        findings += [{"file": name, "line": line, "rule": rule} for rule, line in hits]
        rules = {r for r, _ in hits}
        if "dynamic-code" in rules and "network" in rules:
            flagged = True
        if "network" in rules and rules & {"env-access", "secret-reference"}:
            flagged = True
    return {"flagged": flagged, "findings": findings}
