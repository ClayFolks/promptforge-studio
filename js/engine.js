// Made by Farbod Yekta.
/*
 * PromptForge Studio engine: deterministic prompt -> app spec -> standalone HTML app.
 * Pure ES module with no DOM dependency, shared by the web PWA, the REST API,
 * the React Native companion, and the Node tests.
 */

export const FREE_ARCHETYPES = ["habit-tracker", "tip-calculator", "pomodoro"];

const STOP = new Set(["a", "an", "the", "with", "and", "for", "of", "to", "app", "that", "my", "in", "on", "make", "build", "create", "me", "i", "want", "simple"]);

export function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

/** Score every archetype against the prompt. Returns sorted [{ id, score, matched }]. */
export function scoreArchetypes(prompt, archetypes) {
  const text = " " + String(prompt || "").toLowerCase().replace(/[^a-z0-9\s-]/g, " ").replace(/\s+/g, " ") + " ";
  const tokens = new Set(tokenize(prompt).filter((t) => !STOP.has(t)));
  return archetypes
    .map((a) => {
      let score = 0;
      const matched = [];
      for (const kw of a.keywords) {
        const k = kw.toLowerCase();
        if (text.includes(" " + k + " ") || (k.includes(" ") && text.includes(k))) {
          score += k.includes(" ") ? 4 : 3;
          matched.push(kw);
        } else if (tokens.has(k)) {
          score += 2;
          matched.push(kw);
        }
      }
      // name words
      for (const w of tokenize(a.name)) {
        if (!STOP.has(w) && tokens.has(w) && !matched.includes(w)) {
          score += 1.5;
          matched.push(w);
        }
      }
      return { id: a.id, name: a.name, score: Math.round(score * 10) / 10, matched };
    })
    .sort((x, y) => y.score - x.score || x.id.localeCompare(y.id));
}

