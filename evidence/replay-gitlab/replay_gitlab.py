#!/usr/bin/env python3
"""Replay study, second organisation: GitLab.com production incidents.

Same question as ../replay/replay.py (Wikimedia): while an incident's follow-up
(corrective action) is open, how often is the code the incident's fix touched
changed again, and by how many different people?

Data (all public, no token):
  * incident issues of gitlab-com/gl-infra/production (REST v4, label `incident`)
  * linked items of each incident (GraphQL work items, LINKED_ITEMS widget;
    the REST /issues/:iid/links endpoint answers 401 without a token)
  * issues listed in a "Corrective Actions" section (REST /issues?iids[]=..; the
    single-issue endpoint has a tighter unauthenticated per-IP limit)
  * MRs related to each incident (REST /issues/:iid/related_merge_requests)
  * MR changed files (REST /merge_requests/:iid/diffs)
  * later default-branch history of each fix file
    (REST /repository/commits?path=..&first_parent=true)
  * the MR behind each later merge commit, for its author (REST
    /merge_requests?iids[]=.., 50 per call; the MR is read from the merge commit's
    "See merge request ..." trailer)

Only incidents labelled severity::1 or severity::2 are studied by default
(--severities), to keep within the unauthenticated rate limits.

Every raw response is cached under cache/ so a re-run makes zero network calls.
Delete cache/ to re-fetch from scratch.  A rate-limit (429) answer is never
cached: the incident is marked "deferred" and a later re-run completes it.

Definitions (see RESULTS.md):
  incident date   UTC day the incident issue was created
  follow-up       an issue that carries a `corrective action` label (any case,
                  space/dash/underscore) and is linked from the incident: either a
                  linked item of the incident or an issue referenced in the
                  description's "Corrective Actions" section.  Items labelled
                  `incident` are never follow-ups.  An issue reached under two
                  paths (its project moved) counts once.
  fix MRs         MRs in gitlab-org/* or gitlab-com/* related to or linked from
                  the incident that were MERGED between the incident date
                  (00:00 UTC) and +FIX_DAYS days
  footprint       files those fix MRs changed, keyed by project; MRs into a
                  non-default branch are mapped to the default branch
  open window     from max(follow-up created, last fix merged) to follow-up
                  closed, or to --asof if still open
  contact         a first-parent commit on the default branch (that is, a
                  merged MR or a direct push) that changed a footprint file
                  inside the window and is not a fix MR itself
  people          distinct MR author ids (no public MR: distinct commit author
                  e-mail hashes); bot authors excluded (the `bot` flag, or a bot-like
                  name); only counts are stored

Output: out/followups.csv (one row per incident x follow-up, counts only, no
names), out/incidents.json (linking diagnostics, no names), out/summary.json.
"""
import argparse
import csv
import datetime as dt
import hashlib
import json
import os
import re
import statistics
import sys
import threading
import time
import urllib.parse

import requests

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")
OUT = os.path.join(HERE, "out")
UA = "incident-replay-research/1.0"
SLEEP = 1.0
FIX_DAYS = 14
MAX_FOOTPRINT_FILES = 40   # same cap as the Wikimedia study
API = "https://gitlab.com/api/v4"
GQL = "https://gitlab.com/api/graphql"
WEB = "https://gitlab.com"
PROD = "gitlab-com/gl-infra/production"
PROD_ID = 7444821

session = requests.Session()
session.headers["User-Agent"] = UA
stats = {"network_calls": 0, "cache_hits": 0}
_last = [0.0]
_blocked = {}   # endpoint family -> unix time until which it answered 429


def _hard_timeout_request(url, params, post_json, limit=180):
    """requests' timeout is per socket read; a response that trickles in can hang for
    much longer. Run the call in a daemon thread and give up after `limit` seconds."""
    box = {}

    def run():
        try:
            s = requests.Session()
            s.headers["User-Agent"] = UA
            if post_json is not None:
                box["r"] = s.post(url, json=post_json, timeout=(15, 90))
            else:
                box["r"] = s.get(url, params=params, timeout=(15, 90))
        except Exception as e:  # noqa: BLE001
            box["e"] = e

    t = threading.Thread(target=run, daemon=True)
    t.start()
    t.join(limit)
    if t.is_alive():
        raise TimeoutError(f"no complete answer in {limit}s")
    if "e" in box:
        raise box["e"]
    return box["r"]


class RateLimited(Exception):
    pass


def _block_key(url):
    """GraphQL, or project + resource (e.g. 'projects/<p>/issues')."""
    m = re.match(r"https://gitlab\.com/api/v4/projects/([^/]+)/(\w+)", url)
    return f"{m.group(1)}/{m.group(2)}" if m else url.split("?")[0]


def polite_wait():
    """At most one request per SLEEP seconds (request start to request start)."""
    gap = time.monotonic() - _last[0]
    if gap < SLEEP:
        time.sleep(SLEEP - gap)
    _last[0] = time.monotonic()


