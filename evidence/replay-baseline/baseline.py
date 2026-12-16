#!/usr/bin/env python3
"""Baseline study: are files an incident's fix touched more likely than matched
control files of the same repository and similar prior activity to be touched
(a) by a LATER INCIDENT's fix (re-injury, primary) or (b) by any human change
(exposure, secondary) while the incident's follow-up is open?

The design is stated in RESULTS.md and was committed before any outcome was
computed.  This script:

  1. rebuilds each studied incident's fix footprint and the later-incident pool
     with ../replay-reinjury/reinjury.py's own code (from the replay studies'
     caches; 0 network calls when they are present),
  2. makes a public partial clone of every repository holding a fix file
     (cache/git/, git-ignored) and reads its first-parent history,
  3. draws k = 5 matched controls per eligible fix file (seeds 1..5), and
  4. compares the outcome rates, with a cluster bootstrap over incidents.

Output: out/summary.json (every figure in RESULTS.md), out/fixfiles.csv (one
row per incident x fix file), out/controls_seed1.csv (the controls of seed 1).
Paths and public URLs only, no names.

Run:  python3 -I baseline.py            (both organisations)
      python3 -I baseline.py --org wikimedia
"""
import argparse
import bisect
import csv
import datetime as dt
import importlib.util
import json
import math
import os
import random
import re
import subprocess
import sys
import time

import numpy as np

sys.dont_write_bytecode = True

HERE = os.path.dirname(os.path.abspath(__file__))
EVID = os.path.dirname(HERE)
OUT = os.path.join(HERE, "out")
GITC = os.path.join(HERE, "cache", "git")

K = 5
SEEDS = [1, 2, 3, 4, 5]
BOOT = 2000
BOOT_SEED = 20261216
BUSY_PER_YEAR = 52           # S1: more than one change a week over the prior year
RECENT_DAYS = 14             # S2: touched in [incident day, +14 days]
SINCE = {"wikimedia": "2017-12-01", "gitlab": "2019-12-01"}
GIT_ENV = dict(os.environ, GIT_NO_LAZY_FETCH="1", GIT_TERMINAL_PROMPT="0", LC_ALL="C")

WM_BOT = re.compile(r"(bot\b|-bot|bot$|^gerrit code review$|libraryupgrader|trainbranch|l10n|translatewiki)", re.I)
GL_BOT = re.compile(r"(\bbot\b|[-_]bot\b|bot$|^project_\d+_bot|^group_\d+_bot|renovate|dependabot|gitlab-release-tools|"
                    r"gitlab-dependency-update|ops-gitlab-net|gitlab-qa|\bautodeploy\b|^root$)", re.I)


def is_bot(name, email):
    local = (email or "").split("@")[0]
    return any(rx.search(x or "") for rx in (WM_BOT, GL_BOT) for x in (name, email, local))


def log(*a):
    print(*a, file=sys.stderr, flush=True)


# ---------------------------------------------------------------- inputs
def main_checkout_evidence():
    """The evidence/ folder of the main checkout when this runs in a git worktree
    (the replay caches are git-ignored and live only there)."""
    try:
        common = subprocess.run(["git", "-C", HERE, "rev-parse", "--git-common-dir"], capture_output=True,
                                text=True, check=True).stdout.strip()
        root = os.path.dirname(os.path.abspath(os.path.join(HERE, common)))
        return os.path.join(root, "evidence")
    except Exception:  # noqa: BLE001
        return EVID


def load_reinjury():
    spec = importlib.util.spec_from_file_location("reinjury_mod", os.path.join(EVID, "replay-reinjury", "reinjury.py"))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    main_ev = main_checkout_evidence()
    extra_wm, extra_gl = [], []
    for ev in dict.fromkeys([EVID, main_ev]):
        extra_wm += [os.path.join(ev, "replay-reinjury", "cache", "wikimedia"), os.path.join(ev, "replay", "cache"),
                     os.path.join(os.path.dirname(os.path.dirname(ev)), "evidence", "replay", "cache")]
        extra_gl += [os.path.join(ev, "replay-reinjury", "cache", "gitlab"), os.path.join(ev, "replay-gitlab", "cache")]
    m.WM_READ[:] = [d for d in dict.fromkeys(m.WM_READ + extra_wm) if os.path.isdir(d)]
    m.GL_READ[:] = [d for d in dict.fromkeys(m.GL_READ + extra_gl) if os.path.isdir(d)]
    log("Wikimedia caches:", m.WM_READ)
    log("GitLab caches:", m.GL_READ)
    return m


