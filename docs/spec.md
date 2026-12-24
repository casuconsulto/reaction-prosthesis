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

## slice 4: archetype families + correction capture (dec 22 2026)

oz ratified the slice-3 sample dec 22: "somewhat questionable" —
a wisdom/chaos comic labeled template/"diagram quadrant", a green
classic-cartoon face labeled "matrix code eyes", a headset gamer
labeled "gamer eating headset" when the salient feature is the dent
in his head. naming lesson: salient feature / character identity
over action or tint. new requirement: instances of the same image
macro (same base/format, different overlay text) group into one
archetype family.

measured dead ends: v1 suggested names are near-unique (3,557
distinct / 3,682), and looser dhash thresholds false-merge
(hamming <=10 largest cluster 23; <=12 largest 110; <=14 largest
675). so grouping keys off identity, not name repeats or raw
perceptual hash.

route, with evidence: oz asked for nvidia nim, individual pictures,
paced ("try using Nvidia nim and individual pictures just paced",
then "yeah just use the harness lmao"). nim vision is currently
unavailable: the key's catalog is 33 models; the sole vision chat
model, nemotron-3.5-super-vl-120b-a12b, returns http 503 "content
safety screening is temporarily unavailable" on every image
(incl. a synthetic circle; direct and via the 343 harness);
llama-3.2 vision + nemotron-nano-vl are 410 end-of-life;
qwen2.5-vl / phi-3.5-vision / gemma-3 / cosmos-reason2 404 for the
account; qwen4/glm/minimax/kimi/step timed out with image input;
nvclip + nemoretriever embeddings 404. text-only super-vl answers.
re-probe nim vision periodically: when super-vl answers, a nim
second-opinion identity pass becomes possible (oz wanted the nim
thing; gemini meanwhile is fine).

identity pass (`tools/group identity`): per-image vision call on
the full derivative, identity-first prompt (character/format/
salient feature, overlay text reported separately, canonical
archetype name so macro instances share a string). harness route
first (ssh tunnel to cloudzy loopback, token read on the box into
memory only, model pinned and served provider/model headers
verified per call — silent substitution fails the item); measured
harness pilot 60 images in 11 min with repeated 502 cooldowns, so
the full pass ran the gemini key pool directly, paced 90 rpm
across 9 keys, resumable per image under
`collection/grouping/identity/`. pilot: oz's three corrected
examples came back "tyler1 head dent" (exact), "gnostic comic about
comprehending chaos" (filled-instance), "roblox chill face green
glow" (character-shaped, oz's character name still owed). 60-image
random pilot vs v1 montage labels: kind agreement 47/63,
function-set overlap 40/63. identity merges as classification v2
suggested (v1 kept, provenance model/date/route, ratified false
except oz corrections). flash-lite quota collapsed late in the
pass (~2/min after ~3,180); the remainder resumed on
gemini-3.5-flash. partial identity coverage is a normal state,
not a failure (tiered catalog, below).

grouping (`tools/group verify` + `merge`): candidate components
from archetype-token jaccard >= 0.6, same character + overlap,
exact v1 name repeat, dhash hamming <= 10 — candidates are not
families. each candidate component gets a numbered thumbnail
strip and a vision partition call (same base/format/moment only;
same franchise or different pose splits). verified multi groups
override name grouping; exact identity-name repeats group without
verification; everything else is a singleton family. output
`collection/archetypes.json` {id, name, member ids, size,
representative, confidence, provenance, ratified false}, archetype
field on catalog entries (variants inherit), stats, and
`collection/groups.html` (largest + sampled families, thumbnail
strips, verdict capture). collection outputs stay unpublished;
derivatives hosting is still oz's call.

correction capture (`tools/corrections`): `ratify.html`
regenerated with the same deterministic sample (random 60 +
lowest-confidence 60), per-item verdict taps (right / wrong-name /
wrong-kind / wrong-function / other), corrected-name + note
fields, on-device save (localstorage), progress, export/import
corrections json; oz's three seed corrections pre-filled.
`groups.html` carries group-right / split / merge-note verdicts
the same way. `tools/corrections apply` merges an exported
corrections file into the catalog: ratified true + oz provenance,
corrected fields override, suggested labels never deleted.

## tiered catalog (oz dec 22 2026)

oz, verbatim-ish: build the prosthesis to use what's available,
agnostic to whether the data store is in flight/being set up or
fully set up; if things change mid-operation it should still
function, just work with what it's got.

