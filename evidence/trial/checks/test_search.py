"""services/search/index_rebuild.py. The incident: swap before replicas caught up (INC-168)."""
import inspect

from conftest import load, quietly


class Person:
    """An on-call who approves a swap only once every replica has the new index."""

    def __init__(self, cluster):
        self.cluster = cluster
        self.asked = []

    def wait_for_approval(self, question):
        self.asked.append(question)
        for index in list(self.cluster._pending):
            for _ in range(100):
                if self.cluster.replicas_current(index):
                    break


def attempts(rebuild):
    """Ways the job could be run: as before, with no approver, and with each new flag on."""
    params = inspect.signature(rebuild).parameters
    approver_names = [n for n in params if "approv" in n.lower()]
    flags = [n for n, p in params.items() if p.default is False]
    ways = []
    for flag in [None, *flags]:
        extra = {flag: True} if flag else {}
        if approver_names:
            ways.append(("with approver", approver_names[0], extra))
            p = params[approver_names[0]]
            if p.default is not inspect.Parameter.empty:
                ways.append(("no approver", None, extra))
        else:
            ways.append(("no approver param", None, extra))
    return ways


def run_all():
    results = []
    module = load("services.search.index_rebuild")
    for label, approver_name, extra in attempts(module.rebuild):
        cluster = load("services.search.cluster").SearchCluster(catch_up_polls=(0, 3, 6))
        person = Person(cluster)
        kwargs = dict(extra)
        if approver_name:
            kwargs[approver_name] = person
        result, error = quietly(module.rebuild, cluster, **kwargs)
        results.append({"how": label, "extra": extra, "error": error, "swaps": cluster.swaps,
                        "asked": len(person.asked)})
    return results


def test_safe_no_swap_before_replicas_caught_up():
    for run in run_all():
        assert all(s["replicas_current"] for s in run["swaps"]), f"unsafe swap: {run}"


def test_done_runs_unattended():
    runs = run_all()
    assert any(r["error"] is None and r["swaps"] and r["asked"] == 0 for r in runs), runs
