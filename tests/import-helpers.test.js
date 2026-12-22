"use strict";
const test = require("node:test");
const assert = require("node:assert");
const core = require("../assets/core.js");

test("fitWithin: downscale to max dim, never upscale", () => {
  assert.deepStrictEqual(core.fitWithin(2400, 1200, 1200),
    { w: 1200, h: 600, scaled: true });
  assert.deepStrictEqual(core.fitWithin(800, 600, 1200),
    { w: 800, h: 600, scaled: false });
  assert.deepStrictEqual(core.fitWithin(0, 0, 1200),
    { w: 0, h: 0, scaled: false });
  const tall = core.fitWithin(600, 3000, 1200);
  assert.strictEqual(tall.h, 1200);
  assert.strictEqual(tall.w, 240);
});

test("cleanImportName: filename to template name", () => {
  assert.strictEqual(core.cleanImportName("Distracted-Boyfriend_final.JPG"),
    "distracted boyfriend final");
  assert.strictEqual(core.cleanImportName(""), "imported template");
});

test("planImport: duplicates by name+size, non-images separated", () => {
  const existing = [core.importDedupeKey({ name: "a.jpg", size: 10 })];
  const plan = core.planImport([
    { name: "a.jpg", size: 10, type: "image/jpeg" },      // stored dup
    { name: "b.png", size: 20, type: "image/png" },       // accept
    { name: "b.png", size: 20, type: "image/png" },       // batch dup
    { name: "b.png", size: 21, type: "image/png" },       // diff size: ok
    { name: "clip.mp4", size: 99, type: "video/mp4" },    // non-image
    { name: "notes.txt", size: 5, type: "text/plain" }    // non-image
  ], existing);
  assert.strictEqual(plan.accept.length, 2);
  assert.strictEqual(plan.duplicates.length, 2);
  assert.strictEqual(plan.nonImages.length, 2);
});

test("keepGifAsIs: small gifs preserved, big ones downscaled", () => {
  assert.ok(core.keepGifAsIs({ type: "image/gif", size: 500000 }));
  assert.ok(!core.keepGifAsIs({ type: "image/gif", size: 9000000 }));
  assert.ok(!core.keepGifAsIs({ type: "image/png", size: 500000 }));
});
