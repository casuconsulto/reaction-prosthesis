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

## owed / open

- oz eyeball on phone (390px layout, clipboard paste into a real
  chat, hardened import with a small batch first).
- album share links from oz, then run ingest for real.
- derivatives hosting call (oz): where classified collection images
  are served from, given the dev site is public.
- preview promotion is oz's call.
- later: batched classifier over the stub queue, hardchats `/meme`
  surface, hotkey/clipboard daemon shape, learned per-speaker taste
  from chat-log corrections.