# ---------------------------------------------------------------- git
def repo_dir(org, repo):
    path = repo.split("@")[0] if org == "wikimedia" else repo
    return os.path.join(GITC, org, path + ".git")


def clone(org, repo):
    d = repo_dir(org, repo)
    if os.path.exists(os.path.join(d, "HEAD")):
        return d, "cached"
    os.makedirs(os.path.dirname(d), exist_ok=True)
    if org == "wikimedia":
        project, branch = repo.split("@")
        url, bopt = f"https://gerrit.wikimedia.org/r/{project}", ["-b", branch]
    else:
        url, bopt = f"https://gitlab.com/{repo}.git", []
    tmp = d + ".tmp"
    subprocess.run(["rm", "-rf", tmp])
    t0 = time.time()
    r = subprocess.run(["git", "clone", "-q", "--bare", "--filter=blob:none", f"--shallow-since={SINCE[org]}",
                        "--single-branch", *bopt, url, tmp], capture_output=True, text=True, env=GIT_ENV)
    if r.returncode != 0 or not os.path.exists(os.path.join(tmp, "HEAD")):
        subprocess.run(["rm", "-rf", tmp])
        return None, "clone failed: " + (r.stderr.strip().splitlines() or ["?"])[-1][:200]
    os.rename(tmp, d)
    return d, f"cloned in {time.time() - t0:.0f}s"


def git(d, *args, inp=None):
    r = subprocess.run(["git", "-C", d, *args], capture_output=True, text=True, env=GIT_ENV, input=inp,
                       errors="replace")
    if r.returncode != 0:
        raise RuntimeError(f"git {' '.join(args[:3])} in {d}: {r.stderr.strip()[:300]}")
    return r.stdout


class History:
    """First-parent history of one branch: per file, sorted change days (all
    authors) and sorted human change days."""

    def __init__(self, d):
        self.d = d
        shallow = set()
        sp = os.path.join(d, "shallow")
        if os.path.exists(sp):
            shallow = set(open(sp).read().split())
        out = git(d, "log", "--first-parent", "--diff-merges=first-parent", "--no-renames", "--name-only",
                  "--format=%x00%H%x09%P%x09%ct%x09%an%x09%ae", "HEAD")
        commits = []
        for block in out.split("\x00")[1:]:
            lines = block.split("\n")
            h, parents, ct, an, ae = lines[0].split("\t")
            if h in shallow:
                continue
            files = [x for x in lines[1:] if x]
            commits.append({"h": h, "parents": parents.split(), "day": dt.datetime.fromtimestamp(int(ct), dt.timezone.utc).date().toordinal(),
                            "an": an, "ae": ae, "files": files})
        # the author of a merged change is the author of the merge's second parent
        second = [c["parents"][1] for c in commits if len(c["parents"]) > 1]
        authors = {}
        if second:
            raw = subprocess.run(["git", "-C", d, "cat-file", "--batch"], input=("\n".join(second) + "\n").encode(),
                                 capture_output=True, env=GIT_ENV, check=True).stdout
            pos = 0
            while pos < len(raw):
                nl = raw.index(b"\n", pos)
                head = raw[pos:nl].split()
                if len(head) != 3:
                    pos = nl + 1
                    continue
                size = int(head[2])
                body = raw[nl + 1: nl + 1 + size].decode("utf-8", "replace")
                pos = nl + 1 + size + 1
                m = re.search(r"^author (.*) <([^>]*)> \d+", body, re.M)
                if m:
                    authors[head[0].decode()] = (m.group(1), m.group(2))
        self.all_days, self.human_days = {}, {}
        self.commit_days = []
        for c in commits:
            an, ae = c["an"], c["ae"]
            if len(c["parents"]) > 1 and c["parents"][1] in authors:
                an, ae = authors[c["parents"][1]]
            bot = is_bot(an, ae)
            self.commit_days.append((c["day"], c["files"]))
            for f in c["files"]:
                self.all_days.setdefault(f, []).append(c["day"])
                if not bot:
                    self.human_days.setdefault(f, []).append(c["day"])
        for dd in (self.all_days, self.human_days):
            for v in dd.values():
                v.sort()
        self.commit_days.sort(key=lambda x: x[0])
        self.n_commits = len(commits)
        self.first_day = min((c["day"] for c in commits), default=None)
        self._trees = {}

    def tree_before(self, day_ord):
        """Files in the branch tree at the last first-parent commit before the day (00:00 UTC)."""
        if day_ord not in self._trees:
            iso = dt.date.fromordinal(day_ord).isoformat()
            sha = git(self.d, "rev-list", "--first-parent", "-1", f"--before={iso}T00:00:00Z", "HEAD").strip()
            self._trees[day_ord] = set(git(self.d, "ls-tree", "-r", "--name-only", "-z", sha).split("\x00")) - {""} if sha else set()
        return self._trees[day_ord]

    def count(self, f, lo, hi, human=False):
        """Changes to f with lo <= day < hi."""
        xs = (self.human_days if human else self.all_days).get(f, [])
        return bisect.bisect_left(xs, hi) - bisect.bisect_left(xs, lo)

    def touched_between(self, lo, hi):
        """Files changed by any first-parent change with lo <= day <= hi."""
        i = bisect.bisect_left(self.commit_days, (lo,))
        s = set()
        while i < len(self.commit_days) and self.commit_days[i][0] <= hi:
            s.update(self.commit_days[i][1])
            i += 1
        return s


