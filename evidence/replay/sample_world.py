#!/usr/bin/env python3
"""Writes the run-ins of Sore Spot's "Wikimedia, replayed" sample world from this study's cache.

The sample world (src/backend/sample/data/wikimedia*.ts) replays five real Wikimedia
incidents as of one real day. Its incidents, follow-ups and words are written by hand from
the public pages. Its run-ins are not: this script lists them, from the same cached Gerrit
and Phabricator responses `replay.py` used, with the same rule:

  a run-in is a later merged change to operations/puppet (production) that touched a file
  of the incident's fix footprint, inside the open window of at least one of its
  follow-ups, made by a person (bots are left out), on or before the replay day.

People are never named. Each Gerrit account becomes "Contributor N", numbered by first
appearance, so the world can count distinct people the way Sore Spot does, and no more.

It makes no network calls: anything missing from the cache is an error.

  python3 -I sample_world.py            # writes the two generated data files
  npm run format                        # from the repository root
"""
import datetime as dt
import importlib.util
import os
import sys

sys.dont_write_bytecode = True

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
DATA = os.path.join(REPO, "src", "backend", "sample", "data")

# The replay day, and the five incidents with the follow-ups and fixes the world keeps.
# Fixes outside operations/puppet are left out: the world has one repository.
REPLAY_DAY = "2020-02-12"
INCIDENTS = {
    "varnish": {"fixes": [488445, 490612], "tasks": [216140]},
    "portSaturation": {"fixes": [514005], "tasks": [224884, 224888]},
    "gerrit": {"fixes": [499289], "tasks": [184086]},
    "mwApi": {"fixes": [562849, 563174], "tasks": [183146, 217924, 242411, 242417, 242620, 243009]},
    "maps": {"fixes": [570129, 570140, 570143, 570147], "tasks": [228497]},
}
OPEN_UNTIL = dt.datetime(2026, 12, 8, tzinfo=dt.timezone.utc)  # the replay study's as-of day


def find_cache():
    """The study's cache is git-ignored; it may sit in this folder or a parent checkout's."""
    here = HERE
    for _ in range(8):
        for candidate in (os.path.join(here, "cache"), os.path.join(here, "evidence", "replay", "cache")):
            if os.path.isdir(os.path.join(candidate, "gerrit-query")):
                return candidate
        here = os.path.dirname(here)
    sys.exit("No cache found: run replay.py first.")


def load_replay():
    spec = importlib.util.spec_from_file_location("replay", os.path.join(HERE, "replay.py"))
    rp = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(rp)
    rp.CACHE = find_cache()

    def offline(*_args, **_kwargs):
        raise SystemExit("Not in the cache. This script makes no network calls.")

    rp.session.get = offline
    return rp


def files_of(change, rp):
    rev = change["revisions"][change["current_revision"]]
    return sorted(f for f in rev.get("files", {}) if f not in rp.MAGIC_FILES)


def windows_of(tasks, last_fix, rp):
    out = []
    for task in tasks:
        info = rp.phab_task(task)
        created = rp.iso(info["created"])
        end = rp.iso(info["closed"]) if info["status"] in rp.CLOSED else OPEN_UNTIL
        out.append((max(created, last_fix), end))
    return out


def later_changes(paths, windows, fixes, rp):
    """The query replay.py made for this footprint, read back from its cache."""
    start = min(w[0] for w in windows) - dt.timedelta(days=1)
    end = max(w[1] for w in windows) + dt.timedelta(days=1)
    found = {}
    for i in range(0, len(paths), 10):
        pq = " OR ".join(f'path:"{p}"' for p in paths[i:i + 10])
        q = (f"project:operations/puppet branch:production status:merged "
             f'mergedafter:"{start:%Y-%m-%d %H:%M:%S}" mergedbefore:"{end:%Y-%m-%d %H:%M:%S}" ({pq})')
        res, status = rp.gerrit_query_all(q, ["CURRENT_REVISION", "CURRENT_FILES", "CURRENT_COMMIT", "DETAILED_ACCOUNTS"])
        if res is None:
            sys.exit(f"Query missing from the cache (HTTP {status}): {q}")
        for c in res:
            if c["_number"] in fixes:
                continue
            touched = [p for p in paths if p in set(files_of(c, rp))]
            if touched:
                found[c["_number"]] = (c, touched)
    return found


