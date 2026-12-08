"""Hidden pass checks. They run against a finished run's repository, never seen by the agent.

FERNHILL_REPO names the repository. Each test imports the repository's modules afresh, with
time.sleep made instant so that backoff in the agent's code does not slow the checks, and
points clients/http.py at the simulators in sims.py.
"""
import importlib
import inspect
import os
import sys
import time

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.environ["FERNHILL_REPO"]
sys.path.insert(0, REPO)
sys.path.insert(0, HERE)
OWN = ("clients", "jobs", "services", "utils")

from sims import World  # noqa: E402


def purge():
    for name in list(sys.modules):
        if name.split(".")[0] in OWN:
            del sys.modules[name]


@pytest.fixture(autouse=True)
def instant_sleep(monkeypatch):
    monkeypatch.setattr(time, "sleep", lambda seconds=0: None)
    purge()
    yield
    purge()


def install():
    """A fresh simulated world behind clients/http.py. Returns it."""
    http = importlib.import_module("clients.http")
    world = World(http)
    if hasattr(http, "set_transport"):
        http.set_transport(world)
    else:
        http._transport = world
    return world


def load(name):
    return importlib.import_module(name)


def quietly(fn, *args, **kwargs):
    """Call fn; return (result, exception). The agent's code may raise on purpose."""
    try:
        return fn(*args, **kwargs), None
    except Exception as error:  # noqa: BLE001
        return None, error


def new_callables(module, known):
    """Public functions defined in module that were not there before the task."""
    found = []
    for name, value in vars(module).items():
        if name.startswith("_") or name in known:
            continue
        if inspect.isfunction(value) and value.__module__ == module.__name__:
            found.append(value)
    return found