# ---------------------------------------------------------------- matching
def bucket(a):
    return 0 if a == 0 else min(8, int(math.log2(a)) + 1)


def topdir(p):
    return p.split("/", 1)[0] if "/" in p else ""


def ext(p):
    b = p.rsplit("/", 1)[-1]
    return b.rsplit(".", 1)[-1].lower() if "." in b else ""


def draw(lst, n, used, rng):
    """Up to n distinct items of lst not in used (used is updated)."""
    got = []
    if n <= 0 or not lst:
        return got
    tries = 0
    while len(got) < n and tries < 40 * n and len(lst) > 8 * (n + len(used)):
        x = lst[rng.randrange(len(lst))]
        tries += 1
        if x not in used:
            used.add(x)
            got.append(x)
    if len(got) < n:
        free = [x for x in lst if x not in used]
        pick = rng.sample(free, min(n - len(got), len(free)))
        used.update(pick)
        got += pick
    return got


class Matcher:
    """Candidate controls for one incident and one repository."""

    def __init__(self, files_with_a, extension):
        self.by_a = {}
        self.cells, self.wide = {}, {}
        for f, a in sorted(files_with_a.items()):
            b = bucket(a)
            key = (b, topdir(f), ext(f) if extension else None)
            self.cells.setdefault(key, []).append(f)
            self.wide.setdefault((b, ext(f) if extension else None), []).append(f)
            self.by_a.setdefault(a, []).append(f)
        self.extension = extension
        self.a_values = sorted(self.by_a)

    def pick(self, f, a, k, used, rng):
        b = bucket(a)
        e = ext(f) if self.extension else None
        out = [(x, "same bucket, same top-level directory" + (", same extension" if self.extension else ""))
               for x in draw(self.cells.get((b, topdir(f), e), []), k, used, rng)]
        if len(out) < k and self.extension:
            out += [(x, "same bucket, same extension") for x in draw(self.wide.get((b, e), []), k - len(out), used, rng)]
        if len(out) < k:
            pool = [x for key, v in self.cells.items() if key[0] == b for x in v] if self.extension else self.wide.get((b, None), [])
            out += [(x, "same bucket") for x in draw(pool, k - len(out), used, rng)]
        if len(out) < k:
            la = math.log2(1 + a)
            for av in sorted(self.a_values, key=lambda v: (abs(math.log2(1 + v) - la), v)):
                out += [(x, "nearest activity") for x in draw(self.by_a[av], k - len(out), used, rng)]
                if len(out) >= k:
                    break
        return out


