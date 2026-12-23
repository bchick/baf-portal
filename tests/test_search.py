"""Search indexes: right ids and conditions, with nothing from TCGA in the open one."""
import json

import pytest

from pipeline.build import class_code
from pipeline.search import build


def _v(k, p, **x):
    return {"k": k, "p": p, "mane": p, **x}


def _cv(i, c, *cond):
    return {"cv": {"id": str(i), "germ": {"c": c, "s": 1, "cond": [{"name": n} for n in cond]}}}


def test_build():
    gj = {"variants": [_v("k1", "p.Arg2His", **_cv(12, "Pathogenic", "Syndrome A", "Syndrome A", "not provided")),
                       _v("k2", "p.Arg3His", **_cv(13, "Uncertain significance", "Syndrome B")),
                       {"k": "uniprot:V", "p": None, "up": {"id": "VAR_1", "desc": "in X; pathogenic"}},
                       _v("k4", "p.Gly9Ser") | {"mane": "p.Gly62Ser"} | _cv(14, "Benign")]}
    oj = {"variants": [_v("k1", "p.Arg2His", n_pat=4), _v("k9", "p.Ala7Val", n_pat=1)]}
    base, tcga = build({"G": (gj, oj)}, class_code)
    assert base["variants"]["G"] == [["Arg2His", 12, 0], ["Arg3His", 13, 2], [None, "VAR_1", 0], ["Gly9Ser", 14, 3, "Gly62Ser"]]
    assert base["conditions"] == {"Syndrome A": {"G": 1}}          # P/LP only, once per variant
    assert tcga["variants"]["G"] == [["Arg2His", 12, 4], ["Ala7Val", "k9", 1]]
    assert "k9" not in json.dumps(base) and "n_pat" not in json.dumps(base)


def test_built_indexes(built):
    f = built.path / "search.json"
    if not f.exists():
        pytest.skip("data built before the search index")
    base = json.loads(f.read_text())
    tcga = json.loads((built.odbl / "search.tcga.json").read_text())
    assert f.stat().st_size < 700_000
    for g in built.genes():
        core, som = built.gene(g)["variants"], built.tcga(g)["variants"]
        assert len(base["variants"][g]) == len(core) and len(tcga["variants"][g]) == len(som)
        # a TCGA-only allele must not be findable through the open file
        only = {v["k"] for v in som} - {v["k"] for v in core}
        assert not only & {str(r[1]) for r in base["variants"][g]}
    assert base["conditions"]["Coffin-Siris syndrome"]["ARID1B"] > 0
    assert any(r[0] == "Arg1192His" for r in tcga["variants"]["SMARCA4"])
