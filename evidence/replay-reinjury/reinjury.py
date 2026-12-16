#!/usr/bin/env python3
"""Re-injury study: how often did a LATER incident's fix touch the same files as
an EARLIER incident whose follow-up was still open on the later incident's date?

Builds on the two published replay studies and reuses their code and data:
  ../replay/          Wikimedia (replay.py, out/followups.csv, out/incidents.json)
  ../replay-gitlab/   GitLab.com (replay_gitlab.py, out/..., cache/)

Definitions (see RESULTS.md):
  earlier incident A   an incident studied in the replay study (it has a fix
                       footprint and at least one follow-up with an open window);
                       its follow-up windows are read from that study's
                       out/followups.csv, unchanged
  later incident B     any incident of the same organisation (Wikimedia: every
                       incident page 2019+; GitLab: every severity 1-2 incident
                       2021+) whose fix footprint can be built with the replay
                       study's own rule (linked change/MR merged from the incident
                       day up to +14 days; footprint of at most 40 files).  B does
                       not need a follow-up of its own.
  re-injury pair (A,B) B's incident day is later than A's, A has a follow-up whose
                       window contains B's incident day
                       (window_start <= B day <= window_end, days in UTC), and a
                       fix change of B that is not also one of A's fix changes
                       modified a file in A's footprint (same repository/project
                       and branch mapping as the replay studies)
  repository variant   same, but sharing a repository/project is enough

Data: everything is read from the replay studies' caches.  Anything missing
(the later-incident pool is wider than the replay studies fetched) is fetched
from the same public APIs, at most one request per second, and cached under
./cache.  A re-run makes 0 network calls.

Output: out/summary.json, out/pairs.csv (one row per pair; URLs and counts,
no names), out/pool.json (each incident's footprint size and pool status).
Run:  python3 -I reinjury.py
"""
import argparse
import csv
import datetime as dt
import hashlib
import importlib.util
import json
import os
import re
import statistics
import sys
import urllib.parse

sys.dont_write_bytecode = True  # do not leave __pycache__ in the replay studies' folders

HERE = os.path.dirname(os.path.abspath(__file__))
EVID = os.path.dirname(HERE)
OUT = os.path.join(HERE, "out")
MY_CACHE = os.path.join(HERE, "cache")
WM_DIR = os.path.join(EVID, "replay")
GL_DIR = os.path.join(EVID, "replay-gitlab")
# read-only caches of the replay studies (first hit wins); new fetches go to ./cache
WM_READ = [os.path.join(MY_CACHE, "wikimedia"), os.path.join(WM_DIR, "cache"),
           os.path.join(os.path.dirname(os.path.dirname(EVID)), "evidence", "replay", "cache")]
GL_READ = [os.path.join(MY_CACHE, "gitlab"), os.path.join(GL_DIR, "cache")]
net = {"wikimedia": 0, "gitlab": 0}


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def cache_lookup(dirs, kind, key, hlen):
    safe = re.sub(r"[^A-Za-z0-9._-]+", "_", key)[:80]
    h = hashlib.sha1(key.encode()).hexdigest()[:hlen]
    for d in dirs:
        p = os.path.join(d, kind, f"{safe}-{h}")
        if os.path.exists(p):
            return p
    return None


def read_cached(p):
    with open(p, encoding="utf-8") as f:
        meta = json.loads(f.readline())
        return meta, f.read()


# ---------------------------------------------------------------- stats
def pct(xs, p):
    if not xs:
        return None
    xs = sorted(xs)
    k = (len(xs) - 1) * p
    f = int(k)
    c = min(f + 1, len(xs) - 1)
    return round(xs[f] + (xs[c] - xs[f]) * (k - f), 2)


def dist(xs):
    return {"n": len(xs), "min": min(xs) if xs else None, "median": pct(xs, 0.5), "p75": pct(xs, 0.75),
            "max": max(xs) if xs else None, "mean": round(statistics.mean(xs), 1) if xs else None}


def day(s):
    return dt.date.fromisoformat(s[:10])


def union_days(intervals):
    total, cur_s, cur_e = 0.0, None, None
    for a, b in sorted(intervals):
        if cur_e is None or a > cur_e:
            if cur_e is not None:
                total += (cur_e - cur_s).total_seconds()
            cur_s, cur_e = a, b
        else:
            cur_e = max(cur_e, b)
    if cur_e is not None:
        total += (cur_e - cur_s).total_seconds()
    return total / 86400


