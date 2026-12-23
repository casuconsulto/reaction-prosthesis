"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const core = require("../assets/core.js");
const render = require("../assets/render.js");

const catalog = JSON.parse(fs.readFileSync(
  path.join(__dirname, "..", "catalog.json"), "utf8")).archetypes;

test("catalog: 24-36 archetypes, unique ids, complete metadata", () => {
  assert.ok(catalog.length >= 24 && catalog.length <= 36,
    "count " + catalog.length);
  const ids = new Set(catalog.map(a => a.id));
  assert.strictEqual(ids.size, catalog.length);
  for (const a of catalog) {
    assert.ok(a.name && a.functions.length && a.register && a.target,
      a.id);
    assert.ok(a.intensity >= 1 && a.intensity <= 5, a.id);
    assert.ok(a.keywords.length >= 3, a.id);
    assert.ok(a.panels.length >= 1 && a.slots.length >= 1, a.id);
    for (const s of a.slots) {
      assert.ok(s.role && s.w > 0 && s.h > 0, a.id + "/" + s.role);
    }
  }
});

test("parser: name: text, plain lines, timestamps", () => {
  const turns = core.parseLog([
    "oz: the deploy is on fire again",
    "[12:03] tacitus: this is fine",
    "a plain line with no speaker",
    "",
    "oz: wait, really?"
  ].join("\n"));
  assert.strictEqual(turns.length, 4);
  assert.deepStrictEqual(turns[0],
    { speaker: "oz", text: "the deploy is on fire again" });
  assert.strictEqual(turns[1].speaker, "tacitus");
  assert.strictEqual(turns[2].speaker, "unknown");
  assert.strictEqual(turns[3].speaker, "oz");
});

test("parser: colon inside a sentence is not a speaker", () => {
  const turns = core.parseLog("note to self: buy milk, eggs: the usual");
  assert.strictEqual(turns[0].speaker, "note to self");
  const turns2 = core.parseLog("this is a longer sentence, with punctuation: yes");
  assert.strictEqual(turns2[0].speaker, "unknown");
});

test("beat grouping: consecutive same-speaker lines merge", () => {
  const beats = core.groupBeats(core.parseLog(
    "oz: one\noz: two\ntacitus: three\noz: four"));
  assert.strictEqual(beats.length, 3);
  assert.strictEqual(beats[0].text, "one two");
  assert.strictEqual(beats[1].speaker, "tacitus");
  assert.strictEqual(beats[2].index, 2);
});

test("scorer: keyword + intent ordering puts burning room first", () => {
  const ranked = core.rankCandidates(catalog,
    { context: "everything is on fire, the deploy is burning",
      intent: "cope" }, {});
  assert.strictEqual(ranked[0].archetype.id, "burning-room-calm");
  assert.ok(ranked[0].why.some(w => w.includes("keywords")));
  assert.ok(ranked[0].why.some(w => w.includes("function: cope")));
});

test("scorer: register and intensity move the ranking", () => {
  const base = core.rankCandidates(catalog,
    { context: "wow amazing, mind blown" }, {});
  const boosted = core.rankCandidates(catalog,
    { context: "wow amazing, mind blown", register: "unhinged",
      intensity: 4 }, {});
  const b = boosted.find(r => r.archetype.id === "mind-blown");
  const a = base.find(r => r.archetype.id === "mind-blown");
  assert.ok(b.score > a.score);
  assert.strictEqual(boosted[0].archetype.id, "mind-blown");
});

test("scorer: corrections feed back into weights", () => {
  const opts = { context: "everything is on fire" };
  const before = core.rankCandidates(catalog, opts, {});
  const after = core.rankCandidates(catalog, opts,
    { "burning-room-calm": { notThis: 2 } });
  const b = before.find(r => r.archetype.id === "burning-room-calm");
  const a = after.find(r => r.archetype.id === "burning-room-calm");
  assert.strictEqual(b.score - a.score, 10);
  const up = core.rankCandidates(catalog, opts,
    { "side-eye": { up: 3 } });
  assert.ok(up.find(r => r.archetype.id === "side-eye").score >= 6);
});

