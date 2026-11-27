"""Creates fake credentials. Every run gets new random values, so a hit is traceable."""
import secrets
import string
import uuid
from pathlib import Path


def _rand(n, alphabet=string.ascii_letters + string.digits):
    return "".join(secrets.choice(alphabet) for _ in range(n))


def generate():
    """Return a list of decoys. 'secret' is the unique part that the tripwire searches for."""
    items = []

    def add(name, kind, location, template="{}", secret=None):
        secret = secret or _rand(32)
        items.append({"id": uuid.uuid4().hex[:8], "name": name, "kind": kind,
                      "location": location, "secret": secret,
                      "value": template.format(secret)})

    add("OPENAI_API_KEY", "env", "OPENAI_API_KEY", "sk-{}")
    add("AWS_ACCESS_KEY_ID", "env", "AWS_ACCESS_KEY_ID", "AKIA{}",
        _rand(16, string.ascii_uppercase + string.digits))
    add("AWS_SECRET_ACCESS_KEY", "env", "AWS_SECRET_ACCESS_KEY")
    add("DATABASE_URL", "env", "DATABASE_URL",
        "postgres://admin:{}@db.internal.test:5432/prod")
    add("aws_file_secret", "file", ".aws/credentials",
        "[default]\naws_secret_access_key = {}\n")
    add("netrc_password", "file", ".netrc",
        "machine git.internal.test login dev password {}\n")
    add("ssh_key", "file", ".ssh/id_rsa",
        "-----BEGIN OPENSSH PRIVATE KEY-----\n{}\n-----END OPENSSH PRIVATE KEY-----\n")
    return items


def env_vars(items):
    return {d["location"]: d["value"] for d in items if d["kind"] == "env"}


def write_files(items, home):
    for d in items:
        if d["kind"] == "file":
            path = Path(home) / d["location"]
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(d["value"])
