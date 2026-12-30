"""Qwen Studio: chat with the AI models on this computer, through Ollama.

Only Python's standard library is needed.
Run:  python3 server.py   then open http://127.0.0.1:7700
"""
import json
import os
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PORT = int(os.environ.get("PORT", 7700))
OLLAMA = os.environ.get("OLLAMA_URL", "http://127.0.0.1:11434")
WEB = Path(__file__).resolve().parent / "web"
TYPES = {".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml"}
FILES = {"/" + f.name: f for f in WEB.iterdir() if f.suffix in TYPES}
FILES["/"] = WEB / "index.html"
HOSTS = {f"127.0.0.1:{PORT}", f"localhost:{PORT}"}
MAX_BODY = 60_000_000
OFFLINE = "Ollama is not running. Open the Ollama app, then try again."


def ollama(path, body=None, timeout=900):
    data = None if body is None else json.dumps(body).encode()
    return urllib.request.urlopen(urllib.request.Request(OLLAMA + path, data, {"Content-Type": "application/json"}), timeout=timeout)


def models():
    """Chat models, with what each can do. Embedding models can't chat, so they are left out."""
    with ollama("/api/tags", timeout=5) as r:
        found = json.load(r).get("models", [])
    out = []
    for m in found:
        try:
            with ollama("/api/show", {"model": m["name"]}, timeout=5) as r:
                can = json.load(r).get("capabilities") or []
        except (OSError, ValueError):
            can = []
        if "embedding" in can or "embed" in m["name"]:
            continue
        out.append({"name": m["name"], "size": m.get("size", 0), "vision": "vision" in can, "thinking": "thinking" in can})
    return sorted(out, key=lambda m: ("qwen" not in m["name"], m["name"]))


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, data, code=200, kind="application/json"):
        body = data if isinstance(data, bytes) else json.dumps(data).encode()
        self.send_response(code)
        self.send_header("Content-Type", kind + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def allowed(self):
        """Only this page may use the server, so other websites can't reach your models through it."""
        origin = self.headers.get("Origin")
        if self.headers.get("Host") in HOSTS and (origin is None or origin.removeprefix("http://") in HOSTS):
            return True
        self.reply({"error": "Not allowed"}, 403)
        return False

    def do_GET(self):
        if not self.allowed():
            return
        path = self.path.split("?")[0]
        if path == "/api/models":
            try:
                return self.reply({"models": models()})
            except (OSError, ValueError):
                return self.reply({"error": OFFLINE}, 503)
        file = FILES.get(path)
        if not file:
            return self.reply({"error": "Not found"}, 404)
        self.reply(file.read_bytes(), kind=TYPES[file.suffix])

    def do_POST(self):
        if not self.allowed():
            return
        if self.path != "/api/chat":
            return self.reply({"error": "Not found"}, 404)
        try:
            size = int(self.headers.get("Content-Length") or 0)
            if size > MAX_BODY:
                return self.reply({"error": "That is too much to send at once. Remove a file or start a new chat."}, 413)
            asked = json.loads(self.rfile.read(size))
            body = {k: asked[k] for k in ("model", "messages", "think", "options") if k in asked}
            body["stream"] = True
        except (ValueError, TypeError):
            return self.reply({"error": "Bad request"}, 400)
        try:
            answer = ollama("/api/chat", body)
        except urllib.error.HTTPError as e:
            try:
                message = json.load(e).get("error", "")
            except ValueError:
                message = ""
            return self.reply({"error": message or f"Ollama answered with error {e.code}"}, 502)
        except OSError:
            return self.reply({"error": OFFLINE}, 503)
        with answer:
            self.send_response(200)
            self.send_header("Content-Type", "application/x-ndjson")
            self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            try:
                for line in answer:
                    self.wfile.write(line)
                    self.wfile.flush()
            except OSError:
                pass  # Stop was pressed. Closing the connection stops the model too.


if __name__ == "__main__":
    try:
        server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    except OSError:
        raise SystemExit(f"\n  Port {PORT} is in use. Qwen Studio may already be open at http://127.0.0.1:{PORT}\n")
    print(f"\n  Qwen Studio: http://127.0.0.1:{PORT}\n  Keep this window open while you use it.\n")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