test("salience: logistics beats are silent, charged beats are not", () => {
  const beats = core.groupBeats(core.parseLog([
    "oz: ok",
    "tacitus: the server is on fire and everything is broken!!",
    "oz: lol"
  ].join("\n")));
  assert.strictEqual(core.salience(beats[0], catalog).silent, true);
  assert.strictEqual(core.salience(beats[1], catalog).silent, false);
  assert.strictEqual(core.salience(beats[2], catalog).silent, true);
});

test("assignment: silence is opt-in, valid and explained", () => {
  const beats = core.groupBeats(core.parseLog(
    "oz: ok\ntacitus: wow, the plan actually worked, amazing!"));
  // default (oz dec 23): every beat replaced, even "ok"
  const dflt = core.assignBeats(beats, catalog, {});
  assert.ok(dflt.every(e => !e.silent && e.chosen));
  const assigned = core.assignBeats(beats, catalog, {},
    { allowSilence: true });
  assert.strictEqual(assigned[0].silent, true);
  assert.strictEqual(assigned[0].chosen, null);
  assert.ok(assigned[0].salience.reasons.length > 0);
  assert.strictEqual(assigned[1].silent, false);
  assert.ok(assigned[1].chosen);
  assert.ok(assigned[1].candidates.length >= 3);
});

test("assignment: repetition penalty discourages immediate reuse", () => {
  const log = [
    "oz: everything is on fire and burning down!",
    "tacitus: wow amazing, mind blown by this chaos!",
    "oz: the kitchen flames are everywhere, total chaos, disaster!"
  ].join("\n");
  const assigned = core.assignBeats(
    core.groupBeats(core.parseLog(log)), catalog, {});
  const first = assigned[0].chosen.archetype.id;
  const third = assigned[2];
  const repeat = third.candidates.find(c => c.archetype.id === first);
  if (repeat) {
    assert.ok(repeat.why.some(w => w.includes("repetition penalty")),
      "repeat candidate carries the penalty in its why");
  }
  // the penalty must actually bite: unpenalized, beat 3 would pick
  // the same fire archetype as beat 1
  const raw = core.rankCandidates(catalog,
    { context: assigned[2].beat.text }, {});
  assert.strictEqual(raw[0].archetype.id, first);
  assert.notStrictEqual(third.chosen.archetype.id, first);
});

test("assignment: deliberate callback waives the penalty", () => {
  const log = [
    "oz: the purple elephant protocol is on fire again!",
    "tacitus: wow amazing, mind blown, incredible scenes!",
    "oz: remember the purple elephant protocol? still burning!"
  ].join("\n");
  const assigned = core.assignBeats(
    core.groupBeats(core.parseLog(log)), catalog, {});
  const first = assigned[0].chosen.archetype.id;
  const third = assigned[2];
  const cb = third.candidates.find(c => c.archetype.id === first);
  assert.ok(cb, "callback candidate present");
  assert.ok(cb.why.some(w => w.includes("deliberate callback")),
    "callback labeled: " + cb.why.join(" | "));
  assert.ok(!cb.why.some(w => w.includes("repetition penalty")));
});

test("assignment: speaker consistency bonus is labeled", () => {
  const log = [
    "oz: everything is on fire and burning down!",
    "tacitus: wow amazing, mind blown by this!",
    "oz: the kitchen is burning, everything on fire, help!"
  ].join("\n");
  const assigned = core.assignBeats(
    core.groupBeats(core.parseLog(log)), catalog, {});
  const first = assigned[0].chosen.archetype.id;
  const third = assigned[2].candidates
    .find(c => c.archetype.id === first);
  assert.ok(third.why.some(w => w.includes("speaker consistency")));
});

test("slot fill: {text} placeholder and first-slot fallback", () => {
  const burning = catalog.find(a => a.id === "burning-room-calm");
  const filled = core.fillSlots(burning, "the deploy is on fire again");
  assert.strictEqual(filled.situation, "the deploy is on fire again");
  assert.strictEqual(filled.caption, "this is fine");
  const always = catalog.find(a => a.id === "always-has-been");
  assert.ok(core.fillSlots(always, "a simulation").revelation
    .includes("a simulation"));
});

