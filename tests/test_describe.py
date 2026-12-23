"""describe tool fixtures: parsing, family derivation, corpus sizing.

no live api: gemini calls are never made here.
"""
import json
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
from importlib.machinery import SourceFileLoader
describe = SourceFileLoader(
    "describe_tool", str(ROOT / "tools" / "describe")).load_module()


class DescribeTest(unittest.TestCase):
    def test_parse_description(self):
        parsed = describe.parse_description(
            '```json\n{"description":"a blurry tiny face",'
            '"characters":["Tyler1"],"quality":"blurry",'
            '"visible_text":"hi"}\n```')
        self.assertEqual(parsed["characters"], ["Tyler1"])
        self.assertEqual(parsed["quality"], "blurry")
        self.assertIsNone(describe.parse_description("no json"))
        self.assertIsNone(describe.parse_description(
            '{"characters":[]}'))

    def test_derive_families_multi_membership(self):
        with tempfile.TemporaryDirectory() as td:
            c = Path(td)
            (c / "schema.json").write_text(json.dumps(
                describe.DEFAULT_SCHEMA))
            (c / "extracted.json").write_text(json.dumps({
                "a": {"characters": ["Michael from Vsauce"],
                      "aesthetic": ["blurry tiny"],
                      "format": ["reaction face"]},
                "b": {"characters": ["michael from vsauce"],
                      "aesthetic": ["blurry tiny"]},
                "c": {"characters": ["doge"]},
            }))
            registry, assignments = describe.derive_families(
                c, log=lambda *a: None)
            self.assertEqual(
                len(registry["michael from vsauce"]["members"]), 2)
            self.assertEqual(
                len(registry["blurry tiny"]["members"]), 2)
            self.assertEqual(len(assignments["a"]), 3)
            kinds = {f["kind"] for f in assignments["a"]}
            self.assertEqual(kinds,
                             {"character", "aesthetic", "format"})

    def test_corpus_compact_and_tokens(self):
        descs = {"x": {"description": "word " * 100,
                       "characters": ["doge"], "quality": "blurry"}}
        corpus = describe.corpus_compact(descs)
        self.assertIn("x:", corpus)
        self.assertGreater(describe.est_tokens(corpus), 100)

    def test_merge_partial_families_overlay(self):
        with tempfile.TemporaryDirectory() as td:
            c = Path(td)
            catalog = {"archetypes": [
                {"id": "a", "cluster": "cl-a", "is_canonical": True,
                 "name": "keep me"},
                {"id": "b", "cluster": "cl-a", "is_canonical": False},
                {"id": "z", "cluster": "cl-z", "is_canonical": True},
            ]}
            (c / "classified-catalog.json").write_text(
                json.dumps(catalog))
            (c / "taxonomy-state.json").write_text(json.dumps({
                "registry": {"doge": {"kind": "character",
                                      "members": ["a"]}},
                "assignments": {"a": [
                    {"family": "doge", "kind": "character",
                     "confidence": 0.9},
                    {"family": "blurry tiny", "kind": "aesthetic",
                     "confidence": 0.8}]}}))
            describe.merge(c, log=lambda *a: None)
            out = json.loads(
                (c / "classified-catalog.json").read_text())
            by_id = {a["id"]: a for a in out["archetypes"]}
            self.assertEqual(by_id["a"]["primary_family"], "doge")
            self.assertEqual(len(by_id["b"]["families"]), 2)
            self.assertNotIn("families", by_id["z"])
            self.assertEqual(by_id["a"]["name"], "keep me")


if __name__ == "__main__":
    unittest.main()