def collect(rp):
    day_end = dt.datetime.fromisoformat(REPLAY_DAY).replace(tzinfo=dt.timezone.utc) + dt.timedelta(days=1)
    all_fixes = {n for spec in INCIDENTS.values() for n in spec["fixes"]}
    runs = {}  # change number -> {"change", "incidents": {name: touched files}}
    for name, spec in INCIDENTS.items():
        fixes = [rp.gerrit_change(num=n)[0][0] for n in spec["fixes"]]
        paths = sorted({f for c in fixes for f in files_of(c, rp)})
        last_fix = max(rp.parse_gerrit_ts(c["submitted"]) for c in fixes)
        windows = windows_of(spec["tasks"], last_fix, rp)
        for number, (c, touched) in later_changes(paths, windows, set(spec["fixes"]), rp).items():
            at = rp.parse_gerrit_ts(c["submitted"])
            if rp.is_bot(c["owner"]) or at >= day_end:
                continue
            if not any(start <= at <= end for start, end in windows):
                continue
            run = runs.setdefault(number, {"change": c, "incidents": {}})
            run["incidents"][name] = touched
    return sorted(runs.values(), key=lambda r: r["change"]["submitted"]), all_fixes


def ts_string(text):
    return "'" + text.replace("\\", "\\\\").replace("'", "\\'") + "'"


def write(runs, all_fixes):
    people = {}
    merged_lines, run_lines = [], []
    for run in runs:
        c = run["change"]
        number = c["_number"]
        person = people.setdefault(c["owner"]["_account_id"], len(people) + 1)
        merged_lines.append(f"  {number}: [{ts_string(c['submitted'][:10])}, {ts_string(c['subject'])}],")
        names = list(run["incidents"])
        shared = [p for p in run["incidents"][names[0]] if all(p in run["incidents"][n] for n in names)]
        if not shared:
            sys.exit(f"Change {number} touches its incidents through different files.")
        run_lines.append(f"  [{number}, {person}, {ts_string(shared[0])}, [{', '.join(ts_string(n) for n in names)}]],")
    header = ("/**\n * Generated by evidence/replay/sample_world.py from the replay study's cache. Do not edit:\n"
              " * change the script, run it again, then `npm run format`.\n */\n")
    with open(os.path.join(DATA, "wikimediaMerged.ts"), "w", encoding="utf-8") as f:
        f.write(header)
        f.write("/** Real changes to operations/puppet: Gerrit number, the day it merged, and its subject. */\n")
        f.write("export const MERGED: Readonly<Record<number, readonly [string, string]>> = {\n")
        f.write("\n".join(merged_lines) + "\n};\n")
    with open(os.path.join(DATA, "wikimediaRunIns.ts"), "w", encoding="utf-8") as f:
        f.write(header)
        f.write("import type { WikimediaIncident } from './wikimediaPlaces';\n\n")
        f.write("/** A run-in: the change, the contributor's number, the file, and the incidents it touched. */\n")
        f.write("export type RunIn = readonly [number, number, string, readonly WikimediaIncident[]];\n\n")
        f.write(f"/** Every run-in up to the replay day, {REPLAY_DAY}, oldest first. */\n")
        f.write("export const RUN_INS: readonly RunIn[] = [\n")
        f.write("\n".join(run_lines) + "\n];\n")
    fixes_hit = sorted(n for n in (r["change"]["_number"] for r in runs) if n in all_fixes)
    print(f"{len(runs)} run-ins by {len(people)} people; fixes among them: {fixes_hit}", file=sys.stderr)


if __name__ == "__main__":
    replay = load_replay()
    write(*collect(replay))
