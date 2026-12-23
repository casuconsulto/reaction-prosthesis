/* tiered catalog: partial entries, overlay precedence, mid-session
   merge, family dedupe. oz dec 22: use what's available. */
"use strict";
const assert = require("assert");
const core = require("../assets/core.js");

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log("ok - " + name);
}

check("partial entry normalizes with defaults, no throw", () => {
  const e = core.normalizeEntry({ id: "imported-abc" }, "collection");
  assert.strictEqual(e.name, null);
  assert.deepStrictEqual(e.functions, []);
  assert.strictEqual(e.intensity, null);
  assert.strictEqual(e.archetypeFamily, null);
  assert.strictEqual(e.ratified, false);
});

check("entry without id or hash is dropped, others survive", () => {
  const list = core.normalizeCatalog(
    [{ name: "no id" }, { hash: "0123456789abcdef" }, null, 42]);
  assert.strictEqual(list.length, 1);
  assert.strictEqual(list[0].id, "imported-0123456789ab");
});

check("overlay precedence corrected > v2 > v1", () => {
  const e = core.normalizeEntry({
    id: "x", name: "v1 name", functions: ["mock"],
    classification: {
      ratified: true,
      suggested: { name: "v1 suggested" },
      v2: { suggested: { archetype: "tyler1 head dent",
                         functions: ["disbelief"] } },
      corrected: { name: "oz name" }
    }
  });
  assert.strictEqual(e.name, "oz name");
  assert.deepStrictEqual(e.functions, ["disbelief"]);
  assert.strictEqual(e.ratified, true);
});

check("merge: partial overlay never erases fuller entry", () => {
  const seed = core.normalizeCatalog([
    { id: "a", name: "seed a", functions: ["mock"], intensity: 3,
      keywords: ["dent"] }], "seed");
  const overlay = core.normalizeCatalog([
    { id: "a", archetype: { id: "arch-1", name: "tyler1 head dent",
                            size: 4 } },
    { id: "b", name: "new b" }], "collection");
  const merged = core.mergeCatalogs(seed, overlay);
  assert.strictEqual(merged.length, 2);
  const a = merged.find((e) => e.id === "a");
  assert.strictEqual(a.name, "seed a");
  assert.deepStrictEqual(a.functions, ["mock"]);
  assert.strictEqual(a.archetypeFamily.name, "tyler1 head dent");
});

check("mid-session re-merge preserves local corrections", () => {
  const corrections = { a: { up: 2 } };
  let catalog = core.mergeCatalogs(core.normalizeCatalog(
    [{ id: "a", name: "a", keywords: ["dent"] }], "seed"));
  const before = core.rankCandidates(catalog, { context: "dent" },
                                     corrections)[0];
  // catalog source updates under the running session
  catalog = core.mergeCatalogs(catalog, core.normalizeCatalog(
    [{ id: "a", functions: ["mock"] },
     { id: "c", name: "c", keywords: ["dent"] }], "collection"));
  const ranked = core.rankCandidates(catalog, { context: "dent" },
                                     corrections);
  assert.strictEqual(ranked.length, 2);
  const a = ranked.find((r) => r.archetype.id === "a");
  assert.ok(a.why.some((w) => w.indexOf("your corrections") === 0));
  assert.ok(before.score > 0);
});

check("scorer degrades per missing signal", () => {
  const bare = core.normalizeEntry({ id: "bare" });
  const r = core.scoreArchetype(bare,
    { context: "anything", intent: "mock", register: "deadpan",
      target: "them", intensity: 5 }, {});
  assert.strictEqual(r.score, 0);
  assert.deepStrictEqual(core.fillSlots(bare, "hello world"), {});
});

check("family dedupe: one instance per family first", () => {
  const entries = core.normalizeCatalog([
    { id: "1", keywords: ["drake"],
      archetype: { id: "arch-d", name: "drake" } },
    { id: "2", keywords: ["drake"],
      archetype: { id: "arch-d", name: "drake" } },
    { id: "3", keywords: ["drake"] }], "collection");
  const ranked = core.rankCandidates(entries, { context: "drake" }, {});
  assert.deepStrictEqual(ranked.map((r) => r.archetype.id),
                         ["1", "3", "2"]);
});

check("empty catalog ranks empty, beats stay silent-safe", () => {
  assert.deepStrictEqual(core.rankCandidates([], { context: "x" }, {}),
                         []);
  const beats = core.groupBeats(core.parseLog("oz: this is a big moment!!"));
  const assigned = core.assignBeats(beats, [], {});
  assert.strictEqual(assigned[0].chosen, undefined);
});

check("multi-membership families: primary dedupe + family scoring", () => {
  const entries = core.normalizeCatalog([
    { id: "1", families: [{family: "michael from vsauce", kind: "character"},
                           {family: "blurry tiny", kind: "aesthetic"}],
      primary_family: "michael from vsauce",
      description: {description: "blurry vsauce still",
                    characters: ["Michael from Vsauce"]} },
    { id: "2", families: [{family: "blurry tiny", kind: "aesthetic"}],
      primary_family: "michael from vsauce" },
    { id: "3", keywords: ["vsauce"] }], "collection");
  assert.strictEqual(entries[0].families.length, 2);
  const ranked = core.rankCandidates(entries,
    { context: "blurry tiny michael from vsauce" }, {});
  assert.strictEqual(ranked[0].archetype.id, "1");
  assert.ok(ranked[0].why.some((w) => w.indexOf("family:") === 0));
  assert.ok(ranked[0].why.some((w) => w.indexOf("character:") === 0));
  const ids = ranked.map((r) => r.archetype.id);
  assert.ok(ids.indexOf("2") > ids.indexOf("3") || ids.length < 3);
});

check("derived retrieval labels: precedence + situation scoring", () => {
  const entries = core.normalizeCatalog([
    { id: "1", functions: ["agree"], register: "wholesome",
      classification: {
        suggested: { functions: ["agree"] },
        v2: { suggested: { functions: ["mock"] } },
        derived: { suggested: {
          functions: ["callout"], register: "deadpan",
          situations: ["someone-lying"], keywords: ["caught"] } } } },
    { id: "2", classification: {
        corrected: { functions: ["concede"] },
        derived: { suggested: { functions: ["callout"] } } } },
    { id: "3", keywords: ["lying"] }], "collection");
  assert.deepStrictEqual(entries[0].functions, ["callout"]);
  assert.strictEqual(entries[0].register, "deadpan");
  assert.deepStrictEqual(entries[0].situations, ["someone-lying"]);
  assert.deepStrictEqual(entries[1].functions, ["concede"]);
  const ranked = core.rankCandidates(entries,
    { context: "he is lying to my face" }, {});
  assert.strictEqual(ranked[0].archetype.id, "1");
  assert.ok(ranked[0].why.some((w) => w.indexOf("situation:") === 0));
});

check("semantic scores apply when present, absent degrades clean", () => {
  const entries = core.normalizeCatalog([
    { id: "1", keywords: ["cat"] },
    { id: "2", keywords: ["dog"] }], "collection");
  const plain = core.rankCandidates(entries, { context: "cat" }, {});
  assert.strictEqual(plain[0].archetype.id, "1");
  const sem = core.rankCandidates(entries,
    { context: "cat", semantic: { "2": 0.9 } }, {});
  assert.strictEqual(sem[0].archetype.id, "2");
  assert.ok(sem[0].why.some((w) => w.indexOf("semantic") === 0));
});

console.log(passed + " tiered-catalog checks passed");