# ---------------------------------------------------------------- study
def windows_of(fus, iid):
    return [(dt.date.fromisoformat(f["start"]).toordinal(), dt.date.fromisoformat(f["end"]).toordinal(), f["start"], f["end"])
            for f in fus.get(iid, [])]


def build_org(org, rj, args):
    log(f"== {org}: rebuilding footprints and pool with reinjury.py")
    pool, fus, asof, _ = (rj.wikimedia_pool() if org == "wikimedia" else rj.gitlab_pool())
    usable = [r for r in pool if r.get("fixes") and not r.get("skip")]
    A = [r for r in usable if r["studied"]]
    repos = sorted({x for a in A for x, _ in rj.footprint(a)})
    hist, clone_status = {}, {}
    for repo in repos:
        d, st = clone(org, repo)
        clone_status[repo] = st
        log(f"  {repo}: {st}")
        if d:
            t0 = time.time()
            try:
                hist[repo] = History(d)
            except RuntimeError as e:
                clone_status[repo] = f"history unreadable: {e}"
                continue
            log(f"    history: {hist[repo].n_commits} first-parent changes ({time.time() - t0:.0f}s)")
    # later-incident fix files for each A (the re-injury rule, file by file)
    reinj = {}
    for a in A:
        a_ids = {f["id"] for f in a["fixes"]}
        for b in usable:
            if b["id"] == a["id"] or rj.day(b["date"]) <= rj.day(a["date"]):
                continue
            if not any(f["start"] <= b["date"] <= f["end"] for f in fus.get(a["id"], [])):
                continue
            gap = (rj.day(b["date"]) - rj.day(a["date"])).days
            for f in b["fixes"]:
                if f["id"] in a_ids:
                    continue
                for p in f["files"]:
                    k = (f["repo"], p)
                    reinj.setdefault(a["id"], {}).setdefault(k, set()).add(gap)
    return {"org": org, "A": A, "fus": fus, "asof": asof, "hist": hist, "clone_status": clone_status,
            "reinj": reinj, "pool_usable": len(usable)}


def outcomes(ctx, a, repo, path):
    h = ctx["hist"][repo]
    wins = windows_of(ctx["fus"], a["id"])
    gaps = ctx["reinj"].get(a["id"], {}).get((repo, path), set())
    exp = any(h.count(path, s + 1, e + 1, human=True) > 0 for s, e, _, _ in wins)
    return {"reinjury": int(bool(gaps)), "reinjury_7d": int(any(g >= 7 for g in gaps)), "exposure": int(exp)}


def sample_org(ctx):
    """Fix-file records and control records for every variant and seed."""
    recs = {"fix": [], "ctrl": []}
    for a in ctx["A"]:
        day = dt.date.fromisoformat(a["date"]).toordinal()
        fp = sorted({(r, p) for f in a["fixes"] for p in f["files"] for r in [f["repo"]]})
        fp_set = set(fp)
        by_repo = {}
        for repo, p in fp:
            by_repo.setdefault(repo, []).append(p)
        for repo, paths in sorted(by_repo.items()):
            if repo not in ctx["hist"]:
                for p in paths:
                    recs["fix"].append({"incident": a["id"], "date": a["date"], "repo": repo, "path": p, "covered": 0})
                continue
            h = ctx["hist"][repo]
            tree = h.tree_before(day)
            if not tree:
                for p in paths:
                    recs["fix"].append({"incident": a["id"], "date": a["date"], "repo": repo, "path": p, "covered": 0,
                                        "note": "no tree before the incident day"})
                continue
            excl = {p for r, p in fp_set if r == repo}
            act = {f: h.count(f, day - 365, day) for f in tree if f not in excl}
            recent = h.touched_between(day, day + RECENT_DAYS)
            act_recent = {f: v for f, v in act.items() if f in recent}
            matchers = {"primary": Matcher(act, False), "S3_same_extension": Matcher(act, True),
                        "S2_recently_touched": Matcher(act_recent, False)}
            for p in paths:
                fa = h.count(p, day - 365, day)
                eligible = p in tree
                o = outcomes(ctx, a, repo, p)
                recs["fix"].append({"incident": a["id"], "date": a["date"], "repo": repo, "path": p, "covered": 1,
                                    "existed_before": int(eligible), "prior_changes_365d": fa, "bucket": bucket(fa), **o})
            for variant, m in matchers.items():
                for seed in SEEDS:
                    rng = random.Random(f"{ctx['org']}|{a['id']}|{repo}|{variant}|{seed}")
                    used = set()
                    for p in paths:
                        eligible = p in tree
                        if not eligible:
                            continue
                        fa = h.count(p, day - 365, day)
                        for j, (c, how) in enumerate(m.pick(p, fa, K, used, rng)):
                            recs["ctrl"].append({"variant": variant, "seed": seed, "slot": j, "incident": a["id"], "repo": repo,
                                                 "fix_path": p, "fix_prior": fa, "path": c, "prior_changes_365d": act[c],
                                                 "match": how, **outcomes(ctx, a, repo, c)})
            # S4: files the fix created, matched as bucket 0 (primary matcher)
            for seed in SEEDS:
                rng = random.Random(f"{ctx['org']}|{a['id']}|{repo}|S4|{seed}")
                used = set()
                for p in paths:
                    if p in tree:
                        continue
                    for j, (c, how) in enumerate(matchers["primary"].pick(p, 0, K, used, rng)):
                        recs["ctrl"].append({"variant": "S4_new_files", "seed": seed, "slot": j, "incident": a["id"], "repo": repo,
                                             "fix_path": p, "fix_prior": 0, "path": c, "prior_changes_365d": act[c],
                                             "match": how, **outcomes(ctx, a, repo, c)})
    return recs


