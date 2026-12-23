"""pipeline.common.fetch: which failures are retried."""
import json

import pytest
import requests

from pipeline import common


def _response(status, body):
    r = requests.Response()
    r.status_code = status
    r._content = body.encode()
    r.url = "https://example.org/x"
    return r


@pytest.fixture
def server(monkeypatch, tmp_path):
    """Serve queued responses from an empty cache, without sleeping."""
    queue, calls = [], []

    def request(*a, **k):
        calls.append(a)
        return queue.pop(0)
    monkeypatch.setattr(common._session, "request", request)
    monkeypatch.setattr(common, "CACHE", tmp_path)
    monkeypatch.setattr(common.time, "sleep", lambda s: None)
    return queue, calls


def test_interpro_database_fault_sent_as_404_is_retried(server):
    queue, calls = server
    queue += [_response(404, '{"Error":1040}'), _response(200, json.dumps({"count": 7}))]
    assert common.fetch("https://example.org/x") == {"count": 7}
    assert len(calls) == 2


@pytest.mark.parametrize("body", ["", "<html>Not Found</html>", '{"detail":"Not found."}', '{"Error":"no such entry"}'])
def test_real_404_fails_at_once(server, body):
    queue, calls = server
    queue += [_response(404, body)]
    with pytest.raises(requests.HTTPError):
        common.fetch("https://example.org/x")
    assert len(calls) == 1


def test_html_outage_page_is_retried_and_never_cached(server, tmp_path):
    """cBioPortal, 2026-12-22: API calls answered 200 with an HTML status page."""
    queue, calls = server
    queue += [_response(200, "<!doctype html><title>Service status</title>")] * 8
    with pytest.raises(RuntimeError, match="not JSON"):
        common.fetch("https://example.org/x")
    assert len(calls) == 8 and not list(tmp_path.rglob("*.gz"))
    queue += [_response(200, '{"ok": 1}')]
    assert common.fetch("https://example.org/x") == {"ok": 1}
