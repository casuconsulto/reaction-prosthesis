# reaction-prosthesis

a reactive reaction-image prosthesis: autocomplete for affect.
paste a moment, get three rendered meme-archetype candidates with
their reasons showing, edit the slot text, copy the png, paste it
where the moment is. or paste a whole chat log and get a storyboard
of reaction images matched to its beats — silence included where
silence is the right reaction.

it is client-side only: no server, no accounts, nothing uploaded.
the seed catalog is 36 original abstract panel compositions evoking
each archetype's grammar (no scraped meme art); your own image
collection can join the same scoring pool through the import tab or
the bulk ingest + classification tools below. scoring is a
transparent heuristic — every candidate shows why it ranked where
it did, and your corrections feed back into the weights. design
spec: [docs/spec.md](docs/spec.md).

## modes

- **live moment** — describe or paste the moment; three candidates,
  reasons showing; edit the text slots, swap candidates, copy or
  download the rendered png.
- **chat log** — paste a conversation (name: text, whatsapp,
  discord, or plain alternating lines; parse preview is editable)
  and each beat is replaced by an image the sender sends, rendered
  as a chat thread. long beats split into an image sequence;
  superimposed text (impact, clean caption, or template slots
  filled with the beat text) is toggleable per beat; silence stays
  text-only with its reason. swap any beat through its candidates;
  export contact sheet png, chat-shaped storyboard html, or
  per-beat pngs.
- **import collection** — drop your own reaction images in; they
  stay on the device in indexeddb (downscaled, duplicates skipped),
  join the scoring pool, and replace the abstract seed panels.
  catalog export/import (json, with corrections) merges by id.
  this tab is for batches, not archives — thousands of images in a
  phone browser is the wrong shape; use the ingest tool.

## classification (the tagging pass)

```
tools/classify --collection ~/workspace/reaction-prosthesis-collection \
    --grid 6 --gap 10
```

labels every cluster canonical (variants inherit) with kind
(template / filled-instance / reaction-face / other), name,
functions, register, target, intensity, visible text, retrieval
keywords, and confidence — via gemini vision over numbered 6x6
thumbnail montages, one schema-forced call per grid, resumable
per batch. merge writes suggested labels into `catalog-stubs.json`
(ratified stays false until oz ratifies), plus
`classified-catalog.json`, `classification-stats.json`, and a
`ratify.html` sample page, all in the collection dir, unpublished.

## archetype families + correction capture

```
tools/group identity --collection ~/workspace/reaction-prosthesis-collection --route gemini-pool
tools/group verify   --collection ~/workspace/reaction-prosthesis-collection
tools/group merge    --collection ~/workspace/reaction-prosthesis-collection
tools/corrections ratify-page --collection ~/workspace/reaction-prosthesis-collection
tools/corrections groups-page --collection ~/workspace/reaction-prosthesis-collection
tools/corrections apply --collection ~/workspace/reaction-prosthesis-collection --file corrections.json
```

identity is per-image (full derivative, character/format/salient
feature first, overlay text separate), paced and resumable per
image; candidate same-macro components (name/character/dhash
signals) are vision-verified as numbered thumbnail strips before
any group is believed. merge writes `archetypes.json` plus an
archetype field on catalog entries. the ratify/groups pages are
collection-local review surfaces with verdict taps saved
on-device and corrections export/import; apply merges oz's
verdicts over suggested labels without deleting them.

the catalog is tiered: seed archetypes always load, a classified
collection (catalog json file or url, import tab) merges over
them when reachable, and archetype families/corrections overlay
when present. partial entries are first-class — missing
classification, family, or image degrades scoring per signal
instead of failing — and a catalog can refresh mid-session
without losing corrections or imported images.

## description-first pipeline

```
tools/describe pilot    --collection ~/workspace/reaction-prosthesis-collection
tools/describe describe --collection ~/workspace/reaction-prosthesis-collection --model gemini-3.1-flash-lite
tools/describe schema   --collection ~/workspace/reaction-prosthesis-collection
tools/describe extract  --collection ~/workspace/reaction-prosthesis-collection
tools/describe derive   --collection ~/workspace/reaction-prosthesis-collection
tools/describe pattern  --collection ~/workspace/reaction-prosthesis-collection
tools/describe merge    --collection ~/workspace/reaction-prosthesis-collection
tools/describe groups   --collection ~/workspace/reaction-prosthesis-collection
tools/describe digest   --collection ~/workspace/reaction-prosthesis-collection
```

perception and taxonomy are separate. stage 1 describes each
canonical image in detail with no categories at all — descriptions
are the durable asset, one json per image, resumable, parallel
across the gemini key pool (one image per key per round). stage 2
works on description text only: schema discovery from a sample,
field extraction over all descriptions, a global pattern parse
over the corpus (size measured first), and multi-membership
families across kinds (character, format, aesthetic, source...)
derived from the extracted fields. taxonomy is cheap and redoable
without touching images again; primary family still dedupes
candidates. `descriptions-digest.md` in the collection dir is the
human-readable corpus summary.