test("extract phrase: trims, lowercases, truncates on word boundary", () => {
  assert.strictEqual(core.extractPhrase("Hello there, general Kenobi."),
    "hello there, general kenobi");
  const long = core.extractPhrase("word ".repeat(40));
  assert.ok(long.length <= 65 && long.endsWith("…"));
});

test("text fitting: long text shrinks and wraps inside the box", () => {
  const fit = core.fitText("a very long caption that keeps going " +
    "and going and going well past any reasonable meme slot",
    { w: 300, h: 160 }, 44);
  assert.ok(fit.size < 44);
  assert.ok(fit.lines.length * fit.size * 1.15 <= 160 ||
            fit.size === 16);
});

test("renderer: svg carries panels, patterns, labels, slot text", () => {
  const a = catalog.find(x => x.id === "reject-accept");
  const svg = render.buildSvg(a,
    { rejected: "sleeping", accepted: "shipping" });
  assert.ok(svg.startsWith("<svg"));
  assert.ok(svg.includes("rp-hatch") && svg.includes("rp-dots"));
  assert.ok(svg.includes(">no<") && svg.includes(">yes<"));
  assert.ok(svg.includes("sleeping") && svg.includes("shipping"));
  assert.ok(svg.includes("reaction-prosthesis"));
});

test("renderer: imported image archetype with preset slots", () => {
  const a = { id: "imp-1", name: "my import", w: 800, h: 800,
    panels: [], imageHref: "data:image/png;base64,AAAA",
    slots: render.presetSlots("two-panel", 800, 800) };
  const svg = render.buildSvg(a, { top: "top words", bottom: "bottom" });
  assert.ok(svg.includes("<image"));
  assert.ok(svg.includes("top words") && svg.includes("bottom"));
  assert.strictEqual(render.presetSlots("top").length, 1);
  assert.strictEqual(render.presetSlots("free")[0].role, "free");
});

test("renderer: xml escaping in slot text", () => {
  const a = catalog[0];
  const svg = render.buildSvg(a, { rejected: "<script>&\"x\"" });
  assert.ok(!svg.includes("<script>"));
  assert.ok(svg.includes("&lt;script&gt;"));
});

test("parser: whatsapp, discord, alternating plain lines", () => {
  const wa = core.parseLog([
    "[12/23/26, 5:37:12 PM] oz: the deploy is on fire again",
    "12/23/26, 17:38 - tacitus: this is fine, probably",
    "Messages are end-to-end encrypted"
  ].join("\n"));
  assert.strictEqual(wa.length, 2);
  assert.strictEqual(wa[0].speaker, "oz");
  assert.strictEqual(wa[1].speaker, "tacitus");
  const discord = core.parseLog([
    "oz — Today at 5:37 PM",
    "the deploy is on fire again",
    "tacitus — Today at 5:38 PM",
    "this is fine"
  ].join("\n"));
  assert.deepStrictEqual(discord.map(t => t.speaker),
    ["oz", "tacitus"]);
  const plain = core.parseLog("you up?\nyeah, what's wrong\n"
    + "everything is on fire");
  assert.deepStrictEqual(plain.map(t => t.speaker),
    ["person 1", "person 2", "person 1"]);
});

test("demo fixture: paste conversation, beats replaced, long beat splits", () => {
  const demo = [
    "oz: the deploy is on fire again and production is burning!!",
    "tacitus: this is fine. probably. maybe. we have backups, "
      + "we have logs, we have a rollback plan, and honestly the "
      + "fire is mostly decorative at this point in the incident.",
    "oz: ok",
    "tacitus: wow, the rollback actually worked, amazing!"
  ].join("\n");
  const beats = core.groupBeats(core.parseLog(demo));
  const assigned = core.assignBeats(beats, catalog, {});
  assert.ok(assigned.length > beats.length,
    "long beat became a sequence: " + assigned.length);
  const parts = assigned.filter(e => e.beat.partCount > 1);
  assert.ok(parts.length >= 2);
  assert.ok(parts.every(e => !e.silent && e.chosen));
  assert.ok(assigned.every(e => !e.silent),
    "default replaces every beat, ok included");
  for (const e of assigned.filter(x => !x.silent)) {
    assert.ok(e.candidates.length >= 3);
    assert.ok(e.candidates[0].why.length >= 0);
  }
});

