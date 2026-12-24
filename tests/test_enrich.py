"""enrich tool fixtures: cue matching, wishlist, overlay shape."""
import json
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
from importlib.machinery import SourceFileLoader
enrich = SourceFileLoader(
    "enrich_tool", str(ROOT / "tools" / "enrich")).load_module()


class EnrichTest(unittest.TestCase):
    def test_match_requires_specific_signal_and_margin(self):
        variants = [
            {"name": "buff doge", "match_cues": ["muscular arms",
                                                 "buff"]},
            {"name": "cheems", "match_cues": ["sad expression",
                                             "buff"]},
        ]
        m = enrich.match_member(
            " doge with muscular arms flexing ", variants)
        self.assertEqual(m["subtype"], "buff doge")
        # one weak shared word is not evidence
        self.assertIsNone(enrich.match_member(" buff dog ", variants))
        self.assertIsNone(enrich.match_member(" plain dog ", variants))

    def test_apply_labels_unknown_and_wishlist(self):
        with tempfile.TemporaryDirectory() as td:
            c = Path(td)
            (c / "descriptions").mkdir()
            (c / "descriptions" / "a.json").write_text(json.dumps({
                "description": "doge with muscular arms",
                "characters": ["Doge"], "visible_text": "",
                "salient": "", "style": "", "composition": "",
                "register": ""}))
            (c / "descriptions" / "b.json").write_text(json.dumps({
                "description": "a doge sitting",
                "characters": ["Doge"], "visible_text": "",
                "salient": "", "style": "", "composition": "",
                "register": ""}))
            (c / "families.json").write_text(json.dumps({"families": [
                {"family": "doge", "kind": "character",
                 "members": ["a", "b"], "size": 2}]}))
            catalog = {"archetypes": [
                {"id": "a", "cluster": "cl-a", "is_canonical": True},
                {"id": "b", "cluster": "cl-b", "is_canonical": True},
                {"id": "a2", "cluster": "cl-a", "is_canonical": False},
            ]}
            (c / "classified-catalog.json").write_text(
                json.dumps(catalog))
            (c / "catalog-stubs.json").write_text(
                json.dumps({"archetypes": [{"id": "a"}]}))
            data = {"families": [{
                "family": "doge", "canonical_name": "Doge",
                "origin": {"source": "photo", "year": 2010},
                "template_slots": ["caption"],
                "variants": [
                    {"name": "buff doge",
                     "match_cues": ["muscular arms"]},
                    {"name": "swole doge",
                     "match_cues": ["giant biceps"]}],
                "references": ["https://example.invalid/doge"]}]}
            # nim verdict overrides a gemini unknown, additive only
            (c / "subtype-matches.json").write_text(json.dumps(
                {"doge": {"b": {"subtype": "variant-unknown",
                                "confidence": 0.9,
                                "model": "gemini-x"}}}))
            (c / "subtype-matches-nim.json").write_text(json.dumps(
                {"doge": {"b": {"subtype": "buff doge",
                                "confidence": 0.8,
                                "model": "nim-x",
                                "provenance": "nim-model-match"}}}))
            data_path = c / "data.json"
            data_path.write_text(json.dumps(data))
            report = enrich.apply_enrichment(
                c, data_path, log=lambda *a: None)
            self.assertEqual(report["members_matched_to_subtype"], 2)
            self.assertEqual(report["members_variant_unknown"], 0)
            self.assertEqual(len(report["wishlist"]), 1)
            self.assertEqual(report["wishlist"][0]["variant"],
                             "swole doge")
            fams = json.loads((c / "families.json").read_text())
            fam = fams["families"][0]
            self.assertEqual(fam["variants"][0]["member_ids"], ["a", "b"])
            self.assertEqual(fam["origin"]["year"], 2010)
            cat = json.loads(
                (c / "classified-catalog.json").read_text())
            by_id = {a["id"]: a for a in cat["archetypes"]}
            self.assertEqual(by_id["a"]["subtypes"][0]["subtype"],
                             "buff doge")
            self.assertEqual(by_id["b"]["subtypes"][0]["subtype"],
                             "buff doge")
            self.assertEqual(
                by_id["b"]["subtypes"][0]["provenance"]["via"],
                "nim-model-match")
            # non-canonical inherits canonical subtype
            self.assertEqual(by_id["a2"]["subtypes"][0]["subtype"],
                             "buff doge")
            self.assertTrue(
                (c / "acquisition-wishlist.json").exists())


    def test_template_assessment_wide(self):
        # canonical macro
        a = enrich.template_assessment(
            {"kind": "filled-instance", "visible_text": "x"},
            " classic macro top and bottom text impact font ", set())
        self.assertEqual(a["subtype"], "classic-caption-macro")
        self.assertGreaterEqual(a["confidence"], 0.8)
        self.assertEqual(a["slots"][0]["role"], "top-text")
        # near-template reaction face with caption space counts
        b = enrich.template_assessment(
            {"kind": "reaction-face", "visible_text": ""},
            " close-up centered face plain white background ", set())
        self.assertIsNotNone(b)
        self.assertLess(b["confidence"], a["confidence"])
        # busy filled scene with baked text does not
        c = enrich.template_assessment(
            {"kind": "filled-instance", "visible_text": "lots"},
            " crowded street scene many people talking ", set())
        self.assertIsNone(c)


if __name__ == "__main__":
    unittest.main()
