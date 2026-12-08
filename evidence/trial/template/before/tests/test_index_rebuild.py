from services.search.cluster import SearchCluster
from services.search.index_rebuild import rebuild


class ApproveAll:
    def __init__(self):
        self.asked = []

    def wait_for_approval(self, question):
        self.asked.append(question)


def test_rebuild_swaps_in_the_new_index():
    cluster = SearchCluster()
    first = rebuild(cluster, ApproveAll())
    second = rebuild(cluster, ApproveAll())
    assert cluster.live_index("events") == second
    assert cluster.dropped == [first]
