"""Local server for the Flight game (infinite.html). The single-village generator is its own app now:
E:\\Z Current Projects\\village_generator_standalone (port 8159).

Same as `python -m http.server`, plus two things so code changes always show up:
- every page's links to js/ are rewritten to js-<version>/, where the version changes whenever
  any file in js/ changes. The browser sees a brand-new address, so it can never mix old saved
  files with new ones (that mix breaks the page).
- every reply tells the browser to check for newer files.

Also accepts one save: the NPC walk test page (work/npc-mixamo) posts its Adjust settings to
/save/npc-adjust, written to work/npc-mixamo/adjust.json. Nothing else can be written.

Run: python serve.py            (port 8155, reachable from the phone on wifi)
"""
import functools
import http.server
import json
import os
import re
import sys

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8155
ROOT = os.path.dirname(os.path.abspath(__file__))
JS = os.path.join(ROOT, "js")
VERSIONED = re.compile(r"/js-v\d+/")
HTML_JS = re.compile(r"""(["'(])((?:\.\./)*)js/""")


def js_version():
    return str(int(max(os.path.getmtime(os.path.join(base, f)) for base, _, files in os.walk(JS) for f in files)))


class Handler(http.server.SimpleHTTPRequestHandler):
    # keep connections open between files: the game loads ~430 files, and one new connection per file
    # sometimes ran Windows out of socket space (net::ERR_NO_BUFFER_SPACE, a code file missing, page dead)
    protocol_version = "HTTP/1.1"

    def translate_path(self, path):
        return super().translate_path(VERSIONED.sub("/js/", path, count=1))

    def end_headers(self):
        # code and pages: never kept, so an edit always shows; models and pictures: kept but re-checked
        path = self.path.split("?", 1)[0]
        self.send_header("Cache-Control", "no-store" if path.endswith((".js", ".css", ".html", ".json", "/")) else "no-cache")
        super().end_headers()

    def do_GET(self):
        path = self.path.split("?", 1)[0].split("#", 1)[0]
        if path == "/":
            path = "/infinite.html"   # the bare address opens the flight game
        elif path.endswith("/"):
            path += "index.html"
        if not path.endswith(".html"):
            return super().do_GET()
        file = self.translate_path(path)
        if not os.path.isfile(file):
            return super().do_GET()
        with open(file, "rb") as fh:
            text = fh.read().decode("utf-8")
        body = HTML_JS.sub(lambda m: f"{m.group(1)}{m.group(2)}js-v{js_version()}/", text).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path.split("?", 1)[0] == "/save/sound-review":
            return self.sound_review()
        if self.path.split("?", 1)[0] != "/save/npc-adjust":
            return self.send_error(404)
        n = int(self.headers.get("Content-Length", 0))
        if not 0 < n <= 200_000:
            return self.send_error(413)
        data = self.rfile.read(n)
        try:
            json.loads(data)
        except ValueError:
            return self.send_error(400)
        with open(os.path.join(ROOT, "work", "npc-mixamo", "adjust.json"), "wb") as fh:
            fh.write(data)
        self.send_response(204)
        self.end_headers()

    def sound_review(self):
        # Sound sandbox (sound-sandbox.html): {"remove": [...], "restore": [...]} file names. Removed sounds are MOVED to
        # assets/sounds/removed/ (never deleted), restored ones moved back. Only plain .mp3 names, nothing else.
        n = int(self.headers.get("Content-Length", 0))
        if not 0 < n <= 100_000:
            return self.send_error(413)
        try:
            req = json.loads(self.rfile.read(n))
        except ValueError:
            return self.send_error(400)
        live = os.path.join(ROOT, "assets", "sounds")
        gone = os.path.join(live, "removed")
        os.makedirs(gone, exist_ok=True)
        moved = []
        for key, src, dst in (("remove", live, gone), ("restore", gone, live)):
            for name in req.get(key, []):
                if isinstance(name, str) and re.fullmatch(r"[a-z0-9_]+\.mp3", name) and os.path.isfile(os.path.join(src, name)):
                    os.replace(os.path.join(src, name), os.path.join(dst, name))
                    moved.append(name)
        body = json.dumps({"moved": moved}).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    handler = functools.partial(Handler, directory=ROOT)
    with http.server.ThreadingHTTPServer(("0.0.0.0", PORT), handler) as httpd:
        print(f"Village Generator on http://localhost:{PORT}")
        httpd.serve_forever()
