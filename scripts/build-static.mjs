#!/usr/bin/env node
/* meaningful static fallback: same renderer + data, one standalone
   html file, stamped with build date and git commit. verified by
   checking every catalog id and core entry point made it in.
   not separately deployed. */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");

let commit = "unknown";
try {
  commit = execSync("git rev-parse --short HEAD", { cwd: root })
    .toString().trim();
} catch { /* stamp says unknown, honestly */ }
const stamp = new Date().toISOString();

const catalog = read("catalog.json");
const parsed = JSON.parse(catalog);
const html = read("index.html")
  .replace('<link rel="stylesheet" href="/assets/app.css">',
    "<style>\n" + read("assets/app.css") + "\n</style>")
  .replace('<script src="/assets/core.js"></script>',
    "<script>\nwindow.RP_CATALOG = " + catalog + ";\n</script>\n" +
    "<script>\n" + read("assets/core.js") + "\n</script>")
  .replace('<script src="/assets/render.js"></script>',
    "<script>\n" + read("assets/render.js") + "\n</script>")
  .replace('<script src="/assets/app.js"></script>',
    "<script>\n" + read("assets/app.js") + "\n</script>")
  .replace("</body>",
    "<!-- static fallback built " + stamp + " from commit " + commit +
    " -->\n</body>");

for (const a of parsed.archetypes) {
  if (!html.includes(JSON.stringify(a.id))) {
    throw new Error("static fallback missing archetype " + a.id);
  }
}
for (const needle of ["RP_CORE", "RP_RENDER", "assignBeats",
                      "buildSvg", stamp]) {
  if (!html.includes(needle)) {
    throw new Error("static fallback missing " + needle);
  }
}
mkdirSync(join(root, "static"), { recursive: true });
const out = join(root, "static", "reaction-prosthesis-standalone.html");
writeFileSync(out, html);
console.log("static fallback:", out, html.length, "bytes,",
  parsed.archetypes.length, "archetypes, commit", commit);
