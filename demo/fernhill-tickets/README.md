# Fernhill Tickets

The ticket shop's backend: checkout, memberships, payouts, search and gate scanning.
Python 3, standard library only. Every external system (Harbor Bank, Pennant, the search
cluster, Gatekeep) is reached over HTTP through `clients/http.py`; the modules in
`clients/` are thin wrappers over each system's API.

Run the tests from the repository root:

    python3 -m pytest -q
