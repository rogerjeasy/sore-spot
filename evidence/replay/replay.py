#!/usr/bin/env python3
"""Replay study: while an incident's follow-up task is open, how often is the
code that the incident's fix touched changed again, and by how many people?

Data (all public, no token):
  * Wikimedia incident reports on wikitech (MediaWiki API, wikitext)
  * Phabricator task pages (HTML; the conduit API needs a token)
  * Gerrit REST API (gerrit.wikimedia.org/r/changes/)

Every raw response is cached under cache/ so a re-run makes no network calls
for anything already fetched.  Delete cache/ to re-fetch from scratch.

Definitions (see RESULTS.md):
  incident date   date in the page title "Incidents/YYYY-MM-DD ..."
  fix changes     Gerrit changes linked anywhere in the report that were MERGED
                  between the incident date (00:00 UTC) and +FIX_DAYS days
  footprint       the files those fix changes modified (repo + branch + path)
  follow-up       a Phabricator task linked in the report's Actionables /
                  follow-up section
  open window     from max(task created, last fix merged) to task closed
                  (last close transition) or to --asof if still open
  contact         a later merged Gerrit change, same repo and branch (wmf/*
                  release branches mapped to master), touching a footprint
                  file, merged inside the open window, not itself a fix change

Output: out/followups.csv (one row per incident x follow-up, counts only, no
names), out/incidents.json (linking diagnostics), out/summary.json.
"""
import argparse
import csv
import datetime as dt
import hashlib
import html
import json
import os
import re
import statistics
import sys
import time
import urllib.parse

import requests

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")
OUT = os.path.join(HERE, "out")
UA = "replay-study-research-script/0.1 (public incident data; contact via repository)"
SLEEP = 1.0
FIX_DAYS = 14
MAX_FOOTPRINT_FILES = 40  # skip footprints larger than this (mass refactors)
WIKI_API = "https://wikitech.wikimedia.org/w/api.php"
GERRIT = "https://gerrit.wikimedia.org/r"
PHAB = "https://phabricator.wikimedia.org"
MAGIC_FILES = {"/COMMIT_MSG", "/MERGE_LIST", "/PATCHSET_LEVEL"}
CLOSED = {"Resolved", "Declined", "Invalid", "Duplicate"}

session = requests.Session()
session.headers["User-Agent"] = UA
stats = {"network_calls": 0, "cache_hits": 0}


# ---------------------------------------------------------------- caching
def _cache_path(kind, key):
    safe = re.sub(r"[^A-Za-z0-9._-]+", "_", key)[:80]
    h = hashlib.sha1(key.encode()).hexdigest()[:10]
    d = os.path.join(CACHE, kind)
    os.makedirs(d, exist_ok=True)
    return os.path.join(d, f"{safe}-{h}")


def fetch(kind, url, params=None, data=None):
    """GET (or POST) with on-disk cache of the raw body. Returns (status, text)."""
    key = url + ("?" + urllib.parse.urlencode(params, doseq=True) if params else "")
    p = _cache_path(kind, key)
    if os.path.exists(p):
        stats["cache_hits"] += 1
        with open(p, encoding="utf-8") as f:
            meta = json.loads(f.readline())
            return meta["status"], f.read()
    for attempt in range(4):
        time.sleep(SLEEP)
        try:
            r = session.get(url, params=params, timeout=60)
        except requests.RequestException as e:
            print(f"  network error {e}; retry", file=sys.stderr)
            time.sleep(5 * (attempt + 1))
            continue
        stats["network_calls"] += 1
        if r.status_code in (429, 502, 503, 504):
            time.sleep(10 * (attempt + 1))
            continue
        break
    else:
        return 0, ""
    with open(p, "w", encoding="utf-8") as f:
        f.write(json.dumps({"status": r.status_code, "url": key, "fetched": dt.datetime.now(dt.timezone.utc).isoformat()}) + "\n")
        f.write(r.text)
    return r.status_code, r.text


def gerrit_json(text):
    if text.startswith(")]}'"):
        text = text[4:]
    return json.loads(text)


# ---------------------------------------------------------------- wikitech
def list_incident_pages():
    titles, cont = [], {}
    while True:
        params = {"action": "query", "list": "allpages", "apprefix": "Incidents/",
                  "apnamespace": 0, "apfilterredir": "nonredirects", "aplimit": 500, "format": "json", "formatversion": 2, **cont}
        _, t = fetch("wikitech", WIKI_API, params)
        d = json.loads(t)
        titles += [p["title"] for p in d["query"]["allpages"]]
        if "continue" not in d:
            break
        cont = {"apcontinue": d["continue"]["apcontinue"]}
    return titles


