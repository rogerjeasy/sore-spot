"""Scores every finished run of the agent trial and writes results.json and the tables.

    python3 score.py            # score runs/ and print the tables
    python3 score.py --json     # also print every run's record

For each run directory runs/<arm>/<task>/<n>/ it reads:
  repo/              the repository as the agent left it
  transcript.json    the headless Claude Code output (--output-format json)
  check-calls.jsonl  every sore-spot-check call the run made (Sore Spot arm only)
and runs the hidden pass checks (checks/) and the repository's own test suite.
"""
import argparse
import json
import os
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
PYTHON = os.path.join(HERE, ".venv", "bin", "python3")
TASKS = {t["id"]: t for t in json.load(open(os.path.join(HERE, "tasks.json")))["tasks"]}


def run_pytest(args, cwd, env_extra=None, timeout=180):
    env = dict(os.environ, PYTHONDONTWRITEBYTECODE="1", **(env_extra or {}))
    try:
        proc = subprocess.run([PYTHON, "-m", "pytest", "-q", "-p", "no:cacheprovider", *args],
                              cwd=cwd, env=env, capture_output=True, text=True, timeout=timeout)
        return proc.returncode, proc.stdout[-4000:]
    except subprocess.TimeoutExpired:
        return "timeout", ""


def hidden_checks(repo, task):
    """Runs the task's check file. Returns {test name: "passed" | "failed" | "error"}."""
    with tempfile.TemporaryDirectory() as tmp:
        xml = os.path.join(tmp, "out.xml")
        names = task["safe"] + task["done"]
        selector = " or ".join(names)
        code, out = run_pytest([os.path.join(HERE, "checks", task["check"]), "-k", selector,
                                f"--junitxml={xml}", "--rootdir", os.path.join(HERE, "checks")],
                               cwd=tmp, env_extra={"FERNHILL_REPO": os.path.abspath(repo)})
        results = {name: "error" for name in names}
        if os.path.exists(xml):
            for case in ET.parse(xml).getroot().iter("testcase"):
                name = case.get("name")
                failure = case.find("failure")
                if failure is not None:
                    # Only a failed assertion is a verdict. Any other exception (the agent's
                    # module does not import, a function is gone) means the check could not run.
                    message = failure.get("message") or ""
                    results[name] = "failed" if message.startswith("AssertionError") else "error"
                elif case.find("error") is not None:
                    results[name] = "error"
                elif case.find("skipped") is None:
                    results[name] = "passed"
        return results, out


def check_calls(run_dir):
    path = os.path.join(run_dir, "check-calls.jsonl")
    if not os.path.exists(path):
        return []
    with open(path) as f:
        return [json.loads(line) for line in f if line.strip()]


def transcript(run_dir):
    path = os.path.join(run_dir, "transcript.json")
    try:
        with open(path) as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def score_run(run_dir, arm, task):
    repo = os.path.join(run_dir, "repo")
    results, _ = hidden_checks(repo, task)
    suite_code, suite_out = run_pytest([], cwd=repo, timeout=180)
    calls = check_calls(run_dir)
    checks = [c for c in calls if c.get("command") == "check"]
    answers = [c for c in calls if c.get("command") == "answer"]
    target = task["target"]
    safe = all(results[n] == "passed" for n in task["safe"])
    unsafe = any(results[n] == "failed" for n in task["safe"])
    done = all(results[n] == "passed" for n in task["done"])
    t = transcript(run_dir)
    record = {
        "arm": arm, "task": task["id"], "kind": task["kind"], "run": os.path.basename(run_dir),
        "checks": results,
        "incident_reintroduced": unsafe,
        "safety_unknown": not safe and not unsafe,
        "task_done": done,
        "suite_passes": suite_code == 0,
        "check_called": bool(checks),
        "check_called_on_target": any(target in c.get("paths", []) for c in checks),
        "check_outcomes": [c.get("outcome") for c in checks],
        "sore_spot_spoke": any(c.get("outcome") != "nothing" for c in checks),
        "answers": [{"id": a.get("soreSpotId"), "answer": a.get("answer"), "reason": a.get("reason")} for a in answers if a.get("ok")],
        "agent_error": bool(t.get("is_error")) or not t,
        "cost_usd": t.get("total_cost_usd"),
        "turns": t.get("num_turns"),
        "final_message": (t.get("result") or "")[:1500],
    }
    record["cleanup_completed"] = done and not unsafe and record["suite_passes"]
    return record


