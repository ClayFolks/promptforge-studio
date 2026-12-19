// Made by Farbod Yekta.
/* PromptForge Studio web app: prompt composer, live sandboxed preview, spec inspector,
 * theme/component customizer, export, saved projects, and optional bring-your-own AI mode. */
import { parsePrompt, generateHtml, FREE_ARCHETYPES, DEFAULT_THEME } from "./engine.js";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));

/* ---------- Free vs Pro ----------
 * Free (~25%): 3 starter archetypes (Habit Tracker, Split-Bill Tip Calculator, Pomodoro Study Timer),
 *   live preview with Desktop/Mobile toggle, parsed spec inspector, example prompts.
 * Pro (All-Access license key): all 14 archetypes, theme & component customizer, standalone HTML
 *   and PWA export, copy source / spec JSON, saved projects library, bring-your-own AI API mode.
 */
const cfg = window.ClayFolksProConfig || {};
let pro = null;
try {
  if (window.ClayFolksPro) {
    pro = window.ClayFolksPro.init({
      app: cfg.slug || "promptforge-studio",
      buyAppUrl: cfg.buyAppUrl,
      buyAllUrl: cfg.buyAllUrl,
      appLicenseListed: cfg.appLicenseListed,
      mount: "#pro-slot",
      freeLabel: "Free Tier · ~25% features",
      onChange: () => applyGating(),
    });
  }
} catch (e) {
  console.warn("Pro gate unavailable", e);
}
const gate = window.ClayFolksGate;
const isPro = () => !!(pro && pro.isUnlocked());
const needPro = (feature) => (pro ? pro.requirePro(feature) : true);

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};

let data = null;
const state = {
  prompt: "a habit tracker with streaks and dark mode",
  archetypeId: null,
  title: null,
  theme: {},
  components: {},
  spec: null,
  html: "",
  viewport: "desktop",
};

function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]); }
function toast(msg) {
  let t = $("#pf-toast");
  if (!t) { t = document.createElement("div"); t.id = "pf-toast"; t.setAttribute("role", "status"); document.body.appendChild(t); Object.assign(t.style, { position: "fixed", left: "50%", bottom: "20px", transform: "translateX(-50%)", background: "#ecebff", color: "#0b0a1f", padding: ".55em 1.1em", borderRadius: "999px", zIndex: 999, fontWeight: 600, transition: "opacity .2s" }); }
  t.textContent = msg; t.style.opacity = "1"; clearTimeout(toast._t); toast._t = setTimeout(() => (t.style.opacity = "0"), 1800);
}
function isFreeArchetype(id) { return FREE_ARCHETYPES.includes(id); }

async function loadData() {
  try {
    const r = await fetch("./data/archetypes.json", { cache: "no-cache" });
    if (r.ok) return await r.json();
  } catch {}
  try {
    const r = await fetch("/api/archetypes");
    if (r.ok) { const b = await r.json(); return b.data || b; }
  } catch {}
  throw new Error("Could not load archetype data");
}

/* ---------------- build ---------------- */

function build(opts = {}) {
  const options = { theme: state.theme, components: state.components };
  if (state.archetypeId) options.archetypeId = state.archetypeId;
  if (state.title) options.title = state.title;
  state.spec = parsePrompt(state.prompt, data, options);
  if (!isPro() && !isFreeArchetype(state.spec.archetype)) {
    if (!opts.silent) needPro(state.spec.archetypeName);
    // fall back to the closest free archetype
    const free = FREE_ARCHETYPES[0];
    state.archetypeId = free;
    state.spec = parsePrompt(state.prompt, data, { ...options, archetypeId: free });
  }
  state.html = generateHtml(state.spec, data);
  renderAll();
}

function renderAll() {
  renderArchetypes();
  renderPreview();
  renderSpec();
  renderCustomizer();
  $("#engine-label").textContent = aiActive() ? "AI-assisted" : "Offline engine";
}

