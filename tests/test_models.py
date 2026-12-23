"""The 3D models' small index: which residues each structure resolves."""
from __future__ import annotations

import json

from pipeline.bead_model import OUT, resolved_ranges


def test_resolved_ranges_merges_runs_and_skips_unmapped_beads():
    beads = [0, 0, 0, 0] * 5 + [0, 0, 0, 1]
    assert resolved_ranges([5, 0, 3, 4, 9, 10], beads, 0) == [[3, 5], [9, 9]]
    assert resolved_ranges([5, 0, 3, 4, 9, 10], beads, 1) == [[10, 10]]


def test_index_matches_the_shipped_models():
    index = json.loads((OUT / "index.json").read_text())
    for name, meta in index.items():
        m = json.loads((OUT / f"{name}.json").read_text())
        for i, c in enumerate(meta["chains"]):
            want = resolved_ranges(m["res"], m["beads"], i) if c["kind"] == "subunit" else None
            assert c.get("resolved") == want, f"{name} {c['symbol']}"
