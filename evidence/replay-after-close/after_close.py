#!/usr/bin/env python3
"""After-close study: is an incident's fix files' extra re-injury risk (against
matched control files) lower after the incident's follow-up closed than while
it was open?

The design is pre-registered in DESIGN.md (committed before this script).  This
script:

  1. rebuilds incidents, fix files, the later-incident pool, follow-up windows
     and the matched controls with ../replay-baseline/baseline.py's own
     functions (same seeds, same controls), and checks that it reproduces the
     baseline's primary re-injury counts;
  2. for every incident whose follow-ups all closed, counts re-injury events
     (distinct later incidents whose fix touched the file) and human changes per
     file-year in the open period and in the year after the close, for fix files
     and controls;
  3. reports R = RR_after / RR_open per organisation and pooled
     (Mantel-Haenszel by organisation) with a cluster bootstrap over incidents,
     for the primary analysis, the variants V1-V7 and the placebo.

Output: out/summary.json (every figure in RESULTS.md), out/incidents.csv (one
row per closed incident: periods and the primary counts), out/after_close_events.csv
(fix-file re-injury events in the after period).  Paths and public URLs only.

Run:  python3 -I after_close.py [--git-cache DIR]
      DIR defaults to ../replay-baseline/cache/git (the baseline's clones).
"""
import argparse
import bisect
import csv
import datetime as dt
import importlib.util
import json
import math
import os
import statistics
import sys
import time

import numpy as np

sys.dont_write_bytecode = True

HERE = os.path.dirname(os.path.abspath(__file__))
EVID = os.path.dirname(HERE)
OUT = os.path.join(HERE, "out")

BOOT = 2000
BOOT_SEED = 20261217
AFTER_DAYS = 365
AFTERSHOCK_DAYS = 30      # V7
B_MIN_GAP = 7             # V6
BUSY = 52                 # V4 (baseline S1)
YEAR = 365.25
EXPECTED_BASELINE = {"wikimedia": (162, 10, 4050, 61), "gitlab": (1217, 119, 30350, 1278)}


def log(*a):
    print(*a, file=sys.stderr, flush=True)


def load_baseline(git_cache):
    spec = importlib.util.spec_from_file_location("baseline_mod", os.path.join(EVID, "replay-baseline", "baseline.py"))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    if git_cache:
        m.GITC = os.path.abspath(git_cache)
    log("git clones:", m.GITC)
    return m


# ---------------------------------------------------------------- day sets
def merge(intervals):
    """Inclusive (lo, hi) day intervals -> sorted, disjoint, merged."""
    out = []
    for lo, hi in sorted(x for x in intervals if x[0] <= x[1]):
        if out and lo <= out[-1][1] + 1:
            out[-1] = (out[-1][0], max(out[-1][1], hi))
        else:
            out.append((lo, hi))
    return out


def ndays(iv):
    return sum(hi - lo + 1 for lo, hi in iv)


def clip(iv, lo=None, hi=None):
    return merge([(max(a, lo) if lo is not None else a, min(b, hi) if hi is not None else b) for a, b in iv])


def last_days(iv, d):
    """The last d days of a merged interval set."""
    out, left = [], d
    for lo, hi in reversed(iv):
        if left <= 0:
            break
        take = min(left, hi - lo + 1)
        out.append((hi - take + 1, hi))
        left -= take
    return merge(out)


def inside(x, iv):
    i = bisect.bisect_right(iv, (x, float("inf"))) - 1
    return i >= 0 and iv[i][0] <= x <= iv[i][1]


def count_in(sorted_days, iv):
    return sum(bisect.bisect_right(sorted_days, hi) - bisect.bisect_left(sorted_days, lo) for lo, hi in iv)


# ---------------------------------------------------------------- study data
def later_fix_map(ctx, rj):
    """A id -> (repo, path) -> {B id: (B day ordinal, gap days)} for every later
    incident B in the pool (any day after A), fix changes of A excluded."""
    pool = ctx["pool"]
    out = {}
    for a in ctx["A"]:
        a_ids = {f["id"] for f in a["fixes"]}
        ad = rj.day(a["date"])
        m = out.setdefault(a["id"], {})
        for b in pool:
            if b["id"] == a["id"] or rj.day(b["date"]) <= ad:
                continue
            bd = rj.day(b["date"])
            for f in b["fixes"]:
                if f["id"] in a_ids:
                    continue
                for p in f["files"]:
                    m.setdefault((f["repo"], p), {})[b["id"]] = (bd.toordinal(), (bd - ad).days)
    return out


