# The local dashboard server. Run: python -m uvicorn decoybox.web:app --host 127.0.0.1 --port 8000
# On start it removes sandbox containers left over from an interrupted run.
# Safety: only local hosts are accepted, other websites cannot post to it, and strict
# security headers (including a Content-Security-Policy) go on every response.
# Routes live in jobs.py (start and follow scans) and views.py (history and overview).
import logging
import subprocess
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import jobs, sandbox, views

WEB_DIST = Path(__file__).resolve().parent.parent / "web" / "dist"
LOCAL = ["127.0.0.1", "localhost"]
HEADERS = {
    "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; "
    "img-src 'self' data:; font-src 'self'; connect-src 'self' https://pypi.org https://files.pythonhosted.org https://registry.npmjs.org https://api.osv.dev; object-src 'none'; "
    "base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
}
log = logging.getLogger("decoybox")


@asynccontextmanager
async def lifespan(_app):
    try:
        sandbox.cleanup()
    except (OSError, subprocess.SubprocessError):
        log.warning("Docker not reachable; skipped cleanup of leftover sandboxes")
    yield


app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=LOCAL)
app.include_router(jobs.router)
app.include_router(views.router)


@app.middleware("http")
async def guard(request: Request, call_next):
    origin = request.headers.get("origin")
    if request.method not in ("GET", "HEAD") and origin and urlsplit(origin).hostname not in LOCAL:
        response = JSONResponse({"detail": "Cross-origin request refused"}, 403)
    else:
        response = await call_next(request)
    response.headers.update(HEADERS)
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


if WEB_DIST.exists():
    app.mount("/", StaticFiles(directory=WEB_DIST, html=True), name="web")