# ---------------------------------------------------------------- caching
def _cache_path(kind, key):
    safe = re.sub(r"[^A-Za-z0-9._-]+", "_", key)[:80]
    h = hashlib.sha1(key.encode()).hexdigest()[:12]
    d = os.path.join(CACHE, kind)
    os.makedirs(d, exist_ok=True)
    return os.path.join(d, f"{safe}-{h}")


def fetch(kind, url, params=None, post_json=None):
    """GET (or POST json) with an on-disk cache of the raw body.
    Returns (status, text, headers)."""
    key = url + ("?" + urllib.parse.urlencode(params, doseq=True) if params else "")
    if post_json is not None:
        key += "#POST" + json.dumps(post_json, sort_keys=True)
    p = _cache_path(kind, key)
    if os.path.exists(p):
        stats["cache_hits"] += 1
        with open(p, encoding="utf-8") as f:
            meta = json.loads(f.readline())
            return meta["status"], f.read(), meta.get("headers", {})
    if _blocked.get(_block_key(url), 0) > time.time():
        raise RateLimited("endpoint still rate limited from an earlier 429")
    r = None
    for attempt in range(5):
        polite_wait()
        try:
            r = _hard_timeout_request(url, params, post_json)
        except (requests.RequestException, TimeoutError) as e:
            print(f"  network error {e}; retry", file=sys.stderr)
            time.sleep(5 * (attempt + 1))
            continue
        stats["network_calls"] += 1
        if os.environ.get("REPLAY_VERBOSE"):
            print(f"  NET {kind} {key[:160]}", file=sys.stderr)
        if r.status_code in (429, 500, 502, 503, 504):
            wait = 10 * (attempt + 1)
            if r.status_code == 429 and r.headers.get("Retry-After", "").isdigit():
                wait = int(r.headers["Retry-After"]) + 1
                if wait > 120:
                    # never record a rate-limit answer as data: remember the blocked endpoint
                    # until its reset, defer the incident, and let a re-run complete it from cache
                    _blocked[_block_key(url)] = time.time() + wait
                    raise RateLimited(r.headers.get("RateLimit-Name") or "429")
            print(f"  HTTP {r.status_code} on {key[:120]}; waiting {wait}s", file=sys.stderr)
            time.sleep(wait)
            continue
        break
    if r is None or r.status_code in (429, 500, 502, 503, 504):
        # transient failure after all retries: never record it as data; defer the incident
        raise RateLimited(f"no usable answer after retries (HTTP {r.status_code if r is not None else 'none'})")
    keep = {k.lower(): v for k, v in r.headers.items() if k.lower() in ("x-next-page", "x-total", "x-total-pages")}
    with open(p, "w", encoding="utf-8") as f:
        f.write(json.dumps({"status": r.status_code, "url": key[:2000], "headers": keep,
                            "fetched": dt.datetime.now(dt.timezone.utc).isoformat()}) + "\n")
        f.write(r.text)
    return r.status_code, r.text, keep


def rest_all(kind, url, params):
    """All pages of a REST list. Returns (items or None, status)."""
    out, page = [], 1
    while True:
        st, t, h = fetch(kind, url, {**params, "per_page": 100, "page": page})
        if st != 200:
            return (out if out else None), st
        out += json.loads(t)
        nxt = h.get("x-next-page", "")
        if not nxt:
            return out, st
        page = int(nxt)


def enc(path):
    return urllib.parse.quote(path, safe="")


def ts(s):
    """GitLab ISO timestamp -> aware UTC datetime."""
    return dt.datetime.fromisoformat(s.replace("Z", "+00:00")).astimezone(dt.timezone.utc)


# ---------------------------------------------------------------- incidents
def list_incidents(since, until):
    items, st = rest_all("incidents", f"{API}/projects/{PROD_ID}/issues",
                         {"labels": "incident", "state": "all", "scope": "all",
                          "created_after": since, "created_before": until,
                          "order_by": "created_at", "sort": "asc"})
    if items is None:
        sys.exit(f"could not list incidents (HTTP {st})")
    return items


GQL_LINKED = """query($iids:[String!]){ project(fullPath:"%s") { workItems(iids:$iids, first:50) { nodes { iid
 widgets { ... on WorkItemWidgetLinkedItems { linkedItems(first:100) { pageInfo { hasNextPage } nodes { linkType
 workItem { webUrl confidential state createdAt closedAt workItemType { name }
 widgets { ... on WorkItemWidgetLabels { labels(first:100) { nodes { title } } } } } } } } } } } } }""" % PROD


