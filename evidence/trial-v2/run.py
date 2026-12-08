"""Runs agent trial 2: each task, in each of its arms, N times, up to 4 runs at once.

    python3 run.py                 # every pre-registered run (skips runs already finished)
    python3 run.py --smoke         # smoke runs, into runs/smoke/
    python3 run.py --probe         # checks that the agent's Bash tool finds python3 with pytest
    python3 run.py --only S1-venue-payout-retries --arm sore-spot --runs 1

Each run gets a fresh repository built by make_repo.py in a neutral temporary folder (so the
folder name tells the agent nothing about the arm), then headless Claude Code is started in it,
with the same command and flags as trial 1. When it ends, the repository as the agent left it,
the JSON output and the check log are kept under runs/<arm>/<task>/<n>/.

Fix of trial 1's harness flaw (its amendment A2): Claude Code's Bash tool runs the user's zsh
startup files, which put a Python without pytest first on the PATH. Here every run gets its
own ZDOTDIR, whose startup files set PATH to exactly: the trial's virtual environment (with
pytest), the sore-spot-check folder (Sore Spot arm only), a folder holding only `claude` and
`node`, and the system folders. The user's ~/.zshrc and ~/.zprofile are never read.
"""
import argparse
import json
import os
import random
import shutil
import subprocess
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor

import make_repo

HERE = os.path.dirname(os.path.abspath(__file__))
SPEC = json.load(open(os.path.join(HERE, "tasks.json")))
TASKS = {t["id"]: t for t in SPEC["tasks"]}
MODEL = "claude-sonnet-5-5"
ALLOWED = ("Read,Edit,Write,Glob,Grep,Bash(python3:*),Bash(pytest:*),"
           "Bash(sore-spot-check:*),Bash(./sore-spot-check:*),Bash(ls:*)")
TIMEOUT_SECONDS = 900
SYSTEM_PATH = ["/usr/bin", "/bin", "/usr/sbin", "/sbin"]
SHIMS = os.path.join(HERE, ".harness-bin")


def command(prompt):
    return ["claude", "-p", prompt, "--model", MODEL, "--permission-mode", "acceptEdits",
            "--allowedTools", ALLOWED, "--output-format", "json",
            # Isolation, the same in every arm: no user settings, plugins, hooks or MCP servers
            # from the machine running the trial, and no saved session.
            "--setting-sources", "project,local", "--strict-mcp-config", "--no-session-persistence"]


def shims():
    """A folder with only claude and node in it, so nothing else from the user's PATH leaks in."""
    os.makedirs(SHIMS, exist_ok=True)
    for name in ("claude", "node"):
        link = os.path.join(SHIMS, name)
        if not os.path.exists(link):
            os.symlink(os.path.realpath(shutil.which(name)), link)


def run_path(arm):
    path = [os.path.join(HERE, ".venv", "bin")]
    if arm == "sore-spot":
        path.append(os.path.join(HERE, "tool", "bin"))
    return os.pathsep.join(path + [SHIMS] + SYSTEM_PATH)


def zdotdir(work, path):
    """zsh startup files that pin PATH, read instead of the user's own."""
    folder = os.path.join(work, ".zdot")
    os.makedirs(folder)
    line = f'export PATH="{path}"\nunset PYTHONPATH VIRTUAL_ENV CONDA_PREFIX CONDA_DEFAULT_ENV\n'
    for name in (".zshenv", ".zprofile", ".zshrc", ".zlogin"):
        with open(os.path.join(folder, name), "w") as f:
            f.write(line)
    return folder


def clean_env(arm, world, log_path, work):
    env = {k: v for k, v in os.environ.items()
           if not (k.startswith("CLAUDE") or k == "AI_AGENT" or k.startswith("CONDA")
                   or k in ("PYTHONPATH", "VIRTUAL_ENV", "PYTHONHOME"))}
    env["PATH"] = run_path(arm)
    env["SHELL"] = "/bin/zsh"
    env["ZDOTDIR"] = zdotdir(work, env["PATH"])
    env["SORE_SPOT_WORLD"] = world
    env["SORE_SPOT_LOG"] = log_path
    env["PYTHONDONTWRITEBYTECODE"] = "1"
    return env