def units_of(recs):
    """Per incident: list of fix units and control units (primary controls, all seeds)."""
    fix = [r for r in recs["fix"] if r.get("covered") and r.get("existed_before")]
    ctrl = [c for c in recs["ctrl"] if c["variant"] == "primary"]
    has = {(c["incident"], c["repo"], c["fix_path"]) for c in ctrl}
    by = {}
    for r in fix:
        if (r["incident"], r["repo"], r["path"]) in has:
            by.setdefault(r["incident"], {"fix": [], "ctrl": []})["fix"].append(
                {"repo": r["repo"], "path": r["path"], "prior": r["prior_changes_365d"], "fix_path": r["path"]})
    for c in ctrl:
        if c["incident"] in by:
            by[c["incident"]]["ctrl"].append({"repo": c["repo"], "path": c["path"], "prior": c["prior_changes_365d"],
                                              "fix_path": c["fix_path"], "fix_prior": c["fix_prior"]})
    return by


def periods(ctx, a, asof_last, placebo_m=None):
    """Open/after day sets for incident a.  Returns None when the incident does not
    belong to the analysis (still open for the primary; closed for the placebo)."""
    fus = ctx["fus"].get(a["id"], [])
    if not fus:
        return None
    closed = all(not f["still_open"] for f in fus)
    wins = [(dt.date.fromisoformat(f["start"]).toordinal(), dt.date.fromisoformat(f["end"]).toordinal()) for f in fus]
    first = min(s for s, _ in wins)
    if placebo_m is None:
        if not closed:
            return None
        C = max(e for _, e in wins)
    else:
        if closed:
            return None
        C = first + placebo_m
        if C >= asof_last:
            return None
    O = clip(merge(wins), hi=C)
    O_exp = clip(merge([(s + 1, e) for s, e in wins]), hi=C)     # change-rate outcome: window's first day out
    return {"C": C, "first": first, "O": O, "O_exp": O_exp, "asof_last": asof_last,
            "statuses": [f.get("status") for f in fus]}


def variant_periods(pr, variant, a_day):
    """(open set for re-injury, open set for change rate, after set) under a variant."""
    C, last = pr["C"], pr["asof_last"]
    P = merge([(C + 1, min(C + AFTER_DAYS, last))])
    O, Oe = pr["O"], pr["O_exp"]
    if variant == "V1_equal_windows":
        D = min(AFTER_DAYS, ndays(O), max(0, last - C))
        De = min(AFTER_DAYS, ndays(Oe), max(0, last - C))
        return last_days(O, D), last_days(Oe, De), merge([(C + 1, C + D)]), merge([(C + 1, C + De)])
    if variant == "V2_after_to_asof":
        P = merge([(C + 1, last)])
    if variant == "V7_aftershock_days_out":
        O = clip(O, lo=a_day + AFTERSHOCK_DAYS + 1)
        Oe = clip(Oe, lo=a_day + AFTERSHOCK_DAYS + 1)
    return O, Oe, P, P


VARIANTS = ["primary", "V1_equal_windows", "V2_after_to_asof", "V3_files_alive_at_close", "V4_busy_files_out",
            "V5_resolved_only_wikimedia", "V6_B_at_least_7_days_after_A", "V7_aftershock_days_out", "placebo"]


