# reaction-prosthesis

a reactive reaction image prosthesis: autocomplete for affect.
paste a moment, get three rendered meme-archetype candidates with
their reasons showing, edit the slot text, copy the png, paste it
where the moment is. or paste a whole chat log and get a storyboard
of reaction images matched to its beats — silence included where
silence is the right reaction.

v1 is client-side only. the seed catalog is original abstract panel
compositions evoking each archetype's grammar; oz's real collection
(3–4 Google Photos albums, one ~3,000 items) joins the same scoring
pool through the bulk ingest path below. spec:
[docs/spec.md](docs/spec.md).

## bulk ingest (the archive path)

```
tools/ingest album1.zip album2.zip album3/ \
    --out ~/workspace/reaction-prosthesis-collection
```

dedupes exact copies by sha256 across albums (provenance kept),
clusters near-duplicates/variants by perceptual dhash, writes
1200px derivatives + thumbnails, paginated contact sheets
(100/page + index), `manifest.json`, and `catalog-stubs.json` in
classification-queue shape for a later batched tagging pass.
streaming and resumable by hash; per-file failures isolated and
reported. collection output stays outside the deployed tree and is
never committed or published without oz's call.

the web import tab is for batches, not archives: sequential,
downscaling, duplicate-skipping, failure-isolating — but thousands
of images in phone-browser indexeddb is still the wrong shape.

## run

any static server over this directory, e.g.
`python3 server/dev-server.py --root . --port 8107`, then open
`http://127.0.0.1:8107/`. or open
`static/reaction-prosthesis-standalone.html` directly — same
renderer and data, one file, no server.

## test

`npm test` — node suite (parser, beat grouping, scorer ordering,
repetition penalty + callback allowance, silence threshold,
correction weights, import helpers) plus python ingest fixtures
(dedupe across albums, near-duplicate clustering, corrupt/video/
sidecar handling, resume-by-hash). read the counts, not the
conclusion.

## rebuild the static fallback

`node scripts/build-static.mjs` — inlines catalog, css, and js into
`static/reaction-prosthesis-standalone.html`, stamped with build
date and git commit.

## deploy

dev channel only, through casu: `casu deploy reaction-prosthesis dev`
(manifest in deploy-budget registry; driver mints the token, success
= token observed live at the dev host + health ok). preview
promotion needs oz's explicit approval words. never prod from here.
