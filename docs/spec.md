# reaction-prosthesis — spec v1

provenance: oz, dec 11 2026 — a collection of major meme archetypes
in his Google Photos turned into a tool that pastes an appropriate
meme at any time, filling content in place: "a reactive reaction
image prosthesis." second mode, same conversation: take a chat log,
turn it into a series of reaction images best matching each turn.
oz said "go" dec 21 2026; v1 shipped to dev that evening. later the
same night the collection question got answered: 3–4 Google Photos
albums, one ~425 mb / ~3,000 items. oz will share album links rather
than download; links pending. slice 2 (bulk ingest) built dec 21
under oz's explicit go-ahead.

## framing

a reaction image is a gesture, not an image: a pre-packaged speech
act (agree, mock, deflect, escalate, concede, call out, self-own,
celebrate, cope). the tool is autocomplete for affect. it never
auto-sends: live mode offers candidates, oz taps. comedic timing is
authorial; the prosthesis amplifies intent, it does not replace the
judgment of when.

## v1 scope (client-side only, no backend)

- seed catalog of 36 archetypes as original abstract svg panel
  compositions evoking each template's grammar. no scraped or
  embedded copyrighted meme photos/artwork; oz's real collection
  replaces these via import. catalog is data (`catalog.json`),
  renderer is generic (`assets/render.js`).
- each archetype: id, name, function tags, register, target
  (self/them/situation/nobody), intensity 1–5, trigger keywords,
  panels (geometry/fill/pattern/glyph/label), slots
  [{role, label, geometry, default}] with text fitting.
- live mode: context text + optional intent/register chips → top 3
  rendered candidates with transparent "why this" chips, editable
  slot text, copy-png-to-clipboard, download-png. thumbs up/down and
  "not this" corrections persist in localstorage and feed scoring.
- chat-log mode: paste a log; parse `name: text` lines (plain lines =
  unknown speaker); group consecutive same-speaker lines into beats;
  low-salience beats may get no image (silence is valid, reason
  shown); speaker-consistency bonus; repetition penalty with a
  deliberate-callback allowance; per-beat swap through candidates;
  slot text auto-filled from beat content, editable; export
  contact-sheet png and standalone html storyboard. this mode is
  also the taste-training/eval surface for the scorer.