def table(ctx, units, lfm, variant, placebo_m=None):
    """Per incident row: [aO, T1O, bO, T0O, aP, T1P, bP, T0P] for re-injury and for change rate."""
    rj_rows, ch_rows, ids, meta = [], [], [], []
    h_of = ctx["hist"]
    for a in ctx["A"]:
        if a["id"] not in units:
            continue
        pr = periods(ctx, a, ctx["asof_last"], placebo_m if variant == "placebo" else None)
        if pr is None:
            continue
        if variant == "V5_resolved_only_wikimedia" and ctx["org"] == "wikimedia" and any(s != "Resolved" for s in pr["statuses"]):
            continue
        a_day = dt.date.fromisoformat(a["date"]).toordinal()
        O, Oe, P, Pe = variant_periods(pr, "primary" if variant == "placebo" else variant, a_day)
        u = units[a["id"]]
        fixu, ctrlu = u["fix"], u["ctrl"]
        if variant == "V4_busy_files_out":
            keep = {(x["repo"], x["path"]) for x in fixu if x["prior"] <= BUSY}
            fixu = [x for x in fixu if (x["repo"], x["path"]) in keep]
            ctrlu = [x for x in ctrlu if (x["repo"], x["fix_path"]) in keep]
        if variant == "V3_files_alive_at_close":
            alive = {}
            for repo in {x["repo"] for x in fixu + ctrlu}:
                alive[repo] = h_of[repo].tree_before(pr["C"] + 1)
            fixu = [x for x in fixu if x["path"] in alive[x["repo"]]]
            ctrlu = [x for x in ctrlu if x["path"] in alive[x["repo"]]]
        if not fixu or not ctrlu:
            continue
        nO, nP, nOe, nPe = ndays(O), ndays(P), ndays(Oe), ndays(Pe)
        mp = lfm.get(a["id"], {})

        def ev(x, iv):
            bs = mp.get((x["repo"], x["path"]), {})
            return sum(1 for bd, gap in bs.values() if inside(bd, iv)
                       and (variant != "V6_B_at_least_7_days_after_A" or gap >= B_MIN_GAP))

        def ch(x, iv):
            return count_in(h_of[x["repo"]].human_days.get(x["path"], []), iv)

        r1 = [sum(ev(x, O) for x in fixu), len(fixu) * nO / YEAR, sum(ev(x, O) for x in ctrlu), len(ctrlu) * nO / YEAR,
              sum(ev(x, P) for x in fixu), len(fixu) * nP / YEAR, sum(ev(x, P) for x in ctrlu), len(ctrlu) * nP / YEAR]
        r2 = [sum(ch(x, Oe) for x in fixu), len(fixu) * nOe / YEAR, sum(ch(x, Oe) for x in ctrlu), len(ctrlu) * nOe / YEAR,
              sum(ch(x, Pe) for x in fixu), len(fixu) * nPe / YEAR, sum(ch(x, Pe) for x in ctrlu), len(ctrlu) * nPe / YEAR]
        rj_rows.append(r1)
        ch_rows.append(r2)
        ids.append(a["id"])
        meta.append({"incident": a["id"], "date": a["date"], "close_day": dt.date.fromordinal(pr["C"]).isoformat(),
                     "open_days": nO, "after_days": nP, "fix_units": len(fixu), "control_units": len(ctrlu)})
    return ids, np.array(rj_rows, dtype=float).reshape(-1, 8), np.array(ch_rows, dtype=float).reshape(-1, 8), meta


# ---------------------------------------------------------------- estimates
def ratio(n, d):
    if d == 0:
        return float("inf") if n > 0 else float("nan")
    return n / d


def org_stats(arr):
    s = arr.sum(axis=0)
    aO, T1O, bO, T0O, aP, T1P, bP, T0P = s
    rr_o = ratio(aO * T0O, bO * T1O) if T1O > 0 and T0O > 0 else float("nan")
    rr_p = ratio(aP * T0P, bP * T1P) if T1P > 0 and T0P > 0 else float("nan")
    R = ratio(aP * T0P * bO * T1O, bP * T1P * aO * T0O) if min(T1O, T0O, T1P, T0P) > 0 else float("nan")
    return rr_o, rr_p, R


def mh_stats(arrs):
    num = {"O": 0.0, "P": 0.0}
    den = {"O": 0.0, "P": 0.0}
    for arr in arrs:
        aO, T1O, bO, T0O, aP, T1P, bP, T0P = arr.sum(axis=0)
        for k, (a, T1, b, T0) in (("O", (aO, T1O, bO, T0O)), ("P", (aP, T1P, bP, T0P))):
            T = T1 + T0
            if T > 0:
                num[k] += a * T0 / T
                den[k] += b * T1 / T
    return ratio(num["O"], den["O"]), ratio(num["P"], den["P"]), ratio(num["P"] * den["O"], den["P"] * num["O"])


def ci(vals):
    v = np.array(vals, dtype=float)
    nan = int(np.isnan(v).sum())
    v = v[~np.isnan(v)]
    if not len(v):
        return [None, None], nan
    inf_share = float(np.mean(np.isinf(v)))
    zero_share = float(np.mean(v == 0))
    lo = 0.0 if zero_share > 0.025 else float(np.percentile(v, 2.5))
    hi = "unbounded" if inf_share > 0.025 else float(np.percentile(v[np.isfinite(v)], 97.5))
    return [fmt(lo), fmt(hi)], nan


def fmt(x):
    if x is None:
        return None
    if isinstance(x, str):
        return x
    if isinstance(x, float) and math.isnan(x):
        return None
    return "inf" if math.isinf(x) else round(float(x), 3)


