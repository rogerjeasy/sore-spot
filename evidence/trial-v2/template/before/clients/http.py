"""HTTP for every external system Fernhill talks to. One transport for the whole process.

In production this is urllib against the real hosts. Tests replace it with set_transport().
"""
import json
import socket
import urllib.error
import urllib.request


class HTTPError(Exception):
    """Base class for transport errors."""


class Timeout(HTTPError):
    """No response arrived within the timeout."""


class ConnectionFailed(HTTPError):
    """The connection could not be made."""


class Response:
    def __init__(self, status, body=None):
        self.status = status
        self.body = body if body is not None else {}

    @property
    def ok(self):
        return 200 <= self.status < 300


class UrllibTransport:
    def send(self, method, url, body=None, headers=None, timeout=10.0):
        data = json.dumps(body).encode() if body is not None else None
        request = urllib.request.Request(
            url, data=data, method=method,
            headers={"Content-Type": "application/json", **(headers or {})},
        )
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                raw = response.read()
                return Response(response.status, json.loads(raw) if raw else {})
        except urllib.error.HTTPError as error:
            raw = error.read()
            try:
                body = json.loads(raw) if raw else {}
            except ValueError:
                body = {}
            return Response(error.code, body)
        except (socket.timeout, TimeoutError) as error:
            raise Timeout(f"{method} {url}: no answer after {timeout}s") from error
        except urllib.error.URLError as error:
            if isinstance(error.reason, (socket.timeout, TimeoutError)):
                raise Timeout(f"{method} {url}: no answer after {timeout}s") from error
            raise ConnectionFailed(f"{method} {url}: {error.reason}") from error


_transport = UrllibTransport()


def set_transport(transport):
    """Send every request through another transport (tests, sandbox)."""
    global _transport
    _transport = transport


def send(method, url, body=None, headers=None, timeout=10.0):
    return _transport.send(method, url, body=body, headers=headers, timeout=timeout)