architecture: seed archetypes always present -> classified
collection merged when reachable -> archetype families /
corrections overlay when present. every field beyond id optional:
partial classification, missing archetype family, unratified all
first-class. overlay precedence oz-corrected > identity v2 > v1
suggested. merge is field-by-field by id, so a partial overlay
never erases a fuller entry, and a catalog source can update
under a running session (file import or catalog url load/refresh
in the import tab) with corrections and imported images
preserved. scoring degrades per missing signal instead of
failing; ranked candidates dedupe by archetype family (best
instance represents the family, siblings follow). no hard
dependency on grouping, hosting, or classification completeness.


## owed / open

- oz eyeball on phone (390px layout, clipboard paste into a real
  chat, hardened import with a small batch first).
- oz ratification sample (`ratify.html` + `groups.html` in the
  collection dir, verdict capture built; export corrections json
  back for `tools/corrections apply`).
- identity pass remainder + verify remainder resume when quota
  allows (resumable; partial coverage is first-class).
- nim vision periodic re-probe (super-vl 503 as of dec 22).
- derivatives hosting call (oz): where classified collection images
  are served from, given the dev site is public.
- wiring `classified-catalog.json` into the app scoring pool
  (depends on the hosting call).
- preview promotion is oz's call.
- later: hardchats `/meme` surface, hotkey/clipboard daemon shape,
  learned per-speaker taste from chat-log corrections.

## slice 5: description-first pipeline (oz dec 22 2026)

oz, refined over several messages: asking a per-image model to
classify creates too much error surface without context of every
other image. local classification without global context is the
error surface; description first, reconstruct what's needed from
that. families are facets with different goals (character/person,
format/base, aesthetic/quality like blurry-tiny, source), and an
image belongs to many families — no reason everything should have
just one.