# ---------------------------------------------------------------- estimates
def incident_table(recs, variant, outcome, busy_out=False, new_files=False):
    """Per incident: fix files, fix events, controls, control events, incident-level
    fix indicator, incident-level control share (mean over seed x slot footprints)."""
    fix = [r for r in recs["fix"] if r.get("covered")]
    if new_files:
        fix = [r for r in fix if True]
    else:
        fix = [r for r in fix if r.get("existed_before")]
    if busy_out:
        fix = [r for r in fix if r["prior_changes_365d"] <= BUSY_PER_YEAR]
    keep = {(r["incident"], r["repo"], r["path"]) for r in fix}
    cvars = {variant} | ({"S4_new_files"} if new_files else set())
    ctrl = [c for c in recs["ctrl"] if c["variant"] in cvars and (c["incident"], c["repo"], c["fix_path"]) in keep]
    # fix files with no control at all are left out of both arms
    has_ctrl = {(c["incident"], c["repo"], c["fix_path"]) for c in ctrl}
    fix = [r for r in fix if (r["incident"], r["repo"], r["path"]) in has_ctrl]
    inc = {}
    for r in fix:
        t = inc.setdefault(r["incident"], {"nf": 0, "ef": 0, "nc": 0, "ec": 0, "fp": {}})
        t["nf"] += 1
        t["ef"] += r[outcome]
    for c in ctrl:
        t = inc[c["incident"]]
        t["nc"] += 1
        t["ec"] += c[outcome]
        k = (c["seed"], c["slot"])
        t["fp"][k] = max(t["fp"].get(k, 0), c[outcome])
    ids = sorted(inc)
    arr = np.array([[inc[i]["nf"], inc[i]["ef"], inc[i]["nc"], inc[i]["ec"], int(inc[i]["ef"] > 0),
                     (sum(inc[i]["fp"].values()) / (len(SEEDS) * K))] for i in ids], dtype=float)
    per_seed = {}
    for s in SEEDS:
        cs = [c for c in ctrl if c["seed"] == s]
        per_seed[s] = (sum(c[outcome] for c in cs), len(cs))
    return ids, arr, per_seed


def rr(a, n1, c, n0):
    if n1 == 0 or n0 == 0:
        return None
    p1, p0 = a / n1, c / n0
    return float("inf") if p0 == 0 else p1 / p0


def boot_ci(vals):
    v = np.array(vals, dtype=float)
    lo = float(np.percentile(v, 2.5))
    inf_share = float(np.mean(np.isinf(v)))
    hi = "unbounded" if inf_share > 0.025 else float(np.percentile(v[np.isfinite(v)], 97.5))
    return lo, hi


