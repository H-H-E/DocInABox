"""Serve a prebuilt bundle on localhost with required browser isolation headers.

Usage: python scripts/serve-local.py --directory dist --port 4173
This is a local development/provisioning server, not a hosted inference service.
"""
import argparse
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        super().end_headers()

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--directory", default="dist")
    parser.add_argument("--port", type=int, default=4173)
    args = parser.parse_args()
    handler = functools.partial(Handler, directory=args.directory)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), handler)
    print(f"DocInABox local research app: http://localhost:{args.port}", flush=True)
    server.serve_forever()