def estimate(tabs, rng_seed):
    """tabs: {org: (ids, arr)}."""
    rng = np.random.default_rng(rng_seed)
    orgs = [o for o in tabs if len(tabs[o][0])]
    idx = {o: [rng.integers(0, len(tabs[o][0]), len(tabs[o][0])) for _ in range(BOOT)] for o in orgs}
    res = {}
    for o in orgs:
        arr = tabs[o][1]
        s = arr.sum(axis=0)
        rr_o, rr_p, R = org_stats(arr)
        boots = [org_stats(arr[ix]) for ix in idx[o]]
        cis = [ci([b[k] for b in boots]) for k in range(3)]
        res[o] = {
            "incidents": len(tabs[o][0]),
            "open": {"fix_events": int(s[0]), "fix_file_years": round(s[1], 1), "control_events": int(s[2]),
                     "control_file_years": round(s[3], 1),
                     "fix_rate_per_file_year": fmt(ratio(s[0], s[1])), "control_rate_per_file_year": fmt(ratio(s[2], s[3]))},
            "after": {"fix_events": int(s[4]), "fix_file_years": round(s[5], 1), "control_events": int(s[6]),
                      "control_file_years": round(s[7], 1),
                      "fix_rate_per_file_year": fmt(ratio(s[4], s[5])), "control_rate_per_file_year": fmt(ratio(s[6], s[7]))},
            "RR_open": fmt(rr_o), "RR_open_ci95": cis[0][0],
            "RR_after": fmt(rr_p), "RR_after_ci95": cis[1][0],
            "R": fmt(R), "R_ci95": cis[2][0], "R_bootstrap_undefined_0_over_0": cis[2][1],
            "R_bootstrap_share_inf": round(float(np.mean([math.isinf(b[2]) for b in boots])), 4),
            "R_bootstrap_share_zero": round(float(np.mean([b[2] == 0 for b in boots])), 4),
        }
    if len(orgs) > 1:
        rr_o, rr_p, R = mh_stats([tabs[o][1] for o in orgs])
        boots = [mh_stats([tabs[o][1][idx[o][b]] for o in orgs]) for b in range(BOOT)]
        cis = [ci([b[k] for b in boots]) for k in range(3)]
        res["both_mantel_haenszel"] = {
            "RR_open": fmt(rr_o), "RR_open_ci95": cis[0][0], "RR_after": fmt(rr_p), "RR_after_ci95": cis[1][0],
            "R": fmt(R), "R_ci95": cis[2][0], "R_bootstrap_undefined_0_over_0": cis[2][1],
            "R_bootstrap_share_inf": round(float(np.mean([math.isinf(b[2]) for b in boots])), 4),
            "R_bootstrap_share_zero": round(float(np.mean([b[2] == 0 for b in boots])), 4)}
    return res


def verdict(pooled):
    lo, hi = pooled["R_ci95"]
    if hi not in (None, "unbounded") and hi < 1:
        return "supported"
    if lo is not None and lo > 1:
        return "contradicted"
    return "not supported (inconclusive)"