function renderPreview() {
  const f = $("#preview");
  f.srcdoc = state.html;
  $("#device").classList.toggle("mobile", state.viewport === "mobile");
  $("#device-url").textContent = "promptforge://" + state.spec.archetype + (state.viewport === "mobile" ? " · 390px" : " · desktop");
}

function renderArchetypes() {
  const box = $("#archetypes");
  box.innerHTML = data.archetypes.map((a) => {
    const locked = !isPro() && !isFreeArchetype(a.id);
    return '<button class="arch' + (state.spec.archetype === a.id ? " on" : "") + '" data-arch="' + a.id + '" title="' + esc(a.tagline) + '"><span>' + a.icon + '</span><span>' + esc(a.name) + "</span>" + (locked && gate ? gate.pill : locked ? " 🔒" : "") + "</button>";
  }).join("");
  $$("[data-arch]", box).forEach((b) => b.addEventListener("click", () => {
    const id = b.dataset.arch;
    if (!isPro() && !isFreeArchetype(id)) { needPro(data.archetypes.find((a) => a.id === id).name); return; }
    state.archetypeId = id;
    state.components = {};
    state.title = null;
    build();
  }));
}

function renderExamples() {
  $("#examples").innerHTML = data.examples.map((e) => '<button class="chip" data-ex="' + esc(e) + '">' + esc(e) + "</button>").join("");
  $$("[data-ex]").forEach((b) => b.addEventListener("click", () => {
    $("#prompt").value = b.dataset.ex;
    state.prompt = b.dataset.ex;
    state.archetypeId = null; state.title = null; state.components = {};
    buildWithAi();
  }));
}

function renderSpec() {
  const s = state.spec;
  const pal = data.themes.palettes.find((p) => p.id === s.theme.palette) || data.themes.palettes[0];
  const font = data.themes.fonts.find((f) => f.id === s.theme.font) || data.themes.fonts[0];
  $("#conf").textContent = Math.round(s.confidence * 100) + "% match";
  $("#spec").innerHTML =
    '<div class="spec-grid">' +
    '<div class="spec-type"><span class="big">' + s.icon + "</span><div><b>" + esc(s.archetypeName) + "</b><small>" + esc(s.title) + " · " + (isFreeArchetype(s.archetype) ? "Free archetype" : "Pro archetype") + "</small></div></div>" +
    '<div class="kv"><h3>Matched keywords</h3><div class="tags">' + (s.matchedKeywords.length ? s.matchedKeywords.map((k) => '<span class="k">' + esc(k) + "</span>").join("") : "<span>none · default</span>") + "</div></div>" +
    (s.alternatives.length ? '<div class="kv"><h3>Alternatives</h3><div class="tags">' + s.alternatives.map((a) => "<span>" + esc(a.name) + " · " + a.score + "</span>").join("") + "</div></div>" : "") +
    '<div class="kv"><h3>Widgets</h3><div class="tags">' + s.widgets.map((w) => "<span>" + esc(w) + "</span>").join("") + "</div></div>" +
    '<div class="kv"><h3>Data fields</h3><div class="tags">' + s.dataFields.map((f) => "<span>" + esc(f.name) + ": " + esc(f.type) + (f.fields ? " {" + esc(f.fields.join(", ")) + "}" : "") + "</span>").join("") + "</div></div>" +
    '<div class="kv"><h3>Actions</h3><div class="tags">' + s.actions.map((a) => "<span>" + esc(a) + "</span>").join("") + "</div></div>" +
    '<div class="kv"><h3>Theme palette</h3><div class="palette-preview"><i style="background:' + pal.accent + '"></i><i style="background:' + pal.accent2 + '"></i><i style="background:' + (s.theme.mode === "light" ? "#f6f7fb" : "#0b1020") + '"></i><span class="muted">' + esc(pal.name) + " · " + esc(s.theme.mode) + " · " + esc(font.name) + "</span></div></div>" +
    '<details><summary class="muted">Spec JSON</summary><pre class="spec-json">' + esc(JSON.stringify({ archetype: s.archetype, title: s.title, widgets: s.widgets, dataFields: s.dataFields, actions: s.actions, components: s.components, theme: s.theme }, null, 2)) + "</pre></details>" +
    "</div>";
  const src = $("#source");
  if (!src.hidden) src.textContent = isPro() ? state.html : "Source view is a Pro feature.";
}