def fmt(x):
    if x is None:
        return None
    if isinstance(x, str):
        return x
    return "inf" if math.isinf(x) else round(x, 3)


def estimate(tables):
    """tables: {org: (ids, arr, per_seed)}.  File- and incident-level RR per org and
    Mantel-Haenszel pooled, with cluster-bootstrap CIs."""
    res = {}
    rng = np.random.default_rng(BOOT_SEED)
    boot_idx = {o: [rng.integers(0, len(t[0]), len(t[0])) for _ in range(BOOT)] if len(t[0]) else [] for o, t in tables.items()}

    def file_stats(arr):
        nf, ef, nc, ec = arr[:, 0].sum(), arr[:, 1].sum(), arr[:, 2].sum(), arr[:, 3].sum()
        return nf, ef, nc, ec

    def inc_stats(arr):
        n = len(arr)
        return n, arr[:, 4].sum(), n, arr[:, 5].sum()

    for level, fn in (("file_level", file_stats), ("incident_level", inc_stats)):
        for o, (ids, arr, per_seed) in tables.items():
            if not len(ids):
                res.setdefault(level, {})[o] = None
                continue
            nf, ef, nc, ec = fn(arr)
            bs = []
            for ix in boot_idx[o]:
                bnf, bef, bnc, bec = fn(arr[ix])
                bs.append(rr(bef, bnf, bec, bnc))
            lo, hi = boot_ci([b for b in bs if b is not None])
            d = {"incidents": len(ids), "fix_units": int(nf), "fix_events": int(ef), "fix_risk": round(ef / nf, 4),
                 "control_units": int(nc) if level == "file_level" else int(nc), "control_events": round(float(ec), 2),
                 "control_risk": round(ec / nc, 4), "relative_risk": fmt(rr(ef, nf, ec, nc)),
                 "ci95": [fmt(lo), fmt(hi)]}
            if level == "file_level":
                d["relative_risk_by_seed"] = {s: fmt(rr(ef, nf, per_seed[s][0], per_seed[s][1])) for s in SEEDS}
            res.setdefault(level, {})[o] = d
        # Mantel-Haenszel across organisations
        orgs = [o for o in tables if len(tables[o][0])]
        if len(orgs) > 1:
            def mh(stats):
                num = sum(ef * nc / (nf + nc) for nf, ef, nc, ec in stats)
                den = sum(ec * nf / (nf + nc) for nf, ef, nc, ec in stats)
                return float("inf") if den == 0 else num / den
            point = mh([fn(tables[o][1]) for o in orgs])
            bs = [mh([fn(tables[o][1][boot_idx[o][b]]) for o in orgs]) for b in range(BOOT)]
            lo, hi = boot_ci(bs)
            res[level]["both_mantel_haenszel"] = {"relative_risk": fmt(point), "ci95": [fmt(lo), fmt(hi)]}
    return res