- import: drag/drop or file-pick images (oz's exported album later),
  local-only via indexeddb, minimal tag editor (name, function,
  register, target, slot preset top/bottom/two-panel/free), catalog
  json export/import. imported templates join the same scoring pool.
  the tool does not rummage in Google Photos; the collection drops
  in through this path once oz exports it.
- scoring: transparent heuristic — keyword/function/register/target/
  intensity match plus learned corrections. every candidate shows
  its reasons. no black box.
- ~50 well-tagged workhorses beat an exhaustive catalog; v1 seeds 36
  and the long tail accretes one "needed it, didn't have it" at a
  time.

## standing rules applied

lowercase ui except proper nouns; mobile-first (390px, core surface
only, plumbing behind expandables) + sensible desktop; colorblind-
safe (never color alone — labels, glyphs, patterns too); no google
fonts (system stack); embed/og identity declared in `casu.json` with
assets present; meaningful static fallback (same renderer/data,
standalone single file, stamped, verified, not separately deployed);
dev channel only until oz approves preview promotion in words.

## slice 2: bulk ingest (the archive path)

at 3,000 items the collection is an archive, not a template folder.
nobody hand-tags 3,000 images; the pipeline is dedupe → cluster →
classify in batches → oz ratifies samples.

- `tools/ingest album1.zip album2.zip album3/ --out
  ~/workspace/reaction-prosthesis-collection` (python3 + Pillow, no
  new deps). streaming one file at a time, manifest flushed
  atomically as it goes, rerun resumes by hash and merges provenance.
  exact dedupe by sha256 across albums with full provenance (album,
  filename, path, source); near-duplicate clustering by 64-bit
  perceptual dhash (hamming ≤ 6, banded candidate lookup so it stays
  cheap past 3,000), canonical pick = largest/highest-res, variants
  listed. derivatives max 1200px jpeg (exif-transposed, alpha
  flattened), thumbnails ~320px, small animated gifs kept as-is,
  bigger ones first-frame + note. videos, Google Photos `.json`
  sidecars, heic/unsupported counted and reported by category;
  per-file failures isolated, run continues.
- outputs: `manifest.json` (hash, dhash, cluster, provenance,
  original size/dims, derivative/thumb paths, album tags, notes,
  failures, category counts), contact sheets paginated 100/page with
  an index, grouped by album, thumbnail + filename + short hash +
  cluster badge (★ canonical / variant — never color alone), and
  `catalog-stubs.json` in classification-queue shape: kind
  unknown (template / filled-instance / reaction-face / unknown),
  empty function/register/target, classification
  {status, confidence, provenance, suggested, ratified}. the
  classifier itself is a later slice; stubs are its queue.
- collection output lives outside the deployed tree by default,
  gitignored if pointed inside it. collection images are never
  committed to the public repo or published to the dev site without
  oz's explicit call — derivatives hosting is his open decision
  (the dev site is public).
- web import tab hardened for batches: sequential processing with
  ui yields, canvas downscale to 1200px before indexeddb, small
  animated gifs preserved, progress count, per-file failure list,
  duplicate skip by name+size and sha256 (≤25 mb), re-entry guard,
  imported-list render capped with show-all. honest limit, stated
  in the ui: batches yes, archives no — thousands of images in a
  phone browser's indexeddb is the wrong shape regardless of
  hardening. the archive goes through `tools/ingest`.

bulk route end to end: albums → share links / zips → `tools/ingest`
→ manifest + contact sheets → classification queue → ratify samples
→ catalog → scoring pool.

albums landed dec 21 2026 via share links: "Memes, Lulz, Etc" 658,
"ReAkt" 526, "We React" 2,998, "Untitled" 321 — 4,503 items,
3,682 unique after dedupe, 3,602 clusters.

## slice 3: classification pass (dec 22 2026, oz approved)

`tools/classify --collection ~/workspace/reaction-prosthesis-collection
--grid 6 --gap 10` — gemini vision over numbered thumbnail montages,
one schema-forced json call per 6x6 grid of cluster canonicals
(variants inherit), never per image. pilot first (5x5 vs 6x6, plus a
blind recheck of the 6x6 batch): 6x6 legible, kind agreement 34/36
on recheck, function-set overlap 29/36 — functions are the
subjective axis, hence 1–3 labels each. model negotiated from the
provider list via the custom.gemini connector client (image support
added there; credential stays in the connector), recorded as
provenance on every label. pacing: one worker, 10s gap, 429/503
backoff. per-batch results persist as they succeed; rerun skips
finished batches by montage hash.

labels per canonical: kind (template / filled-instance /
reaction-face / other), name, functions, register, target,
intensity 1–5, visible_text, retrieval keywords, confidence.
vocabulary aligns with the seed catalog and extends it where the
archive demanded: functions add disbelief/approval/disgust/
confusion/threat/affection/dismissal/panic/calm to the seed nine;
register adds in-group/crude/absurd to deadpan/unhinged/wholesome;
target unchanged (self/them/situation/nobody).

merge writes suggested labels + confidence + provenance
{model, date, batch, via} into `catalog-stubs.json`
(status classified, ratified false — oz ratifies, never
auto-ratified), emits `classified-catalog.json` (stubs joined with
manifest derivative paths, top-level fields filled, ready to wire
into the app) and `classification-stats.json`, plus `ratify.html`
in the collection dir: random 60 + all low-confidence (<0.5)
canonicals with thumbnails and suggested labels for oz's eyeball.
correction capture is the next slice; v1 ratification is eyeball +
note misses. collection outputs stay unpublished.

full run dec 22 2026: 101 batches, 3,602/3,602 canonicals
classified, 0 batch failures (503 demand spikes absorbed by
backoff; two process kills mid-run resumed cleanly from persisted
batches), model gemini-2.5-flash throughout, ~603k tokens total.
kind split: filled-instance 1,784 / reaction-face 1,665 / other
124 / template 29 — the archive is overwhelmingly finished
reactions, almost no blank templates, so slot-filling applies to a
small slice and retrieval quality is the game. confidence runs hot
(mean 0.93, min bucket 0.7–0.8, none under 0.5): treat it as a
relative ranking, not a probability; `ratify.html` therefore also
surfaces the lowest-confidence 60.

## owed / open

- oz eyeball on phone (390px layout, clipboard paste into a real
  chat, hardened import with a small batch first).
- oz ratification sample (`ratify.html` in the collection dir);
  correction capture slice after his first pass.
- derivatives hosting call (oz): where classified collection images
  are served from, given the dev site is public.
- wiring `classified-catalog.json` into the app scoring pool
  (depends on the hosting call).
- preview promotion is oz's call.
- later: hardchats `/meme` surface, hotkey/clipboard daemon shape,
  learned per-speaker taste from chat-log corrections.