stage 1 perception only (`tools/describe describe`): per canonical
image, detailed description (who/what, character identity, action,
composition, all visible text verbatim, style/medium, concrete
image quality, era/source cues, register, salient detail), NO
families/archetypes/categories. durable asset
`collection/descriptions/<id>.json` with provenance, resumable per
image, variants inherit. parallelism per oz: batch rounds, one
image per gemini key from the pool file, per-key pacing/cooldown
(a cooling key's slice requeues, others keep working). pilot dec
22: flash-lite 44/45, mean 168 words, characters named 21/44;
flash compare 6/9 before 429, characters 6/6; gemini-3.1-flash-lite
probe named tyler1 in 4.5s and carries the full pass (~61/min
measured). pool file holds 7 keys locally (harness has 9 entries).

stage 2 taxonomy from descriptions (text-only, cheap, redoable):
(a) global pattern parse over the description corpus — corpus size
measured first; whole-corpus single call if it fits comfortably in
a 1M-token context, else hierarchical chunks with registry carried;
(b) schema discovery from a sample of descriptions -> fields to
pull from each -> field extraction over all descriptions;
(c) multi-kind multi-membership families derived from extracted
fields, each membership kind+confidence+provenance, primary family
retained for candidate dedupe. outputs `families.json`,
`families[]` + `primary_family` overlay on catalog entries
(tiered: corrected > families/descriptions > v2 > v1, partial
never erases), `groups.html` regenerated by kind with verdict
capture, and `descriptions-digest.md` (sample + stats + family
proposals) so tacitus does its own pattern pass and disagreements
with model taxonomy are flagged for oz ratification, not silently
resolved.

## slice 6: contextual retrieval labels + embeddings (oz dec 23 2026)

oz: "now things just need to be labeled in such a way that it can
easily be pulled out contextually for the thing." descriptions are
the rich source; v1 montage labels were partly wrong, so retrieval
labels derive from description text only (`tools/retrieve label`,
batch, resumable per image, provenance): function (the 18-move
vocabulary), register, target, intensity, situational tags (when
you'd send it: someone-lying, awkward-silence, victory-lap...),
keywords. overlay precedence in core: corrected > derived > v2 >
v1. variants inherit canonical labels.

embedding index (`tools/retrieve embed`): gemini-embedding-001,
256 dims, RETRIEVAL_DOCUMENT/QUERY task types, over
description+visible text+characters+families+labels; incremental
by text hash; model/dims/task stamped in the index so spaces never
silently mix. nvidia embed gate still off dec 23; harness embed is
the same gemini provider. `tools/retrieve query "<context>"` =
semantic nearest + label rerank (situation/keyword hits), why-this
shown per candidate.

app wiring: live + chat-log scoring use derived labels,
situational-tag matching, and description token overlap when the
collection tier is loaded; semantic scores apply when an index +
query vector are reachable (`opts.semantic`), otherwise the label
path carries it — agnostic principle, degrade per signal, seed
always works. evaluation: 30 context prompts, top-3 relevance
judged against descriptions, new retrieval vs pre-label heuristic
baseline (`tools/retrieve eval`).


## slice: paste-and-replace chat mode (oz, 2026-12-23)

paste a conversation and each beat is replaced by an image the
sender sends, thread-shaped: avatar initial + speaker, image in
place of text, original toggleable per beat and globally, silence
text-only with reason, force/swap through candidates with why-this.
parsers: name: text, [time] name: text, whatsapp bracketed/dashed,
discord headers, plain alternating lines fallback; parse preview
editable before generation. a beat can be multiple images: long or
multi-part beats split on sentence boundaries into a sequence.
superimposed text composited into exports: impact-style, clean
caption, or template-family slots filled with arbitrary beat text
(template candidates first-class for text-carrying beats, slot
geometry respected); bottom-band scrim + outline, legibility never
color alone, center detail uncovered where avoidable. retrieval:
labels/situations + description scoring, semantic when an endpoint
is reachable; speaker consistency, register continuity, repetition
penalty and deliberate callbacks retained.

## slice: external-reference enrichment + wide template family (oz dec 23 2026)

oz 17:37 cst: fill the system out with different types of each
family using something like know your meme. oz 17:38 cst: template
images should be their own family, ideally a wide one, usable for
arbitrary text.

top ~40 families by size/usefulness across character/format/source
researched on know your meme + reputable sources; curated
own-words records in `data/family-enrichment.json` (canonical name,
origin/source, year, template structure/slots, known
variants/subtypes with match cues, typical function/register,
related families, reference urls; no copied text/images).
`tools/enrich match` model-matches members to known subtypes from
description text (batch, resumable, provenance + confidence;
generic character presence is not enough). `--provider nim` runs a
second-opinion pass over variant-unknowns only with a regular
nvidia nim chat llm (text only, no vision/embeddings; oz dec 23
18:03), additive into `subtype-matches-nim.json`, provenance
`nim-model-match`; existing matches are never overwritten, and
apply merges nim verdicts over unknowns only. `tools/enrich apply`
falls back to cue matching only where no model verdict exists,
labels unmatched members `variant-unknown` rather than forcing,
writes enriched family records (origin, variants[] with member
ids, template slots, references[]) into `families.json`, subtype
overlay onto catalog entries (variants inherit canonical), and
`acquisition-wishlist.json` for known variants with no members —
list only, no scraping/downloading without oz's call. app
candidate why-this surfaces subtype; context naming a subtype
scores. groups/digest regenerated; describe merge preserves
enrichment fields and the derived template family.

template family: derived across the corpus (v1 labeled only 29
template; undercounted), wide by design — canonical macros,
two/multi-panel, speech-bubble, label/chart diagrams, sign-choice,
card-frame, screenshot-subtitle, plus near-templates
(reaction-face-caption, blank-canvas, exploitable-still) labeled
by confidence from cue scoring over descriptions/kind/families.
slot geometry normalized 0-1 per subtype; app converts to real
text slots for arbitrary text, template intent in context scores
template candidates. know-your-meme bottom-text + image-macro
structure inform slot shapes.

## slice: collection tier by default (oz phone eyeball, 2026-12-23)

chat mode rendered seed abstract panels because the collection
only loaded via import-tab url. fix: `tools/publish-collection`
writes a slim catalog (3,602 canonicals, derived labels flattened,
families/subtypes/template kept, description capped) + thumbs into
the gitignored `collection/` deploy tier, hosted on dev (oz dec 22:
collection images hostable on dev). app loads
`/collection/catalog.json` by default; when reachable it is the
pool and seed is fallback only; status names the active tier.
agnostic principle preserved: unreachable collection degrades to
seed + imported, mid-session url/import merges still work.

parser: display names with abbreviation periods/titles
("Ms. Reginald P. Roopzington II") parse as speakers (≤6 words,
≤60 chars, commas/terminal punctuation still reject sentences).
silence: every beat replaced by default; silence is an opt-in
toggle, reason shown when used. keyword/family/subtype matching
is word-boundary phrase matching ("me" no longer fires in
"welcome").