def churn_rates(seen):
    """(repo, path) -> changes per week over the periods the replay study queried."""
    out = {}
    for k, v in seen.items():
        d = union_days(v["spans"])
        if d >= 7:
            out[k] = len(v["ids"]) / (d / 7)
    return out


# ---------------------------------------------------------------- Wikimedia
def wikimedia_churn(rp):
    """Busy-ness of each footprint file, from the replay study's cached Gerrit history
    queries (all merged changes, bots included, in the windows that study queried)."""
    seen = {}
    for d in WM_READ:
        qd = os.path.join(d, "gerrit-query")
        if not os.path.isdir(qd):
            continue
        for fn in os.listdir(qd):
            meta, text = read_cached(os.path.join(qd, fn))
            if meta["status"] != 200:
                continue
            q = urllib.parse.parse_qs(urllib.parse.urlsplit(meta["url"]).query)["q"][0]
            m = re.match(r'project:(\S+) branch:(\S+) status:merged mergedafter:"([^"]+)" mergedbefore:"([^"]+)" \((.*)\)$', q)
            if not m:
                continue
            repo = f"{m.group(1)}@{m.group(2)}"
            span = (rp.parse_gerrit_ts(m.group(3)), rp.parse_gerrit_ts(m.group(4)))
            paths = re.findall(r'path:"([^"]+)"', m.group(5))
            res = rp.gerrit_json(text)
            for p in paths:
                e = seen.setdefault((repo, p), {"ids": set(), "spans": set()})
                e["spans"].add(span)
                for c in res:
                    files = c.get("revisions", {}).get(c.get("current_revision"), {}).get("files", {})
                    if p in files:
                        e["ids"].add(c["change_id"])
    return churn_rates(seen)


def wikimedia_pool():
    rp = load("replay_wm", os.path.join(WM_DIR, "replay.py"))
    rp.CACHE = os.path.join(MY_CACHE, "wikimedia")
    orig = rp.fetch

    def fetch(kind, url, params=None, data=None):
        key = url + ("?" + urllib.parse.urlencode(params, doseq=True) if params else "")
        p = cache_lookup(WM_READ, kind, key, 10)
        if p:
            meta, text = read_cached(p)
            return meta["status"], text
        net["wikimedia"] += 1
        print(f"  NET wikimedia {kind} {key[:120]}", file=sys.stderr)
        return orig(kind, url, params, data)

    rp.fetch = fetch
    published = {i["title"]: i for i in json.load(open(os.path.join(WM_DIR, "out", "incidents.json")))}
    titles = [t for t in rp.list_incident_pages()
              if (m := re.match(r"Incidents/(\d{4})-(\d{2})-(\d{2})[^/]*$", t)) and int(m.group(1)) >= 2019]
    pages = rp.page_wikitext(titles)
    pool = []
    for title in titles:
        pg = pages.get(title)
        rec = {"id": title, "url": "https://wikitech.wikimedia.org/wiki/" + urllib.parse.quote(title.replace(" ", "_")),
               "date": title[10:20], "studied": published.get(title, {}).get("status") == "studied"}
        pool.append(rec)
        if not pg or re.match(r"\s*#REDIRECT", pg["text"], re.I):
            rec["skip"] = "no page text"
            continue
        idate = dt.datetime.fromisoformat(rec["date"]).replace(tzinfo=dt.timezone.utc)
        nums, cids = rp.extract_links(pg["text"])
        if not (nums or cids):
            rec["skip"] = "no Gerrit change linked"
            continue
        changes = {}
        for n in sorted(nums):
            for c in rp.gerrit_change(num=n)[0]:
                changes[c["id"]] = c
        for cid in sorted(cids):
            for c in rp.gerrit_change(change_id=cid)[0]:
                changes[c["id"]] = c
        fixes = []
        for c in changes.values():
            if c.get("status") != "MERGED" or not c.get("submitted"):
                continue
            sub = rp.parse_gerrit_ts(c["submitted"])
            if idate <= sub <= idate + dt.timedelta(days=rp.FIX_DAYS):
                fixes.append(c)
        if not fixes:
            rec["skip"] = "no linked change merged within 14 days"
            continue
        fx = []
        for c in fixes:
            rev = c.get("revisions", {}).get(c.get("current_revision"), {})
            files = sorted(f for f in rev.get("files", {}) if f not in rp.MAGIC_FILES)
            msg = rev.get("commit", {}).get("message", "")
            fx.append({"id": str(c["_number"]), "url": f"https://gerrit.wikimedia.org/r/c/{c['project']}/+/{c['_number']}",
                       "repo": f"{c['project']}@{rp.main_branch(c['branch'])}", "files": files,
                       "merged": c["submitted"][:19],
                       "cites": {f"T{x}" for x in re.findall(r"\bT(\d{4,7})\b", msg)}})
        rec["fixes"] = fx
        rec["footprint_files"] = len({(f["repo"], p) for f in fx for p in f["files"]})
        if rec["footprint_files"] == 0:
            rec["skip"] = "fix changes list no files"
        elif rec["footprint_files"] > rp.MAX_FOOTPRINT_FILES:
            rec["skip"] = "footprint larger than 40 files"
        # consistency with the published study
        if rec["studied"]:
            pub = published[title]
            same = (sorted(str(x["number"]) for x in pub["fix_changes"]) == sorted(f["id"] for f in fx)
                    and pub["footprint_files"] == rec["footprint_files"])
            rec["matches_published_study"] = same
    rows = list(csv.DictReader(open(os.path.join(WM_DIR, "out", "followups.csv"))))
    fus = {}
    for r in rows:
        fus.setdefault(r["incident"], []).append({"ref": r["task"], "url": r["task_url"], "start": r["window_start"],
                                                  "end": r["window_end"], "still_open": r["still_open"] == "True",
                                                  "status": r["task_status"]})
    return pool, fus, "2026-12-08", wikimedia_churn(rp)


