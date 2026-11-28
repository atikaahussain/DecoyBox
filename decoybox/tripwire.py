# The fake internet: an HTTP proxy that every request from the sandbox goes through.
# It answers 'ok' to any plain HTTP request and logs it as one JSON line.
# HTTPS cannot be read without breaking encryption, so it logs the destination and refuses.
# It runs in its own container next to the sandbox; it uses the standard library only.
# The log it writes is what the detector searches for stolen decoys.
import json
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


def make_server(log_path, host="0.0.0.0", port=8080):
    class Handler(BaseHTTPRequestHandler):
        timeout = 10

        def _log(self, body=b""):
            event = {"time": time.time(), "source_ip": self.client_address[0],
                     "method": self.command, "url": self.path,
                     "headers": dict(self.headers.items()),
                     "body": body.decode("latin-1")}
            with open(log_path, "a") as f:
                f.write(json.dumps(event) + "\n")

        def _handle(self):
            try:
                length = int(self.headers.get("Content-Length") or 0)
            except ValueError:
                length = 0
            self._log(self.rfile.read(min(max(length, 0), 1_000_000)))
            self.send_response(200)
            self.send_header("Content-Length", "2")
            self.end_headers()
            self.wfile.write(b"ok")

        do_GET = do_POST = do_PUT = do_PATCH = _handle

        def do_CONNECT(self):
            self._log()
            self.send_error(403, "HTTPS blocked by sandbox")

        def log_message(self, *args):
            pass

    return ThreadingHTTPServer((host, port), Handler)


if __name__ == "__main__":
    make_server(sys.argv[1]).serve_forever()