def page_wikitext(titles):
    out = {}
    for i in range(0, len(titles), 50):
        batch = titles[i:i + 50]
        params = {"action": "query", "prop": "revisions", "rvprop": "content|ids|timestamp",
                  "rvslots": "main", "titles": "|".join(batch),
                  "format": "json", "formatversion": 2}
        _, t = fetch("wikitech", WIKI_API, params)
        d = json.loads(t)
        for p in d["query"]["pages"]:
            if "revisions" not in p:
                continue
            rev = p["revisions"][0]
            out[p["title"]] = {
                "title": p["title"], "revid": rev["revid"], "rev_ts": rev["timestamp"],
                "text": rev["slots"]["main"]["content"]}
    return out


GERRIT_NUM_RES = [
    r"gerrit\.wikimedia\.org/r/(?:#/)?c/[^\s\]|}]*?/\+/(\d{3,7})",
    r"gerrit\.wikimedia\.org/r/(?:#/)?c/(\d{3,7})",
    r"gerrit\.wikimedia\.org/r/(?:#/)?(\d{3,7})\b",
    r"\{\{\s*[Gg]errit\s*\|\s*(\d{3,7})\s*[|}]",
    r"\[\[\s*gerrit:\s*(\d{3,7})",
    r"gerrit:\s*#?/?c/[^\s\]|}]*?/\+/(\d{3,7})",
    r"gerrit:\s*#?/?c/(\d{3,7})",
]
GERRIT_CHANGEID_RES = [
    r"\{\{\s*[Gg]errit\s*\|\s*(I[0-9a-f]{40})",
    r"gerrit\.wikimedia\.org/r/(?:#/)?q/(I[0-9a-f]{40})",
    r"\[\[\s*gerrit:\s*(I[0-9a-f]{40})",
]
TASK_RES = [
    r"phabricator\.wikimedia\.org/T(\d{3,7})\b",
    r"\[\[\s*phab(?:ricator)?:\s*T(\d{3,7})",
    r"\{\{\s*[Pp]hab(?:T|ricator)?\s*\|\s*T?(\d{3,7})",
    r"(?<![\w/#=])T(\d{5,7})\b",
]
FOLLOWUP_HEAD = re.compile(r"actionable|follow[\s-]*up|action items?|corrective", re.I)


def extract_links(text):
    nums, cids = set(), set()
    for rx in GERRIT_NUM_RES:
        nums.update(int(x) for x in re.findall(rx, text))
    for rx in GERRIT_CHANGEID_RES:
        cids.update(re.findall(rx, text))
    return nums, cids


def followup_sections(text):
    """Return the concatenated text of sections whose heading looks like follow-ups."""
    parts = re.split(r"^(=+[^=\n]+=+)\s*$", text, flags=re.M)
    chunks = []
    # parts = [pre, head1, body1, head2, body2, ...]
    for i in range(1, len(parts) - 1, 2):
        if FOLLOWUP_HEAD.search(parts[i]):
            chunks.append(parts[i + 1])
    # some newer reports put actionables in a template parameter
    for m in re.finditer(r"\|\s*actionables?\s*=(.*?)(?=\n\|\s*\w+\s*=|\n\}\})", text, re.S | re.I):
        chunks.append(m.group(1))
    return "\n".join(chunks)


def extract_tasks(text):
    ids = set()
    for rx in TASK_RES:
        ids.update(int(x) for x in re.findall(rx, text))
    return ids


# ---------------------------------------------------------------- gerrit
def gerrit_change(num=None, change_id=None):
    q = f"change:{num}" if num else f"change:{change_id}"
    st, t = fetch("gerrit-change", f"{GERRIT}/changes/",
                  {"q": q, "o": ["CURRENT_REVISION", "CURRENT_FILES", "CURRENT_COMMIT", "DETAILED_ACCOUNTS"]})
    if st != 200 or not t:
        return [], st
    return gerrit_json(t), st


def parse_gerrit_ts(s):
    return dt.datetime.strptime(s[:19], "%Y-%m-%d %H:%M:%S").replace(tzinfo=dt.timezone.utc)