# ---------------------------------------------------------------- GitLab
def gitlab_pool():
    rg = load("replay_gl", os.path.join(GL_DIR, "replay_gitlab.py"))
    rg.CACHE = os.path.join(MY_CACHE, "gitlab")
    orig = rg.fetch

    def fetch(kind, url, params=None, post_json=None):
        key = url + ("?" + urllib.parse.urlencode(params, doseq=True) if params else "")
        if post_json is not None:
            key += "#POST" + json.dumps(post_json, sort_keys=True)
        p = cache_lookup(GL_READ, kind, key, 12)
        if p:
            meta, text = read_cached(p)
            return meta["status"], text, meta.get("headers", {})
        net["gitlab"] += 1
        if os.environ.get("REPLAY_VERBOSE"):
            print(f"  NET gitlab {kind} {key[:120]}", file=sys.stderr)
        return orig(kind, url, params, post_json)

    rg.fetch = fetch
    asof = "2026-12-10"
    published = {x["iid"]: x for x in json.load(open(os.path.join(GL_DIR, "out", "incidents.json")))}
    raw = [i for i in rg.list_incidents("2021-01-01T00:00:00Z", f"{asof}T00:00:00Z") if "incident" in i.get("labels", [])]
    pool = []
    for n, i in enumerate(raw):
        sev = next((l.split("::")[1] for l in i["labels"] if l.startswith("severity::")), None)
        if sev not in ("1", "2"):
            continue
        if n % 200 == 0:
            print(f"  gitlab {n}/{len(raw)} network calls so far {net['gitlab']}", file=sys.stderr)
        rec = {"id": str(i["iid"]), "url": i["web_url"], "date": i["created_at"][:10], "severity": sev,
               "studied": published.get(i["iid"], {}).get("status") == "studied"}
        pool.append(rec)
        try:
            idate = dt.datetime.fromisoformat(rec["date"]).replace(tzinfo=dt.timezone.utc)
            rel, st = rg.rest_all("related-mrs", f"{rg.API}/projects/{rg.PROD_ID}/issues/{i['iid']}/related_merge_requests", {})
            mrs = {}
            for m in rel or []:
                mrs[(m["project_id"], m["iid"])] = m
            for p, iid in sorted(rg.mr_refs(rg.strip_comments(i.get("description") or ""))):
                pr = rg.project(p)
                if not pr or (pr["id"], iid) in mrs:
                    continue
                m, _ = rg.mr(pr["id"], iid)
                if m:
                    mrs[(m["project_id"], m["iid"])] = m
            if not mrs:
                rec["skip"] = "no MR linked"
                continue
            fixes = []
            for k, m in sorted(mrs.items()):
                if not re.match(r"https://gitlab\.com/(gitlab-org|gitlab-com)/", m.get("web_url", "")):
                    continue
                if m.get("state") != "merged" or not m.get("merged_at"):
                    continue
                ma = rg.ts(m["merged_at"])
                if idate <= ma <= idate + dt.timedelta(days=rg.FIX_DAYS):
                    fixes.append(m)
            if not fixes:
                rec["skip"] = "no linked MR merged within 14 days"
                continue
            fx = []
            for m in fixes:
                pr = rg.project(m["project_id"])
                if not pr or not pr.get("default_branch"):
                    continue
                files, _ = rg.mr_files(m["project_id"], m["iid"])
                if files is None:
                    continue
                text = (m.get("title") or "") + "\n" + (m.get("description") or "")
                refs, _ = rg.issue_refs(text, pr["path"])
                fx.append({"id": f"{pr['path']}!{m['iid']}", "url": m["web_url"], "repo": pr["path"],
                           "files": sorted(files), "merged": m["merged_at"][:19],
                           "cites": {f"{p}#{x}" for p, x in refs}})
            rec["fixes"] = fx
            rec["footprint_files"] = len({(f["repo"], p) for f in fx for p in f["files"]})
            if rec["footprint_files"] == 0:
                rec["skip"] = "fix MRs list no files"
            elif rec["footprint_files"] > rg.MAX_FOOTPRINT_FILES:
                rec["skip"] = "footprint larger than 40 files"
            if rec["studied"]:
                pub = published[i["iid"]]
                rec["matches_published_study"] = (sorted(x["mr"] for x in pub["fix_mrs"]) == sorted(f["id"] for f in fx)
                                                  and pub["footprint_files"] == rec["footprint_files"])
        except rg.RateLimited as e:
            rec["skip"] = f"deferred: rate limited ({e}); re-run to complete"
    rows = list(csv.DictReader(open(os.path.join(GL_DIR, "out", "followups.csv"))))
    fus = {}
    for r in rows:
        fus.setdefault(r["incident_iid"], []).append({"ref": r["followup"], "url": r["followup_url"], "start": r["window_start"],
                                                      "end": r["window_end"], "still_open": r["still_open"] == "True",
                                                      "status": "open" if r["still_open"] == "True" else "closed"})
    return pool, fus, asof, gitlab_churn(rg)


