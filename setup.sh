#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
requirements=backend/requirements.txt
browser=0
for option in "$@"; do
  case "$option" in
    --dev) requirements=backend/requirements-dev.txt ;;
    --browser-tests) requirements=backend/requirements-dev.txt; browser=1 ;;
    *) echo "Usage: ./setup.sh [--dev] [--browser-tests]" >&2; exit 2 ;;
  esac
done
command -v npm >/dev/null || { echo "Install Node.js 24 LTS with npm first." >&2; exit 1; }
if [[ ! -x .studio/bin/python ]]; then
  python3.11 -m venv .studio
fi
python=.studio/bin/python
"$python" -c 'import sys; sys.exit(sys.version_info[:2] != (3, 11))' || {
  echo "Use Python 3.11 in .studio." >&2
  exit 1
}
"$python" -m pip install --disable-pip-version-check -r "$requirements"
"$python" -m pip check
npm --prefix frontend ci --include=dev --no-audit --no-fund
"$python" scripts/assets.py
npm --prefix frontend run build
if [[ "$browser" == 1 ]]; then
  frontend/node_modules/.bin/playwright install chromium --only-shell
fi
echo "AI-Physio is ready. Run ./start.sh"