derive runs synonym resolution: accent-folded normalization plus a
curated alias map (ricky variants -> ricky, son goku -> goku,
pok mon -> pokemon, xkcd reclassified character -> format), each
merge provenance-labeled with aliases retained searchable in
`family-aliases.json`. hierarchy is not merging: dragon ball z /
super stay their own families under dragon ball, doge stays
distinct from shiba inu (parent relations + rollup counts in
`families.json`). generic look kinds (aesthetic, composition, era,
register) are marked `role: property`, not deleted. token-subset
pairs that might be synonyms but aren't obviously so land in
`synonym-ambiguities.json` for human ratification instead of being
silently merged.


## contextual retrieval

```
tools/retrieve label --collection ~/workspace/reaction-prosthesis-collection
tools/retrieve merge --collection ~/workspace/reaction-prosthesis-collection
tools/retrieve embed --collection ~/workspace/reaction-prosthesis-collection
tools/retrieve query --collection ~/workspace/reaction-prosthesis-collection "he is lying to my face"
```

retrieval labels derived from description text only (no new vision
pass): function, register, target, intensity, situational tags
(when you'd send it), keywords — batch, resumable, provenance per
image in `labels/`, merged as `classification.derived` overlay
(precedence corrected > derived > v2 > v1). the embedding index
(`embeddings.json`, gemini-embedding-001 256d, model/dims stamped,
incremental by text hash) powers semantic context matching with
label rerank; the app scores situational tags + description
overlap when the collection tier is loaded and applies semantic
scores when an index is reachable, degrading per signal otherwise.

## family enrichment + template family

```
tools/enrich match --collection ~/workspace/reaction-prosthesis-collection
tools/enrich apply --collection ~/workspace/reaction-prosthesis-collection
```

the top ~40 families carry curated external-reference records
(`data/family-enrichment.json`: canonical name, origin/year,
template slots, known variants/subtypes, typical function/register,
related families, reference urls — own-words summaries from know
your meme and reputable sources, no copied text or images).
members are matched to known subtypes from their descriptions
(model-matched with provenance + confidence; cue-match fallback);
members that fit no known variant stay `variant-unknown`, never
forced. known variants with no members land in the collection's
`acquisition-wishlist.json` — a list, not a download; acquiring is
a human call. family records in `families.json` gain origin,
variants with member ids, template slots, and references; catalog
entries gain `subtypes[]`, and candidate why-this surfaces the
subtype. groups/digest regenerate via `tools/describe`.

template-capable images are their own wide family (`template`):
canonical macros plus near-templates (reaction faces with caption
space, blank canvases, exploitable stills), each confidence-labeled
with normalized slot geometry (top/bottom text, panels, labels,
speech bubble, card frame...) that the app turns into real text
slots for arbitrary text.

## run

any static server over this directory:

```sh
python3 server/dev-server.py --root . --port 8107
# then open http://127.0.0.1:8107/
```

or open `static/reaction-prosthesis-standalone.html` directly —
same renderer and data, one file, no server. rebuild that fallback
after changes with `node scripts/build-static.mjs` (inlines
catalog, css, and js; stamped with build date and git commit).

## bulk ingest (the archive path)

for album-scale collections (e.g. photo-service album exports,
thousands of items), `tools/ingest` prepares them offline:

```sh
tools/ingest album1.zip album2.zip album3/ --out ./my-collection
```

prerequisite: Python 3 with Pillow. it dedupes exact copies by
sha256 across albums (provenance kept), clusters
near-duplicates/variants by perceptual dhash, and writes 1200px
derivatives + thumbnails, paginated contact sheets (100/page +
index), `manifest.json`, and `catalog-stubs.json` in
classification-queue shape for a later tagging pass. streaming and
resumable by hash; per-file failures are isolated and reported.
collection output is yours: keep it outside the deployed tree, and
nothing in this repo publishes it.

## test

```sh
npm test
```

node suite (parser, beat grouping, scorer ordering, repetition
penalty + callback allowance, silence threshold, correction
weights, import helpers) plus python fixtures for ingest (dedupe
across albums, near-duplicate clustering, corrupt/video/sidecar
handling, resume-by-hash; needs Pillow) and classify (montage
mapping, merge/inheritance, resume). read the counts, not the
conclusion.

## structure

- `index.html`, `assets/` — the app: `core.js` (scoring/parsing
  logic), `render.js` (panel rendering), `app.js` (ui wiring).
- `catalog.json` — the 36 seed archetypes: functions, register,
  keywords, panel grammar.
- `tools/ingest` — bulk collection ingest (above).
- `tools/classify` — batched montage classification (above).
- `tools/group` — per-image identity, family verification, merge.
- `tools/describe` — description-first pipeline (stage 1 descriptions, stage 2 taxonomy).
- `tools/retrieve` — retrieval labels + embedding index + context query/eval.
- `tools/enrich` + `data/family-enrichment.json` — external-reference family enrichment, subtype matching, wide template family.
- `tools/corrections` — ratify/groups capture pages + apply.
- `server/dev-server.py` — tiny static dev server.
- `scripts/` — static-fallback builder, catalog/asset generators.
- `static/` — the single-file standalone build.
- `tests/`, `docs/spec.md` — tests and the design spec.
- `casu.json` — declaration for casu, the maintainer's
  infra/registry tool; not needed to run it.

## notes

- v1, experimental: the seed panels are abstract stand-ins by
  design — the tool is about choosing the right reaction shape,
  and your imported collection supplies the actual images.
- deploys go through casu on its dev channel only; promotion is the
  maintainer's explicit call.
