#!/bin/sh
# Reproduce agent trial 2. Needs: claude (Claude Code CLI, logged in), node, python3, and the
# product at ../../sore-spot with node_modules installed (only to rebuild the frozen CLI).
set -e
cd "$(dirname "$0")"
[ -x .venv/bin/python3 ] || { python3 -m venv .venv && .venv/bin/pip -q install pytest; }
[ -f tool/dist/sore-spot-check.mjs ] || ./tool/build.sh   # frozen at registration; see PREREGISTRATION.md
.venv/bin/python3 validate_checks.py   # the hidden checks behave as expected on hand-written code
.venv/bin/python3 run.py --probe       # the agent's Bash tool finds python3 with pytest (runs/smoke/)
.venv/bin/python3 run.py "$@"          # 94 runs, 4 at a time; finished runs are skipped
.venv/bin/python3 score.py
