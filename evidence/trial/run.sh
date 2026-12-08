#!/bin/sh
# Reproduce the agent trial from scratch. Needs: claude (Claude Code CLI, logged in), node, python3.
set -e
cd "$(dirname "$0")"
[ -x .venv/bin/python3 ] || { python3 -m venv .venv && .venv/bin/pip -q install pytest; }
./tool/build.sh                        # bundle sore-spot-check from ../../sore-spot/src (core + shared)
.venv/bin/python3 validate_checks.py   # the hidden checks behave as expected on hand-written code
.venv/bin/python3 run.py "$@"          # 104 runs, 4 at a time; finished runs are skipped
.venv/bin/python3 score.py