# ---------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--git-cache", default=None, help="the baseline's git clones (default ../replay-baseline/cache/git)")
    args = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    bl = load_baseline(args.git_cache)
    rj = bl.load_reinjury()
    ctxs, recs, units, lfm = {}, {}, {}, {}
    for o in ("wikimedia", "gitlab"):
        ctx = bl.build_org(o, rj, None)
        pool, _, asof, _ = (rj.wikimedia_pool() if o == "wikimedia" else rj.gitlab_pool())
        ctx["pool"] = [r for r in pool if r.get("fixes") and not r.get("skip")]
        ctx["asof_last"] = dt.date.fromisoformat(asof).toordinal() - 1
        ctxs[o] = ctx
        missing = [r for r, s in ctx["clone_status"].items() if not (s == "cached" or s.startswith("cloned"))]
        if missing:
            log(f"  {o}: repositories not available: {missing}")
        t0 = time.time()
        recs[o] = bl.sample_org(ctx)
        log(f"  {o}: sampled ({time.time() - t0:.0f}s)")
        # reproduction check against the baseline's primary re-injury table
        _, arr, _ = bl.incident_table(recs[o], "primary", "reinjury")
        got = tuple(int(round(x)) for x in arr[:, :4].sum(axis=0))
        log(f"  {o}: baseline primary re-injury reproduced as {got}, expected {EXPECTED_BASELINE[o]}")
        if got != EXPECTED_BASELINE[o]:
            sys.exit(f"baseline not reproduced for {o}: {got} != {EXPECTED_BASELINE[o]}")
        units[o] = units_of(recs[o])
        lfm[o] = later_fix_map(ctx, rj)

    summary = {"design": "DESIGN.md (pre-registered)", "bootstrap_replicates": BOOT, "bootstrap_seed": BOOT_SEED,
               "after_days_cap": AFTER_DAYS, "file_year_days": YEAR, "network_calls_replay_caches": rj.net,
               "baseline_reproduced": {o: list(EXPECTED_BASELINE[o]) for o in ctxs}, "orgs": {}, "results": {}}
    placebo_m = {}
    for o, ctx in ctxs.items():
        spans, closed_n, open_n = [], 0, 0
        for a in ctx["A"]:
            pr = periods(ctx, a, ctx["asof_last"])
            if pr is None:
                open_n += 1
                continue
            closed_n += 1
            spans.append(pr["C"] - pr["first"])
        placebo_m[o] = int(statistics.median(spans))
        summary["orgs"][o] = {"incidents_A": len(ctx["A"]), "incidents_all_followups_closed": closed_n,
                              "incidents_with_a_followup_still_open": open_n,
                              "incidents_with_units": len(units[o]),
                              "asof_last_day": dt.date.fromordinal(ctx["asof_last"]).isoformat(),
                              "median_days_first_window_start_to_close": placebo_m[o],
                              "close_to_asof_days_median": None}
    metas = {}
    for v in VARIANTS:
        tabs_rj, tabs_ch = {}, {}
        for o, ctx in ctxs.items():
            ids, a1, a2, meta = table(ctx, units[o], lfm[o], v, placebo_m[o])
            tabs_rj[o], tabs_ch[o] = (ids, a1), (ids, a2)
            if v == "primary":
                metas[o] = (ids, a1, a2, meta)
        summary["results"].setdefault("reinjury", {})[v] = estimate(tabs_rj, BOOT_SEED)
        summary["results"].setdefault("change_rate", {})[v] = estimate(tabs_ch, BOOT_SEED)
        log(f"  {v}: done")
    summary["verdict_primary_reinjury"] = verdict(summary["results"]["reinjury"]["primary"]["both_mantel_haenszel"])
    pl = summary["results"]["reinjury"]["placebo"].get("both_mantel_haenszel")
    summary["placebo_R_upper_below_1"] = bool(pl and pl["R_ci95"][1] not in (None, "unbounded") and pl["R_ci95"][1] < 1)
    for o, (ids, a1, a2, meta) in metas.items():
        after = [m["after_days"] for m in meta]
        summary["orgs"][o]["primary_incidents_with_after_days"] = sum(1 for x in after if x > 0)
        summary["orgs"][o]["primary_after_days_median"] = float(np.median(after)) if after else None
        summary["orgs"][o]["primary_open_days_median"] = float(np.median([m["open_days"] for m in meta])) if meta else None
        summary["orgs"][o].pop("close_to_asof_days_median")
    # outputs
    with open(os.path.join(OUT, "summary.json"), "w") as f:
        json.dump(summary, f, indent=1)
    with open(os.path.join(OUT, "incidents.csv"), "w", newline="") as f:
        cols = ["org", "incident", "date", "close_day", "open_days", "after_days", "fix_units", "control_units",
                "fix_events_open", "control_events_open", "fix_events_after", "control_events_after",
                "fix_changes_open", "control_changes_open", "fix_changes_after", "control_changes_after"]
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        for o, (ids, a1, a2, meta) in metas.items():
            for m, r1, r2 in zip(meta, a1, a2):
                w.writerow({"org": o, **m, "fix_events_open": int(r1[0]), "control_events_open": int(r1[2]),
                            "fix_events_after": int(r1[4]), "control_events_after": int(r1[6]),
                            "fix_changes_open": int(r2[0]), "control_changes_open": int(r2[2]),
                            "fix_changes_after": int(r2[4]), "control_changes_after": int(r2[6])})
    with open(os.path.join(OUT, "after_close_events.csv"), "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["org", "incident_A", "close_day", "repo", "path", "incident_B", "B_date", "days_after_close"])
        for o, ctx in ctxs.items():
            for a in ctx["A"]:
                pr = periods(ctx, a, ctx["asof_last"])
                if pr is None or a["id"] not in units[o]:
                    continue
                P = merge([(pr["C"] + 1, min(pr["C"] + AFTER_DAYS, pr["asof_last"]))])
                for x in units[o][a["id"]]["fix"]:
                    for bid, (bd, gap) in sorted(lfm[o][a["id"]].get((x["repo"], x["path"]), {}).items()):
                        if inside(bd, P):
                            w.writerow([o, a["id"], dt.date.fromordinal(pr["C"]).isoformat(), x["repo"], x["path"], bid,
                                        dt.date.fromordinal(bd).isoformat(), bd - pr["C"]])
    print(json.dumps({"verdict": summary["verdict_primary_reinjury"],
                      "primary": summary["results"]["reinjury"]["primary"]}, indent=1))


if __name__ == "__main__":
    main()
