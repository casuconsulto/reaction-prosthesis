"""classify tool fixtures: montage mapping, merge/inheritance, resume.

no live api: gemini calls are faked or avoided entirely.
"""
import json
import tempfile
import unittest
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
# tools/classify has no .py suffix; load it explicitly
from importlib.machinery import SourceFileLoader
classify = SourceFileLoader(
    "classify_tool", str(ROOT / "tools" / "classify")).load_module()


def make_collection(tmp, n_clusters=3):
    """fixture collection: cluster0 has a variant, others singletons."""
    collection = Path(tmp)
    items, clusters, stubs = [], [], []
    hashes = [f"{i:064x}" for i in range(1, n_clusters + 2)]
    # hashes[0] canonical of cluster-0 with variant hashes[1]
    layout = [(hashes[0], [hashes[0], hashes[1]])] + [
        (h, [h]) for h in hashes[2:]]
    for ci, (canon, members) in enumerate(layout):
        clusters.append({"id": f"cluster-{ci}", "canonical": canon,
                         "members": members, "size": len(members)})
        for h in members:
            thumb = f"thumbs/{h[:2]}/{h}.jpg"
            deriv = f"derivatives/{h[:2]}/{h}.jpg"
            for rel in (thumb, deriv):
                p = collection / rel
                p.parent.mkdir(parents=True, exist_ok=True)
                Image.new("RGB", (60, 40), (ci * 60, 100, 150)).save(p)
            items.append({
                "hash": h, "cluster": f"cluster-{ci}",
                "is_canonical": h == canon,
                "thumbnail": thumb, "derivative": deriv,
                "albums": ["fixture"], "provenance": [],
            })
            stubs.append({
                "id": f"imported-{h[:12]}", "name": "fixture",
                "source": "import", "hash": h, "cluster": f"cluster-{ci}",
                "is_canonical": h == canon, "image": deriv,
                "thumbnail": thumb, "kind": "unknown", "functions": [],
                "register": "", "target": "", "intensity": None,
                "keywords": [], "slotPreset": "free", "slots": [],
                "classification": {"status": "unclassified",
                                   "confidence": None, "provenance": None,
                                   "suggested": None, "ratified": False},
            })
    (collection / "manifest.json").write_text(json.dumps(
        {"kind": "fixture", "items": items, "clusters": clusters}))
    (collection / "catalog-stubs.json").write_text(json.dumps(
        {"kind": "fixture", "archetypes": stubs}))
    return collection, layout


def fake_result(collection, layout, batch=0):
    cells = []
    for i, (canon, _members) in enumerate(layout):
        cells.append({
            "cell": i + 1, "cluster": f"cluster-{i}", "hash": canon,
            "thumbnail": f"thumbs/{canon[:2]}/{canon}.jpg",
            "kind": "reaction-face", "name": f"face {i}",
            "functions": ["mock"], "register": "deadpan",
            "target": "them", "intensity": 3, "visible_text": "",
            "keywords": ["lol"], "confidence": 0.4 if i == 0 else 0.9,
        })
    results = collection / "classification" / "results"
    results.mkdir(parents=True, exist_ok=True)
    (results / f"batch-{batch:04d}.result.json").write_text(json.dumps({
        "batch": batch, "grid": 2, "model": "fixture-model",
        "date": "2026-12-22T00:00:00+00:00", "montage": "m.jpg",
        "montage_sha256": "x", "usage": {}, "problems": [],
        "cells": cells,
    }))


class ClassifyTest(unittest.TestCase):
    def test_canonicals_and_batches(self):
        with tempfile.TemporaryDirectory() as tmp:
            collection, layout = make_collection(tmp)
            canonicals, _ = classify.load_canonicals(collection)
            self.assertEqual(len(canonicals), 3)  # variant excluded
            batches = classify.make_batches(canonicals, 2)
            self.assertEqual([len(b) for b in batches], [3])

    def test_montage_mapping(self):
        with tempfile.TemporaryDirectory() as tmp:
            collection, _layout = make_collection(tmp)
            canonicals, _ = classify.load_canonicals(collection)
            img = classify.render_montage(canonicals, collection, 2,
                                          cell_px=80, label_px=20)
            self.assertEqual(img.size, (160, 200))
            man = classify.batch_manifest(canonicals, 0, 2, "m.jpg", "sha")
            self.assertEqual([c["cell"] for c in man["cells"]], [1, 2, 3])
            self.assertEqual(man["cells"][0]["hash"], canonicals[0][1])

    def test_validate_cells(self):
        ok, problems = classify.validate_cells([
            {"cell": 1, "kind": "bogus", "name": "x",
             "functions": ["mock", "nope"], "register": "deadpan",
             "target": "them", "intensity": 99, "visible_text": "",
             "keywords": [], "confidence": 2},
            {"cell": 1, "kind": "other", "name": "dupe", "functions": [],
             "register": "deadpan", "target": "them", "intensity": 1,
             "visible_text": "", "keywords": [], "confidence": 0.5},
            {"cell": 9, "kind": "other", "name": "oob", "functions": [],
             "register": "deadpan", "target": "them", "intensity": 1,
             "visible_text": "", "keywords": [], "confidence": 0.5},
        ], expected=2)
        self.assertEqual(list(ok), [1])
        self.assertEqual(ok[1]["kind"], "other")
        self.assertEqual(ok[1]["functions"], ["mock"])
        self.assertEqual(ok[1]["intensity"], 5)
        self.assertEqual(ok[1]["confidence"], 1.0)
        self.assertTrue(any("missing" in p for p in problems))

    def test_merge_inheritance_and_stats(self):
        with tempfile.TemporaryDirectory() as tmp:
            collection, layout = make_collection(tmp)
            fake_result(collection, layout)
            stats = classify.merge(collection, log=lambda *a: None)
            self.assertEqual(stats["classified_stubs"], 4)
            self.assertEqual(stats["inherited_variants"], 1)
            self.assertEqual(stats["kind"], {"reaction-face": 3})
            self.assertEqual(stats["low_confidence_canonicals"], 1)
            stubs = json.loads(
                (collection / "catalog-stubs.json").read_text())["archetypes"]
            variant = [s for s in stubs if not s["is_canonical"]][0]
            self.assertEqual(
                variant["classification"]["provenance"]["via"],
                "variant-inherit")
            self.assertFalse(variant["classification"]["ratified"])
            catalog = json.loads(
                (collection / "classified-catalog.json").read_text())
            self.assertEqual(len(catalog["archetypes"]), 4)
            self.assertTrue((collection / "ratify.html").exists())

    def test_resume_skips_done_batch(self):
        # a result file whose montage hash matches is skipped without
        # any api call: run() would need the client, so exercise the
        # skip predicate shape directly via load_results instead.
        with tempfile.TemporaryDirectory() as tmp:
            collection, layout = make_collection(tmp)
            fake_result(collection, layout)
            by_hash = classify.load_results(collection)
            self.assertEqual(len(by_hash), 3)
            self.assertIn(layout[0][0], by_hash)


if __name__ == "__main__":
    unittest.main()