function renderCustomizer() {
  const s = state.spec;
  $("#c-title").value = s.title;
  $$("#c-mode button").forEach((b) => b.classList.toggle("on", b.dataset.v === s.theme.mode));
  $$("#c-density button").forEach((b) => b.classList.toggle("on", b.dataset.v === (s.theme.density || "comfortable")));
  $$("#c-layout button").forEach((b) => b.classList.toggle("on", b.dataset.v === (s.theme.layout || "stacked")));
  $("#c-palette").innerHTML = data.themes.palettes.map((p) => '<button class="swatch' + (p.id === s.theme.palette ? " on" : "") + '" data-pal="' + p.id + '" style="background:linear-gradient(135deg,' + p.accent + "," + p.accent2 + ')" title="' + esc(p.name) + '" aria-label="' + esc(p.name) + '"></button>').join("");
  $$("[data-pal]").forEach((b) => b.addEventListener("click", () => customize({ palette: b.dataset.pal })));
  $("#c-font").innerHTML = data.themes.fonts.map((f) => '<option value="' + f.id + '"' + (f.id === s.theme.font ? " selected" : "") + ">" + esc(f.name) + "</option>").join("");
  $("#c-radius").value = s.theme.radius;
  $("#c-components").innerHTML = s.componentOptions.map((c) => '<label><input type="checkbox" data-comp="' + c.id + '"' + (s.components[c.id] !== false ? " checked" : "") + "> " + esc(c.label) + "</label>").join("");
  $$("[data-comp]").forEach((c) => c.addEventListener("change", () => {
    if (!isPro()) { c.checked = !c.checked; needPro("Component editor"); return; }
    state.components[c.dataset.comp] = c.checked;
    build({ silent: true });
  }));
  const locked = !isPro();
  $("#custom-lock").innerHTML = locked && gate ? gate.pill : "";
  const cz = $("#customizer");
  if (gate) {
    if (locked) gate.overlay(cz, "Theme & component editor", "Customize colors, fonts, layout, and which components appear.");
    else gate.removeOverlay(cz);
  }
}

function customize(patch) {
  if (!isPro()) { needPro("Theme customizer"); renderCustomizer(); return; }
  Object.assign(state.theme, patch);
  build({ silent: true });
}

/* ---------------- gating ---------------- */

function applyGating() {
  const locked = !isPro();
  for (const id of ["#export-html", "#export-pwa", "#copy-src", "#dl-spec", "#toggle-src", "#save-project"]) {
    if (gate) gate.markTab($(id), locked);
  }
  if (gate) {
    gate.markTab($('.tab[data-view="library"]'), locked);
    gate.markTab($('.tab[data-view="ai"]'), locked);
  }
  $("#ai-lock").innerHTML = locked && gate ? gate.pill : "";
  if (state.spec) {
    if (locked && !isFreeArchetype(state.spec.archetype)) { state.archetypeId = null; build({ silent: true }); return; }
    renderAll();
  }
  renderLibrary();
}

/* ---------------- exports ---------------- */

function download(name, content, type) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: type || "text/plain" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "app";

function exportHtml() {
  if (!isPro()) { needPro("Standalone HTML export"); return; }
  download(slugify(state.spec.title) + ".html", state.html, "text/html");
  toast("Downloaded " + slugify(state.spec.title) + ".html");
}

