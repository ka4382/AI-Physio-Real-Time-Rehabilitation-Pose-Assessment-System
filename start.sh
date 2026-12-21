#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ ! -x .studio/bin/python || ! -f frontend/dist/index.html ]]; then
  echo "Run ./setup.sh first." >&2
  exit 1
fi
exec .studio/bin/python -u app.py
