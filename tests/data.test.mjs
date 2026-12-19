import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const json = (p) => JSON.parse(readFileSync(path.join(root, p), "utf8"));

test("canonical data and shared engine are synced to web/ and mobile/", () => {
  const canonical = readFileSync(path.join(root, "data/archetypes.json"), "utf8");
  assert.equal(readFileSync(path.join(root, "web/data/archetypes.json"), "utf8"), canonical);
  assert.equal(readFileSync(path.join(root, "mobile/data/archetypes.json"), "utf8"), canonical);
  assert.equal(readFileSync(path.join(root, "mobile/src/engine.js"), "utf8"), readFileSync(path.join(root, "web/js/engine.js"), "utf8"));
  assert.equal(readFileSync(path.join(root, "mobile/src/pro-gate.js"), "utf8"), readFileSync(path.join(root, "web/js/pro-gate.js"), "utf8"));
});

test("catalog has 14 well-formed archetypes, themes, and examples", () => {
  const d = json("data/archetypes.json");
  assert.equal(d.archetypes.length, 14);
  const ids = new Set();
  for (const a of d.archetypes) {
    for (const k of ["id", "name", "tier", "icon", "tagline", "example", "defaultTitle"]) assert.ok(a[k], a.id + " " + k);
    assert.ok(["free", "pro"].includes(a.tier));
    assert.ok(a.keywords.length >= 3 && a.widgets.length >= 3 && a.dataFields.length >= 1 && a.actions.length >= 3 && a.components.length >= 2);
    assert.ok(!ids.has(a.id), "duplicate " + a.id);
    ids.add(a.id);
  }
  for (const id of ["habit-tracker", "tip-calculator", "flashcards", "budget-planner", "pomodoro", "recipe-scaler"]) assert.ok(ids.has(id), id);
  assert.ok(d.themes.palettes.length >= 6 && d.themes.fonts.length >= 4);
  for (const p of d.themes.palettes) assert.match(p.accent, /^#[0-9a-f]{6}$/i);
  assert.equal(d.examples.length, 14);
});

test("mobile companion uses the shared engine and license verifier", () => {
  const app = readFileSync(path.join(root, "mobile/App.js"), "utf8");
  assert.match(app, /from "\.\/src\/engine"/);
  assert.match(app, /pro-gate/);
  const cfg = JSON.parse(readFileSync(path.join(root, "mobile/app.json"), "utf8"));
  assert.equal(cfg.expo.slug, "promptforge-studio");
});