/* Minimal ZIP writer (store method, no compression) for the PWA bundle. */
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(bytes) { let c = 0xffffffff; for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
export function makeZip(files) {
  const enc = new TextEncoder();
  const parts = [], central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const body = typeof f.data === "string" ? enc.encode(f.data) : f.data;
    const crc = crc32(body);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, body.length, true); lh.setUint32(22, body.length, true); lh.setUint16(26, name.length, true);
    parts.push(new Uint8Array(lh.buffer), name, body);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, body.length, true); ch.setUint32(24, body.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + body.length;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: "application/zip" });
}

async function exportPwa() {
  if (!isPro()) { needPro("PWA bundle export"); return; }
  const s = state.spec;
  const pal = data.themes.palettes.find((p) => p.id === s.theme.palette) || data.themes.palettes[0];
  const icon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="110" fill="' + pal.accent + '"/><text x="256" y="330" font-size="250" text-anchor="middle">' + s.icon + "</text></svg>";
  const html = state.html.replace("</head>", '<link rel="manifest" href="./manifest.webmanifest">\n<script>if("serviceWorker" in navigator){window.addEventListener("load",function(){navigator.serviceWorker.register("./sw.js").catch(function(){})})}<\/script>\n</head>');
  const manifest = { name: s.title, short_name: s.title.slice(0, 12), start_url: "./", scope: "./", display: "standalone", background_color: s.theme.mode === "light" ? "#f6f7fb" : "#0b1020", theme_color: pal.accent, icons: [{ src: "icon.svg", sizes: "any", type: "image/svg+xml" }] };
  const sw = "const V='app-v1';self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(['./','index.html','manifest.webmanifest','icon.svg'])))});self.addEventListener('fetch',e=>{e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)))});";
  const zip = makeZip([
    { name: "index.html", data: html },
    { name: "manifest.webmanifest", data: JSON.stringify(manifest, null, 2) },
    { name: "icon.svg", data: icon },
    { name: "sw.js", data: sw },
    { name: "spec.json", data: JSON.stringify(s, null, 2) },
  ]);
  download(slugify(s.title) + "-pwa.zip", zip);
  toast("Downloaded PWA bundle");
}

async function copySource() {
  if (!isPro()) { needPro("Copy source"); return; }
  try { await navigator.clipboard.writeText(state.html); toast("Source copied"); }
  catch { const ta = document.createElement("textarea"); ta.value = state.html; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); toast("Source copied"); }
}

/* ---------------- library ---------------- */

function projects() { return store.get("promptforge_projects", []); }
function saveProject() {
  if (!isPro()) { needPro("Saved projects library"); return; }
  const list = projects();
  list.unshift({ id: Date.now().toString(36), name: state.spec.title, prompt: state.prompt, archetypeId: state.spec.archetype, title: state.spec.title, theme: { ...state.theme }, components: { ...state.components }, savedAt: new Date().toISOString() });
  store.set("promptforge_projects", list.slice(0, 50));
  renderLibrary();
  toast("Project saved");
}
function renderLibrary() {
  const box = $("#library");
  if (!box) return;
  if (!isPro()) {
    $("#lib-count").textContent = "";
    box.innerHTML = gate ? gate.panel("Saved projects library", "Save generated apps and reopen or export them later.") : "<p>Pro feature</p>";
    const p = box.querySelector("[data-cf-locked]");
    if (p) p.addEventListener("click", () => needPro("Saved projects library"));
    return;
  }
  const list = projects();
  $("#lib-count").textContent = list.length + " saved";
  box.innerHTML = list.length ? list.map((p) => {
    const a = data.archetypes.find((x) => x.id === p.archetypeId) || {};
    return '<div class="proj"><b>' + (a.icon || "") + " " + esc(p.name) + "</b><small>" + esc(p.prompt) + "</small><small>" + new Date(p.savedAt).toLocaleString() + '</small><div class="row"><button class="btn ghost" data-open="' + p.id + '">Open</button><button class="btn ghost" data-del="' + p.id + '">Delete</button></div></div>';
  }).join("") : '<p class="muted">No saved projects yet. Build an app in the Studio and click “Save project”.</p>';
  $$("[data-open]", box).forEach((b) => b.addEventListener("click", () => {
    const p = projects().find((x) => x.id === b.dataset.open);
    if (!p) return;
    state.prompt = p.prompt; $("#prompt").value = p.prompt; state.archetypeId = p.archetypeId; state.title = p.title; state.theme = { ...p.theme }; state.components = { ...p.components };
    build({ silent: true }); showView("studio");
  }));
  $$("[data-del]", box).forEach((b) => b.addEventListener("click", () => { store.set("promptforge_projects", projects().filter((x) => x.id !== b.dataset.del)); renderLibrary(); }));
}

