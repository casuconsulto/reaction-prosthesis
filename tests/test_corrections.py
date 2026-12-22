"""corrections tool fixtures: apply merge, seed mapping, page capture.

no live api, no collection images beyond tiny fixture thumbs.
"""
import json
import tempfile
import unittest
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
from importlib.machinery import SourceFileLoader
corrections = SourceFileLoader(
    "corrections_tool", str(ROOT / "tools" / "corrections")).load_module()


def make_collection(tmp, n=4):
    collection = Path(tmp)
    entries = []
    for i in range(n):
        h = f"{i + 1:012x}" + "0" * 52
        thumb = f"thumbs/{h[:2]}/{h}.jpg"
        p = collection / thumb
        p.parent.mkdir(parents=True, exist_ok=True)
        Image.new("RGB", (40, 40), (i * 50, 90, 90)).save(p)
        entries.append({
            "id": f"imported-{h[:12]}", "name": f"face {i}",
            "hash": h, "is_canonical": True, "thumbnail": thumb,
            "image": thumb, "kind": "reaction-face",
            "functions": ["mock"], "register": "deadpan",
            "target": "them", "intensity": 3, "keywords": ["lol"],
            "visible_text": "", "confidence": 0.7 + i * 0.05,
            "classification": {
                "status": "classified", "confidence": 0.7 + i * 0.05,
                "provenance": {"model": "fixture"},
                "suggested": {"name": f"face {i}",
                              "kind": "reaction-face",
                              "functions": ["mock"]},
                "ratified": False,
            },
        })
    for fname, kind in (("catalog-stubs.json", "stubs"),
                        ("classified-catalog.json", "catalog")):
        (collection / fname).write_text(json.dumps(
            {"kind": kind, "archetypes": entries}))
    (collection / "corrections-oz.json").write_text(json.dumps({
        "corrections": [{
            "id": entries[0]["id"], "verdict": "wrong-name-and-function",
            "oz_note": "dent in his head", "date": "2026-12-22",
        }],
    }))
    return collection, entries


class CorrectionsTest(unittest.TestCase):
    def test_seed_verdict_mapping(self):
        with tempfile.TemporaryDirectory() as tmp:
            collection, entries = make_collection(tmp)
            seed = corrections.seed_corrections(collection)
            self.assertEqual(len(seed), 1)
            self.assertEqual(seed[0]["verdict"], "wrong-name")
            self.assertEqual(seed[0]["note"], "dent in his head")

    def test_apply_overrides_and_preserves_suggested(self):
        with tempfile.TemporaryDirectory() as tmp:
            collection, entries = make_collection(tmp)
            counts = corrections.apply_corrections(collection, [
                {"id": entries[0]["id"], "verdict": "wrong-name",
                 "note": "dent head",
                 "corrected": {"name": "tyler1 headset dent"},
                 "source": "oz-ratify"},
                {"id": entries[1]["id"], "verdict": "right",
                 "source": "oz-ratify"},
                {"id": "imported-nope", "verdict": "other"},
            ], log=lambda *a: None)
            self.assertEqual(counts["unknown_ids"], 1)
            catalog = json.loads(
                (collection / "classified-catalog.json").read_text())
            first = catalog["archetypes"][0]
            self.assertEqual(first["name"], "tyler1 headset dent")
            self.assertTrue(first["classification"]["ratified"])
            self.assertEqual(
                first["classification"]["suggested"]["name"], "face 0")
            self.assertEqual(
                first["classification"]["corrected"]["name"],
                "tyler1 headset dent")
            second = catalog["archetypes"][1]
            self.assertTrue(second["classification"]["ratified"])
            self.assertEqual(second["name"], "face 1")
            third = catalog["archetypes"][2]
            self.assertFalse(third["classification"]["ratified"])

    def test_ratify_page_has_capture(self):
        with tempfile.TemporaryDirectory() as tmp:
            collection, entries = make_collection(tmp)
            counts = corrections.write_ratify_page(collection)
            self.assertEqual(counts["sample"], 4)
            page = (collection / "ratify.html").read_text()
            self.assertIn("data-verdict=\"wrong-name\"", page)
            self.assertIn("localStorage", page)
            self.assertIn("export corrections json", page)
            self.assertIn(entries[0]["id"], page)  # seed embedded

    def test_groups_page_and_group_apply(self):
        with tempfile.TemporaryDirectory() as tmp:
            collection, entries = make_collection(tmp)
            (collection / "archetypes.json").write_text(json.dumps({
                "archetypes": [{
                    "id": "arch-1", "name": "drake reject/accept",
                    "size": 3, "confidence": 0.9,
                    "member_ids": [e["id"] for e in entries[:3]],
                }],
            }))
            counts = corrections.write_groups_page(collection)
            self.assertEqual(counts["multi_families"], 1)
            page = (collection / "groups.html").read_text()
            self.assertIn("group-right", page)
            self.assertIn("drake reject/accept", page)
            applied = corrections.apply_corrections(collection, [
                {"id": "arch-1", "verdict": "group-right",
                 "source": "oz-groups"},
            ], log=lambda *a: None)
            self.assertEqual(applied["group_applied"], 1)
            arch = json.loads((collection / "archetypes.json").read_text())
            self.assertTrue(arch["archetypes"][0]["ratified"])


if __name__ == "__main__":
    unittest.main()
