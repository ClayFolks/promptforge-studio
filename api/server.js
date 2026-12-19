// Made by Farbod Yekta.
/**
 * PromptForge Studio REST API (Node built-in http, zero dependencies).
 * Serves the archetype/theme catalog, parses prompts into structured app specs
 * (POST /api/parse), generates standalone HTML apps (POST /api/generate),
 * and hosts the static /web PWA when run via "npm start".
 */
import http from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { parsePrompt, generateHtml, scoreArchetypes, FREE_ARCHETYPES } from "../web/js/engine.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

export function loadData(dir) {
  return JSON.parse(readFileSync(path.join(dir || path.join(root, "data"), "archetypes.json"), "utf8"));
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

function sendJSON(res, status, body) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "cache-control": "no-store",
  });
  res.end(JSON.stringify(body));
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) {
        reject(Object.assign(new Error("Request body too large"), { status: 413, code: "payload_too_large" }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw.trim()) return resolve({});
      try { resolve(JSON.parse(raw)); }
      catch { reject(Object.assign(new Error("Body must be valid JSON"), { status: 400, code: "bad_request" })); }
    });
    req.on("error", reject);
  });
}

function serveStatic(req, res, pathname) {
  const webRoot = path.join(root, "web");
  let rel = decodeURIComponent(pathname);
  if (rel.endsWith("/")) rel += "index.html";
  const file = path.normalize(path.join(webRoot, rel));
  if (!file.startsWith(webRoot) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }
  res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream" });
  res.end(readFileSync(file));
}

const bad = (message) => Object.assign(new Error(message), { status: 400, code: "bad_request" });

function parseOptions(body, db) {
  if (typeof body.prompt !== "string" || !body.prompt.trim()) throw bad("Provide a non-empty prompt string");
  if (body.prompt.length > 500) throw bad("prompt must be 500 characters or fewer");
  const o = {};
  if (body.archetypeId !== undefined) {
    if (!db.archetypes.some((a) => a.id === body.archetypeId)) throw bad("Unknown archetypeId");
    o.archetypeId = body.archetypeId;
  }
  if (body.title !== undefined) {
    if (typeof body.title !== "string") throw bad("title must be a string");
    o.title = body.title.slice(0, 60);
  }
  if (body.theme !== undefined) {
    if (!body.theme || typeof body.theme !== "object") throw bad("theme must be an object");
    o.theme = body.theme;
  }
  if (body.components !== undefined) {
    if (!body.components || typeof body.components !== "object") throw bad("components must be an object");
    o.components = body.components;
  }
  return o;
}

export function createServer(options) {
  const opts = options || {};
  const db = opts.data || loadData();

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const pathname = url.pathname.replace(/\/+$/, "") || "/";

    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET, POST, OPTIONS",
        "access-control-allow-headers": "content-type",
      });
      res.end();
      return;
    }

    try {
      if (pathname === "/api" || pathname.startsWith("/api/")) {
        if (req.method !== "GET" && req.method !== "POST") {
          return sendJSON(res, 405, { error: "method_not_allowed", message: "Use GET or POST" });
        }

        if (pathname === "/api/health" && req.method === "GET") {
          return sendJSON(res, 200, { ok: true, service: "promptforge-studio", archetypes: db.archetypes.length });
        }

        if (pathname === "/api/archetypes" && req.method === "GET") {
          return sendJSON(res, 200, {
            count: db.archetypes.length,
            free: FREE_ARCHETYPES,
            archetypes: db.archetypes.map((a) => ({ id: a.id, name: a.name, tier: a.tier, icon: a.icon, tagline: a.tagline, example: a.example, widgets: a.widgets })),
          });
        }

        const m = pathname.match(/^\/api\/archetypes\/([\w-]+)$/);
        if (m && req.method === "GET") {
          const a = db.archetypes.find((x) => x.id === m[1]);
          if (!a) return sendJSON(res, 404, { error: "not_found", message: "Unknown archetype" });
          return sendJSON(res, 200, a);
        }

        if (pathname === "/api/themes" && req.method === "GET") return sendJSON(res, 200, db.themes);
        if (pathname === "/api/examples" && req.method === "GET") return sendJSON(res, 200, { examples: db.examples });
        if (pathname === "/api/catalog" && req.method === "GET") return sendJSON(res, 200, db);

        if (pathname === "/api/parse" && req.method === "POST") {
          const body = await readBody(req);
          const o = parseOptions(body, db);
          return sendJSON(res, 200, { spec: parsePrompt(body.prompt, db, o), ranking: scoreArchetypes(body.prompt, db.archetypes).slice(0, 5) });
        }

        if (pathname === "/api/generate" && req.method === "POST") {
          const body = await readBody(req);
          const o = parseOptions(body, db);
          const spec = parsePrompt(body.prompt, db, o);
          const html = generateHtml(spec, db);
          if (url.searchParams.get("format") === "html" || body.format === "html") {
            res.writeHead(200, { "content-type": "text/html; charset=utf-8", "access-control-allow-origin": "*" });
            res.end(html);
            return;
          }
          return sendJSON(res, 200, { spec, html, bytes: Buffer.byteLength(html) });
        }

        return sendJSON(res, 404, { error: "not_found", message: "Unknown API route" });
      }

      if (opts.static === false) {
        res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
        res.end("Not found");
        return;
      }
      serveStatic(req, res, url.pathname);
    } catch (err) {
      const status = err.status || 500;
      sendJSON(res, status, { error: err.code || "internal_error", message: status === 500 ? "Unexpected server error" : err.message });
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  createServer().listen(port, () => {
    console.log("PromptForge Studio running at http://localhost:" + port);
  });
}