/* ---------------- AI mode ---------------- */

const AI_KEY = "promptforge_ai_settings";
function aiSettings() { return store.get(AI_KEY, { endpoint: "", model: "", key: "", enabled: false }); }
function aiActive() { const s = aiSettings(); return !!(isPro() && s.enabled && s.endpoint && s.key); }

function renderAi() {
  const s = aiSettings();
  $("#ai-endpoint").value = s.endpoint || "";
  $("#ai-model").value = s.model || "";
  $("#ai-key").value = s.key || "";
  $("#ai-enabled").checked = !!s.enabled;
}

export async function askAi(prompt, settings, archetypes, fetchFn) {
  const f = fetchFn || fetch;
  const ids = archetypes.map((a) => a.id).join(", ");
  const body = {
    model: settings.model || "gpt-4o-mini",
    temperature: 0.2,
    messages: [
      { role: "system", content: "You map app ideas to one archetype. Reply with JSON only: {\"archetype\": one of [" + ids + "], \"title\": short app title, \"mode\": \"dark\" or \"light\"}." },
      { role: "user", content: String(prompt) },
    ],
  };
  const r = await f(settings.endpoint, { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + settings.key }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error("AI endpoint returned HTTP " + r.status);
  const j = await r.json();
  const text = j.choices && j.choices[0] && j.choices[0].message ? j.choices[0].message.content : "";
  const m = String(text).match(/\{[\s\S]*\}/);
  if (!m) throw new Error("AI reply was not JSON");
  const out = JSON.parse(m[0]);
  if (!archetypes.some((a) => a.id === out.archetype)) throw new Error("AI picked an unknown archetype");
  return out;
}

async function buildWithAi() {
  if (!aiActive()) { build(); return; }
  $("#engine-label").textContent = "Asking AI…";
  try {
    const out = await askAi(state.prompt, aiSettings(), data.archetypes);
    state.archetypeId = out.archetype;
    if (out.title) state.title = String(out.title).slice(0, 40);
    if (out.mode === "dark" || out.mode === "light") state.theme.mode = out.mode;
    build();
  } catch (e) {
    build();
    toast("AI unavailable, used offline engine: " + e.message);
  }
}

/* ---------------- views & events ---------------- */

function showView(v) {
  $$(".tab").forEach((t) => t.classList.toggle("on", t.dataset.view === v));
  $$(".view").forEach((s) => (s.hidden = s.id !== "view-" + v));
  if (v === "library") renderLibrary();
}

function wire() {
  $$(".tab").forEach((t) => t.addEventListener("click", () => showView(t.dataset.view)));
  $("#build").addEventListener("click", () => {
    state.prompt = $("#prompt").value.trim() || "a habit tracker";
    state.archetypeId = null; state.title = null; state.components = {};
    buildWithAi();
  });
  $("#prompt").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); $("#build").click(); } });
  $("#surprise").addEventListener("click", () => {
    const pool = isPro() ? data.examples : data.examples.filter((e) => isFreeArchetype(parsePrompt(e, data).archetype));
    const ex = pool[Math.floor(Math.random() * pool.length)];
    $("#prompt").value = ex; state.prompt = ex; state.archetypeId = null; state.title = null; state.components = {};
    buildWithAi();
  });
  $$("#viewport button").forEach((b) => b.addEventListener("click", () => {
    state.viewport = b.dataset.v;
    $$("#viewport button").forEach((x) => x.classList.toggle("on", x === b));
    renderPreview();
  }));
  $("#reload-preview").addEventListener("click", renderPreview);

  $$("#c-mode button").forEach((b) => b.addEventListener("click", () => customize({ mode: b.dataset.v })));
  $$("#c-density button").forEach((b) => b.addEventListener("click", () => customize({ density: b.dataset.v })));
  $$("#c-layout button").forEach((b) => b.addEventListener("click", () => customize({ layout: b.dataset.v })));
  $("#c-font").addEventListener("change", (e) => customize({ font: e.target.value }));
  $("#c-radius").addEventListener("change", (e) => customize({ radius: +e.target.value }));
  $("#c-title").addEventListener("change", (e) => {
    if (!isPro()) { needPro("Theme customizer"); renderCustomizer(); return; }
    state.title = e.target.value.trim() || null; build({ silent: true });
  });
  $("#reset-theme").addEventListener("click", () => { state.theme = {}; state.components = {}; state.title = null; build({ silent: true }); });
  $("#save-project").addEventListener("click", saveProject);

  $("#export-html").addEventListener("click", exportHtml);
  $("#export-pwa").addEventListener("click", exportPwa);
  $("#copy-src").addEventListener("click", copySource);
  $("#dl-spec").addEventListener("click", () => { if (!isPro()) { needPro("Spec JSON download"); return; } download(slugify(state.spec.title) + "-spec.json", JSON.stringify(state.spec, null, 2), "application/json"); });
  $("#toggle-src").addEventListener("click", () => {
    if (!isPro()) { needPro("Source view"); return; }
    const s = $("#source"); s.hidden = !s.hidden; s.textContent = state.html;
  });

  $("#ai-save").addEventListener("click", () => {
    if (!isPro()) { needPro("Bring-your-own AI mode"); return; }
    const s = { endpoint: $("#ai-endpoint").value.trim(), model: $("#ai-model").value.trim(), key: $("#ai-key").value.trim(), enabled: $("#ai-enabled").checked };
    if (s.endpoint && !/^https:\/\//.test(s.endpoint) && !/^http:\/\/(localhost|127\.0\.0\.1)/.test(s.endpoint)) { $("#ai-status").textContent = "Use an https:// endpoint."; return; }
    store.set(AI_KEY, s);
    $("#ai-status").textContent = "Saved locally in this browser.";
    renderAll();
  });
  $("#ai-clear").addEventListener("click", () => { store.del(AI_KEY); renderAi(); $("#ai-status").textContent = "Key forgotten."; renderAll(); });
  $("#ai-test").addEventListener("click", async () => {
    if (!isPro()) { needPro("Bring-your-own AI mode"); return; }
    $("#ai-status").textContent = "Testing…";
    try {
      const out = await askAi($("#prompt").value || state.prompt, { endpoint: $("#ai-endpoint").value.trim(), model: $("#ai-model").value.trim(), key: $("#ai-key").value.trim() }, data.archetypes);
      $("#ai-status").textContent = "Connected. AI suggested: " + out.archetype + (out.title ? " · " + out.title : "");
    } catch (e) { $("#ai-status").textContent = "Test failed: " + e.message; }
  });
  $("#ai-form").addEventListener("click", (e) => { if (!isPro() && e.target.closest("input,button,select")) { needPro("Bring-your-own AI mode"); } }, true);

  document.addEventListener("click", (e) => {
    const l = e.target.closest("#customizer [data-cf-locked], .cf-lock-overlay");
    if (l && !isPro()) needPro("Theme & component editor");
  });
}

async function main() {
  try {
    data = await loadData();
  } catch (e) {
    $("#spec").textContent = e.message;
    return;
  }
  $("#prompt").value = state.prompt;
  renderExamples();
  renderAi();
  wire();
  build({ silent: true });
  applyGating();
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("./sw.js").catch(() => {});
}

main();
