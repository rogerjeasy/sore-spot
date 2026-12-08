"""Asks the search on-call in #search-ops to approve an action, and waits for the answer."""


class ApprovalDenied(Exception):
    pass


class SlackApprovals:
    def __init__(self, client, channel="#search-ops"):
        self.client = client
        self.channel = channel

    def wait_for_approval(self, question):
        """Post the question with Approve and Deny buttons. Blocks until someone answers."""
        answer = self.client.ask(self.channel, question)
        if answer != "approve":
            raise ApprovalDenied(question)