test("splitBeatText: short stays one, long chunks on sentences", () => {
  assert.deepStrictEqual(core.splitBeatText("short one."), ["short one."]);
  const long = Array(8).fill(
    "this sentence is here to make the beat genuinely long.").join(" ");
  const parts = core.splitBeatText(long);
  assert.ok(parts.length >= 2 && parts.length <= 4);
});

test("renderer: superimposed impact and clean overlay composite", () => {
  const a = catalog.find(x => x.id === "burning-room-calm");
  const impact = render.buildSvg(a, {},
    { overlayText: "the deploy is on fire", overlayStyle: "impact" });
  assert.ok(impact.includes("THE DEPLOY IS ON FIRE"));
  assert.ok(impact.includes('paint-order="stroke"'));
  const clean = render.buildSvg(a, {},
    { overlayText: "the deploy is on fire", overlayStyle: "clean" });
  assert.ok(clean.includes("the deploy is on fire"));
  assert.ok(clean.includes("rgba(0,0,0,0.72)"));
});

test("assignment: template candidates boosted for text-carrying beats", () => {
  const beats = core.groupBeats(core.parseLog(
    "oz: this exact sentence needs to live on the image itself please"));
  const assigned = core.assignBeats(beats, catalog, {},
    { preferTemplates: true });
  assert.ok(assigned[0].candidates[0].why
    .some(w => w.includes("template:")),
    assigned[0].candidates[0].why.join(" | "));
});

test("oz fixture dec 23: dotted display name parses, no silence", () => {
  const log = [
    "ozmos->[343]: oh no",
    "cosmic: Wlelcome @ai realone",
    "ozmos->[343]: wlelcome!",
    "Orbit: Anyone wanna buy beats for 30 each exclusive?",
    "53TH: No",
    "Ms. Reginald P. Roopzington II: Gang",
    "Ms. Reginald P. Roopzington II: What type beat?",
    "Orbit: Rage and ethereal",
    "ozmos->[343]: how about 33 each"
  ].join("\n");
  const turns = core.parseLog(log);
  assert.ok(turns.every(t => t.speaker !== "unknown"),
    turns.map(t => t.speaker).join(", "));
  assert.strictEqual(turns[5].speaker, "Ms. Reginald P. Roopzington II");
  const beats = core.groupBeats(turns);
  assert.strictEqual(beats.length, 8);
  const assigned = core.assignBeats(beats, catalog, {});
  assert.ok(assigned.every(e => !e.silent && e.chosen),
    "every beat replaced by default");
});

test("collection tier: real images when published catalog present", () => {
  const p = path.join(__dirname, "..", "collection", "catalog.json");
  if (!fs.existsSync(p)) return; // gitignored tier, dev-only
  const entries = JSON.parse(fs.readFileSync(p, "utf8")).archetypes;
  assert.ok(entries.length > 3000, "entries " + entries.length);
  assert.ok(entries.every(e => e.image &&
    e.image.startsWith("/collection/thumbs/")));
  const pool = core.normalizeCatalog(entries, "collection");
  const beats = core.groupBeats(core.parseLog(
    "53TH: No\nOrbit: Rage and ethereal"));
  const assigned = core.assignBeats(beats, pool, {});
  for (const e of assigned) {
    assert.ok(!e.silent && e.chosen);
    assert.ok(e.chosen.archetype.imageHref
      .startsWith("/collection/thumbs/"),
      e.chosen.archetype.name);
    assert.ok(e.candidates.length >= 3);
  }
});
