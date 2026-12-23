import importlib.util
import json
import tempfile
import unittest
from importlib.machinery import SourceFileLoader
from pathlib import Path

ROOT = Path(__file__).parent.parent
_loader = SourceFileLoader("retrieve", str(ROOT / "tools" / "retrieve"))
_spec = importlib.util.spec_from_loader("retrieve", _loader)
retrieve = importlib.util.module_from_spec(_spec)
_loader.exec_module(retrieve)


class CleanLabel(unittest.TestCase):
    def test_validates_enums_and_kebab(self):
        lab = retrieve.clean_label({
            "functions": ["mock", "bogus", "callout", "agree",
                          "panic"],
            "register": "spicy", "target": "mars", "intensity": 9,
            "situations": ["Someone Lying!", "someone-lying",
                           "awkward silence"],
            "keywords": ["Caught", "caught", "  "],
            "confidence": 1.7})
        self.assertEqual(lab["functions"],
                         ["mock", "callout", "agree"])
        self.assertEqual(lab["register"], "deadpan")
        self.assertEqual(lab["target"], "situation")
        self.assertEqual(lab["intensity"], 5)
        self.assertEqual(lab["situations"],
                         ["someone-lying", "awkward-silence"])
        self.assertEqual(lab["keywords"], ["caught"])
        self.assertEqual(lab["confidence"], 1.0)

    def test_no_function_no_label(self):
        self.assertIsNone(retrieve.clean_label(
            {"functions": ["bogus"]}))
        self.assertIsNone(retrieve.clean_label("nope"))


class EmbedText(unittest.TestCase):
    def test_includes_labels_and_families(self):
        t = retrieve.embed_text(
            {"description": "a doge", "visible_text": "wow",
             "characters": ["Doge"]},
            {"functions": ["mock"], "situations": ["bad-take"],
             "keywords": ["doge"], "register": "absurd",
             "target": "them", "intensity": 3},
            ["doge", "shiba inu"])
        self.assertIn("bad take", t)
        self.assertIn("functions: mock", t)
        self.assertIn("families: doge, shiba inu", t)

    def test_cosine(self):
        self.assertAlmostEqual(retrieve.cosine([1, 0], [1, 0]), 1)
        self.assertAlmostEqual(retrieve.cosine([1, 0], [0, 1]), 0)


class Merge(unittest.TestCase):
    def test_derived_overlay_and_variant_inherit(self):
        with tempfile.TemporaryDirectory() as td:
            c = Path(td)
            (c / "labels").mkdir()
            (c / "labels" / "a.json").write_text(json.dumps({
                "id": "a", "functions": ["mock"],
                "register": "absurd", "target": "them",
                "intensity": 3, "situations": ["bad-take"],
                "keywords": ["x"], "confidence": 0.8,
                "provenance": {"model": "m"}}))
            catalog = {"archetypes": [
                {"id": "a", "cluster": "cl", "is_canonical": True},
                {"id": "b", "cluster": "cl", "is_canonical": False}]}
            (c / "classified-catalog.json").write_text(
                json.dumps(catalog))
            retrieve.merge(c, log=lambda *a: None)
            out = json.loads(
                (c / "classified-catalog.json").read_text())
            for e in out["archetypes"]:
                self.assertEqual(
                    e["classification"]["derived"]["suggested"]
                    ["functions"], ["mock"])
                self.assertEqual(e["situations"], ["bad-take"])


if __name__ == "__main__":
    unittest.main()