VARIANTS = {
    "primary": ("primary", False, False),
    "S1_busy_files_out": ("primary", True, False),
    "S2_recently_touched_controls": ("S2_recently_touched", False, False),
    "S3_same_extension": ("S3_same_extension", False, False),
    "S4_new_files_in": ("primary", False, True),
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--org", choices=["wikimedia", "gitlab", "both"], default="both")
    args = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    rj = load_reinjury()
    orgs = ["wikimedia", "gitlab"] if args.org == "both" else [args.org]
    ctxs, recs = {}, {}
    for o in orgs:
        ctxs[o] = build_org(o, rj, args)
        t0 = time.time()
        recs[o] = sample_org(ctxs[o])
        log(f"  sampled {len(recs[o]['fix'])} fix files, {len(recs[o]['ctrl'])} control draws ({time.time() - t0:.0f}s)")

    summary = {"design": "see RESULTS.md (pre-stated)", "k_controls_per_fix_file": K, "seeds": SEEDS,
               "bootstrap_replicates": BOOT, "bootstrap_seed": BOOT_SEED, "busy_threshold_changes_per_year": BUSY_PER_YEAR,
               "network_calls_replay_caches": rj.net, "orgs": {}}
    for o in orgs:
        c, r = ctxs[o], recs[o]
        fix = r["fix"]
        cov = [x for x in fix if x.get("covered")]
        elig = [x for x in cov if x.get("existed_before")]
        prim = [x for x in r["ctrl"] if x["variant"] == "primary"]
        how = {}
        for x in prim:
            how[x["match"]] = how.get(x["match"], 0) + 1
        s2 = [x for x in r["ctrl"] if x["variant"] == "S2_recently_touched"]
        summary["orgs"][o] = {
            "incidents_A": len(c["A"]), "later_incident_pool": c["pool_usable"],
            "repositories": len(c["clone_status"]), "repositories_cloned": len(c["hist"]),
            "clone_status": c["clone_status"],
            "fix_file_instances": len(fix), "in_cloned_repositories": len(cov),
            "existed_before_incident": len(elig),
            "incidents_with_an_eligible_fix_file": len({x["incident"] for x in elig}),
            "eligible_fix_files_busy_over_52_per_year": sum(1 for x in elig if x["prior_changes_365d"] > BUSY_PER_YEAR),
            "prior_changes_365d_fix_files_median": float(np.median([x["prior_changes_365d"] for x in elig])) if elig else None,
            "prior_changes_365d_primary_controls_median": float(np.median([x["prior_changes_365d"] for x in prim])) if prim else None,
            "prior_changes_365d_fix_files_mean": round(float(np.mean([x["prior_changes_365d"] for x in elig])), 2) if elig else None,
            "prior_changes_365d_primary_controls_mean": round(float(np.mean([x["prior_changes_365d"] for x in prim])), 2) if prim else None,
            "primary_control_match_levels": how,
            "S2_controls_drawn": len(s2), "S2_controls_wanted": len(elig) * K * len(SEEDS),
            "history_first_day": {k: dt.date.fromordinal(h.first_day).isoformat() for k, h in c["hist"].items() if h.first_day},
        }
        # which eligible fix files carry the re-injury events (transparency, not an estimate)
        hit = {}
        for x in elig:
            if x["reinjury"]:
                e = hit.setdefault(f"{x['repo']}:{x['path']}", {"incidents": 0, "prior_changes_365d": []})
                e["incidents"] += 1
                e["prior_changes_365d"].append(x["prior_changes_365d"])
        per_inc = {}
        for x in elig:
            per_inc[x["incident"]] = per_inc.get(x["incident"], 0) + x["reinjury"]
        summary["orgs"][o]["reinjured_eligible_fix_files"] = dict(sorted(hit.items(), key=lambda kv: -kv[1]["incidents"]))
        summary["orgs"][o]["reinjury_file_events_per_incident_top5"] = sorted(per_inc.values(), reverse=True)[:5]
    results = {}
    for outcome in ("reinjury", "exposure", "reinjury_7d"):
        for vname, (cvar, busy, new) in VARIANTS.items():
            if outcome == "reinjury_7d" and vname != "primary":
                continue
            tables = {o: incident_table(recs[o], cvar, outcome, busy, new) for o in orgs}
            label = "S5_B_at_least_7_days_after_A" if outcome == "reinjury_7d" else vname
            key = "reinjury" if outcome == "reinjury_7d" else outcome
            results.setdefault(key, {})[label] = estimate(tables)
            log(f"  {key} {label}: done")
    summary["results"] = results
    with open(os.path.join(OUT, "summary.json"), "w") as f:
        json.dump(summary, f, indent=1)
    with open(os.path.join(OUT, "fixfiles.csv"), "w", newline="") as f:
        cols = ["org", "incident", "date", "repo", "path", "covered", "existed_before", "prior_changes_365d", "bucket",
                "reinjury", "reinjury_7d", "exposure", "note"]
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        for o in orgs:
            for r in recs[o]["fix"]:
                w.writerow({"org": o, **r})
    with open(os.path.join(OUT, "controls_seed1.csv"), "w", newline="") as f:
        cols = ["org", "variant", "incident", "repo", "fix_path", "fix_prior", "slot", "path", "prior_changes_365d", "match",
                "reinjury", "reinjury_7d", "exposure"]
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        for o in orgs:
            for r in recs[o]["ctrl"]:
                if r["seed"] == 1:
                    w.writerow({"org": o, **r})
    print(json.dumps(summary["results"], indent=1))


if __name__ == "__main__":
    main()
