"""Static baseline: a few AST rules. It reads the code and never runs it."""
import ast
import tarfile
import zipfile

NETWORK = {"socket", "urllib.request", "http.client", "requests", "httpx"}
SECRET_HINTS = (".aws/credentials", ".netrc", "id_rsa", "API_KEY", "SECRET", "DATABASE_URL")


def _sources(archive):
    """Yield (filename, source) from a wheel/zip or .tar.gz without extracting to disk."""
    if zipfile.is_zipfile(archive):
        with zipfile.ZipFile(archive) as z:
            for name in z.namelist():
                if name.endswith(".py"):
                    yield name, z.read(name)
    else:
        with tarfile.open(archive) as t:
            for member in t.getmembers():
                if member.isfile() and member.name.endswith(".py"):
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
        except (SyntaxError, ValueError):
            continue
        hits = list(_rules(tree))
        findings += [{"file": name, "line": line, "rule": rule} for rule, line in hits]
        rules = {r for r, _ in hits}
        # Flag only suspicious COMBINATIONS in one file, to limit false positives.
        if "dynamic-code" in rules and "network" in rules:
            flagged = True
        if "network" in rules and rules & {"env-access", "secret-reference"}:
            flagged = True
    return {"flagged": flagged, "findings": findings}
