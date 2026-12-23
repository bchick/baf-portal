"""Search indexes for the site's search box (site/src/lib/search.js reads them).

Two files, so that everything derived from TCGA stays under odbl/:
  v<date>/search.json            ClinVar and UniProt variants, ClinVar conditions
  odbl/v<date>/search.tcga.json  TCGA variants with their patient counts
Gene symbols and aliases are not repeated here: the site has them in complexes.json.

A variant row is [label, id, x] plus the MANE label when that differs. The label
drops its "p."; the id is what the variant's link uses: a ClinVar number (int), a
UniProt VAR_ id, or the pipeline key. x is the ClinVar class code in the first
file and the patient count in the second.
"""
from __future__ import annotations

import re
from collections import Counter, defaultdict

PLACEHOLDER = re.compile(r"not (provided|specified)", re.I)     # ClinVar traits that name nothing


def bare(p: str | None) -> str | None:
    return p.removeprefix("p.") if p else None


def link_id(v: dict):
    """As idOf() in site/src/lib/variants.js, with VCV000012345 shortened to 12345."""
    if v.get("cv"):
        return int(v["cv"]["id"])
    return v["up"]["id"] if v.get("up") else v["k"]


def row(v: dict, rid, x: int, mane: str | None) -> list:
    out = [bare(v.get("p")), rid, x]
    return out + [bare(mane)] if mane and mane != v.get("p") else out


def build(genes: dict[str, tuple[dict, dict]], class_code) -> tuple[dict, dict]:
    """genes: symbol -> (full gene record, its TCGA record)."""
    variants, somatic = {}, {}
    conditions: dict[str, Counter] = defaultdict(Counter)
    for g, (gj, oj) in genes.items():
        ids = {}
        variants[g] = []
        for v in gj["variants"]:
            ids[v["k"]] = rid = link_id(v)
            code = class_code(v)
            variants[g].append(row(v, rid, code, v.get("mane")))
            if code == 0 and v.get("cv"):
                names = {c.get("name") for c in v["cv"]["germ"].get("cond") or []}
                for name in names:
                    if name and not PLACEHOLDER.fullmatch(name):
                        conditions[name][g] += 1
        somatic[g] = [row(v, ids.get(v["k"], v["k"]), v["n_pat"], v.get("mane")) for v in oj["variants"]]
    return ({"variants": variants,
             "conditions": {n: dict(c.most_common()) for n, c in sorted(conditions.items())}},
            {"license": "ODbL-1.0", "variants": somatic})
