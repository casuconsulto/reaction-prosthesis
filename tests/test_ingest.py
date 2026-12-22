"""ingest fixtures: duplicates across albums, near-duplicate clustering,
corrupt/video/sidecar/unsupported handling, nested zip, resume-by-hash."""
import io
import json
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
INGEST = ROOT / "tools" / "ingest"


def make_image(seed, size=(400, 300)):
    img = Image.new("RGB", size, (seed * 30 % 255, 80, 160))
    d = ImageDraw.Draw(img)
    for i in range(6):
        x = (seed * 37 + i * 53) % size[0]
        d.rectangle([x, i * 40, x + 90, i * 40 + 30],
                    fill=(255 - i * 30, seed * 20 % 255, 40))
    d.ellipse([size[0] // 3, size[1] // 3, size[0] * 2 // 3,
               size[1] * 2 // 3], fill=(240, 220, 60))
    return img


def jpeg_bytes(img, quality=90):
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=quality)
    return buf.getvalue()


class IngestTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        base = Path(self.tmp.name)
        self.out = base / "collection"

        original = make_image(3)
        original_bytes = jpeg_bytes(original)
        # near-duplicate: resized + recompressed variant of the same image
        variant_bytes = jpeg_bytes(original.resize((200, 150)), quality=55)
        other_bytes = jpeg_bytes(make_image(11))

        # album one: zip with a nested folder
        self.album_zip = base / "album-one.zip"
        with zipfile.ZipFile(self.album_zip, "w") as zf:
            zf.writestr("nested/distracted-boyfriend.jpg", original_bytes)
            zf.writestr("nested/side-eye.png",
                        self._png(make_image(7)))
            zf.writestr("nested/distracted-boyfriend.jpg.json",
                        '{"title":"sidecar"}')
            zf.writestr("clip.mp4", b"\x00\x00\x00\x18ftypmp42")
            zf.writestr("photo.heic", b"not really heic")
            zf.writestr("broken.jpg", b"this is not a jpeg")

        # album two: directory with an exact duplicate + a variant + other
        self.album_dir = base / "album-two"
        self.album_dir.mkdir()
        (self.album_dir / "distracted boyfriend copy.jpg").write_bytes(
            original_bytes)
        (self.album_dir / "distracted-boyfriend-small.jpg").write_bytes(
            variant_bytes)
        (self.album_dir / "unrelated.jpg").write_bytes(other_bytes)

    def _png(self, img):
        buf = io.BytesIO()
        img.save(buf, "PNG")
        return buf.getvalue()

    def tearDown(self):
        self.tmp.cleanup()

    def run_ingest(self):
        proc = subprocess.run(
            [sys.executable, str(INGEST), str(self.album_zip),
             str(self.album_dir), "--out", str(self.out),
             "--page-size", "1"],
            capture_output=True, text=True)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        return json.loads((self.out / "manifest.json").read_text())

    def test_ingest_dedupe_cluster_categories(self):
        m = self.run_ingest()
        counts = m["counts"]
        self.assertEqual(counts["videos"], 1)
        self.assertEqual(counts["sidecars"], 1)
        self.assertEqual(counts["unsupported"], 1)   # heic
        self.assertEqual(counts["failures"], 1)      # broken.jpg
        self.assertEqual(counts["duplicates"], 1)    # exact copy in album two
        self.assertEqual(len(m["failures"]), 1)
        self.assertEqual(m["failures"][0]["path"], "broken.jpg")

        # original + variant + side-eye + unrelated = 4 unique items
        self.assertEqual(m["totals"]["items"], 4)
        by_name = {}
        for item in m["items"]:
            for prov in item["provenance"]:
                by_name[prov["filename"]] = item

        original = by_name["distracted-boyfriend.jpg"]
        # exact duplicate merged provenance across both albums
        self.assertEqual(original["albums"], ["album-one", "album-two"])
        self.assertEqual(len(original["provenance"]), 2)

        # near-duplicate variant clusters with the original, original wins
        variant = by_name["distracted-boyfriend-small.jpg"]
        self.assertEqual(variant["cluster"], original["cluster"])
        self.assertTrue(original["is_canonical"])
        self.assertFalse(variant["is_canonical"])
        self.assertIn(variant["hash"], original["cluster_variants"])

        # unrelated image is its own cluster
        unrelated = by_name["unrelated.jpg"]
        self.assertNotEqual(unrelated["cluster"], original["cluster"])

        # derivatives + thumbnails exist and respect max dims
        for item in m["items"]:
            self.assertTrue((self.out / item["derivative"]).exists())
            self.assertTrue((self.out / item["thumbnail"]).exists())
            self.assertLessEqual(item["derivative_size"]["width"], 1200)
            self.assertLessEqual(item["thumbnail_size"]["width"], 320)
            self.assertEqual(len(item["dhash"]), 16)

        # contact sheets: index + paginated per album (page-size 1 here,
        # 100 in real runs)
        contact = self.out / "contact"
        self.assertTrue((contact / "index.html").exists())
        self.assertTrue((contact / "album-one-001.html").exists())
        self.assertTrue((contact / "album-one-002.html").exists())
        sheet = (contact / "album-one-001.html").read_text()
        self.assertIn("cluster", sheet)
        self.assertIn(original["hash"][:12], sheet)

        # catalog stubs: classification-queue shape
        stubs = json.loads((self.out / "catalog-stubs.json").read_text())
        self.assertEqual(len(stubs["archetypes"]), 4)
        for stub in stubs["archetypes"]:
            self.assertEqual(stub["kind"], "unknown")
            self.assertEqual(stub["source"], "import")
            self.assertEqual(stub["functions"], [])
            self.assertEqual(stub["classification"]["status"],
                             "unclassified")
            self.assertIsNone(stub["classification"]["confidence"])
            self.assertFalse(stub["classification"]["ratified"])

    def test_resume_by_hash(self):
        first = self.run_ingest()
        second = self.run_ingest()
        self.assertEqual(second["totals"]["items"],
                         first["totals"]["items"])
        self.assertEqual(second["totals"]["provenance_entries"],
                         first["totals"]["provenance_entries"])
        self.assertEqual(second["counts"]["new_items"], 0)
        self.assertGreaterEqual(second["counts"]["resumed"], 4)
        # failures not duplicated on rerun
        self.assertEqual(len(second["failures"]), 1)


if __name__ == "__main__":
    unittest.main()
