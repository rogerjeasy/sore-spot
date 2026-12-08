"""Client for the search cluster: one primary and its read replicas.

In development and tests this is an in-memory stand-in. A new index reaches each replica
after a delay; `replicas_current` reports whether every replica has it yet.
"""
import itertools


class SearchCluster:
    def __init__(self, replicas=3, catch_up_polls=(0, 0, 0)):
        self.replicas = replicas
        self.catch_up_polls = list(catch_up_polls)
        self.live = {}
        self.swaps = []
        self.dropped = []
        self._pending = {}
        self._versions = itertools.count(1)

    def build_index(self, name):
        """Build a new copy of the index on the primary. Returns its id."""
        index = f"{name}-v{next(self._versions)}"
        self._pending[index] = list(self.catch_up_polls)
        return index

    def replica_status(self, index):
        """Which replicas hold the index yet. Each call reflects the passing of time."""
        lag = self._pending.get(index, [])
        status = {f"replica-{n}": (lag[n] if n < len(lag) else 0) <= 0 for n in range(self.replicas)}
        self._pending[index] = [max(0, each - 1) for each in lag]
        return status

    def replicas_current(self, index):
        return all(self.replica_status(index).values())

    def live_index(self, name):
        return self.live.get(name)

    def swap_live(self, name, index):
        """Point searches for `name` at `index`. Takes effect on every replica at once."""
        lag = self._pending.get(index, [])
        self.swaps.append({"name": name, "index": index, "replicas_current": all(each <= 0 for each in lag)})
        self.live[name] = index

    def drop_index(self, index):
        self.dropped.append(index)
