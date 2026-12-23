"""pipeline.build.split_gene: nothing is lost, and implied fields are left out."""
from pipeline.build import NO_CLASS, class_code, split_gene


def _cv(i, germ):
    return {"id": str(i), "vcv": f"VCV{i:09d}", "germ": germ, "som": None, "onc": None}


def test_split_round_trip():
    vs = [
        {"k": "a", "pos": 5, "end": 5, "cls": "missense", "p": "p.Ala5Val", "mane": "p.Ala5Val", "g": "g1", "cit": [],
         "cv": _cv(7, {"c": "Pathogenic", "s": 2})},
        {"k": "b", "pos": 5, "end": 6, "cls": "missense", "p": "p.Ala5Val", "mane": "p.Ala58Val", "g": "g2", "cit": [],
         "cv": _cv(8, None)},
        {"k": "uniprot:V", "pos": 9, "end": 9, "cls": "missense", "p": None, "cit": [],
         "up": {"id": "V", "desc": "in CSS4", "rs": None}},
    ]
    core, det = split_gene({"gene": "X", "data_version": "d", "somatic_cit": {"t": []}, "variants": vs})
    a, b, u = core["variants"]
    assert a == {"k": "a", "pos": 5, "p": "p.Ala5Val", "c": 0, "v": 7, "s": 2}
    assert b["end"] == 6 and b["mane"] == "p.Ala58Val" and b["c"] == NO_CLASS and "s" not in b
    assert u["up"] == {"id": "V", "desc": "in CSS4"} and "mane" not in u
    assert "somatic_cit" not in core and det["somatic_cit"] == {"t": []}
    for v, c in zip(vs, core["variants"]):
        back = {**det["variants"][v["k"]], "k": c["k"], "pos": c["pos"], "end": c.get("end", c["pos"]),
                "cls": c.get("cls", "missense"), "p": c["p"], "mane": c.get("mane", c["p"])}
        assert back == {"mane": None, **v}


def test_class_code():
    code = lambda c: class_code({"cv": _cv(1, {"c": c, "s": 1})})
    assert [code(c) for c in ("Likely pathogenic", "Conflicting classifications of pathogenicity",
                              "Uncertain significance", "Benign/Likely benign", "risk factor")] == [0, 1, 2, 3, 4]
    assert class_code({"up": {"desc": "in CSS4; pathogenic"}}) == 0
    assert class_code({"up": {"desc": "in dbSNP:rs1"}}) == 4