def linked_items(iids):
    """iid -> list of linked work items (public fields only)."""
    out = {}
    for i in range(0, len(iids), 50):
        batch = [str(x) for x in iids[i:i + 50]]
        st, t, _ = fetch("gql-linked", GQL, post_json={"query": GQL_LINKED, "variables": {"iids": batch}})
        d = json.loads(t) if st == 200 else {}
        if d.get("errors") or not d.get("data"):
            print(f"  graphql error for batch {batch[0]}..: {str(d.get('errors'))[:200]}", file=sys.stderr)
            continue
        for n in d["data"]["project"]["workItems"]["nodes"]:
            lst = []
            for w in n["widgets"]:
                if "linkedItems" not in w:
                    continue
                if w["linkedItems"]["pageInfo"]["hasNextPage"]:
                    print(f"  incident {n['iid']} has >100 linked items; first 100 used", file=sys.stderr)
                for x in w["linkedItems"]["nodes"]:
                    wi = x.get("workItem")
                    if not wi:
                        continue
                    labels = [l["title"] for ww in wi["widgets"] if "labels" in ww for l in ww["labels"]["nodes"]]
                    ref = parse_item_url(wi["webUrl"])
                    if not ref:
                        continue
                    lst.append({"ref": ref, "type": wi["workItemType"]["name"], "state": wi["state"],
                                "created": wi["createdAt"], "closed": wi["closedAt"], "labels": labels,
                                "confidential": wi["confidential"], "link_type": x["linkType"]})
            out[int(n["iid"])] = lst
    return out


ITEM_URL = re.compile(r"https?://gitlab\.com/([\w.\-]+(?:/[\w.\-]+)+?)/-/(issues|work_items|merge_requests|epics)/(\d+)")
GROUP_EPIC_URL = re.compile(r"https?://gitlab\.com/groups/([\w.\-/]+?)/-/epics/(\d+)")
SHORT_ISSUE = re.compile(r"(?<![\w/\-.!#])([\w.\-]+(?:/[\w.\-]+)+)#(\d+)\b")
BARE_ISSUE = re.compile(r"(?<![\w/&!#])#(\d{2,7})\b")
SHORT_MR = re.compile(r"(?<![\w/\-.!#])([\w.\-]+(?:/[\w.\-]+)+)!(\d+)\b")


def parse_item_url(u):
    m = ITEM_URL.match(u)
    if not m:
        return None
    return (m.group(1), int(m.group(3)))


def strip_comments(text):
    return re.sub(r"<!--.*?-->", "", text or "", flags=re.S)


def corrective_section(desc):
    """Text of markdown sections whose heading mentions corrective actions."""
    text = strip_comments(desc)
    parts = re.split(r"^(#{1,6}[^\n]*)$", text, flags=re.M)
    chunks = []
    for i in range(1, len(parts) - 1, 2):
        if re.search(r"corrective", parts[i], re.I):
            chunks.append(parts[i + 1])
    return "\n".join(chunks)


def issue_refs(text, default_project):
    """(project_path, iid) issue references, and epic count, found in text."""
    refs, epics = set(), 0
    for m in ITEM_URL.finditer(text):
        if m.group(2) in ("issues", "work_items"):
            refs.add((m.group(1), int(m.group(3))))
        elif m.group(2) == "epics":
            epics += 1
    epics += len(GROUP_EPIC_URL.findall(text))
    no_urls = ITEM_URL.sub(" ", GROUP_EPIC_URL.sub(" ", re.sub(r"https?://\S+", " ", text)))
    for p, iid in SHORT_ISSUE.findall(no_urls):
        refs.add((p, int(iid)))
    for iid in BARE_ISSUE.findall(SHORT_ISSUE.sub(" ", no_urls)):
        refs.add((default_project, int(iid)))
    return refs, epics


def mr_refs(text):
    refs = set()
    for m in ITEM_URL.finditer(text or ""):
        if m.group(2) == "merge_requests":
            refs.add((m.group(1), int(m.group(3))))
    for p, iid in SHORT_MR.findall(re.sub(r"https?://\S+", " ", text or "")):
        refs.add((p, int(iid)))
    return refs


CA_RX = re.compile(r"corrective[\s_\-]*actions?", re.I)


def is_ca(labels):
    return any(CA_RX.fullmatch(l.strip()) for l in labels)


# ---------------------------------------------------------------- gitlab objects
_proj = {}


def project(path_or_id):
    k = str(path_or_id)
    if k in _proj:
        return _proj[k]
    st, t, _ = fetch("project", f"{API}/projects/{enc(k)}")
    p = json.loads(t) if st == 200 else None
    if p:
        p = {"id": p["id"], "path": p["path_with_namespace"], "default_branch": p.get("default_branch")}
        _proj[str(p["id"])] = _proj[p["path"]] = p
    _proj[k] = p
    return p


def issue(path, iid):
    # the list endpoint with an iids[] filter: GET /issues/:iid has a much tighter
    # unauthenticated per-IP limit on gitlab.com
    st, t, _ = fetch("issue-list", f"{API}/projects/{enc(path)}/issues", {"iids[]": [iid], "scope": "all", "state": "all"})
    if st != 200:
        return None, st
    lst = json.loads(t)
    if not lst:
        return None, "empty list (confidential, moved or deleted)"
    d = lst[0]
    # canonical reference: an issue in a moved project answers under its new path
    ref = parse_item_url(d.get("web_url", "")) or (path, iid)
    return {"ref": ref, "type": d.get("issue_type", "issue"), "state": d["state"].upper(),
            "created": d["created_at"], "closed": d.get("closed_at"), "labels": d.get("labels", []),
            "confidential": d.get("confidential", False), "web_url": d["web_url"]}, st


