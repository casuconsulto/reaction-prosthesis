# reaction-prosthesis — spec v1

provenance: oz, dec 11 2026 — a collection of major meme archetypes
(in his Google Photos; album-vs-scattered still unanswered) turned into
a tool that pastes an appropriate meme at any time, filling content in
place: "a reactive reaction image prosthesis." second mode, same
conversation: take a chat log, turn it into a series of reaction
images best matching each turn. oz said "go" dec 21 2026; this is v1.

## framing

a reaction image is a gesture, not an image: a pre-packaged speech
act (agree, mock, deflect, escalate, concede, call out, self-own,
celebrate, cope). the tool is autocomplete for affect. it never
auto-sends: live mode offers candidates, oz taps. comedic timing is
authorial; the prosthesis amplifies intent, it does not replace the
judgment of when.

## v1 scope (client-side only, no backend)

- seed catalog of ~32 archetypes as original abstract svg panel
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
- ~50 well-tagged workhorses beat an exhaustive catalog; v1 seeds 32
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

## owed / open

- oz eyeball on phone (390px layout, clipboard paste into a real chat).
- album-vs-scattered answer for the Google Photos collection, then an
  export to feed the import path.
- preview promotion is oz's call.
- later: hardchats `/meme` surface, hotkey/clipboard daemon shape,
  learned per-speaker taste from chat-log corrections.