def gitlab_churn(rg):
    """Busy-ness of each footprint file, from the replay study's cached first-parent
    history queries (all default-branch changes, bots included, in the windows queried)."""
    seen = {}
    for d in GL_READ:
        cd = os.path.join(d, "commits")
        if not os.path.isdir(cd):
            continue
        for fn in os.listdir(cd):
            meta, text = read_cached(os.path.join(cd, fn))
            if meta["status"] != 200:
                continue
            u = urllib.parse.urlsplit(meta["url"])
            q = urllib.parse.parse_qs(u.query)
            pid = re.search(r"/projects/(\d+)/", u.path).group(1)
            pr = rg.project(int(pid))
            if not pr:
                continue
            e = seen.setdefault((pr["path"], q["path"][0]), {"ids": set(), "spans": set()})
            e["spans"].add((rg.ts(q["since"][0]), rg.ts(q["until"][0])))
            e["ids"].update(c["id"] for c in json.loads(text))
    return churn_rates(seen)


# ---------------------------------------------------------------- analysis
def footprint(rec):
    return {(f["repo"], p) for f in rec.get("fixes", []) for p in f["files"]}


def find_pairs(pool, fus, level, drop_files=frozenset()):
    usable = [r for r in pool if r.get("fixes") and not r.get("skip")]
    A_list = [r for r in usable if r["studied"]]
    pairs = []
    for a in A_list:
        a_ids = {f["id"] for f in a["fixes"]}
        a_fp = footprint(a) - drop_files
        a_repos = {x for x, _ in a_fp}
        a_fu_refs = {f["ref"] for f in fus.get(a["id"], [])}
        for b in usable:
            if b["id"] == a["id"] or day(b["date"]) <= day(a["date"]):
                continue
            open_fus = [f for f in fus.get(a["id"], []) if f["start"] <= b["date"] <= f["end"]]
            b_fixes = [f for f in b["fixes"] if f["id"] not in a_ids]
            b_fp = {(f["repo"], p) for f in b_fixes for p in f["files"]} - drop_files
            if level == "file":
                shared = sorted(a_fp & b_fp)
            else:
                shared = sorted(a_repos & {x for x, _ in b_fp})
            if not shared:
                continue
            ever = {"a": a, "b": b, "shared": shared, "open_fus": open_fus,
                    "b_fix_cites_a_followup": any(f["cites"] & a_fu_refs for f in b_fixes),
                    "b_fixes": [f for f in b_fixes if (any((f["repo"], p) in set(shared) for p in f["files"])
                                                        if level == "file" else f["repo"] in shared)]}
            pairs.append(ever)
    return A_list, usable, pairs


