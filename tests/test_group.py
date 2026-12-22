"""group tool fixtures: identity parsing, family grouping, pacing.

no live api: harness/gemini calls are never made here.
"""
import time
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
from importlib.machinery import SourceFileLoader
group = SourceFileLoader(
    "group_tool", str(ROOT / "tools" / "group")).load_module()


def entry(i, name):
    return {"id": f"imported-{i:012x}", "name": name, "hash": f"{i:064x}",
            "is_canonical": True, "w": 100, "h": 100}


def ident(archetype, conf=0.9):
    return {"identity": {"archetype": archetype, "confidence": conf,
                         "kind": "filled-instance",
                         "functions": ["mock"]}}


class GroupTest(unittest.TestCase):
    def test_parse_identity_tolerant(self):
        parsed = group.parse_identity(
            '```json\n{"archetype":"Tyler1 Head Dent","kind":"bogus",'
            '"functions":["mock","nope"],"confidence":2}\n```')
        self.assertEqual(parsed["archetype"], "tyler1 head dent")
        self.assertEqual(parsed["kind"], "other")
        self.assertEqual(parsed["functions"], ["mock"])
        self.assertEqual(parsed["confidence"], 1.0)
        self.assertIsNone(group.parse_identity("no json here"))
        self.assertIsNone(group.parse_identity('{"kind":"other"}'))

    def test_normalize_name(self):
        self.assertEqual(group.normalize_name("The Drake: Reject/Accept!"),
                         "drake reject accept")
        self.assertEqual(group.normalize_name("  Two   Buttons "),
                         "two buttons")

    def test_build_families_groups_same_archetype(self):
        entries = [entry(1, "drake a"), entry(2, "drake b"),
                   entry(3, "unique face")]
        identities = {
            entries[0]["id"]: ident("drake reject/accept", 0.8),
            entries[1]["id"]: ident("Drake Reject Accept", 0.95),
        }
        families, stats = group.build_families(entries, identities)
        self.assertEqual(stats["families"], 2)
        self.assertEqual(stats["multi_families"], 1)
        self.assertEqual(stats["grouped_items"], 2)
        self.assertEqual(stats["singletons"], 1)
        drake = [f for f in families if f["size"] == 2][0]
        self.assertEqual(drake["representative_id"], entries[1]["id"])
        self.assertFalse(drake["ratified"])

    def test_pacer_spaces_starts(self):
        pacer = group.Pacer(rpm=600)  # 0.1s interval
        t0 = time.monotonic()
        for _ in range(3):
            pacer.wait()
        self.assertGreaterEqual(time.monotonic() - t0, 0.18)


if __name__ == "__main__":
    unittest.main()
