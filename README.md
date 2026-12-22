# reaction-prosthesis

a reactive reaction image prosthesis: autocomplete for affect.
paste a moment, get three rendered meme-archetype candidates with
their reasons showing, edit the slot text, copy the png, paste it
where the moment is. or paste a whole chat log and get a storyboard
of reaction images matched to its beats — silence included where
silence is the right reaction.

v1 is client-side only. the seed catalog is original abstract panel
compositions evoking each archetype's grammar; oz's real collection
(in Google Photos) drops in through the import tab and joins the
same scoring pool. spec: [docs/spec.md](docs/spec.md).

## run

any static server over this directory, e.g.
`python3 server/dev-server.py --root . --port 8107`, then open
`http://127.0.0.1:8107/`. or open
`static/reaction-prosthesis-standalone.html` directly — same
renderer and data, one file, no server.

## test

`node --test tests/*.test.js` — parser, beat grouping, scorer ordering,
repetition penalty + callback allowance, silence threshold,
correction weights. read the counts, not the conclusion.

## rebuild the static fallback

`node scripts/build-static.mjs` — inlines catalog, css, and js into
`static/reaction-prosthesis-standalone.html`, stamped with build
date and git commit.

## deploy

dev channel only, through casu: `casu deploy reaction-prosthesis dev`
(manifest in deploy-budget registry; driver mints the token, success
= token observed live at the dev host + health ok). preview
promotion needs oz's explicit approval words. never prod from here.