def summarise(A_list, pairs, label):
    open_pairs = [p for p in pairs if p["open_fus"]]
    reinj = {p["a"]["id"] for p in open_pairs}
    gaps = [(day(p["b"]["date"]) - day(p["a"]["date"])).days for p in open_pairs]
    # how long the (longest-open) follow-up open on B's day had been open, and what happened after
    open_for, closed_after, still_open = [], [], 0
    for p in open_pairs:
        f = max(p["open_fus"], key=lambda f: f["end"])
        open_for.append((day(p["b"]["date"]) - day(f["start"])).days)
        if f["still_open"]:
            still_open += 1
        else:
            closed_after.append((day(f["end"]) - day(p["b"]["date"])).days)
    files = {}
    for p in open_pairs:
        for s in p["shared"]:
            k = "/".join(s) if isinstance(s, tuple) else s
            files[k] = files.get(k, 0) + 1
    return {
        "variant": label,
        "earlier_incidents_A": len(A_list),
        "A_reinjured": len(reinj),
        "share_A_reinjured": round(len(reinj) / len(A_list), 3) if A_list else None,
        "pairs_while_followup_open": len(open_pairs),
        "distinct_later_incidents_B": len({p["b"]["id"] for p in open_pairs}),
        "pairs_any_time_after_A": len(pairs),
        "pairs_after_A_but_no_followup_open": len(pairs) - len(open_pairs),
        "days_A_to_B": dist(gaps),
        "days_followup_had_been_open_at_B": dist(open_for),
        "pairs_followup_still_open_today": still_open,
        "days_from_B_to_followup_close_if_closed": dist(closed_after),
        "pairs_where_B_fix_cites_an_A_followup": sum(1 for p in open_pairs if p["b_fix_cites_a_followup"]),
        "pairs_B_at_least_7_days_after_A": sum(1 for g in gaps if g >= 7),
        "A_reinjured_B_at_least_7_days_after_A": len({p["a"]["id"] for p, g in zip(open_pairs, gaps) if g >= 7}),
        "shared_items_by_pair_count": dict(sorted(files.items(), key=lambda x: -x[1])[:15]),
    }


