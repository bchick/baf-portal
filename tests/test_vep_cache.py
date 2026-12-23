"""VEP answers are kept per variant and per Ensembl release."""
import gzip
import json

import pytest
import requests

from pipeline import common
from pipeline import project_coords as pc


class Ensembl:
    """Answers VEP and release requests, noting which variants it was asked about."""
    def __init__(self):
        self.release, self.asked, self.lookups, self.fail_after = 116, [], 0, None
        self.down = False

    def request(self, method, url, json=None, **k):
        r = requests.Response(); r.status_code = 200; r.url = url
        if "/info/" in url:
            if self.down:
                r.status_code = 503
            body = {"release": self.release} if "software" in url else {"releases": [self.release]}
        elif "/sequence/" in url:
            self.lookups += 1
            body = {"seq": f"M{self.release}"}
        else:
            batch = json["hgvs_notations"]
            if self.fail_after is not None and len(self.asked) >= self.fail_after:
                r.status_code = 403
            elif "bad" in batch:
                r.status_code = 400
            else:
                self.asked += batch
            body = [{"input": h, "release": self.release} for h in batch]
        r._content = __import__("json").dumps(body).encode()
        return r


@pytest.fixture
def ensembl(monkeypatch, tmp_path):
    e = Ensembl()
    monkeypatch.setattr(common._session, "request", e.request)
    monkeypatch.setattr(common, "CACHE", tmp_path)
    monkeypatch.setattr(common.time, "sleep", lambda s: None)
    monkeypatch.setenv("BAF_REFRESH", "clinvar")

    def new_build():
        e.asked.clear()
        pc.live_release.cache_clear(); pc.release_changed.cache_clear()
    e.new_build = new_build
    new_build()
    yield e
    pc.live_release.cache_clear(); pc.release_changed.cache_clear()


def test_only_new_variants_are_requested(ensembl, tmp_path):
    many = [f"v{i:04d}" for i in range(450)]
    assert set(pc.vep(many, "G")) == set(many)
    ensembl.new_build()
    out = pc.vep(["a-new-one", *many[1:]], "G")
    assert ensembl.asked == ["a-new-one"] and len(out) == 450 and "v0000" not in out
    ensembl.new_build()
    pc.vep(["a-new-one", *many[1:]], "G")
    assert ensembl.asked == []
    with gzip.open(tmp_path / "vep_variants" / "G.json.gz", "rt") as fh:
        assert "v0000" not in json.load(fh)["records"]          # dropped once unused


def test_rejected_variant_is_isolated_and_remembered(ensembl):
    out = pc.vep(["a", "bad", "c"], "G")
    assert out["bad"] == {"error": "VEP rejected input"} and out["a"]["input"] == "a" and out["c"]["input"] == "c"
    ensembl.new_build()
    assert pc.vep(["a", "bad", "c"], "G") == out and ensembl.asked == []


def test_refusal_is_an_error_and_keeps_what_arrived(ensembl):
    many = [f"v{i:04d}" for i in range(450)]
    ensembl.fail_after = 200
    with pytest.raises(requests.HTTPError):                     # not "VEP rejected input" 250 times
        pc.vep(many, "G")
    ensembl.fail_after = None
    ensembl.new_build()
    assert len(pc.vep(many, "G")) == 450 and ensembl.asked == many[200:]


def test_new_release_refreshes_vep_and_sequences_until_a_build_finishes(ensembl):
    assert pc.protein_seq("P") == "M116" and pc.vep(["a"], "G")["a"]["release"] == 116
    assert pc.confirm_release()["software"] == 116
    ensembl.release = 117
    for _ in range(2):                                          # the first of these stops before confirming
        ensembl.new_build()
        assert pc.protein_seq("P") == "M117" and pc.vep(["a"], "G")["a"]["release"] == 117
    assert ensembl.lookups == 3
    assert pc.confirm_release()["software"] == 117
    ensembl.new_build()
    pc.protein_seq("P")
    assert ensembl.lookups == 3 and not pc.release_changed()


def test_release_check_survives_an_ensembl_outage(ensembl):
    pc.confirm_release()
    ensembl.new_build()
    ensembl.down = True
    assert pc.live_release() == 116


def test_batch_responses_from_before_are_reused(ensembl, monkeypatch):
    body = {"hgvs_notations": ["a", "b"], **pc.VEP_OPTS}
    common.fetch(f"{pc.ENSEMBL}/vep/human/hgvs", method="POST", json_body=body, cache_dir="vep")
    ensembl.new_build()
    assert set(pc.vep(["b", "a"], "G")) == {"a", "b"} and ensembl.asked == []