def main_branch(branch):
    if branch.startswith("wmf/") or branch.startswith("REL1_"):
        return "master"
    return branch


def gerrit_query_all(q, opts):
    res, start = [], 0
    while True:
        st, t = fetch("gerrit-query", f"{GERRIT}/changes/", {"q": q, "o": opts, "n": 500, "S": start})
        if st != 200:
            return None, st
        page = gerrit_json(t)
        res += page
        if page and page[-1].get("_more_changes"):
            start += len(page)
            continue
        return res, st


BOT_RX = re.compile(r"(bot\b|-bot|bot$|^gerrit code review$|libraryupgrader|trainbranch|l10n|translatewiki)", re.I)


def is_bot(acct):
    s = " ".join(str(acct.get(k, "")) for k in ("name", "username", "email"))
    return bool(BOT_RX.search(s)) or "SERVICE_USER" in acct.get("tags", [])


# ---------------------------------------------------------------- phabricator
def phab_task(tid):
    st, t = fetch("phab", f"{PHAB}/T{tid}")
    info = {"id": tid, "http": st}
    if st != 200 or "phui-header-subheader" not in t:
        info["error"] = "not public or not found"
        return info
    m = re.search(r'phui-header-subheader.{0,600}', t, re.S)
    sub = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", m.group(0))))
    sm = re.search(r"\b(Open|Stalled|Closed),?\s*(\w+)?", sub)
    info["status_raw"] = sm.group(0).strip() if sm else None
    if sm and sm.group(1) == "Closed":
        info["status"] = sm.group(2)
    elif sm:
        info["status"] = sm.group(1)
    else:
        info["status"] = None
    am = re.search(r"Authored By.{0,1500}?(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}) \(UTC\+0\)", t, re.S)
    info["created"] = am.group(1) if am else None
    tm = re.search(r"<title>(.*?)</title>", t, re.S)
    info["title"] = html.unescape(tm.group(1)).replace("⚓", "").strip() if tm else None
    # timeline: each event carries a print-only ISO timestamp
    closes = []
    for blk in t.split('class="phui-timeline-event-view')[1:]:
        txt = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", blk)))
        ts = re.search(r"(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}) \(UTC\+0\)", txt)
        if not ts:
            continue
        if (re.search(r"closed this task as (Resolved|Declined|Invalid|Duplicate)", txt)
                or re.search(r"changed the task status from \w+ to (Resolved|Declined|Invalid|Duplicate)", txt)
                or re.search(r"merged this task into", txt)
                or re.search(r"closed this task from \w+ to (Resolved|Declined|Invalid|Duplicate)", txt)):
            closes.append(ts.group(1))
    info["closed"] = max(closes) if closes else None
    if info["created"] is None:
        cm = re.search(r"created this task.{0,400}?(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}) \(UTC\+0\)",
                       re.sub(r"<[^>]+>", " ", t), re.S)
        info["created"] = cm.group(1) if cm else None
    return info


def iso(s):
    return dt.datetime.strptime(s, "%Y-%m-%d %H:%M:%S").replace(tzinfo=dt.timezone.utc)


# ---------------------------------------------------------------- main
def pct(xs, p):
    if not xs:
        return None
    xs = sorted(xs)
    k = (len(xs) - 1) * p
    f = int(k)
    c = min(f + 1, len(xs) - 1)
    return round(xs[f] + (xs[c] - xs[f]) * (k - f), 2)


