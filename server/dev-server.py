#!/usr/bin/env python3
"""tiny static server for the dev channel: serves the staged dist,
/healthz, and /.deploy-token (the driver-injected token file in the
dist root). stdlib only, no per-project deploy logic — the driver
owns deployment, this only serves files."""
import argparse
import functools
import http.server
import json
import os


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def do_GET(self):
        if self.path.split("?")[0] == "/healthz":
            body = json.dumps({
                "ok": True, "service": "reaction-prosthesis",
                "channel": "dev",
            }).encode()
            self.send_response(200)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def end_headers(self):
        # dev surface: never let a stale shell mask a fresh deploy
        self.send_header("cache-control", "no-store")
        super().end_headers()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", required=True)
    ap.add_argument("--port", type=int, required=True)
    args = ap.parse_args()
    handler = functools.partial(Handler, directory=os.path.abspath(args.root))
    http.server.ThreadingHTTPServer(("127.0.0.1", args.port), handler).serve_forever()


if __name__ == "__main__":
    main()
