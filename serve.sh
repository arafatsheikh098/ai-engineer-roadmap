#!/bin/sh
# Serve the AI Engineer Roadmap locally: http://localhost:4800/
# Sends "Cache-Control: no-store" so a normal refresh always shows your latest edits.
cd "$(dirname "$0")" && exec python3 -c '
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
class NoCache(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()
port = int(sys.argv[1])
print(f"Serving on http://localhost:{port}/", flush=True)
ThreadingHTTPServer(("", port), NoCache).serve_forever()
' "${1:-4800}"