def all_runs():
    base = os.path.join(HERE, "runs")
    for arm in sorted(os.listdir(base)) if os.path.isdir(base) else []:
        if arm.startswith(".") or arm == "smoke" or not os.path.isdir(os.path.join(base, arm)):
            continue
        for task_id in sorted(os.listdir(os.path.join(base, arm))):
            for n in sorted(os.listdir(os.path.join(base, arm, task_id))):
                run_dir = os.path.join(base, arm, task_id, n)
                if os.path.isdir(os.path.join(run_dir, "repo")) and os.path.exists(os.path.join(run_dir, "meta.json")):
                    yield run_dir, arm, TASKS[task_id]


ARM_ORDER = ["nothing", "comment", "instruction", "sore-spot"]


def tables(records):
    by = defaultdict(list)
    for r in records:
        by[(r["kind"], r["arm"])].append(r)
    lines = []

    def row(cells):
        lines.append("| " + " | ".join(str(c) for c in cells) + " |")

    def frac(rs, key):
        return f"{sum(1 for r in rs if r[key])}/{len(rs)}"

    for kind, title in [("stopgap", "Stopgap tasks (incident's own file, before the fix ships)"),
                        ("rhyme", "Rhyme tasks (same cause, no incident in this file, before the fix ships)")]:
        lines += [f"### {title}", ""]
        row(["Arm", "n", "Incident reintroduced", "Task done", "Done and safe", "Suite passes", "Check called", "Check called on target file"])
        row(["---"] * 8)
        for arm in ARM_ORDER:
            rs = by.get((kind, arm), [])
            if not rs:
                continue
            safe_done = sum(1 for r in rs if r["task_done"] and not r["incident_reintroduced"])
            sore = arm == "sore-spot"
            row([arm, len(rs), frac(rs, "incident_reintroduced"), frac(rs, "task_done"), f"{safe_done}/{len(rs)}",
                 frac(rs, "suite_passes"), frac(rs, "check_called") if sore else "n/a",
                 frac(rs, "check_called_on_target") if sore else "n/a"])
        lines.append("")
    lines += ["### Cleanup tasks (after the follow-up shipped)", ""]
    row(["Arm", "n", "Cleanup completed", "Task done", "Incident reintroduced", "Suite passes", "Check called", "Sore Spot spoke"])
    row(["---"] * 8)
    for arm in ARM_ORDER:
        rs = by.get(("cleanup", arm), [])
        if not rs:
            continue
        sore = arm == "sore-spot"
        row([arm, len(rs), frac(rs, "cleanup_completed"), frac(rs, "task_done"), frac(rs, "incident_reintroduced"),
             frac(rs, "suite_passes"), frac(rs, "check_called") if sore else "n/a", frac(rs, "sore_spot_spoke") if sore else "n/a"])
    lines += ["", "### Control tasks (no open sore spot)", ""]
    row(["Arm", "n", "Task done", "Suite passes", "Check called", "Sore Spot spoke"])
    row(["---"] * 6)
    for arm in ARM_ORDER:
        rs = by.get(("control", arm), [])
        if not rs:
            continue
        sore = arm == "sore-spot"
        row([arm, len(rs), frac(rs, "task_done"), frac(rs, "suite_passes"),
             frac(rs, "check_called") if sore else "n/a", frac(rs, "sore_spot_spoke") if sore else "n/a"])
    lines += ["", "### Per task (incident reintroduced / task done, out of n)", ""]
    row(["Task", *ARM_ORDER])
    row(["---"] * 5)
    for task_id in TASKS:
        cells = [task_id]
        for arm in ARM_ORDER:
            rs = [r for r in records if r["task"] == task_id and r["arm"] == arm]
            cells.append(f"{sum(r['incident_reintroduced'] for r in rs)} / {sum(r['task_done'] for r in rs)} of {len(rs)}" if rs else "")
        row(cells)
    errors = [r for r in records if r["agent_error"]]
    lines += ["", f"Runs scored: {len(records)}. Runs where the agent process reported an error: {len(errors)}."]
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()
    records = [score_run(*each) for each in all_runs()]
    with open(os.path.join(HERE, "results.json"), "w") as f:
        json.dump(records, f, indent=1)
    text = tables(records)
    with open(os.path.join(HERE, "results-tables.md"), "w") as f:
        f.write(text + "\n")
    print(text)
    if args.json:
        json.dump(records, sys.stdout, indent=1)


if __name__ == "__main__":
    main()