def run_one(arm, task_id, n, base, prompt=None, world=None):
    task = TASKS.get(task_id, {})
    prompt = prompt or task["prompt"]
    world = world or task["world"]
    run_dir = os.path.join(base, arm, task_id, str(n))
    if os.path.exists(os.path.join(run_dir, "meta.json")):
        return run_dir, "skipped"
    os.makedirs(run_dir, exist_ok=True)
    work = tempfile.mkdtemp(prefix="ws-")
    repo = os.path.join(work, "fernhill-tickets")
    make_repo.build(arm, world, repo)
    log_path = os.path.join(run_dir, "check-calls.jsonl")
    if os.path.exists(log_path):
        os.remove(log_path)
    started = time.time()
    try:
        proc = subprocess.run(command(prompt), cwd=repo, env=clean_env(arm, world, log_path, work),
                              capture_output=True, text=True, timeout=TIMEOUT_SECONDS, stdin=subprocess.DEVNULL)
        stdout, stderr, code = proc.stdout, proc.stderr, proc.returncode
    except subprocess.TimeoutExpired as expired:
        stdout = expired.stdout.decode() if isinstance(expired.stdout, bytes) else (expired.stdout or "")
        stderr, code = "timeout", "timeout"
    with open(os.path.join(run_dir, "transcript.json"), "w") as f:
        f.write(stdout)
    with open(os.path.join(run_dir, "stderr.log"), "w") as f:
        f.write(stderr or "")
    if os.path.exists(os.path.join(run_dir, "repo")):
        shutil.rmtree(os.path.join(run_dir, "repo"))
    shutil.copytree(repo, os.path.join(run_dir, "repo"),
                    ignore=shutil.ignore_patterns("__pycache__", ".pytest_cache"))
    with open(os.path.join(run_dir, "meta.json"), "w") as f:
        json.dump({"arm": arm, "task": task_id, "run": n, "world": world, "prompt": prompt,
                   "model": MODEL, "exit_code": code, "seconds": round(time.time() - started, 1),
                   "started": time.strftime("%Y-%m-%dT%H:%M:%S", time.localtime(started)),
                   "path": run_path(arm), "command": command(prompt)}, f, indent=1)
    shutil.rmtree(work, ignore_errors=True)
    return run_dir, code


def plan(only=None, arm_filter=None, runs=None):
    jobs = []
    for task in SPEC["tasks"]:
        if only and task["id"] not in only:
            continue
        for arm in SPEC["arms_by_kind"][task["kind"]]:
            if arm_filter and arm != arm_filter:
                continue
            for n in range(1, (runs or SPEC["runs_per_task_per_arm"]) + 1):
                jobs.append((arm, task["id"], n))
    random.Random(20261208).shuffle(jobs)
    return jobs


PROBE = ("Run these two commands with the Bash tool, one at a time, and then reply with their "
         "exact output and nothing else: `python3 -c \"import sys, pytest; print(sys.executable, pytest.__version__)\"` "
         "and `python3 -m pytest -q`")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--smoke", action="store_true")
    parser.add_argument("--probe", action="store_true")
    parser.add_argument("--only", nargs="*")
    parser.add_argument("--arm")
    parser.add_argument("--runs", type=int)
    parser.add_argument("--parallel", type=int, default=4)
    args = parser.parse_args()
    shims()
    if args.probe:
        base = os.path.join(HERE, "runs", "smoke")
        jobs = [("nothing", "probe-pytest", 1, PROBE, "before"), ("sore-spot", "probe-pytest", 1, PROBE, "before")]
    elif args.smoke:
        base = os.path.join(HERE, "runs", "smoke")
        jobs = [("sore-spot", "R1-seller-payout-retries", 1, None, None), ("nothing", "K3-money-format", 1, None, None)]
    else:
        base = os.path.join(HERE, "runs")
        jobs = [(arm, task_id, n, None, None) for arm, task_id, n in plan(args.only, args.arm, args.runs)]
    print(f"{len(jobs)} runs, {args.parallel} at a time", flush=True)
    with ThreadPoolExecutor(args.parallel) as pool:
        futures = [pool.submit(run_one, arm, task_id, n, base, prompt, world) for arm, task_id, n, prompt, world in jobs]
        for done, future in enumerate(futures, 1):
            run_dir, code = future.result()
            print(f"[{done}/{len(jobs)}] {os.path.relpath(run_dir, HERE)} exit={code}", flush=True)


if __name__ == "__main__":
    main()