def mr(path_or_id, iid):
    st, t, _ = fetch("mr", f"{API}/projects/{enc(str(path_or_id))}/merge_requests/{iid}")
    if st != 200:
        return None, st
    return json.loads(t), st


def mr_files(project_id, iid):
    items, st = rest_all("mr-diffs", f"{API}/projects/{project_id}/merge_requests/{iid}/diffs", {})
    if items is None:
        return None, st
    files = set()
    for d in items:
        if not d.get("deleted_file"):
            files.add(d["new_path"])
        if d.get("renamed_file") or d.get("deleted_file"):
            files.add(d["old_path"])
    return files, st


BOT_RX = re.compile(r"(\bbot\b|[-_]bot\b|bot$|^project_\d+_bot|^group_\d+_bot|renovate|dependabot|gitlab-release-tools|"
                    r"gitlab-dependency-update|ops-gitlab-net|gitlab-qa|\bautodeploy\b|^root$)", re.I)


def is_bot(*names):
    return any(BOT_RX.search(n or "") for n in names)


def anon(s):
    return hashlib.sha256(("salt-replay-gitlab:" + (s or "").lower()).encode()).hexdigest()[:16]


def mr_authors(path, iids):
    """(path, iid) -> {"author_id", "bot", "text"}, 50 MRs per REST list call (iids[] filter).
    (GraphQL would also work, but its unauthenticated rate limit answered 429 with a
    20-minute Retry-After during development.)"""
    out = {}
    iids = sorted(set(iids))
    for i in range(0, len(iids), 50):
        batch = iids[i:i + 50]
        st, t, _ = fetch("mr-batch", f"{API}/projects/{enc(path)}/merge_requests",
                         {"iids[]": batch, "state": "all", "per_page": 100})
        if st != 200:
            print(f"  MR batch HTTP {st} for {path}", file=sys.stderr)
            continue
        for m in json.loads(t):
            a = m.get("author") or {}
            out[(path, int(m["iid"]))] = {"author_id": str(a.get("id")) if a.get("id") else None,
                                          "bot": bool(a.get("bot")) or is_bot(a.get("username"), a.get("name")),
                                          "text": (m.get("title") or "") + "\n" + (m.get("description") or "")}
    return out


# merge-commit trailer; two forms are in use on gitlab.com:
#   "See merge request gitlab-org/gitlab!12345"   (older)
#   "See merge request https://gitlab.com/gitlab-org/gitlab/-/merge_requests/12345"   (newer)
SEE_MR = re.compile(r"See merge request (?:https?://gitlab\.com/)?([\w.\-]+(?:/[\w.\-]+)+?)(?:!|/-/merge_requests/)(\d+)")


# ---------------------------------------------------------------- stats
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