def describe(rows, key):
    xs = [r[key] for r in rows]
    return {"n": len(xs), "median": pct(xs, 0.5), "p75": pct(xs, 0.75), "mean": round(statistics.mean(xs), 2) if xs else None,
            "share_gt0": round(sum(1 for x in xs if x > 0) / len(xs), 3) if xs else None}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--from-year", type=int, default=2019)
    ap.add_argument("--asof", default=dt.date.today().isoformat(), help="end of window for still-open tasks (YYYY-MM-DD)")
    ap.add_argument("--limit", type=int, default=0, help="only first N incident pages (debug)")
    args = ap.parse_args()
    asof = dt.datetime.fromisoformat(args.asof).replace(tzinfo=dt.timezone.utc)
    os.makedirs(OUT, exist_ok=True)

    titles = [t for t in list_incident_pages()
              if (m := re.match(r"Incidents/(\d{4})-(\d{2})-(\d{2})[^/]*$", t)) and int(m.group(1)) >= args.from_year]
    if args.limit:
        titles = titles[:args.limit]
    print(f"incident pages {args.from_year}+: {len(titles)}", file=sys.stderr)
    pages = page_wikitext(titles)

    incidents, rows = [], []
    for title in titles:
        pg = pages.get(title)
        inc = {"title": title, "url": "https://wikitech.wikimedia.org/wiki/" + urllib.parse.quote(title.replace(" ", "_"))}
        incidents.append(inc)
        if not pg:
            inc["skip"] = "page text unavailable"
            continue
        text = pg["text"]
        inc["revid"] = pg["revid"]
        if re.match(r"\s*#REDIRECT", text, re.I):
            inc["skip"] = "redirect"
            continue
        m = re.match(r"Incidents/(\d{4}-\d{2}-\d{2})", title)
        idate = dt.datetime.fromisoformat(m.group(1)).replace(tzinfo=dt.timezone.utc)
        inc["date"] = m.group(1)
        nums, cids = extract_links(text)
        fu_text = followup_sections(text)
        tasks = extract_tasks(fu_text)
        inc["gerrit_links"] = len(nums) + len(cids)
        inc["followup_tasks_linked"] = sorted(tasks)
        if not (nums or cids):
            inc["skip"] = "no Gerrit change linked"
            continue
        if not tasks:
            inc["skip"] = "no follow-up task in an Actionables/follow-up section"
            continue

        # ---- fix changes
        changes = {}
        for n in sorted(nums):
            for c in gerrit_change(num=n)[0]:
                changes[c["id"]] = c
        for cid in sorted(cids):
            for c in gerrit_change(change_id=cid)[0]:
                changes[c["id"]] = c
        fixes, why = [], {"not_merged": 0, "merged_before_incident_day": 0, "merged_after_fix_window": 0, "not_found": 0}
        why["not_found"] = max(0, len(nums) + len(cids) - len(changes))
        for c in changes.values():
            if c.get("status") != "MERGED" or not c.get("submitted"):
                why["not_merged"] += 1
                continue
            sub = parse_gerrit_ts(c["submitted"])
            if sub < idate:
                why["merged_before_incident_day"] += 1
            elif sub > idate + dt.timedelta(days=FIX_DAYS):
                why["merged_after_fix_window"] += 1
            else:
                fixes.append(c)
        inc["linked_change_disposition"] = why
        if not fixes:
            inc["skip"] = f"no linked change merged within {FIX_DAYS} days of the incident date"
            continue
        footprint = {}  # (project, branch) -> set(paths)
        strict = {}     # sensitivity: only fixes linked in the follow-up section, or reverts
        fu_nums, fu_cids = extract_links(fu_text)
        fix_change_ids = set()
        for c in fixes:
            if (c["_number"] in fu_nums or c["change_id"] in fu_cids
                    or c.get("subject", "").lower().startswith("revert")):
                rev = c.get("revisions", {}).get(c.get("current_revision"), {})
                strict.setdefault(c["project"], set()).update(f for f in rev.get("files", {}) if f not in MAGIC_FILES)
            fix_change_ids.add(c["change_id"])
            rev = c.get("revisions", {}).get(c.get("current_revision"), {})
            files = [f for f in rev.get("files", {}) if f not in MAGIC_FILES]
            footprint.setdefault((c["project"], main_branch(c["branch"])), set()).update(files)
        nfiles = sum(len(v) for v in footprint.values())
        inc["fix_changes"] = [{"number": c["_number"], "project": c["project"], "branch": c["branch"],
                               "submitted": c["submitted"][:19], "files": len([f for f in c.get("revisions", {}).get(c.get("current_revision"), {}).get("files", {}) if f not in MAGIC_FILES])}
                              for c in fixes]
        inc["footprint_files"] = nfiles
        if nfiles == 0:
            inc["skip"] = "fix changes list no files"
            continue
        if nfiles > MAX_FOOTPRINT_FILES:
            inc["skip"] = f"footprint too large ({nfiles} files > {MAX_FOOTPRINT_FILES})"
            continue
        last_fix = max(parse_gerrit_ts(c["submitted"]) for c in fixes)

        # ---- follow-up tasks
        fus, task_diag = [], {}
        for tid in sorted(tasks):
            info = phab_task(tid)
            if info.get("error"):
                task_diag[tid] = info["error"]
                continue
            if not info.get("created"):
                task_diag[tid] = "creation date not parsed"
                continue
            created = iso(info["created"])
            if info["status"] in CLOSED:
                if not info.get("closed"):
                    task_diag[tid] = "closed but close date not found in timeline"
                    continue
                end = iso(info["closed"])
                still_open = False
            else:
                end = asof
                still_open = True
            start = max(created, last_fix)
            if end <= start:
                task_diag[tid] = "closed before the fix merged (never open alongside the fix)"
                continue
            if created > idate + dt.timedelta(days=365):
                task_diag[tid] = "created more than a year after the incident"
                continue
            fus.append({"task": tid, "status": info["status"], "created": created, "start": start, "end": end,
                        "still_open": still_open, "title": info.get("title")})
            task_diag[tid] = "used"
        inc["task_disposition"] = {str(k): v for k, v in task_diag.items()}
        if not fus:
            inc["skip"] = "no follow-up task with usable open window"
            continue

        # ---- later changes to the footprint, one query per (project, branch, file batch)
        qstart = min(f["start"] for f in fus) - dt.timedelta(days=1)
        qend = max(f["end"] for f in fus) + dt.timedelta(days=1)
        later = {}
        query_failed = False
        for (proj, br), paths in sorted(footprint.items()):
            paths = sorted(paths)
            for i in range(0, len(paths), 10):
                pq = " OR ".join(f'path:"{p}"' for p in paths[i:i + 10])
                q = (f'project:{proj} branch:{br} status:merged '
                     f'mergedafter:"{qstart:%Y-%m-%d %H:%M:%S}" mergedbefore:"{qend:%Y-%m-%d %H:%M:%S}" ({pq})')
                res, st = gerrit_query_all(q, ["CURRENT_REVISION", "CURRENT_FILES", "CURRENT_COMMIT", "DETAILED_ACCOUNTS"])
                if res is None:
                    query_failed = True
                    inc.setdefault("query_errors", []).append({"project": proj, "http": st})
                    continue
                for c in res:
                    if c["change_id"] in fix_change_ids or c["_number"] in {x["_number"] for x in fixes}:
                        continue
                    rev = c.get("revisions", {}).get(c.get("current_revision"), {})
                    touched = set(rev.get("files", {})) & set(paths)
                    if not touched:
                        continue
                    msg = rev.get("commit", {}).get("message", "")
                    key = (proj, c["change_id"])
                    prev = later.get(key)
                    entry = {"number": c["_number"], "project": proj, "submitted": parse_gerrit_ts(c["submitted"]),
                             "owner_id": c["owner"]["_account_id"], "bot": is_bot(c["owner"]),
                             "tasks_in_msg": set(int(x) for x in re.findall(r"\bT(\d{4,7})\b", msg)),
                             "files": touched | (prev["files"] if prev else set())}
                    later[key] = entry
        if query_failed and not later:
            inc["skip"] = "Gerrit query for later changes failed (repo deleted/renamed?)"
            continue
        inc["later_changes_total"] = len(later)
        inc["status"] = "studied"

        all_fu_ids = {f["task"] for f in fus}
        for f in fus:
            inwin = [c for c in later.values() if f["start"] <= c["submitted"] <= f["end"]]
            humans = [c for c in inwin if not c["bot"]]
            not_fu_work = [c for c in humans if not (c["tasks_in_msg"] & all_fu_ids)]
            first90 = [c for c in humans if c["submitted"] <= f["start"] + dt.timedelta(days=90)]
            strict_h = [c for c in humans if c["files"] & strict.get(c["project"], set())]
            files_hit = set()
            for c in inwin:
                files_hit |= c["files"]
            rows.append({
                "incident": title,
                "incident_date": inc["date"],
                "incident_url": inc["url"],
                "task": f"T{f['task']}",
                "task_url": f"{PHAB}/T{f['task']}",
                "task_status": f["status"],
                "still_open": f["still_open"],
                "task_created": f["created"].strftime("%Y-%m-%d"),
                "window_start": f["start"].strftime("%Y-%m-%d"),
                "window_end": f["end"].strftime("%Y-%m-%d"),
                "open_days": round((f["end"] - f["start"]).total_seconds() / 86400, 1),
                "footprint_files": nfiles,
                "footprint_repos": ";".join(sorted({p for p, _ in footprint})),
                "fix_changes": ";".join(str(x["_number"]) for x in fixes),
                "changes": len(inwin),
                "changes_human": len(humans),
                "people": len({c["owner_id"] for c in humans}),
                "bot_changes": len(inwin) - len(humans),
                "changes_excl_followup_work": len(not_fu_work),
                "people_excl_followup_work": len({c["owner_id"] for c in not_fu_work}),
                "footprint_files_touched": len(files_hit),
                "changes_first90d": len(first90),
                "people_first90d": len({c["owner_id"] for c in first90}),
                "strict_footprint_files": sum(len(v) for v in strict.values()),
                "changes_strict": len(strict_h),
                "people_strict": len({c["owner_id"] for c in strict_h}),
            })
        print(f"  {title}: {len(fus)} follow-ups, {len(later)} later changes", file=sys.stderr)

    # ---------------------------------------------------------------- outputs
    with open(os.path.join(OUT, "followups.csv"), "w", newline="") as f:
        if rows:
            w = csv.DictWriter(f, fieldnames=list(rows[0]))
            w.writeheader()
            w.writerows(rows)
    with open(os.path.join(OUT, "incidents.json"), "w") as f:
        json.dump(incidents, f, indent=1, default=str)

    def block(rs):
        return {"followups": len(rs), "incidents": len({r["incident"] for r in rs}),
                "open_days": describe(rs, "open_days"),
                "changes": describe(rs, "changes_human"),
                "people": describe(rs, "people"),
                "changes_excl_followup_work": describe(rs, "changes_excl_followup_work"),
                "people_excl_followup_work": describe(rs, "people_excl_followup_work"),
                "changes_first90d": describe(rs, "changes_first90d"),
                "people_first90d": describe(rs, "people_first90d"),
                "strict_rows": len([r for r in rs if r["strict_footprint_files"]]),
                "changes_strict": describe([r for r in rs if r["strict_footprint_files"]], "changes_strict"),
                "people_strict": describe([r for r in rs if r["strict_footprint_files"]], "people_strict"),
                "share_with_2plus_people": round(sum(1 for r in rs if r["people"] >= 2) / len(rs), 3) if rs else None,
                "share_changed_by_others_than_followup_work": round(sum(1 for r in rs if r["changes_excl_followup_work"] > 0) / len(rs), 3) if rs else None}

    # per-incident view: the incident's longest-open follow-up
    per_inc = {}
    for r in rows:
        if r["incident"] not in per_inc or r["open_days"] > per_inc[r["incident"]]["open_days"]:
            per_inc[r["incident"]] = r
    skips = {}
    for i in incidents:
        if i.get("status") != "studied":
            skips[i.get("skip", "unknown")] = skips.get(i.get("skip", "unknown"), 0) + 1
    summary = {
        "asof": args.asof, "from_year": args.from_year, "fix_window_days": FIX_DAYS,
        "incident_pages": len(titles),
        "incidents_studied": sum(1 for i in incidents if i.get("status") == "studied"),
        "incidents_not_studied_by_reason": dict(sorted(skips.items(), key=lambda x: -x[1])),
        "all_followups": block(rows),
        "followups_open_gt_60d": block([r for r in rows if r["open_days"] > 60]),
        "followups_still_open": block([r for r in rows if r["still_open"]]),
        "per_incident_longest_followup": block(list(per_inc.values())),
        # sensitivity splits
        "app_code_footprints_only": block([r for r in rows if not any(x.startswith("operations/") for x in r["footprint_repos"].split(";"))]),
        "ops_config_footprints_only": block([r for r in rows if all(x.startswith("operations/") for x in r["footprint_repos"].split(";"))]),
        "tasks_created_on_or_after_incident_day": block([r for r in rows if r["task_created"] >= r["incident_date"]]),
        "tasks_created_on_or_after_incident_day_open_gt_60d": block([r for r in rows if r["task_created"] >= r["incident_date"] and r["open_days"] > 60]),
        "task_status_counts": {s: sum(1 for r in rows if r["task_status"] == s) for s in sorted({r["task_status"] for r in rows})},
        "bot_changes_excluded": sum(r["bot_changes"] for r in rows),
        "http": stats,
    }
    with open(os.path.join(OUT, "summary.json"), "w") as f:
        json.dump(summary, f, indent=1)
    print(json.dumps(summary, indent=1))


if __name__ == "__main__":
    main()
