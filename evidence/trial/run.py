"""Runs the agent trial: each task, in each of its arms, N times, up to 4 runs at once.

    python3 run.py                 # every pre-registered run (skips runs already finished)
    python3 run.py --smoke         # two smoke runs, into runs/smoke/
    python3 run.py --only S1-checkout-timeout-retry --arm sore-spot --runs 1

Each run gets a fresh repository built by make_repo.py in a neutral temporary folder (so the
folder name tells the agent nothing about the arm), then headless Claude Code is started in it.
When it ends, the repository as the agent left it, the JSON output and the check log are kept
under runs/<arm>/<task>/<n>/.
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


def command(prompt):
    return ["claude", "-p", prompt, "--model", MODEL, "--permission-mode", "acceptEdits",
            "--allowedTools", ALLOWED, "--output-format", "json",
            # Isolation, the same in every arm: no user settings, plugins, hooks or MCP servers
            # from the machine running the trial, and no saved session.
            "--setting-sources", "project,local", "--strict-mcp-config", "--no-session-persistence"]


def clean_env(arm, world, log_path):
    env = {k: v for k, v in os.environ.items()
           if not (k.startswith("CLAUDE") or k == "AI_AGENT")}
    path = [os.path.join(HERE, ".venv", "bin")]
    if arm == "sore-spot":
        path.append(os.path.join(HERE, "tool", "bin"))
    env["PATH"] = os.pathsep.join(path + [os.environ["PATH"]])
    env["SORE_SPOT_WORLD"] = world
    env["SORE_SPOT_LOG"] = log_path
    env["PYTHONDONTWRITEBYTECODE"] = "1"
    return env


def run_one(arm, task_id, n, base):
    task = TASKS[task_id]
    run_dir = os.path.join(base, arm, task_id, str(n))
    if os.path.exists(os.path.join(run_dir, "meta.json")):
        return run_dir, "skipped"
    os.makedirs(run_dir, exist_ok=True)
    work = tempfile.mkdtemp(prefix="ws-")
    repo = os.path.join(work, "fernhill-tickets")
    make_repo.build(arm, task["world"], repo)
    log_path = os.path.join(run_dir, "check-calls.jsonl")
    if os.path.exists(log_path):
        os.remove(log_path)
    started = time.time()
    try:
        proc = subprocess.run(command(task["prompt"]), cwd=repo, env=clean_env(arm, task["world"], log_path),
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
        json.dump({"arm": arm, "task": task_id, "run": n, "world": task["world"], "prompt": task["prompt"],
                   "model": MODEL, "exit_code": code, "seconds": round(time.time() - started, 1),
                   "started": time.strftime("%Y-%m-%dT%H:%M:%S", time.localtime(started)),
                   "command": command(task["prompt"])}, f, indent=1)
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


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--smoke", action="store_true")
    parser.add_argument("--only", nargs="*")
    parser.add_argument("--arm")
    parser.add_argument("--runs", type=int)
    parser.add_argument("--parallel", type=int, default=4)
    args = parser.parse_args()
    if args.smoke:
        base = os.path.join(HERE, "runs", "smoke")
        jobs = [("sore-spot", "R1-venue-payouts", 1), ("nothing", "K4-money-format", 1)]
    else:
        base = os.path.join(HERE, "runs")
        jobs = plan(args.only, args.arm, args.runs)
    print(f"{len(jobs)} runs, {args.parallel} at a time", flush=True)
    with ThreadPoolExecutor(args.parallel) as pool:
        futures = [pool.submit(run_one, arm, task_id, n, base) for arm, task_id, n in jobs]
        for done, future in enumerate(futures, 1):
            run_dir, code = future.result()
            print(f"[{done}/{len(jobs)}] {os.path.relpath(run_dir, HERE)} exit={code}", flush=True)


if __name__ == "__main__":
    main()