/** Pull a title from quotes or "called X" / "named X", otherwise the archetype default. */
export function detectTitle(prompt, fallback) {
  const p = String(prompt || "");
  let m = p.match(/["“]([^"”]{2,40})["”]/);
  if (!m) m = p.match(/\b(?:called|named|titled)\s+([A-Za-z0-9][\w '&-]{1,40}?)(?=\s+(?:with|in|using|and|that|featuring)\b|[,.!?]|$)/i);
  if (m) return m[1].trim();
  return fallback;
}

export function detectTheme(prompt, themes) {
  const t = " " + String(prompt || "").toLowerCase() + " ";
  const out = {};
  if (/\b(dark|night|midnight|black)\b/.test(t)) out.mode = "dark";
  else if (/\b(light|bright|white|day)\b/.test(t)) out.mode = "light";
  for (const [word, pal] of Object.entries(themes.colorWords || {})) {
    if (new RegExp("\\b" + word + "\\b").test(t)) {
      out.palette = pal;
      break;
    }
  }
  if (/\b(serif|elegant|classic)\b/.test(t)) out.font = "serif";
  else if (/\b(mono|monospace|terminal|code)\b/.test(t)) out.font = "mono";
  else if (/\b(rounded|playful|friendly)\b/.test(t)) out.font = "rounded";
  if (/\b(compact|minimal|minimalist)\b/.test(t)) out.density = "compact";
  if (/\b(grid|two columns|columns)\b/.test(t)) out.layout = "grid";
  return out;
}

export const DEFAULT_THEME = { mode: "dark", palette: "indigo", font: "system", radius: 16, density: "comfortable", layout: "stacked" };

/**
 * Parse a plain-English prompt into a structured app spec.
 * options: { archetypeId?, theme? } overrides (used by the customizer).
 */
export function parsePrompt(prompt, data, options = {}) {
  const archetypes = data.archetypes;
  const ranked = scoreArchetypes(prompt, archetypes);
  let chosen = null;
  let confidence = 0;
  if (options.archetypeId) {
    chosen = archetypes.find((a) => a.id === options.archetypeId) || null;
  }
  if (!chosen) {
    const top = ranked[0];
    chosen = top && top.score > 0 ? archetypes.find((a) => a.id === top.id) : archetypes.find((a) => a.id === "todo-list");
    confidence = top && top.score > 0 ? Math.min(1, top.score / 6) : 0.15;
  } else {
    confidence = 1;
  }
  const detected = detectTheme(prompt, data.themes || {});
  const theme = { ...DEFAULT_THEME, ...detected, ...(options.theme || {}) };
  const components = {};
  for (const c of chosen.components) components[c.id] = true;
  Object.assign(components, options.components || {});
  const top = ranked.find((r) => r.id === chosen.id);
  return {
    version: 1,
    prompt: String(prompt || ""),
    archetype: chosen.id,
    archetypeName: chosen.name,
    tier: chosen.tier,
    icon: chosen.icon,
    title: options.title || detectTitle(prompt, chosen.defaultTitle),
    tagline: chosen.tagline,
    confidence: Math.round(confidence * 100) / 100,
    matchedKeywords: top ? top.matched : [],
    alternatives: ranked.filter((r) => r.id !== chosen.id && r.score > 0).slice(0, 3).map((r) => ({ id: r.id, name: r.name, score: r.score })),
    widgets: chosen.widgets.slice(),
    dataFields: JSON.parse(JSON.stringify(chosen.dataFields)),
    actions: chosen.actions.slice(),
    componentOptions: chosen.components.slice(),
    components,
    theme,
    storageKey: "pf_" + chosen.id,
  };
}

/* ------------------------------------------------------------------ */
/* Generated app runtime (runs inside the exported standalone file).   */
/* ------------------------------------------------------------------ */

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

const RUNTIME = String.raw`
(function () {
  var SPEC = window.__PF_SPEC__;
  var root = document.getElementById('app');
  var KEY = SPEC.storageKey;
  var mem = {};
  function load(def) { try { var r = localStorage.getItem(KEY); return r ? JSON.parse(r) : def; } catch (e) { return mem[KEY] || def; } }
  function save(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { mem[KEY] = v; } }
  function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(sel, el) { return (el || root).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || root).querySelectorAll(sel)); }
  function on(sel, ev, fn) { $$(sel).forEach(function (el) { el.addEventListener(ev, fn); }); }
  function todayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function dayOffset(n) { var d = new Date(); d.setDate(d.getDate() + n); return todayKey(d); }
  function money(n) { return '$' + (Math.round(n * 100) / 100).toFixed(2); }
  function uid() { return Math.random().toString(36).slice(2, 9); }
  function show(id) { return SPEC.components[id] !== false; }
  function num(v, d) { var n = parseFloat(v); return isFinite(n) ? n : d; }
  function header(sub) { return '<header class="hd"><span class="ico">' + SPEC.icon + '</span><div><h1>' + h(SPEC.title) + '</h1><p>' + h(sub || SPEC.tagline) + '</p></div></header>'; }
  function toast(msg) { var t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('show'); }, 1600); }
  function beep() { try { var C = window.AudioContext || window.webkitAudioContext; var c = new C(); var o = c.createOscillator(); var g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.value = 0.15; o.start(); setTimeout(function () { o.stop(); c.close(); }, 350); } catch (e) {} }

  var APPS = {};

  APPS['habit-tracker'] = function () {
    var st = load({ habits: [ { id: 'a', name: 'Drink water', emoji: '💧', done: [dayOffset(-1), dayOffset(-2), dayOffset(-3)] }, { id: 'b', name: 'Read 20 minutes', emoji: '📖', done: [dayOffset(-1)] }, { id: 'c', name: 'Walk outside', emoji: '🚶', done: [] } ] });
    function streak(hb) { var s = 0; var i = hb.done.indexOf(todayKey()) >= 0 ? 0 : -1; while (hb.done.indexOf(dayOffset(i)) >= 0) { s++; i--; } return s; }
    function render() {
      var t = todayKey();
      var doneToday = st.habits.filter(function (x) { return x.done.indexOf(t) >= 0; }).length;
      var pct = st.habits.length ? Math.round(doneToday / st.habits.length * 100) : 0;
      var best = st.habits.reduce(function (m, x) { return Math.max(m, streak(x)); }, 0);
      var html = header();
      if (show('stats')) html += '<div class="stats"><div class="ring" style="--p:' + pct + '"><span>' + pct + '%</span></div><div class="stat"><b>' + doneToday + '/' + st.habits.length + '</b><small>done today</small></div><div class="stat"><b>🔥 ' + best + '</b><small>best streak</small></div></div>';
      if (show('add')) html += '<form class="row" id="addf"><input id="newh" maxlength="40" placeholder="Add a habit…" aria-label="New habit"><button class="btn">Add</button></form>';
      html += '<ul class="list">';
      st.habits.forEach(function (hb) {
        var d = hb.done.indexOf(t) >= 0;
        html += '<li class="item' + (d ? ' done' : '') + '"><button class="check" data-t="' + hb.id + '" aria-label="Toggle ' + h(hb.name) + '">' + (d ? '✓' : '') + '</button><span class="grow">' + hb.emoji + ' ' + h(hb.name) + '</span><span class="tag">🔥 ' + streak(hb) + '</span>';
        if (show('week')) { html += '<span class="week">'; for (var i = -6; i <= 0; i++) html += '<i class="' + (hb.done.indexOf(dayOffset(i)) >= 0 ? 'on' : '') + '" title="' + dayOffset(i) + '"></i>'; html += '</span>'; }
        html += '<button class="x" data-d="' + hb.id + '" aria-label="Delete">×</button></li>';
      });
      html += '</ul><button class="link" id="reset">Reset all check-ins</button>';
      root.innerHTML = html;
      var f = $('#addf'); if (f) f.addEventListener('submit', function (e) { e.preventDefault(); var v = $('#newh').value.trim(); if (!v) return; var em = ['⭐', '🎯', '💪', '🧘', '✍️', '🥗'][st.habits.length % 6]; st.habits.push({ id: uid(), name: v, emoji: em, done: [] }); save(st); render(); });
      on('[data-t]', 'click', function (e) { var hb = st.habits.find(function (x) { return x.id === e.currentTarget.dataset.t; }); var i = hb.done.indexOf(t); if (i >= 0) hb.done.splice(i, 1); else hb.done.push(t); save(st); render(); });
      on('[data-d]', 'click', function (e) { st.habits = st.habits.filter(function (x) { return x.id !== e.currentTarget.dataset.d; }); save(st); render(); });
      $('#reset').addEventListener('click', function () { st.habits.forEach(function (x) { x.done = []; }); save(st); render(); toast('Check-ins reset'); });
    }
    render();
  };

  APPS['tip-calculator'] = function () {
    var st = { bill: 64.5, tip: 18, people: 3, round: false };
    function render() {
      var tipAmt = st.bill * st.tip / 100; var total = st.bill + tipAmt; var each = total / Math.max(1, st.people);
      if (st.round) each = Math.ceil(each);
      var html = header() + '<label class="fld">Bill amount<div class="money"><span>$</span><input id="bill" type="number" min="0" step="0.01" value="' + st.bill + '"></div></label>';
      html += '<div class="fld">Tip · <b id="tipv">' + st.tip + '%</b>';
      if (show('presets')) html += '<div class="seg">' + [10, 15, 18, 20, 25].map(function (p) { return '<button data-p="' + p + '" class="' + (p === st.tip ? 'on' : '') + '">' + p + '%</button>'; }).join('') + '</div>';
      if (show('slider')) html += '<input id="tips" type="range" min="0" max="40" value="' + st.tip + '" aria-label="Custom tip percent">';
      html += '</div><div class="fld">People<div class="stepper"><button id="minus" aria-label="Fewer people">−</button><b id="ppl">' + st.people + '</b><button id="plus" aria-label="More people">+</button></div></div>';
      if (show('round')) html += '<label class="toggle"><input type="checkbox" id="rnd"' + (st.round ? ' checked' : '') + '> Round up each person</label>';
      html += '<div class="cards"><div class="card big"><small>Each person pays</small><b id="each">' + money(each) + '</b></div>';
      if (show('breakdown')) html += '<div class="card"><small>Tip</small><b>' + money(tipAmt) + '</b></div><div class="card"><small>Total</small><b>' + money(st.round ? each * st.people : total) + '</b></div><div class="card"><small>Tip per person</small><b>' + money(tipAmt / Math.max(1, st.people)) + '</b></div>';
      html += '</div><button class="link" id="reset">Reset</button>';
      root.innerHTML = html;
      $('#bill').addEventListener('input', function (e) { st.bill = Math.max(0, num(e.target.value, 0)); update(); });
      on('[data-p]', 'click', function (e) { st.tip = +e.currentTarget.dataset.p; render(); });
      var s = $('#tips'); if (s) s.addEventListener('input', function (e) { st.tip = +e.target.value; render(); });
      $('#minus').addEventListener('click', function () { st.people = Math.max(1, st.people - 1); render(); });
      $('#plus').addEventListener('click', function () { st.people = Math.min(50, st.people + 1); render(); });
      var r = $('#rnd'); if (r) r.addEventListener('change', function (e) { st.round = e.target.checked; render(); });
      $('#reset').addEventListener('click', function () { st = { bill: 0, tip: 18, people: 1, round: false }; render(); });
    }
    function update() { var tipAmt = st.bill * st.tip / 100; var total = st.bill + tipAmt; render(); }
    render();
  };

  APPS['pomodoro'] = function () {
    var st = load({ focus: 25, brk: 5, longBrk: 15, sessions: 0 });
    var mode = 'focus', left = st.focus * 60, running = false, timer = null;
    function dur() { return (mode === 'focus' ? st.focus : mode === 'break' ? st.brk : st.longBrk) * 60; }
    function fmt(s) { return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
    function tick() { left--; if (left <= 0) { clearInterval(timer); running = false; if (show('sound')) beep(); if (mode === 'focus') { st.sessions++; save(st); mode = st.sessions % 4 === 0 ? 'long' : 'break'; } else mode = 'focus'; left = dur(); toast('Time is up!'); } paint(); }
    function render() {
      var html = header() + '<div class="seg modes">' + [['focus', 'Focus'], ['break', 'Break'], ['long', 'Long break']].map(function (m) { return '<button data-m="' + m[0] + '" class="' + (mode === m[0] ? 'on' : '') + '">' + m[1] + '</button>'; }).join('') + '</div>';
      html += '<div class="timer' + (show('ring') ? '' : ' noring') + '" id="tring"><span id="time">' + fmt(left) + '</span><small id="mlabel"></small></div>';
      html += '<div class="row center"><button class="btn big" id="start">' + (running ? 'Pause' : 'Start') + '</button><button class="btn ghost" id="reset">Reset</button><button class="btn ghost" id="skip">Skip</button></div>';
      if (show('sessions')) html += '<div class="dots" id="dots"></div>';
      if (show('settings')) html += '<div class="grid3"><label>Focus<input type="number" id="fmin" min="1" max="90" value="' + st.focus + '"></label><label>Break<input type="number" id="bmin" min="1" max="60" value="' + st.brk + '"></label><label>Long<input type="number" id="lmin" min="1" max="60" value="' + st.longBrk + '"></label></div>';
      root.innerHTML = html;
      $('#start').addEventListener('click', function () { if (running) { clearInterval(timer); running = false; } else { running = true; timer = setInterval(tick, 1000); } render(); });
      $('#reset').addEventListener('click', function () { clearInterval(timer); running = false; left = dur(); render(); });
      $('#skip').addEventListener('click', function () { clearInterval(timer); running = false; left = 0; tick(); render(); });
      on('[data-m]', 'click', function (e) { clearInterval(timer); running = false; mode = e.currentTarget.dataset.m; left = dur(); render(); });
      [['fmin', 'focus'], ['bmin', 'brk'], ['lmin', 'longBrk']].forEach(function (p) { var el = $('#' + p[0]); if (el) el.addEventListener('change', function (e) { st[p[1]] = Math.max(1, Math.round(num(e.target.value, st[p[1]]))); save(st); if (!running) left = dur(); render(); }); });
      paint();
    }
    function paint() {
      var t = $('#time'); if (!t) return; t.textContent = fmt(left);
      var total = dur(); var p = total ? (1 - left / total) * 100 : 0;
      $('#tring').style.setProperty('--p', p.toFixed(1));
      $('#mlabel').textContent = mode === 'focus' ? 'Focus' : mode === 'break' ? 'Short break' : 'Long break';
      document.title = fmt(left) + ' · ' + SPEC.title;
      var d = $('#dots'); if (d) { d.innerHTML = ''; for (var i = 0; i < 4; i++) d.innerHTML += '<i class="' + (i < st.sessions % 4 || (st.sessions > 0 && st.sessions % 4 === 0 && mode !== 'focus') ? 'on' : '') + '"></i>'; d.innerHTML += '<small>' + st.sessions + ' sessions</small>'; }
      var s = $('#start'); if (s) s.textContent = running ? 'Pause' : 'Start';
    }
    render();
  };

  APPS['flashcards'] = function () {
    var st = load({ cards: [ { front: 'Hola', back: 'Hello' }, { front: 'Gracias', back: 'Thank you' }, { front: 'Buenos días', back: 'Good morning' }, { front: 'Por favor', back: 'Please' }, { front: 'Lo siento', back: 'I am sorry' }, { front: 'Hasta luego', back: 'See you later' } ], known: [] });
    var order = st.cards.map(function (_, i) { return i; }), idx = 0, flip = false, reviewed = 0;
    function render() {
      var c = st.cards[order[idx]] || { front: 'No cards yet', back: '' };
      var html = header(st.cards.length + ' cards · Spanish basics');
      if (show('progress')) html += '<div class="bar"><i style="width:' + (st.cards.length ? Math.round(reviewed / st.cards.length * 100) : 0) + '%"></i></div>';
      html += '<div class="flip' + (flip ? ' flipped' : '') + '" id="card" role="button" tabindex="0" aria-label="Flip card"><div class="face front"><small>Front</small><b>' + h(c.front) + '</b></div><div class="face back"><small>Back</small><b>' + h(c.back) + '</b></div></div>';
      html += '<div class="row center"><button class="btn ghost" id="prev">‹ Prev</button><button class="btn" id="flipb">Flip</button><button class="btn ghost" id="next">Next ›</button></div>';
      html += '<div class="row center"><button class="btn ok" id="know">✓ I knew it</button><button class="btn warn" id="again">↻ Review again</button></div>';
      if (show('score')) html += '<div class="stats"><div class="stat"><b>' + st.known.length + '</b><small>known</small></div><div class="stat"><b>' + (idx + 1) + '/' + st.cards.length + '</b><small>position</small></div><div class="stat"><b>' + reviewed + '</b><small>reviewed</small></div></div>';
      html += '<div class="row center">'; if (show('shuffle')) html += '<button class="link" id="shuf">🔀 Shuffle</button>'; html += '<button class="link" id="restart">Restart</button></div>';
      if (show('add')) html += '<form class="row" id="addc"><input id="cf" placeholder="Front" maxlength="60"><input id="cb" placeholder="Back" maxlength="60"><button class="btn">Add</button></form>';
      root.innerHTML = html;
      function doFlip() { flip = !flip; $('#card').classList.toggle('flipped', flip); }
      $('#card').addEventListener('click', doFlip); $('#flipb').addEventListener('click', doFlip);
      $('#next').addEventListener('click', function () { idx = (idx + 1) % Math.max(1, st.cards.length); flip = false; render(); });
      $('#prev').addEventListener('click', function () { idx = (idx - 1 + st.cards.length) % Math.max(1, st.cards.length); flip = false; render(); });
      $('#know').addEventListener('click', function () { var k = order[idx]; if (st.known.indexOf(k) < 0) st.known.push(k); reviewed = Math.min(st.cards.length, reviewed + 1); save(st); idx = (idx + 1) % Math.max(1, st.cards.length); flip = false; render(); });
      $('#again').addEventListener('click', function () { var k = order[idx]; st.known = st.known.filter(function (x) { return x !== k; }); save(st); idx = (idx + 1) % Math.max(1, st.cards.length); flip = false; render(); });
      var sh = $('#shuf'); if (sh) sh.addEventListener('click', function () { for (var i = order.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = order[i]; order[i] = order[j]; order[j] = t; } idx = 0; flip = false; render(); toast('Shuffled'); });
      $('#restart').addEventListener('click', function () { reviewed = 0; st.known = []; idx = 0; save(st); render(); });
      var f = $('#addc'); if (f) f.addEventListener('submit', function (e) { e.preventDefault(); var a = $('#cf').value.trim(), b = $('#cb').value.trim(); if (!a || !b) return; st.cards.push({ front: a, back: b }); order.push(st.cards.length - 1); save(st); render(); });
    }
    render();
  };

  APPS['budget-planner'] = function () {
    var st = load({ income: 3200, filter: 'all', expenses: [ { id: '1', label: 'Rent', amount: 1000, category: 'Housing' }, { id: '2', label: 'Groceries', amount: 320, category: 'Food' }, { id: '3', label: 'Transit pass', amount: 90, category: 'Transport' }, { id: '4', label: 'Streaming', amount: 24, category: 'Fun' } ] });
    var cats = ['Housing', 'Food', 'Transport', 'Fun', 'Other'];
    function render() {
      var spent = st.expenses.reduce(function (s, e) { return s + e.amount; }, 0), left = st.income - spent;
      var html = header() + '<label class="fld">Monthly income<div class="money"><span>$</span><input id="inc" type="number" min="0" value="' + st.income + '"></div></label>';
      if (show('summary')) html += '<div class="cards"><div class="card"><small>Spent</small><b>' + money(spent) + '</b></div><div class="card big"><small>Remaining</small><b class="' + (left < 0 ? 'neg' : 'pos') + '">' + money(left) + '</b></div><div class="card"><small>Saved</small><b>' + (st.income ? Math.round(left / st.income * 100) : 0) + '%</b></div></div>';
      html += '<form class="row wrap" id="addx"><input id="xl" placeholder="Expense" maxlength="40"><input id="xa" type="number" min="0" step="0.01" placeholder="Amount"><select id="xc">' + cats.map(function (c) { return '<option>' + c + '</option>'; }).join('') + '</select><button class="btn">Add</button></form>';
      if (show('chart')) { var max = 1; var sums = cats.map(function (c) { var s = st.expenses.filter(function (e) { return e.category === c; }).reduce(function (a, e) { return a + e.amount; }, 0); max = Math.max(max, s); return [c, s]; }); html += '<div class="bars">' + sums.map(function (p) { return '<div class="brow"><span>' + p[0] + '</span><div class="btrack"><i style="width:' + (p[1] / max * 100) + '%"></i></div><b>' + money(p[1]) + '</b></div>'; }).join('') + '</div>'; }
      if (show('list')) { html += '<div class="seg small"><button data-f="all" class="' + (st.filter === 'all' ? 'on' : '') + '">All</button>' + cats.map(function (c) { return '<button data-f="' + c + '" class="' + (st.filter === c ? 'on' : '') + '">' + c + '</button>'; }).join('') + '</div><ul class="list">' + st.expenses.filter(function (e) { return st.filter === 'all' || e.category === st.filter; }).map(function (e) { return '<li class="item"><span class="grow">' + h(e.label) + ' <span class="tag">' + e.category + '</span></span><b>' + money(e.amount) + '</b><button class="x" data-d="' + e.id + '">×</button></li>'; }).join('') + '</ul>'; }
      root.innerHTML = html;
      $('#inc').addEventListener('change', function (e) { st.income = Math.max(0, num(e.target.value, 0)); save(st); render(); });
      $('#addx').addEventListener('submit', function (e) { e.preventDefault(); var l = $('#xl').value.trim(), a = num($('#xa').value, 0); if (!l || a <= 0) return; st.expenses.push({ id: uid(), label: l, amount: a, category: $('#xc').value }); save(st); render(); });
      on('[data-d]', 'click', function (e) { st.expenses = st.expenses.filter(function (x) { return x.id !== e.currentTarget.dataset.d; }); save(st); render(); });
      on('[data-f]', 'click', function (e) { st.filter = e.currentTarget.dataset.f; render(); });
    }
    render();
  };

  function frac(n) { var whole = Math.floor(n + 1e-9), r = n - whole; var fr = [[0, ''], [0.25, '¼'], [0.333, '⅓'], [0.5, '½'], [0.667, '⅔'], [0.75, '¾'], [1, '']]; var best = fr[0], bd = 9; fr.forEach(function (f) { var d = Math.abs(f[0] - r); if (d < bd) { bd = d; best = f; } }); if (best[0] === 1) whole++; if (bd > 0.04) return (Math.round(n * 100) / 100).toString(); return (whole ? whole : '') + (best[1] ? (whole ? ' ' : '') + best[1] : '') || '0'; }
  APPS['recipe-scaler'] = function () {
    var st = load({ base: 4, servings: 6, metric: false, items: [ { name: 'Flour', amount: 2, unit: 'cup' }, { name: 'Sugar', amount: 0.75, unit: 'cup' }, { name: 'Butter', amount: 0.5, unit: 'cup' }, { name: 'Eggs', amount: 2, unit: '' }, { name: 'Milk', amount: 1, unit: 'cup' }, { name: 'Baking powder', amount: 2, unit: 'tsp' } ] });
    var conv = { cup: ['ml', 240], tbsp: ['ml', 15], tsp: ['ml', 5], oz: ['g', 28.35], lb: ['g', 453.6] };
    function render() {
      var k = st.servings / Math.max(1, st.base);
      var html = header('Original recipe serves ' + st.base) + '<div class="fld">Servings<div class="stepper"><button id="minus">−</button><b id="srv">' + st.servings + '</b><button id="plus">+</button><span class="tag">×' + (Math.round(k * 100) / 100) + '</span></div></div>';
      if (show('units')) html += '<div class="seg small"><button data-u="us" class="' + (!st.metric ? 'on' : '') + '">US units</button><button data-u="m" class="' + (st.metric ? 'on' : '') + '">Metric</button></div>';
      html += '<table class="tbl"><thead><tr><th>Ingredient</th><th>Amount</th><th></th></tr></thead><tbody>' + st.items.map(function (it, i) { var a = it.amount * k, u = it.unit; if (st.metric && conv[u]) { a = a * conv[u][1]; u = conv[u][0]; } var txt = (st.metric || u === 'g' || u === 'ml') ? (Math.round(a * 10) / 10) : frac(a); return '<tr><td>' + h(it.name) + '</td><td><b>' + txt + '</b> ' + u + '</td><td><button class="x" data-d="' + i + '">×</button></td></tr>'; }).join('') + '</tbody></table>';
      if (show('add')) html += '<form class="row wrap" id="addi"><input id="inm" placeholder="Ingredient" maxlength="40"><input id="ina" type="number" step="0.01" min="0" placeholder="Amount"><select id="inu"><option value="cup">cup</option><option value="tbsp">tbsp</option><option value="tsp">tsp</option><option value="oz">oz</option><option value="g">g</option><option value="ml">ml</option><option value="">(count)</option></select><button class="btn">Add</button></form>';
      if (show('copy')) html += '<button class="link" id="copy">📋 Copy ingredient list</button>';
      root.innerHTML = html;
      $('#minus').addEventListener('click', function () { st.servings = Math.max(1, st.servings - 1); save(st); render(); });
      $('#plus').addEventListener('click', function () { st.servings = Math.min(100, st.servings + 1); save(st); render(); });
      on('[data-u]', 'click', function (e) { st.metric = e.currentTarget.dataset.u === 'm'; save(st); render(); });
      on('[data-d]', 'click', function (e) { st.items.splice(+e.currentTarget.dataset.d, 1); save(st); render(); });
      var f = $('#addi'); if (f) f.addEventListener('submit', function (e) { e.preventDefault(); var n = $('#inm').value.trim(), a = num($('#ina').value, 0); if (!n || a <= 0) return; st.items.push({ name: n, amount: a, unit: $('#inu').value }); save(st); render(); });
      var c = $('#copy'); if (c) c.addEventListener('click', function () { var txt = $$('.tbl tbody tr').map(function (r) { return r.children[1].textContent.trim() + ' ' + r.children[0].textContent; }).join('\n'); if (navigator.clipboard) navigator.clipboard.writeText(txt).catch(function () {}); toast('Copied'); });
    }
    render();
  };

  APPS['todo-list'] = function () {
    var st = load({ filter: 'all', tasks: [ { id: '1', text: 'Plan the week', done: false, priority: 'high' }, { id: '2', text: 'Buy groceries', done: true, priority: 'medium' }, { id: '3', text: 'Water the plants', done: false, priority: 'low' } ] });
    function render() {
      var done = st.tasks.filter(function (t) { return t.done; }).length;
      var html = header();
      if (show('progress')) html += '<div class="bar"><i style="width:' + (st.tasks.length ? done / st.tasks.length * 100 : 0) + '%"></i></div><small class="muted">' + done + ' of ' + st.tasks.length + ' complete</small>';
      html += '<form class="row" id="addt"><input id="nt" placeholder="What needs doing?" maxlength="80">' + (show('priority') ? '<select id="np"><option value="low">Low</option><option value="medium" selected>Medium</option><option value="high">High</option></select>' : '') + '<button class="btn">Add</button></form>';
      if (show('filters')) html += '<div class="seg small">' + ['all', 'active', 'done'].map(function (f) { return '<button data-f="' + f + '" class="' + (st.filter === f ? 'on' : '') + '">' + f[0].toUpperCase() + f.slice(1) + '</button>'; }).join('') + '</div>';
      var list = st.tasks.filter(function (t) { return st.filter === 'all' || (st.filter === 'done' ? t.done : !t.done); });
      html += '<ul class="list">' + (list.length ? list.map(function (t) { return '<li class="item' + (t.done ? ' done' : '') + '"><button class="check" data-t="' + t.id + '">' + (t.done ? '✓' : '') + '</button><span class="grow">' + h(t.text) + '</span>' + (show('priority') ? '<span class="tag pr-' + t.priority + '">' + t.priority + '</span>' : '') + '<button class="x" data-d="' + t.id + '">×</button></li>'; }).join('') : '<li class="empty">Nothing here 🎉</li>') + '</ul><button class="link" id="clr">Clear completed</button>';
      root.innerHTML = html;
      $('#addt').addEventListener('submit', function (e) { e.preventDefault(); var v = $('#nt').value.trim(); if (!v) return; st.tasks.push({ id: uid(), text: v, done: false, priority: $('#np') ? $('#np').value : 'medium' }); save(st); render(); });
      on('[data-t]', 'click', function (e) { var t = st.tasks.find(function (x) { return x.id === e.currentTarget.dataset.t; }); t.done = !t.done; save(st); render(); });
      on('[data-d]', 'click', function (e) { st.tasks = st.tasks.filter(function (x) { return x.id !== e.currentTarget.dataset.d; }); save(st); render(); });
      on('[data-f]', 'click', function (e) { st.filter = e.currentTarget.dataset.f; render(); });
      $('#clr').addEventListener('click', function () { st.tasks = st.tasks.filter(function (t) { return !t.done; }); save(st); render(); });
    }
    render();
  };

  APPS['water-tracker'] = function () {
    var st = load({ glasses: 3, goal: 8, history: [6, 8, 7, 5, 8, 4] });
    function render() {
      var pct = Math.min(100, Math.round(st.glasses / Math.max(1, st.goal) * 100));
      var html = header();
      if (show('glass')) html += '<div class="glass"><div class="fill" style="height:' + pct + '%"></div><span>' + st.glasses + ' / ' + st.goal + '</span></div>';
      else html += '<div class="cards"><div class="card big"><small>Glasses today</small><b>' + st.glasses + ' / ' + st.goal + '</b></div></div>';
      html += '<div class="row center"><button class="btn ghost big" id="minus">−</button><button class="btn big" id="plus">+ Glass</button></div><p class="center muted">' + (pct >= 100 ? '🎉 Goal reached!' : pct + '% of your daily goal') + '</p>';
      if (show('goal')) html += '<label class="fld">Daily goal (glasses)<input type="range" id="goal" min="4" max="16" value="' + st.goal + '"></label>';
      if (show('history')) html += '<div class="hist">' + st.history.concat([st.glasses]).map(function (g, i) { return '<div class="hbar"><i style="height:' + Math.min(100, g / 16 * 100) + '%"></i><small>' + ['S', 'M', 'T', 'W', 'T', 'F', 'Today'][i] + '</small></div>'; }).join('') + '</div>';
      html += '<button class="link" id="reset">Reset day</button>';
      root.innerHTML = html;
      $('#plus').addEventListener('click', function () { st.glasses++; save(st); render(); });
      $('#minus').addEventListener('click', function () { st.glasses = Math.max(0, st.glasses - 1); save(st); render(); });
      var g = $('#goal'); if (g) g.addEventListener('input', function (e) { st.goal = +e.target.value; save(st); render(); });
      $('#reset').addEventListener('click', function () { st.glasses = 0; save(st); render(); });
    }
    render();
  };

  APPS['unit-converter'] = function () {
    var U = { Length: { m: 1, km: 1000, cm: 0.01, mi: 1609.344, ft: 0.3048, in: 0.0254 }, Weight: { kg: 1, g: 0.001, lb: 0.45359237, oz: 0.0283495 }, Volume: { L: 1, mL: 0.001, gal: 3.785411784, cup: 0.2365882365 }, Temperature: { '°C': 1, '°F': 1, K: 1 } };
    var st = { cat: 'Length', v: 10, from: 'km', to: 'mi' };
    function conv(v, f, t, cat) { if (cat !== 'Temperature') return v * U[cat][f] / U[cat][t]; var c = f === '°C' ? v : f === '°F' ? (v - 32) * 5 / 9 : v - 273.15; return t === '°C' ? c : t === '°F' ? c * 9 / 5 + 32 : c + 273.15; }
    function fmt(n) { return (Math.round(n * 10000) / 10000).toLocaleString('en-US', { maximumFractionDigits: 4 }); }
    function render() {
      var units = Object.keys(U[st.cat]);
      var html = header();
      if (show('tabs')) html += '<div class="seg small">' + Object.keys(U).map(function (c) { return '<button data-c="' + c + '" class="' + (st.cat === c ? 'on' : '') + '">' + c + '</button>'; }).join('') + '</div>';
      html += '<div class="conv"><label>From<input id="v" type="number" value="' + st.v + '"><select id="from">' + units.map(function (u) { return '<option' + (u === st.from ? ' selected' : '') + '>' + u + '</option>'; }).join('') + '</select></label>';
      if (show('swap')) html += '<button class="btn ghost" id="swap" aria-label="Swap units">⇄</button>';
      html += '<label>To<output id="out">' + fmt(conv(st.v, st.from, st.to, st.cat)) + '</output><select id="to">' + units.map(function (u) { return '<option' + (u === st.to ? ' selected' : '') + '>' + u + '</option>'; }).join('') + '</select></label></div>';
      if (show('table')) html += '<table class="tbl"><tbody>' + units.filter(function (u) { return u !== st.from; }).map(function (u) { return '<tr><td>' + fmt(st.v) + ' ' + st.from + '</td><td><b>' + fmt(conv(st.v, st.from, u, st.cat)) + '</b> ' + u + '</td></tr>'; }).join('') + '</tbody></table>';
      root.innerHTML = html;
      $('#v').addEventListener('input', function (e) { st.v = num(e.target.value, 0); $('#out').textContent = fmt(conv(st.v, st.from, st.to, st.cat)); });
      $('#v').addEventListener('change', render);
      $('#from').addEventListener('change', function (e) { st.from = e.target.value; render(); });
      $('#to').addEventListener('change', function (e) { st.to = e.target.value; render(); });
      var s = $('#swap'); if (s) s.addEventListener('click', function () { var t = st.from; st.from = st.to; st.to = t; render(); });
      on('[data-c]', 'click', function (e) { st.cat = e.currentTarget.dataset.c; var u = Object.keys(U[st.cat]); st.from = u[0]; st.to = u[1]; render(); });
    }
    render();
  };

  APPS['notes'] = function () {
    var colors = ['#fde68a', '#bbf7d0', '#bfdbfe', '#fbcfe8', '#ddd6fe'];
    var st = load({ q: '', color: colors[0], notes: [ { id: '1', title: 'Weekend ideas', body: 'Farmers market, long walk, cook something new.', color: colors[1], pinned: true, updated: Date.now() - 86400000 }, { id: '2', title: 'Book list', body: 'Finish the novel, start a history book.', color: colors[2], pinned: false, updated: Date.now() } ] });
    var edit = null;
    function render() {
      var html = header();
      if (show('search')) html += '<input id="q" class="search" placeholder="Search notes…" value="' + h(st.q) + '">';
      var cur = edit ? st.notes.find(function (n) { return n.id === edit; }) : null;
      html += '<form id="nf" class="noteform"><input id="nti" placeholder="Title" maxlength="60" value="' + h(cur ? cur.title : '') + '"><textarea id="nbo" placeholder="Write a note…" rows="3">' + h(cur ? cur.body : '') + '</textarea><div class="row">';
      if (show('colors')) html += '<span class="colors">' + colors.map(function (c) { return '<button type="button" class="cdot' + ((cur ? cur.color : st.color) === c ? ' on' : '') + '" data-col="' + c + '" style="background:' + c + '" aria-label="Color"></button>'; }).join('') + '</span>';
      html += '<span class="grow"></span>' + (cur ? '<button type="button" class="btn ghost" id="cancel">Cancel</button>' : '') + '<button class="btn">' + (cur ? 'Save' : 'Add note') + '</button></div></form>';
      var list = st.notes.filter(function (n) { var q = st.q.toLowerCase(); return !q || (n.title + ' ' + n.body).toLowerCase().indexOf(q) >= 0; }).sort(function (a, b) { return (b.pinned - a.pinned) || (b.updated - a.updated); });
      html += '<div class="notes">' + (list.length ? list.map(function (n) { return '<article class="note" style="background:' + n.color + '" data-e="' + n.id + '"><b>' + (n.pinned ? '📌 ' : '') + h(n.title || 'Untitled') + '</b><p>' + h(n.body) + '</p><div class="row">' + (show('pin') ? '<button class="link dark" data-pin="' + n.id + '">' + (n.pinned ? 'Unpin' : 'Pin') + '</button>' : '') + '<span class="grow"></span><button class="link dark" data-d="' + n.id + '">Delete</button></div></article>'; }).join('') : '<p class="empty">No notes found</p>') + '</div>';
      root.innerHTML = html;
      var q = $('#q'); if (q) q.addEventListener('input', function (e) { st.q = e.target.value; var pos = e.target.selectionStart; render(); var nq = $('#q'); nq.focus(); nq.setSelectionRange(pos, pos); });
      on('[data-col]', 'click', function (e) { var c = e.currentTarget.dataset.col; if (cur) cur.color = c; else st.color = c; on('[data-col]', 'x', function () {}); $$('[data-col]').forEach(function (b) { b.classList.toggle('on', b.dataset.col === c); }); });
      $('#nf').addEventListener('submit', function (e) { e.preventDefault(); var t = $('#nti').value.trim(), b = $('#nbo').value.trim(); if (!t && !b) return; if (cur) { cur.title = t; cur.body = b; cur.updated = Date.now(); edit = null; } else { var sel = $('.cdot.on'); st.notes.push({ id: uid(), title: t, body: b, color: sel ? sel.dataset.col : st.color, pinned: false, updated: Date.now() }); } save(st); render(); });
      var cn = $('#cancel'); if (cn) cn.addEventListener('click', function () { edit = null; render(); });
      on('[data-pin]', 'click', function (e) { e.stopPropagation(); var n = st.notes.find(function (x) { return x.id === e.currentTarget.dataset.pin; }); n.pinned = !n.pinned; save(st); render(); });
      on('[data-d]', 'click', function (e) { e.stopPropagation(); st.notes = st.notes.filter(function (x) { return x.id !== e.currentTarget.dataset.d; }); if (edit === e.currentTarget.dataset.d) edit = null; save(st); render(); });
      on('.note', 'click', function (e) { edit = e.currentTarget.dataset.e; render(); $('#nti').focus(); });
    }
    render();
  };

  APPS['countdown'] = function () {
    var d1 = new Date(); d1.setDate(d1.getDate() + 24); var d2 = new Date(); d2.setDate(d2.getDate() + 75);
    var st = load({ events: [ { id: '1', name: 'Summer trip', date: todayKey(d1), created: Date.now() }, { id: '2', name: 'Big project deadline', date: todayKey(d2), created: Date.now() } ] });
    function render() {
      var now = Date.now();
      var html = header();
      if (show('form')) html += '<form class="row wrap" id="adde"><input id="en" placeholder="Event name" maxlength="40"><input id="ed" type="date"><button class="btn">Add</button></form>';
      var evs = st.events.slice().sort(function (a, b) { return a.date.localeCompare(b.date); });
      html += '<div class="events">' + evs.map(function (e) { var target = new Date(e.date + 'T00:00:00').getTime(); var diff = target - now; var past = diff <= 0; var s = Math.max(0, Math.floor(diff / 1000)); var days = Math.floor(s / 86400), hrs = Math.floor(s % 86400 / 3600), min = Math.floor(s % 3600 / 60), sec = s % 60; var total = Math.max(1, target - e.created); var prog = Math.min(100, Math.max(0, (now - e.created) / total * 100)); return '<div class="event"><div class="row"><b class="grow">' + h(e.name) + '</b><small class="muted">' + e.date + '</small><button class="x" data-d="' + e.id + '">×</button></div>' + (past ? '<div class="cd">🎉 It is here!</div>' : '<div class="cd"><span><b>' + days + '</b><small>days</small></span><span><b>' + hrs + '</b><small>hrs</small></span><span><b>' + min + '</b><small>min</small></span>' + (show('seconds') ? '<span><b>' + sec + '</b><small>sec</small></span>' : '') + '</div>') + (show('progress') ? '<div class="bar"><i style="width:' + prog.toFixed(1) + '%"></i></div>' : '') + '</div>'; }).join('') + '</div>';
      root.innerHTML = html;
      var f = $('#adde'); if (f) f.addEventListener('submit', function (e) { e.preventDefault(); var n = $('#en').value.trim(), d = $('#ed').value; if (!n || !d) return; st.events.push({ id: uid(), name: n, date: d, created: Date.now() }); save(st); render(); });
      on('[data-d]', 'click', function (e) { st.events = st.events.filter(function (x) { return x.id !== e.currentTarget.dataset.d; }); save(st); render(); });
    }
    render(); setInterval(render, 1000);
  };

  APPS['workout-log'] = function () {
    var st = load({ filter: 'all', entries: [ { id: '1', exercise: 'Squat', sets: 4, reps: 8, weight: 135, date: dayOffset(-2) }, { id: '2', exercise: 'Bench press', sets: 3, reps: 10, weight: 95, date: dayOffset(-2) }, { id: '3', exercise: 'Deadlift', sets: 3, reps: 5, weight: 185, date: dayOffset(-1) } ] });
    function render() {
      var vol = st.entries.reduce(function (s, e) { return s + e.sets * e.reps * e.weight; }, 0);
      var exs = Array.from(new Set(st.entries.map(function (e) { return e.exercise; })));
      var html = header();
      if (show('summary')) html += '<div class="cards"><div class="card"><small>Entries</small><b>' + st.entries.length + '</b></div><div class="card big"><small>Total volume (lb)</small><b>' + vol.toLocaleString('en-US') + '</b></div><div class="card"><small>Exercises</small><b>' + exs.length + '</b></div></div>';
      html += '<form class="row wrap" id="addw"><input id="wx" placeholder="Exercise" maxlength="40"><input id="ws" type="number" min="1" placeholder="Sets" value="3"><input id="wr" type="number" min="1" placeholder="Reps" value="10"><input id="ww" type="number" min="0" placeholder="Weight" value="50"><button class="btn">Log</button></form>';
      if (show('chart')) { var max = 1; var sums = exs.map(function (x) { var s = st.entries.filter(function (e) { return e.exercise === x; }).reduce(function (a, e) { return a + e.sets * e.reps * e.weight; }, 0); max = Math.max(max, s); return [x, s]; }); html += '<div class="bars">' + sums.map(function (p) { return '<div class="brow"><span>' + h(p[0]) + '</span><div class="btrack"><i style="width:' + p[1] / max * 100 + '%"></i></div><b>' + p[1].toLocaleString('en-US') + '</b></div>'; }).join('') + '</div>'; }
      if (show('history')) html += '<ul class="list">' + st.entries.slice().reverse().map(function (e) { return '<li class="item"><span class="grow"><b>' + h(e.exercise) + '</b> <small class="muted">' + e.date + '</small></span><span>' + e.sets + ' × ' + e.reps + ' @ ' + e.weight + ' lb</span><button class="x" data-d="' + e.id + '">×</button></li>'; }).join('') + '</ul>';
      root.innerHTML = html;
      $('#addw').addEventListener('submit', function (e) { e.preventDefault(); var x = $('#wx').value.trim(); if (!x) return; st.entries.push({ id: uid(), exercise: x, sets: Math.max(1, num($('#ws').value, 1)), reps: Math.max(1, num($('#wr').value, 1)), weight: Math.max(0, num($('#ww').value, 0)), date: todayKey() }); save(st); render(); });
      on('[data-d]', 'click', function (e) { st.entries = st.entries.filter(function (x) { return x.id !== e.currentTarget.dataset.d; }); save(st); render(); });
    }
    render();
  };

  APPS['mood-journal'] = function () {
    var moods = [ ['😞', 'Rough', 1], ['😕', 'Low', 2], ['😐', 'Okay', 3], ['🙂', 'Good', 4], ['😄', 'Great', 5] ];
    var st = load({ pick: 4, entries: [ { id: '1', date: dayOffset(-3), mood: 3, note: 'Busy but fine.' }, { id: '2', date: dayOffset(-2), mood: 4, note: 'Good walk after lunch.' }, { id: '3', date: dayOffset(-1), mood: 2, note: 'Tired.' } ] });
    function render() {
      var html = header('How are you feeling today?') + '<div class="moods">' + moods.map(function (m) { return '<button data-m="' + m[2] + '" class="' + (st.pick === m[2] ? 'on' : '') + '"><span>' + m[0] + '</span><small>' + m[1] + '</small></button>'; }).join('') + '</div>';
      if (show('note')) html += '<textarea id="mn" rows="2" placeholder="Add a short note (optional)"></textarea>';
      html += '<button class="btn wide" id="save">Save check-in</button>';
      if (show('trend') && st.entries.length) { html += '<div class="trend">' + st.entries.slice(-10).map(function (e) { return '<div class="tbar"><i style="height:' + e.mood * 20 + '%"></i><small>' + moods[e.mood - 1][0] + '</small></div>'; }).join('') + '</div>'; }
      if (show('entries')) html += '<ul class="list">' + st.entries.slice().reverse().map(function (e) { return '<li class="item"><span>' + moods[e.mood - 1][0] + '</span><span class="grow">' + h(e.note || moods[e.mood - 1][1]) + ' <small class="muted">' + e.date + '</small></span><button class="x" data-d="' + e.id + '">×</button></li>'; }).join('') + '</ul>';
      root.innerHTML = html;
      on('[data-m]', 'click', function (e) { st.pick = +e.currentTarget.dataset.m; render(); });
      $('#save').addEventListener('click', function () { var n = $('#mn') ? $('#mn').value.trim() : ''; st.entries.push({ id: uid(), date: todayKey(), mood: st.pick, note: n }); save(st); render(); toast('Saved'); });
      on('[data-d]', 'click', function (e) { st.entries = st.entries.filter(function (x) { return x.id !== e.currentTarget.dataset.d; }); save(st); render(); });
    }
    render();
  };

  APPS['random-picker'] = function () {
    var st = load({ options: ['Pizza', 'Tacos', 'Sushi', 'Salad', 'Burgers', 'Pasta'], history: [] });
    var result = '';
    var dice = 0;
    function render() {
      var html = header();
      html += '<div class="result" id="res">' + (result ? h(result) : '🎲 Tap pick!') + '</div><button class="btn wide" id="pick">Pick for me</button>';
      if (show('options')) html += '<form class="row" id="addo"><input id="no" placeholder="Add an option" maxlength="40"><button class="btn ghost">Add</button></form><div class="chips">' + st.options.map(function (o, i) { return '<span class="chip">' + h(o) + '<button data-d="' + i + '" aria-label="Remove">×</button></span>'; }).join('') + '</div>';
      if (show('dice')) html += '<div class="row center dice"><button class="btn ghost" id="roll">Roll a die</button><span class="die">' + (dice ? ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'][dice - 1] : '–') + '</span></div>';
      if (show('history') && st.history.length) html += '<h3 class="sub">Recent picks</h3><ul class="list">' + st.history.slice(-5).reverse().map(function (x) { return '<li class="item">' + h(x) + '</li>'; }).join('') + '</ul>';
      root.innerHTML = html;
      $('#pick').addEventListener('click', function () { if (!st.options.length) { result = 'Add some options first'; render(); return; } var n = 0; var iv = setInterval(function () { $('#res').textContent = st.options[Math.floor(Math.random() * st.options.length)]; if (++n > 10) { clearInterval(iv); result = st.options[Math.floor(Math.random() * st.options.length)]; st.history.push(result); save(st); render(); } }, 70); });
      var f = $('#addo'); if (f) f.addEventListener('submit', function (e) { e.preventDefault(); var v = $('#no').value.trim(); if (!v) return; st.options.push(v); save(st); render(); });
      on('[data-d]', 'click', function (e) { st.options.splice(+e.currentTarget.dataset.d, 1); save(st); render(); });
      var r = $('#roll'); if (r) r.addEventListener('click', function () { dice = 1 + Math.floor(Math.random() * 6); render(); });
    }
    render();
  };

  (APPS[SPEC.archetype] || APPS['todo-list'])();
})();
`;

const BASE_CSS = `
*{box-sizing:border-box}html,body{margin:0;min-height:100%}
body{font-family:var(--font);background:var(--bg);color:var(--fg);padding:var(--pad);transition:background .2s}
#app{max-width:560px;margin:0 auto;display:flex;flex-direction:column;gap:var(--gap)}
body.grid #app{max-width:920px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}
body.grid #app .hd{grid-column:1/-1}
@media (max-width:560px){body.grid #app{grid-template-columns:1fr}}
.hd{display:flex;gap:12px;align-items:center}.hd h1{margin:0;font-size:1.5rem}.hd p{margin:2px 0 0;color:var(--muted);font-size:.9rem}.ico{font-size:2rem}
button,input,select,textarea{font:inherit;color:inherit}
input,select,textarea{background:var(--surface2);border:1px solid var(--border);border-radius:calc(var(--radius) * .6);padding:.6em .75em;min-width:0}
input[type=range]{padding:0;accent-color:var(--accent);width:100%}
.btn{background:linear-gradient(135deg,var(--accent),var(--accent2));color:#fff;border:0;border-radius:calc(var(--radius) * .6);padding:.6em 1em;font-weight:700;cursor:pointer}
.btn.ghost{background:transparent;color:var(--fg);border:1px solid var(--border)}.btn.big{padding:.7em 1.4em;font-size:1.05rem}.btn.wide{width:100%}
.btn.ok{background:#10b981}.btn.warn{background:#f59e0b}
.link{background:none;border:0;color:var(--accent);cursor:pointer;font-size:.88rem;align-self:center}.link.dark{color:#1f2937}
.row{display:flex;gap:8px;align-items:center}.row.center{justify-content:center}.row.wrap{flex-wrap:wrap}.grow{flex:1}
.list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.item{display:flex;gap:10px;align-items:center;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:10px 12px;flex-wrap:wrap}
.item.done .grow{text-decoration:line-through;opacity:.55}
.check{width:26px;height:26px;border-radius:50%;border:2px solid var(--accent);background:transparent;cursor:pointer;color:#fff;font-weight:700}
.item.done .check{background:var(--accent)}
.x{background:none;border:0;color:var(--muted);font-size:1.2rem;cursor:pointer;padding:0 4px}
.tag{font-size:.75rem;background:var(--surface2);border-radius:999px;padding:.2em .6em;color:var(--muted)}
.pr-high{color:#ef4444}.pr-medium{color:#f59e0b}.pr-low{color:#10b981}
.week{display:flex;gap:3px}.week i{width:9px;height:9px;border-radius:3px;background:var(--surface2);display:inline-block}.week i.on{background:var(--accent)}
.stats{display:flex;gap:10px;align-items:center}.stat{flex:1;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:10px;text-align:center}.stat b{display:block;font-size:1.2rem}.stat small,small.muted,.muted{color:var(--muted)}
.ring{--p:0;width:72px;height:72px;border-radius:50%;background:conic-gradient(var(--accent) calc(var(--p)*1%),var(--surface2) 0);display:grid;place-items:center;position:relative}
.ring::before{content:"";position:absolute;inset:8px;border-radius:50%;background:var(--bg)}.ring span{position:relative;font-weight:700}
.fld{display:flex;flex-direction:column;gap:6px;font-size:.92rem;color:var(--muted)}
.money{display:flex;align-items:center;gap:6px;background:var(--surface2);border:1px solid var(--border);border-radius:calc(var(--radius) * .6);padding-left:.75em}.money input{border:0;background:none;flex:1;font-size:1.3rem;font-weight:700;color:var(--fg)}
.seg{display:flex;gap:6px;flex-wrap:wrap}.seg button{flex:1;background:var(--surface);border:1px solid var(--border);border-radius:calc(var(--radius) * .6);padding:.5em .7em;cursor:pointer}.seg button.on{background:var(--accent);border-color:var(--accent);color:#fff}.seg.small button{font-size:.82rem;padding:.4em .6em;flex:0 1 auto}
.stepper{display:flex;align-items:center;gap:14px}.stepper button{width:38px;height:38px;border-radius:50%;border:1px solid var(--border);background:var(--surface);cursor:pointer;font-size:1.2rem}.stepper b{font-size:1.3rem;min-width:2ch;text-align:center;color:var(--fg)}
.toggle{display:flex;gap:8px;align-items:center;font-size:.9rem}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.card{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:12px;text-align:center}.card.big{grid-column:1/-1;background:linear-gradient(135deg,var(--accent),var(--accent2));color:#fff;border:0}.card small{display:block;opacity:.8;font-size:.78rem}.card b{font-size:1.25rem}.card.big b{font-size:2rem}
.neg{color:#fecaca}.pos{color:inherit}
.timer{--p:0;width:230px;height:230px;margin:6px auto;border-radius:50%;background:conic-gradient(var(--accent) calc(var(--p)*1%),var(--surface2) 0);display:flex;flex-direction:column;align-items:center;justify-content:center;position:relative}
.timer::before{content:"";position:absolute;inset:14px;border-radius:50%;background:var(--bg)}.timer span,.timer small{position:relative}.timer span{font-size:3.2rem;font-weight:800;font-variant-numeric:tabular-nums}.timer small{color:var(--muted)}
.timer.noring{background:var(--surface);border:1px solid var(--border)}
.dots{display:flex;gap:8px;justify-content:center;align-items:center}.dots i{width:12px;height:12px;border-radius:50%;background:var(--surface2)}.dots i.on{background:var(--accent)}.dots small{color:var(--muted);margin-left:6px}
.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.grid3 label{display:flex;flex-direction:column;gap:4px;font-size:.8rem;color:var(--muted)}
.bar{height:8px;border-radius:999px;background:var(--surface2);overflow:hidden}.bar i{display:block;height:100%;background:linear-gradient(90deg,var(--accent),var(--accent2));transition:width .3s}
.flip{perspective:900px;height:210px;position:relative;cursor:pointer}.face{position:absolute;inset:0;border-radius:var(--radius);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;backface-visibility:hidden;transition:transform .45s;border:1px solid var(--border);padding:16px;text-align:center}
.face b{font-size:1.8rem}.face small{color:var(--muted)}.front{background:var(--surface)}.back{background:linear-gradient(135deg,var(--accent),var(--accent2));color:#fff;transform:rotateY(180deg)}.back small{color:rgba(255,255,255,.8)}
.flip.flipped .front{transform:rotateY(180deg)}.flip.flipped .back{transform:rotateY(360deg)}
.bars{display:flex;flex-direction:column;gap:6px}.brow{display:grid;grid-template-columns:90px 1fr 80px;gap:8px;align-items:center;font-size:.85rem}.brow b{text-align:right}.btrack{height:10px;background:var(--surface2);border-radius:999px;overflow:hidden}.btrack i{display:block;height:100%;background:linear-gradient(90deg,var(--accent),var(--accent2))}
.tbl{width:100%;border-collapse:collapse;background:var(--surface);border-radius:var(--radius);overflow:hidden}.tbl th,.tbl td{padding:9px 12px;border-bottom:1px solid var(--border);text-align:left}.tbl th{color:var(--muted);font-size:.8rem}
.glass{position:relative;width:150px;height:200px;margin:4px auto;border:4px solid var(--accent);border-top-width:2px;border-radius:10px 10px 30px 30px;overflow:hidden;background:var(--surface);display:grid;place-items:center}
.glass .fill{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(180deg,var(--accent2),var(--accent));opacity:.75;transition:height .35s}.glass span{position:relative;font-weight:800;font-size:1.3rem}
.center{text-align:center}
.hist,.trend{display:flex;gap:8px;align-items:flex-end;height:110px;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:10px}
.hbar,.tbar{flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:4px}.hbar i,.tbar i{display:block;width:100%;border-radius:6px 6px 2px 2px;background:linear-gradient(180deg,var(--accent2),var(--accent))}.hbar small,.tbar small{font-size:.7rem;color:var(--muted)}
.conv{display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:center}.conv label{display:flex;flex-direction:column;gap:6px;font-size:.85rem;color:var(--muted)}.conv output{font-size:1.4rem;font-weight:800;color:var(--fg);padding:.35em 0}
.search{width:100%}
.noteform{display:flex;flex-direction:column;gap:8px;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:12px}
.colors{display:flex;gap:6px}.cdot{width:24px;height:24px;border-radius:50%;border:2px solid transparent;cursor:pointer}.cdot.on{border-color:var(--fg)}
.notes{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px}.note{color:#1f2937;border-radius:var(--radius);padding:12px;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,.12)}.note p{margin:6px 0;font-size:.9rem;white-space:pre-wrap}.note .row{font-size:.8rem}
.events{display:flex;flex-direction:column;gap:10px}.event{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:12px;display:flex;flex-direction:column;gap:8px}
.cd{display:flex;gap:10px;justify-content:center}.cd span{background:var(--surface2);border-radius:calc(var(--radius) * .6);padding:8px 12px;min-width:64px;text-align:center}.cd b{display:block;font-size:1.6rem;font-variant-numeric:tabular-nums}.cd small{color:var(--muted)}
.moods{display:flex;gap:8px}.moods button{flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;background:var(--surface);border:2px solid var(--border);border-radius:var(--radius);padding:10px 4px;cursor:pointer}.moods button span{font-size:1.7rem}.moods button.on{border-color:var(--accent);background:var(--surface2)}
.result{font-size:1.8rem;font-weight:800;text-align:center;padding:26px 12px;border-radius:var(--radius);background:linear-gradient(135deg,var(--accent),var(--accent2));color:#fff}
.chips{display:flex;flex-wrap:wrap;gap:6px}.chip{background:var(--surface);border:1px solid var(--border);border-radius:999px;padding:.3em .4em .3em .8em;font-size:.88rem}.chip button{background:none;border:0;color:var(--muted);cursor:pointer}
.die{font-size:2.4rem}.sub{margin:4px 0 0;font-size:.95rem}.empty{color:var(--muted);text-align:center;padding:14px}
#toast{position:fixed;left:50%;bottom:18px;transform:translate(-50%,20px);background:var(--fg);color:var(--bg);padding:.5em 1em;border-radius:999px;opacity:0;transition:.2s;pointer-events:none;font-size:.88rem}#toast.show{opacity:1;transform:translate(-50%,0)}
`;

function themeVars(theme, themes) {
  const pal = (themes.palettes || []).find((p) => p.id === theme.palette) || (themes.palettes || [])[0] || { accent: "#6366f1", accent2: "#8b5cf6" };
  const font = (themes.fonts || []).find((f) => f.id === theme.font) || { stack: "system-ui, sans-serif" };
  const dark = theme.mode !== "light";
  const compact = theme.density === "compact";
  return {
    "--accent": pal.accent,
    "--accent2": pal.accent2,
    "--font": font.stack,
    "--radius": (Number(theme.radius) || 16) + "px",
    "--bg": dark ? "#0b1020" : "#f6f7fb",
    "--fg": dark ? "#e5e7eb" : "#111827",
    "--muted": dark ? "#94a3b8" : "#6b7280",
    "--surface": dark ? "#131a2e" : "#ffffff",
    "--surface2": dark ? "#1c2540" : "#eef0f6",
    "--border": dark ? "rgba(148,163,184,.18)" : "rgba(17,24,39,.10)",
    "--pad": compact ? "12px" : "20px",
    "--gap": compact ? "10px" : "16px",
  };
}

/** Build a complete standalone single-file HTML document for a spec. */
export function generateHtml(spec, data, options = {}) {
  const vars = themeVars(spec.theme || DEFAULT_THEME, data.themes || {});
  const cssVars = Object.entries(vars).map(([k, v]) => k + ":" + v).join(";");
  const bodyClass = spec.theme && spec.theme.layout === "grid" ? ' class="grid"' : "";
  const safeSpec = JSON.stringify(spec).replace(/</g, "\\u003c");
  return (
    "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n" +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    "<!-- Generated by PromptForge Studio (ClayFolks). Archetype: " + esc(spec.archetype) + " -->\n" +
    "<title>" + esc(spec.title) + "</title>\n<style>:root{" + cssVars + "}" + BASE_CSS + "</style>\n</head>\n<body" + bodyClass + ">\n" +
    '<main id="app"></main>\n<div id="toast" role="status"></div>\n' +
    "<script>window.__PF_SPEC__ = " + safeSpec + ";<\/script>\n<script>" + RUNTIME + "<\/script>\n</body>\n</html>\n"
  );
}

/** Convenience: prompt straight to { spec, html }. */
export function buildFromPrompt(prompt, data, options = {}) {
  const spec = parsePrompt(prompt, data, options);
  return { spec, html: generateHtml(spec, data, options) };
}