def analyse(org, pool, fus, asof, churn):
    out = {"org": org, "asof": asof,
           "pool_incidents": len(pool),
           "pool_with_usable_footprint": sum(1 for r in pool if r.get("fixes") and not r.get("skip")),
           "pool_skips": {}, "studied_incidents_rebuilt_matching_published": None}
    for r in pool:
        if r.get("skip"):
            out["pool_skips"][r["skip"]] = out["pool_skips"].get(r["skip"], 0) + 1
    st = [r for r in pool if r["studied"]]
    out["studied_incidents_rebuilt_matching_published"] = f"{sum(1 for r in st if r.get('matches_published_study'))} of {len(st)}"
    rows = []
    A_list, usable, pairs_file = find_pairs(pool, fus, "file")
    out["headline_file_level"] = summarise(A_list, pairs_file, "file level; later incidents from the whole pool")
    studied_only = [r for r in pool if r["studied"]]
    A2, _, p2 = find_pairs(studied_only, fus, "file")
    out["variant_file_level_B_studied_only"] = summarise(A2, p2, "file level; later incidents only among the replay study's studied incidents")
    A3, _, p3 = find_pairs(pool, fus, "repo")
    out["variant_repository_level"] = summarise(A3, p3, "repository/project level; later incidents from the whole pool")
    p4 = [p for p in pairs_file if not p["b_fix_cites_a_followup"]]
    shared_all = {x for p in pairs_file for x in p["shared"]}
    out["busy_file_rule"] = ("a file is 'busy' if, in the periods the replay study queried its history, it averaged "
                             "more than N changes per week (all merged changes, bots included)")
    out["shared_files_without_churn_data"] = sorted("/".join(x) for x in shared_all if x not in churn)
    out["churn_per_week_of_shared_files"] = {"/".join(x): round(churn[x], 2) for x in
                                             sorted(shared_all, key=lambda x: -churn.get(x, 0)) if x in churn}
    for thr in (1, 7):
        busy = frozenset(k for k, v in churn.items() if v > thr)
        A5, _, p5 = find_pairs(pool, fus, "file", busy)
        out[f"variant_file_level_excluding_busy_files_over_{thr}_per_week"] = summarise(
            A5, p5, f"file level; files averaging more than {thr} change(s) per week dropped from both footprints")
    out["variant_file_level_excluding_B_fixes_that_cite_A_followup"] = summarise(A_list, p4, "file level; drop pairs whose B fix cites one of A's follow-ups")
    for p in pairs_file:
        if not p["open_fus"]:
            continue
        f = max(p["open_fus"], key=lambda f: f["end"])
        rows.append({
            "org": org, "A": p["a"]["id"], "A_date": p["a"]["date"], "A_url": p["a"]["url"],
            "A_followups_open_on_B_day": ";".join(x["ref"] for x in p["open_fus"]),
            "followup": f["ref"], "followup_url": f["url"], "followup_window_start": f["start"],
            "followup_window_end": f["end"], "followup_still_open": f["still_open"],
            "B": p["b"]["id"], "B_date": p["b"]["date"], "B_url": p["b"]["url"], "B_studied": p["b"]["studied"],
            "days_A_to_B": (day(p["b"]["date"]) - day(p["a"]["date"])).days,
            "days_followup_open_at_B": (day(p["b"]["date"]) - day(f["start"])).days,
            "days_B_to_followup_close": "" if f["still_open"] else (day(f["end"]) - day(p["b"]["date"])).days,
            "B_fixes_touching_shared": ";".join(x["url"] for x in p["b_fixes"]),
            "A_fixes": ";".join(x["url"] for x in p["a"]["fixes"]),
            "shared_files": ";".join(f"{r}:{x}" for r, x in p["shared"]),
            "A_footprint_files": p["a"]["footprint_files"], "B_footprint_files": p["b"]["footprint_files"],
            "B_fix_cites_A_followup": p["b_fix_cites_a_followup"],
        })
    return out, rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--org", choices=["wikimedia", "gitlab", "both"], default="both")
    args = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    summary, allrows, pools = {}, [], {}
    if args.org in ("wikimedia", "both"):
        print("Wikimedia ...", file=sys.stderr)
        pool, fus, asof, churn = wikimedia_pool()
        summary["wikimedia"], rows = analyse("wikimedia", pool, fus, asof, churn)
        allrows += rows
        pools["wikimedia"] = pool
    if args.org in ("gitlab", "both"):
        print("GitLab ...", file=sys.stderr)
        pool, fus, asof, churn = gitlab_pool()
        summary["gitlab"], rows = analyse("gitlab", pool, fus, asof, churn)
        allrows += rows
        pools["gitlab"] = pool
    summary["network_calls_this_run"] = net
    with open(os.path.join(OUT, "pairs.csv"), "w", newline="") as f:
        fields = list(allrows[0]) if allrows else ["org"]
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(allrows)
    with open(os.path.join(OUT, "pool.json"), "w") as f:
        json.dump({o: [{k: v for k, v in r.items() if k != "fixes"} | {"fixes": [x["url"] for x in r.get("fixes", [])]}
                       for r in p] for o, p in pools.items()}, f, indent=1)
    with open(os.path.join(OUT, "summary.json"), "w") as f:
        json.dump(summary, f, indent=1)
    print(json.dumps(summary, indent=1))


if __name__ == "__main__":
    main()