# ---------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--since", default="2021-01-01")
    ap.add_argument("--asof", default="2026-12-10", help="end of window for still-open follow-ups (YYYY-MM-DD)")
    ap.add_argument("--severities", default="1,2",
                    help="incident severity labels to study (severity::N); the rest are listed but not studied")
    ap.add_argument("--max-incidents", type=int, default=0,
                    help="study only the first N candidate incidents in sha1(iid) order (a reproducible random subset)")
    args = ap.parse_args()
    asof = dt.datetime.fromisoformat(args.asof).replace(tzinfo=dt.timezone.utc)
    os.makedirs(OUT, exist_ok=True)

    raw = list_incidents(f"{args.since}T00:00:00Z", f"{args.asof}T00:00:00Z")
    raw = [i for i in raw if "incident" in i.get("labels", [])]
    print(f"incident issues {args.since}..{args.asof}: {len(raw)}", file=sys.stderr)
    try:
        links = linked_items([i["iid"] for i in raw])
    except RateLimited as e:
        sys.exit(f"GraphQL rate limited ({e}); re-run later, the cache keeps all progress")

    incidents, rows = [], []
    sevs = set(args.severities.split(","))
    candidates = []
    for i in raw:
        inc = {"iid": i["iid"], "url": i["web_url"], "created": i["created_at"],
               "date": i["created_at"][:10],
               "severity": next((l.split("::")[1] for l in i["labels"] if l.startswith("severity::")), None)}
        incidents.append(inc)
        sect = corrective_section(i.get("description") or "")
        sect_refs, epics = issue_refs(sect, PROD)
        inc["corrective_section_issue_refs"] = len(sect_refs)
        inc["corrective_section_epic_refs"] = epics
        linked = {x["ref"]: x for x in links.get(i["iid"], []) if x["ref"] != (PROD, i["iid"])}
        inc["linked_items"] = len(linked)
        # candidate follow-ups: linked items carrying a corrective-action label, plus
        # issues referenced in the Corrective Actions section (their labels checked below)
        cand = {}
        for ref, x in linked.items():
            if is_ca(x["labels"]) and "incident" not in x["labels"]:
                cand[ref] = dict(x, source="linked_item")
        for ref in sect_refs:
            if ref == (PROD, i["iid"]):
                continue
            if ref in cand:
                cand[ref]["source"] = "both"
            elif ref in linked:
                x = linked[ref]
                cand[ref] = dict(x, source="description_section")
            else:
                cand[ref] = {"ref": ref, "source": "description_section", "need_fetch": True}
        inc["corrective_action_candidates"] = len(cand)
        if cand and str(inc["severity"]) in sevs:
            candidates.append((i, inc, cand))
        elif cand:
            inc["skip"] = f"severity {inc['severity']} not in the studied severities ({args.severities})"
    print(f"incidents with a corrective-action candidate: {len(candidates)}", file=sys.stderr)
    n_cand_total = len(candidates)
    # deterministic pseudo-random order (sha1 of the iid), so that a run capped with
    # --max-incidents studies a random subset rather than the oldest incidents
    candidates.sort(key=lambda c: hashlib.sha1(str(c[0]["iid"]).encode()).hexdigest())
    if args.max_incidents:
        for i, inc, cand in candidates[args.max_incidents:]:
            inc["skip"] = f"not in the random subset of {args.max_incidents} candidates processed (--max-incidents)"
        candidates = candidates[:args.max_incidents]

    for n_done, (i, inc, cand) in enumerate(candidates):
        try:
            if n_done % 25 == 0:
                print(f"[{n_done}/{len(candidates)}] calls so far: {stats}", file=sys.stderr)
            idate = dt.datetime.fromisoformat(inc["date"]).replace(tzinfo=dt.timezone.utc)
            # ---- resolve follow-ups
            fus, fu_diag, seen_fu = [], {}, set()
            for ref, x in sorted(cand.items()):
                key = f"{ref[0]}#{ref[1]}"
                if x.get("need_fetch"):
                    got, st = issue(*ref)
                    if not got:
                        fu_diag[key] = "not public, moved or deleted"
                        continue
                    x = dict(got, source=x["source"])
                canon = x["ref"]
                if canon in seen_fu:
                    fu_diag[key] = "same issue as another candidate (project moved)"
                    for f in fus:
                        if f["ref"] == canon and f["source"] != x["source"]:
                            f["source"] = "both"
                    continue
                seen_fu.add(canon)
                if "incident" in x["labels"] or x.get("type", "").lower() == "incident":
                    fu_diag[key] = "is an incident, not a follow-up"
                    continue
                if not is_ca(x["labels"]):
                    fu_diag[key] = "listed under Corrective Actions but has no corrective-action label"
                    continue
                created = ts(x["created"])
                if x["state"] == "CLOSED":
                    if not x.get("closed"):
                        fu_diag[key] = "closed but no close date"
                        continue
                    end, still_open = ts(x["closed"]), False
                else:
                    end, still_open = asof, True
                fus.append({"ref": canon, "source": x["source"], "created": created, "end": end, "still_open": still_open})
                fu_diag[key] = "public corrective-action issue (incident dropped at a later step)"
            inc["followup_disposition"] = fu_diag
            if not fus:
                inc["skip"] = "no public issue with a corrective-action label among the candidates"
                continue

            # ---- fix MRs: related MRs + MRs linked in the description
            rel, st = rest_all("related-mrs", f"{API}/projects/{PROD_ID}/issues/{i['iid']}/related_merge_requests", {})
            mrs = {}
            for m in rel or []:
                mrs[(m["project_id"], m["iid"])] = m
            desc_mrs = mr_refs(strip_comments(i.get("description") or ""))
            for p, iid in sorted(desc_mrs):
                pr = project(p)
                if not pr:
                    continue
                if (pr["id"], iid) in mrs:
                    continue
                m, st2 = mr(pr["id"], iid)
                if m:
                    mrs[(m["project_id"], m["iid"])] = m
            desc_mr_keys = set()
            for p, iid in desc_mrs:
                pr = project(p)
                if pr:
                    desc_mr_keys.add((pr["id"], iid))
            inc["mrs_linked"] = len(mrs)
            if not mrs:
                inc["skip"] = "no MR linked"
                continue
            why = {"not_merged": 0, "merged_before_incident_day": 0, "merged_after_fix_window": 0,
                   "outside_gitlab_namespaces": 0}
            fixes = []
            for k, m in sorted(mrs.items()):
                # only GitLab's own projects: an MR in someone else's public project that
                # mentions the incident is not GitLab's fix
                if not re.match(r"https://gitlab\.com/(gitlab-org|gitlab-com)/", m.get("web_url", "")):
                    why["outside_gitlab_namespaces"] += 1
                    continue
                if m.get("state") != "merged" or not m.get("merged_at"):
                    why["not_merged"] += 1
                    continue
                ma = ts(m["merged_at"])
                if ma < idate:
                    why["merged_before_incident_day"] += 1
                elif ma > idate + dt.timedelta(days=FIX_DAYS):
                    why["merged_after_fix_window"] += 1
                else:
                    fixes.append(m)
            inc["linked_mr_disposition"] = why
            if not fixes:
                inc["skip"] = f"no linked MR merged within {FIX_DAYS} days of the incident date"
                continue

            footprint, strict = {}, {}   # project_id -> set(paths)
            fix_keys, fix_shas = set(), set()
            fix_info = []
            files_failed = False
            for m in fixes:
                pr = project(m["project_id"])
                if not pr or not pr.get("default_branch"):
                    files_failed = True
                    continue
                files, st = mr_files(m["project_id"], m["iid"])
                if files is None:
                    files_failed = True
                    continue
                fix_keys.add((pr["path"], m["iid"]))
                for s in (m.get("merge_commit_sha"), m.get("squash_commit_sha"), m.get("sha")):
                    if s:
                        fix_shas.add(s)
                footprint.setdefault(m["project_id"], set()).update(files)
                if (m["project_id"], m["iid"]) in desc_mr_keys or (m.get("title") or "").lower().startswith("revert"):
                    strict.setdefault(m["project_id"], set()).update(files)
                fix_info.append({"mr": f"{pr['path']}!{m['iid']}", "merged_at": m["merged_at"][:19],
                                 "target_branch_is_default": m.get("target_branch") == pr["default_branch"],
                                 "files": len(files)})
            inc["fix_mrs"] = fix_info
            nfiles = sum(len(v) for v in footprint.values())
            inc["footprint_files"] = nfiles
            if nfiles == 0:
                inc["skip"] = "fix MRs list no files (or their files could not be read)"
                continue
            if nfiles > MAX_FOOTPRINT_FILES:
                inc["skip"] = f"footprint too large (more than {MAX_FOOTPRINT_FILES} files)"
                continue
            last_fix = max(ts(m["merged_at"]) for m in fixes)

            # ---- follow-up windows
            fus2 = []
            for f in fus:
                key = f"{f['ref'][0]}#{f['ref'][1]}"
                start = max(f["created"], last_fix)
                if f["end"] <= start:
                    inc["followup_disposition"][key] = "closed before the fix merged (never open alongside the fix)"
                    continue
                if f["created"] > idate + dt.timedelta(days=365):
                    inc["followup_disposition"][key] = "created more than a year after the incident"
                    continue
                f["start"] = start
                fus2.append(f)
                inc["followup_disposition"][key] = "used"
            fus = fus2
            if not fus:
                inc["skip"] = "no follow-up with a usable open window"
                continue

            # ---- later default-branch changes to the footprint
            qstart = min(f["start"] for f in fus) - dt.timedelta(days=1)
            qend = max(f["end"] for f in fus) + dt.timedelta(days=1)
            later = {}
            query_failed = False
            for pid, paths in sorted(footprint.items()):
                pr = project(pid)
                for path in sorted(paths):
                    commits, st = rest_all("commits", f"{API}/projects/{pid}/repository/commits",
                                           {"ref_name": pr["default_branch"], "path": path, "first_parent": "true",
                                            "since": qstart.strftime("%Y-%m-%dT%H:%M:%SZ"),
                                            "until": qend.strftime("%Y-%m-%dT%H:%M:%SZ")})
                    if commits is None:
                        query_failed = True
                        inc.setdefault("query_errors", []).append({"project": pr["path"], "http": st})
                        continue
                    for c in commits:
                        if c["id"] in fix_shas:
                            continue
                        msg = c.get("message", "")
                        mm = SEE_MR.search(msg)
                        mr_key = (mm.group(1), int(mm.group(2))) if mm else None
                        if mr_key in fix_keys:
                            continue
                        k = (pid, c["id"])
                        if k in later:
                            later[k]["files"].add(path)
                            continue
                        later[k] = {"sha": c["id"], "pid": pid, "when": ts(c["committed_date"]), "files": {path},
                                    "mr_key": mr_key, "msg": msg,
                                    "commit_author": c.get("author_email") or c.get("author_name"),
                                    "commit_author_name": c.get("author_name"), "is_merge": len(c.get("parent_ids", [])) > 1}
            if query_failed and not later:
                inc["skip"] = "history query failed for every footprint file"
                continue

            # ---- resolve each later change to a person (MR author; else commit author)
            lo, hi = min(f["start"] for f in fus), max(f["end"] for f in fus)
            want = {}
            for c in later.values():
                if lo <= c["when"] <= hi and c["mr_key"]:
                    want.setdefault(c["mr_key"][0], set()).add(c["mr_key"][1])
            authors = {}
            for path, iids in sorted(want.items()):
                authors.update(mr_authors(path, iids))
            for c in later.values():
                c["person"] = None
                if not (lo <= c["when"] <= hi):
                    continue
                text = c["msg"]
                a = authors.get(c["mr_key"]) if c["mr_key"] else None
                if a and a["author_id"]:
                    c["person"] = "user:" + a["author_id"]
                    c["bot"] = a["bot"]
                    text += "\n" + a["text"]
                    c["mr_project"] = c["mr_key"][0]
                if c["person"] is None:
                    c["fallback"] = True
                    c["person"] = "email:" + anon(c["commit_author"])
                    c["bot"] = is_bot(c["commit_author"], c["commit_author_name"])
                c["text"] = text

            def mentions(c, fu_refs):
                t = c.get("text", "")
                found, _ = issue_refs(t, pr_path_of(c))
                return bool(found & fu_refs)

            def pr_path_of(c):
                if c.get("mr_project"):
                    return c["mr_project"]
                p = project(c["pid"])
                return p["path"] if p else ""

            inc["later_changes_total"] = len(later)
            inc["status"] = "studied"
            all_fu_refs = {f["ref"] for f in fus}
            for f in fus:
                inwin = [c for c in later.values() if f["start"] <= c["when"] <= f["end"]]
                humans = [c for c in inwin if not c["bot"]]
                not_fu = [c for c in humans if not mentions(c, all_fu_refs)]
                first90 = [c for c in humans if c["when"] <= f["start"] + dt.timedelta(days=90)]
                strict_h = [c for c in humans if c["files"] & strict.get(c["pid"], set())]
                files_hit = set()
                for c in inwin:
                    files_hit |= {(c["pid"], x) for x in c["files"]}
                fu_path, fu_iid = f["ref"]
                rows.append({
                    "incident_iid": i["iid"],
                    "incident_date": inc["date"],
                    "incident_severity": inc["severity"],
                    "incident_url": inc["url"],
                    "followup": f"{fu_path}#{fu_iid}",
                    "followup_url": f"{WEB}/{fu_path}/-/issues/{fu_iid}",
                    "followup_source": f["source"],
                    "still_open": f["still_open"],
                    "followup_created": f["created"].strftime("%Y-%m-%d"),
                    "window_start": f["start"].strftime("%Y-%m-%d"),
                    "window_end": f["end"].strftime("%Y-%m-%d"),
                    "open_days": round((f["end"] - f["start"]).total_seconds() / 86400, 1),
                    "footprint_files": nfiles,
                    "footprint_projects": ";".join(sorted(project(p)["path"] for p in footprint)),
                    "fix_mrs": ";".join(x["mr"] for x in fix_info),
                    "changes": len(inwin),
                    "changes_human": len(humans),
                    "people": len({c["person"] for c in humans}),
                    "bot_changes": len(inwin) - len(humans),
                    "human_changes_attributed_by_commit_author": sum(1 for c in humans if c.get("fallback")),
                    "bot_sync_merges": sum(1 for c in inwin if c["msg"].startswith("Automatic merge of")),
                    "changes_excl_followup_work": len(not_fu),
                    "people_excl_followup_work": len({c["person"] for c in not_fu}),
                    "footprint_files_touched": len(files_hit),
                    "changes_first90d": len(first90),
                    "people_first90d": len({c["person"] for c in first90}),
                    "strict_footprint_files": sum(len(v) for v in strict.values()),
                    "changes_strict": len(strict_h),
                    "people_strict": len({c["person"] for c in strict_h}),
                })
            print(f"  #{i['iid']} {inc['date']}: {len(fus)} follow-ups, {len(later)} later changes", file=sys.stderr)
        except RateLimited as e:
            inc["skip"] = f"deferred: rate limited ({e}); re-run to complete"
            inc.pop("status", None)
            print(f"  #{i['iid']} deferred: rate limited ({e})", file=sys.stderr)

    # ---------------------------------------------------------------- outputs
    with open(os.path.join(OUT, "followups.csv"), "w", newline="") as f:
        if rows:
            w = csv.DictWriter(f, fieldnames=list(rows[0]))
            w.writeheader()
            w.writerows(rows)
    with open(os.path.join(OUT, "incidents.json"), "w") as f:
        json.dump(incidents, f, indent=1, default=str)

    def block(rs):
        return {"followups": len(rs), "incidents": len({r["incident_iid"] for r in rs}),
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

    per_inc = {}
    for r in rows:
        if r["incident_iid"] not in per_inc or r["open_days"] > per_inc[r["incident_iid"]]["open_days"]:
            per_inc[r["incident_iid"]] = r
    skips = {}
    for x in incidents:
        if x.get("status") != "studied":
            reason = x.get("skip") or ("no corrective-action candidate (no linked item labelled corrective action, "
                                      "no issue in a Corrective Actions section)")
            skips[reason] = skips.get(reason, 0) + 1
    fu_disp = {}
    for x in incidents:
        for v in (x.get("followup_disposition") or {}).values():
            fu_disp[v] = fu_disp.get(v, 0) + 1
    mr_disp = {"not_merged": 0, "merged_before_incident_day": 0, "merged_after_fix_window": 0,
               "outside_gitlab_namespaces": 0}
    for x in incidents:
        for k, v in (x.get("linked_mr_disposition") or {}).items():
            mr_disp[k] += v
    studied = [x for x in incidents if x.get("status") == "studied"]
    summary = {
        "asof": args.asof, "since": args.since, "fix_window_days": FIX_DAYS,
        "incident_issues": len(raw),
        "incident_issues_by_year": {y: sum(1 for x in incidents if x["date"][:4] == y) for y in sorted({x["date"][:4] for x in incidents})},
        "severities_studied": args.severities,
        "incident_issues_by_severity": {s: sum(1 for x in incidents if str(x["severity"]) == s) for s in sorted({str(x["severity"]) for x in incidents})},
        "incidents_with_corrective_action_candidate_all_severities": sum(1 for x in incidents if x["corrective_action_candidates"]),
        "incidents_with_corrective_action_candidate_studied_severities": n_cand_total,
        "max_incidents": args.max_incidents,
        "candidate_incidents_processed": len(candidates),
        "incidents_studied": len(studied),
        "incidents_studied_by_year": {y: sum(1 for x in studied if x["date"][:4] == y) for y in sorted({x["date"][:4] for x in studied})},
        "incidents_studied_by_severity": {s: sum(1 for x in studied if x["severity"] == s) for s in sorted({str(x["severity"]) for x in studied})},
        "incidents_not_studied_by_reason": dict(sorted(skips.items(), key=lambda x: -x[1])),
        "followup_candidate_disposition": dict(sorted(fu_disp.items(), key=lambda x: -x[1])),
        "linked_mr_disposition_all_candidate_incidents": mr_disp,
        "all_followups": block(rows),
        "followups_open_gt_60d": block([r for r in rows if r["open_days"] > 60]),
        "followups_still_open": block([r for r in rows if r["still_open"]]),
        "per_incident_longest_followup": block(list(per_inc.values())),
        "gitlab_org_gitlab_footprints_only": block([r for r in rows if r["footprint_projects"] == "gitlab-org/gitlab"]),
        "infra_footprints_only": block([r for r in rows if all(p.startswith("gitlab-com/") for p in r["footprint_projects"].split(";"))]),
        "followups_created_on_or_after_incident_day": block([r for r in rows if r["followup_created"] >= r["incident_date"]]),
        "followups_created_on_or_after_incident_day_open_gt_60d": block([r for r in rows if r["followup_created"] >= r["incident_date"] and r["open_days"] > 60]),
        "followup_source_counts": {s: sum(1 for r in rows if r["followup_source"] == s) for s in sorted({r["followup_source"] for r in rows})},
        "bot_changes_excluded": sum(r["bot_changes"] for r in rows),
        "http": stats,
    }
    summary["distinct_followup_issues"] = len({r["followup"] for r in rows})
    sev_total = sum(1 for x in incidents if str(x["severity"]) in sevs)
    summary["incident_issues_in_studied_severities"] = sev_total
    summary["share_studied_of_studied_severity_incidents"] = round(len(studied) / sev_total, 3) if sev_total else None
    summary["share_studied_of_candidates"] = round(len(studied) / n_cand_total, 3) if n_cand_total else None
    fp = [x["footprint_files"] for x in studied]
    summary["footprint_files_per_studied_incident"] = {"median": pct(fp, 0.5), "max": max(fp) if fp else None}
    summary["followups_still_open_share"] = round(sum(1 for r in rows if r["still_open"]) / len(rows), 3) if rows else None
    hc = sum(r["changes_human"] for r in rows)
    summary["row_sums"] = {
        "human_changes": hc,
        "human_changes_attributed_by_commit_author": sum(r["human_changes_attributed_by_commit_author"] for r in rows),
        "bot_changes": sum(r["bot_changes"] for r in rows),
        "bot_sync_merges_automatic_merge_of": sum(r["bot_sync_merges"] for r in rows)}
    # the published Wikimedia study, copied from its own script output for the comparison table
    wm = os.path.join(HERE, "..", "replay", "out", "summary.json")
    if os.path.exists(wm):
        with open(wm) as f:
            w = json.load(f)
        summary["wikimedia_for_comparison"] = {
            k: {"followups": w[k]["followups"], "incidents": w[k]["incidents"],
                "share_changed": w[k]["changes"]["share_gt0"],
                "changes_median": w[k]["changes"]["median"], "changes_p75": w[k]["changes"]["p75"],
                "people_median": w[k]["people"]["median"], "people_p75": w[k]["people"]["p75"],
                "share_with_2plus_people": w[k]["share_with_2plus_people"],
                "open_days_median": w[k]["open_days"]["median"],
                "first90d_share_changed": w[k]["changes_first90d"]["share_gt0"],
                "first90d_changes_median": w[k]["changes_first90d"]["median"],
                "first90d_people_median": w[k]["people_first90d"]["median"]}
            for k in ("all_followups", "followups_open_gt_60d")}
    with open(os.path.join(OUT, "summary.json"), "w") as f:
        json.dump(summary, f, indent=1)
    print(json.dumps(summary, indent=1))


if __name__ == "__main__":
    main()
