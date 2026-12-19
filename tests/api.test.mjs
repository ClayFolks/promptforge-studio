import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "../api/server.js";

let server;
let base;
before(async () => {
  server = createServer();
  await new Promise((r) => server.listen(0, r));
  base = "http://127.0.0.1:" + server.address().port;
});
after(() => server.close());

const post = (p, body) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

test("GET /api/health", async () => {
  const b = await (await fetch(base + "/api/health")).json();
  assert.equal(b.ok, true);
  assert.equal(b.service, "promptforge-studio");
  assert.equal(b.archetypes, 14);
});

test("GET archetypes, themes, examples and catalog", async () => {
  const list = await (await fetch(base + "/api/archetypes")).json();
  assert.equal(list.count, 14);
  assert.deepEqual(list.free, ["habit-tracker", "tip-calculator", "pomodoro"]);
  assert.equal((await fetch(base + "/api/archetypes/recipe-scaler")).status, 200);
  assert.equal((await fetch(base + "/api/archetypes/nope")).status, 404);
  assert.ok((await (await fetch(base + "/api/themes")).json()).palettes.length >= 4);
  assert.equal((await (await fetch(base + "/api/examples")).json()).examples.length, 14);
  assert.ok((await (await fetch(base + "/api/catalog")).json()).archetypes);
});

test("POST /api/parse returns a structured spec and ranking", async () => {
  const r = await post("/api/parse", { prompt: "a split-bill tip calculator" });
  assert.equal(r.status, 200);
  const b = await r.json();
  assert.equal(b.spec.archetype, "tip-calculator");
  assert.ok(Array.isArray(b.ranking));
  const o = await (await post("/api/parse", { prompt: "whatever", archetypeId: "notes" })).json();
  assert.equal(o.spec.archetype, "notes");
});

test("POST /api/generate returns standalone HTML (JSON or raw)", async () => {
  const b = await (await post("/api/generate", { prompt: "a budget planner", theme: { mode: "light" } })).json();
  assert.equal(b.spec.archetype, "budget-planner");
  assert.match(b.html, /^<!DOCTYPE html>/);
  assert.ok(b.bytes > 5000);
  const raw = await post("/api/generate?format=html", { prompt: "a Pomodoro study timer" });
  assert.match(raw.headers.get("content-type"), /text\/html/);
  assert.match(await raw.text(), /Focus Timer/);
});

test("API validates input and rejects unknown routes", async () => {
  assert.equal((await post("/api/parse", {})).status, 400);
  assert.equal((await post("/api/parse", { prompt: "x", archetypeId: "nope" })).status, 400);
  assert.equal((await fetch(base + "/api/parse", { method: "POST", headers: { "content-type": "application/json" }, body: "{bad" })).status, 400);
  assert.equal((await fetch(base + "/api/health", { method: "DELETE" })).status, 405);
  assert.equal((await fetch(base + "/api/unknown")).status, 404);
});

test("serves the static web app and pro-gate.js", async () => {
  const r = await fetch(base + "/");
  assert.equal(r.status, 200);
  assert.match(await r.text(), /PromptForge/);
  const g = await fetch(base + "/js/pro-gate.js");
  assert.equal(g.status, 200);
  assert.match(g.headers.get("content-type"), /javascript/);
  assert.equal((await fetch(base + "/../package.json")).status, 404);
});
