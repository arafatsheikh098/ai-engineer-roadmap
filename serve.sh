#!/bin/sh
# Serve LearnAI locally: http://localhost:4800/
cd "$(dirname "$0")" && exec python3 -m http.server "${1:-4800}"
