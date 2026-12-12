// ---- Config ----
const PIXEL_SCALE = 3, PX = 2;             // each canvas pixel is shown PIXEL_SCALE times larger
const STROKE_COLOR = '#ffd84a';
const RUNE_RATIO = .42, HINT_RATIO = .55;  // relative to the sketchpad's shorter side
const DURATION_MS = 4000;                  // every animation, under 5 seconds
const CLOUD_POINTS = 32, MIN_GESTURE_POINTS = 10, MATCH_DISTANCE = 0.09;   // lower = stricter
const STROKE_PAUSE_MS = 800;              // pause this long after a stroke to finish the gesture
const OUTLINE = '#1a1a2e', HIGHLIGHT = '#ffffff';
const TEXT_SIZE = 14;
const MAX_WORDS_LENGTH = 60;               // longest incantation a player can type or save

let W, H, CX, CY;                          // full-screen canvas size and centre
const pad = {};                            // sketchpad rectangle in canvas units

// ---- Saved data (localStorage) and spellbook files ----
// A spellbook is { format, version, known, glyphs, words }
const STORE_KEY = 'spellcaster.v1';
const BOOK_FORMAT = 'dnd-spellcaster-spellbook';   // marks a file as one of our spellbooks
const BOOK_VERSION = 1;
const BOOK_FILENAME = 'spellbook.json';
const JSON_INDENT = 2;
const POINT_SIZE = 2;                              // a point is [x, y]

// Shape checks, so a damaged or hand-edited file cannot break the app
const isPoint = p => Array.isArray(p) && p.length === POINT_SIZE && p.every(Number.isFinite);
const isStroke = s => Array.isArray(s) && s.length > 0 && s.every(isPoint);
const isTemplate = t => Array.isArray(t) && t.length > 0 && (isStroke(t) || t.every(isStroke));

// Keep only what we understand: known spell names, valid glyphs, short text
function cleanBook(data) {
  const book = data && typeof data === 'object' ? data : {};
  const names = new Set(SPELLS.map(spell => spell.name));
  const pick = (obj, isValid) => Object.fromEntries(
    Object.entries(obj && typeof obj === 'object' ? obj : {}).filter(([name, value]) => names.has(name) && isValid(value)));
  return {
    known: (Array.isArray(book.known) ? book.known : []).filter(name => names.has(name)),
    glyphs: pick(book.glyphs, g => Array.isArray(g) && g.length > 0 && g.every(isTemplate)),
    words: pick(book.words, w => typeof w === 'string' && w.trim() && w.length <= MAX_WORDS_LENGTH),
  };
}

function loadSaved() {
  try { return cleanBook(JSON.parse(localStorage.getItem(STORE_KEY))); }
  catch { return cleanBook({}); }
}

const saved = loadSaved();

const currentBook = () => ({
  format: BOOK_FORMAT, version: BOOK_VERSION,
  known: [...state.known], glyphs: state.glyphs, words: state.words,
});

function saveProgress() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(currentBook())); }
  catch { /* storage unavailable: the app still works, it just will not remember */ }
}

// Export: download the spellbook as a file
function downloadBook() {
  const blob = new Blob([JSON.stringify(currentBook(), null, JSON_INDENT)], { type: 'application/json' });
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: BOOK_FILENAME });
  link.click();
  URL.revokeObjectURL(link.href);
}

// Import: read a file and return a cleaned spellbook (rejects if it is not one)
function readBook(file) {
  return file.text().then(text => {
    const data = JSON.parse(text);
    if (data.format !== BOOK_FORMAT) throw new Error('not a spellbook');
    return cleanBook(data);
  });
}

const state = {
  spell: null, open: false, closed: new Set(), done: {}, offered: new Set(), anim: null,
  owned: new Set(['feather', 'incense', 'petals', 'cricket', 'sand']),
  strokes: [], stroke: [], drawing: false, settled: false, timer: null,   // the gesture being drawn
  recording: null,                          // { gestures: [] } while drawing a custom glyph
  editing: false, levelFilter: 'all',
  known: new Set(saved.known),        // spells the player picked
  glyphs: saved.glyphs,               // custom glyphs: spell name -> two templates
  words: saved.words,                 // custom incantations: spell name -> text
};

const $ = id => document.getElementById(id);
const needs = c => state.spell && state.spell.comps.includes(c);
const hasMaterials = (spell, set) => spell.mats.every(group => group.some(id => set.has(id)));
const materialText = spell => spell.mats.map(g => g.map(id => ITEMS[id].name).join(' / ')).join(' + ');
const missing = () => [...'SVM'].filter(c => needs(c) && !state.done[c]);
const ready = () => state.spell && !state.anim && missing().length === 0;

// ---- $P point-cloud recognizer (multi-stroke) ----
// A gesture is a list of strokes; a stroke is a list of [x, y] points.
const strokesOf = glyph => Array.isArray(glyph[0][0]) ? glyph : [glyph];   // one stroke or several
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const pathLength = pts => pts.slice(1).reduce((sum, p, i) => sum + dist(p, pts[i]), 0);

// Resample all strokes together into n points, each tagged with its stroke number
function resample(strokes, n) {
  const pts = strokes.flatMap((s, id) => s.map(p => [p[0], p[1], id]));
  const step = strokes.reduce((sum, s) => sum + pathLength(s), 0) / (n - 1);
  const out = [pts[0]];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    if (pts[i][2] !== pts[i - 1][2]) continue;          // lifting the pen adds no length
    const d = dist(pts[i - 1], pts[i]);
    if (d > 0 && acc + d >= step) {
      const t = (step - acc) / d;
      out.push([pts[i - 1][0] + t * (pts[i][0] - pts[i - 1][0]), pts[i - 1][1] + t * (pts[i][1] - pts[i - 1][1]), pts[i][2]]);
      pts.splice(i, 0, out[out.length - 1]);
      acc = 0;
    } else acc += d;
  }
  while (out.length < n) out.push(pts[pts.length - 1]);
  return out.slice(0, n);
}

// Centre on the origin and scale the longest side to 1
function normalize(pts) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) || 1;
  const cx = xs.reduce((a, b) => a + b) / pts.length, cy = ys.reduce((a, b) => a + b) / pts.length;
  return pts.map(p => [(p[0] - cx) / size, (p[1] - cy) / size, p[2]]);
}

const prepare = strokes => normalize(resample(strokes, CLOUD_POINTS));

// Pair each point of a with the nearest unused point of b, starting at index `start`.
// Points matched first weigh more, so a good match early counts for more.
function weightedMatch(a, b, start) {
  const n = a.length, used = new Array(n).fill(false);
  let sum = 0;
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n;
    let best = Infinity, index = 0;
    b.forEach((q, j) => { if (!used[j] && dist(a[i], q) < best) { best = dist(a[i], q); index = j; } });
    used[index] = true;
    sum += (1 - k / n) * best;
  }
  return sum;
}

// Average distance per point between two clouds (0 = identical)
function cloudDistance(a, b) {
  const n = a.length, step = Math.floor(Math.sqrt(n));
  let best = Infinity;
  for (let i = 0; i < n; i += step) best = Math.min(best, weightedMatch(a, b, i), weightedMatch(b, a, i));
  return best / ((n + 1) / 2);
}

const matchesGlyph = (strokes, glyph) => cloudDistance(prepare(strokes), prepare(strokesOf(glyph))) < MATCH_DISTANCE;

const glyphsFor = spell => state.glyphs[spell.name] || [GLYPHS[spell.glyph]];
const wordsFor = spell => state.words[spell.name] || spell.words;

// ---- Casting flow ----
function clearDrawing() {
  clearTimeout(state.timer);
  Object.assign(state, { strokes: [], stroke: [], drawing: false, settled: false });
}

const setNote = text => { $('note').textContent = text; };

function resetCast() {
  state.done = {}; state.offered.clear(); clearDrawing();
  $('typed').value = '';
  renderStatus(); renderInventory();
}

function selectSpell(spell) {
  state.spell = spell;
  state.open = true;
  state.recording = null;
  setNote('');
  resetCast();
  renderSpells();
}

function offerItem(id) {
  if (!needs('M') || state.anim || !state.owned.has(id)) return;
  state.offered.has(id) ? state.offered.delete(id) : state.offered.add(id);
  state.done.M = state.spell.mats.every(group => group.some(g => state.offered.has(g)));
  renderInventory(); renderStatus();
}

// Any typed text counts as the verbal component
function onType() {
  if (!needs('V') || state.anim) return;
  state.done.V = $('typed').value.trim().length > 0;
  renderStatus();
}

function cast() {
  if (!ready()) return;
  state.anim = { key: state.spell.anim, start: millis(), words: $('typed').value.trim() };
  setNote(`${state.spell.name}!`);
  renderStatus();
}

// ---- Custom glyphs: draw twice, saved in localStorage ----
// Store a gesture as a small, normalised point cloud grouped back into strokes
function toTemplate(strokes) {
  const groups = [];
  prepare(strokes).forEach(([x, y, id]) => (groups[id] = groups[id] || []).push([+x.toFixed(3), +y.toFixed(3)]));
  return groups.filter(Boolean);
}

function toggleRecording() {
  if (!state.spell || !needs('S') || state.anim) return;
  state.recording = state.recording ? null : { gestures: [] };
  clearDrawing(); state.done.S = false;
  setNote(state.recording ? 'Draw your glyph (1 of 2). Pause when finished.' : '');
  renderStatus();
}

function recordGesture() {
  const gestures = state.recording.gestures;
  gestures.push(state.strokes);
  if (gestures.length === 1) return setNote('Now draw it once more (2 of 2).');
  if (matchesGlyph(gestures[1], gestures[0])) {
    state.glyphs[state.spell.name] = gestures.map(toTemplate);
    state.recording = null;
    clearDrawing();
    saveProgress(); renderSpells();
    setNote('Custom glyph saved. Draw it to cast.');
  } else {
    state.recording.gestures = [];
    setNote('The two drawings differ too much. Start again (1 of 2).');
  }
}

function resetGlyph() {
  if (!state.spell) return;
  delete state.glyphs[state.spell.name];
  state.recording = null; clearDrawing(); state.done.S = false;
  saveProgress(); renderSpells(); renderStatus();
  setNote('Default glyph restored.');
}

// Runs after the player pauses: all strokes so far count as one gesture
function finishGesture() {
  if (!state.spell || state.anim || !state.strokes.length) return;
  if (state.strokes.flat().length < MIN_GESTURE_POINTS) { clearDrawing(); return setNote('Too short. Draw it again.'); }
  state.settled = true;
  if (state.recording) recordGesture();
  else {
    state.done.S = glyphsFor(state.spell).some(g => matchesGlyph(state.strokes, g));
    setNote(state.done.S ? 'Gesture accepted.' : 'Gesture not recognised. Draw it again.');
    if (!state.done.S) clearDrawing();
  }
  renderStatus();
}

// ---- Custom incantations ----
function saveWords() {
  const text = $('typed').value.trim();
  if (!state.spell || state.anim) return;
  if (!text) return setNote('Type your words first, then save them.');
  state.words[state.spell.name] = text;
  saveProgress(); renderSpells(); renderStatus();
  setNote('Incantation saved.');
}

function resetWords() {
  if (!state.spell) return;
  delete state.words[state.spell.name];
  saveProgress(); renderSpells(); renderStatus();
  setNote('Default incantation restored.');
}

// ---- Spellbook import ----
function applyBook(book) {
  Object.assign(state, { known: new Set(book.known), glyphs: book.glyphs, words: book.words, spell: null, recording: null });
  resetCast();
  saveProgress(); renderPicker(); renderSpells();
}

function importBook(e) {
  const file = e.target.files[0];
  e.target.value = '';                             // allows importing the same file again
  if (!file) return;
  readBook(file)
    .then(applyBook)
    .then(() => setNote('Spellbook imported.'))
    .catch(() => setNote('That file is not a valid spellbook.'));
}

// ---- Spell picker: filter by level, tick the spells you know ----
function renderPicker() {
  $('picker').hidden = !state.editing;
  $('editSpells').textContent = state.editing ? 'Done' : 'Choose spells';
  const list = $('pickList');
  list.innerHTML = '';
  SPELLS.filter(s => state.levelFilter === 'all' || String(s.level) === state.levelFilter).forEach(spell => {
    const label = document.createElement('label');
    const box = Object.assign(document.createElement('input'), { type: 'checkbox', checked: state.known.has(spell.name) });
    box.onchange = () => togglePicked(spell, box.checked);
    label.append(box, ` ${spell.name}`);
    list.appendChild(label);
  });
}

function togglePicked(spell, picked) {
  picked ? state.known.add(spell.name) : state.known.delete(spell.name);
  if (!picked && state.spell === spell) { state.spell = null; state.recording = null; resetCast(); }
  saveProgress();
  renderSpells();
}

function setupPicker() {
  const levels = [...new Set(SPELLS.map(s => s.level))].sort();
  $('levelFilter').innerHTML = '<option value="all">All levels</option>' +
    levels.map(l => `<option value="${l}">${levelName(l)}</option>`).join('');
  $('levelFilter').onchange = e => { state.levelFilter = e.target.value; renderPicker(); };
  $('editSpells').onclick = () => { state.editing = !state.editing; renderPicker(); };
  state.editing = state.known.size === 0;     // first visit: start by choosing spells
}

// ---- UI ----
const esc = text => String(text).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);   // player text goes through innerHTML
const LEVEL_NAMES = ['Cantrips', '1st level', '2nd level', '3rd level'];
const levelName = n => LEVEL_NAMES[n] || `${n}th level`;
const COMPONENT_NAMES = { S: 'somatic', V: 'verbal', M: 'material' };

// Expandable official description
function infoHtml(s) {
  const tags = [s.school, s.ritual && 'Ritual', s.concentration && 'Concentration'].filter(Boolean).join(' · ');
  const extra = [...s.comps].filter(c => !s.components.includes(c)).map(c => COMPONENT_NAMES[c]);
  const material = s.material ? ` (${s.material})` : '';
  return `<div class="info"><em>${levelName(s.level)} · ${tags}</em>
    <p>Casting time: ${s.time}<br>Range: ${s.range}<br>Components: ${s.components.join(', ')}${material}<br>Duration: ${s.duration}</p>
    ${s.desc.map(p => `<p>${p}</p>`).join('')}
    ${s.higher ? `<p><b>At higher levels.</b> ${s.higher}</p>` : ''}
    ${extra.length ? `<p><small>This game also asks for: ${extra.join(', ')}.</small></p>` : ''}</div>`;
}

function clickSpell(spell) {
  if (state.anim) return;
  if (spell !== state.spell) return selectSpell(spell);
  state.open = !state.open;
  renderSpells();
}

function renderSpells() {
  const list = $('spells');
  list.innerHTML = '';
  const mine = SPELLS.filter(s => state.known.has(s.name));
  if (!mine.length) list.innerHTML = '<small>Your tome is empty. Choose spells to add.</small>';
  [...new Set(mine.map(s => s.level))].sort().forEach(level => {
    const group = document.createElement('details');
    group.open = !state.closed.has(level);
    group.innerHTML = `<summary>${levelName(level)}</summary>`;
    group.ontoggle = () => group.open ? state.closed.delete(level) : state.closed.add(level);
    const ul = document.createElement('ul');
    mine.filter(s => s.level === level).forEach(spell => {
      const li = document.createElement('li');
      li.className = (spell === state.spell ? 'sel ' : '') + (hasMaterials(spell, state.owned) ? '' : 'locked');
      li.innerHTML = `<span class="comps">${[...spell.comps].join(' ')}</span><b>${spell.name}</b><br><i>${esc(wordsFor(spell))}</i>` +
        (spell.mats.length ? `<small>${materialText(spell)}</small>` : '') +
        (state.glyphs[spell.name] ? '<small>Custom glyph</small>' : '') +
        (spell === state.spell && state.open ? infoHtml(spell) : '');
      li.onclick = () => clickSpell(spell);
      ul.appendChild(li);
    });
    group.appendChild(ul);
    list.appendChild(group);
  });
}

const spritePalette = item => ({ 1: item.color, 2: OUTLINE, 3: HIGHLIGHT });

function icon(item) {
  const c = document.createElement('canvas');
  c.width = c.height = 8;
  const g = c.getContext('2d');
  const palette = spritePalette(item);
  SPRITES[item.shape].forEach((row, y) => [...row].forEach((ch, x) => {
    if (palette[ch]) { g.fillStyle = palette[ch]; g.fillRect(x, y, 1, 1); }
  }));
  return c;
}

function renderInventory() {
  const list = $('items');
  list.innerHTML = '';
  Object.values(ITEMS).forEach(item => {
    const li = document.createElement('li');
    const owned = state.owned.has(item.id);
    li.className = (owned ? '' : 'missing ') + (state.offered.has(item.id) ? 'offered' : '');
    const box = Object.assign(document.createElement('input'), { type: 'checkbox', checked: owned });
    box.onclick = e => e.stopPropagation();
    box.onchange = () => {
      box.checked ? state.owned.add(item.id) : (state.owned.delete(item.id), state.offered.delete(item.id));
      if (state.spell) state.done.M = needs('M') && state.spell.mats.every(g => g.some(id => state.offered.has(id)));
      renderInventory(); renderSpells(); renderStatus();
    };
    li.append(box, icon(item), item.name);
    li.onclick = () => offerItem(item.id);
    list.appendChild(li);
  });
}

function renderStatus() {
  [...'SVM'].forEach(c => {
    $('chip' + c).className = 'chip' + (!state.spell || !needs(c) ? ' na' : state.done[c] ? ' ok' : '');
  });
  const s = state.spell;
  const custom = !!s && !!state.glyphs[s.name];
  $('drawGlyph').disabled = !s || !needs('S') || !!state.anim;
  $('drawGlyph').textContent = state.recording ? 'Cancel drawing' : custom ? 'Redraw my glyph' : 'Draw my own glyph';
  $('resetGlyph').disabled = !custom || !!state.anim;
  $('typed').placeholder = s ? `Say: "${wordsFor(s)}"` : 'Type your incantation';
  $('saveWords').disabled = !s || !!state.anim;
  $('resetWords').disabled = !s || !state.words[s.name] || !!state.anim;
  $('cast').disabled = !ready();
  $('cast').classList.toggle('ready', !!ready());
  $('msg').textContent = !s ? 'Pick a spell from the tome.'
    : !hasMaterials(s, state.owned) ? `${s.name} needs: ${materialText(s)}. Tick it in your inventory.`
    : `${s.name}: complete each lit component, then cast.`;
}

// ---- Drawing helpers ----
const px = (x, y, size = PX) => rect(Math.floor(x / PX) * PX, Math.floor(y / PX) * PX, size, size);
const ease = t => t * t * (3 - 2 * t);
const envelope = t => Math.min(1, t * 5, (1 - t) * 5);          // fade in and out
const rgba = (hex, a) => { const c = color(hex); c.setAlpha(255 * a); return c; };
const hash = n => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };

function ring(cx, cy, r, size = PX) {
  for (let a = 0; a < TAU; a += 1 / Math.max(r, 1)) px(cx + Math.cos(a) * r, cy + Math.sin(a) * r, size);
}

function drawSprite(rows, palette, x, y, scale, angle = 0) {
  push();
  translate(x, y);
  rotate(angle);
  rows.forEach((row, j) => [...row].forEach((ch, i) => {
    if (!palette[ch]) return;
    fill(palette[ch]);
    rect((i - row.length / 2) * scale, (j - rows.length / 2) * scale, scale, scale);
  }));
  pop();
}

function drawZ(x, y, steps) {
  for (let i = 0; i <= steps; i++) {
    px(x + i * PX, y); px(x + (steps - i) * PX, y + i * PX); px(x + i * PX, y + steps * PX);
  }
}

// ---- Spell animations: each draws one frame for progress t (0..1) ----
const ANIMATIONS = {
  // Fog of coarse pixels sharpens into a clear magic pattern
  detect(t) {
    const cell = Math.max(PX * 2, Math.round(lerp(48, PX * 2, ease(t))));
    const alpha = Math.min(1, (1 - t) * 4);
    for (let y = 0; y < H; y += cell) for (let x = 0; x < W; x += cell) {
      const dx = x + cell / 2 - CX, dy = y + cell / 2 - CY;
      const v = Math.sin(Math.hypot(dx, dy) * .15) + Math.sin(Math.atan2(dy, dx) * 6 + Math.hypot(dx, dy) * .04);
      if (v > .6) fill(rgba('#6ad0ff', .9 * alpha)); else if (v > -.2) fill(rgba('#3a3a8f', .6 * alpha)); else continue;
      rect(x, y, cell, cell);
    }
  },

  // Blinking blue frames around the screen
  armor(t) {
    const blink = Math.floor(t * 24);
    for (let i = 0; i < 4; i++) {
      if ((blink + i) % 2) continue;
      const m = i * 7 + PX;
      fill(rgba('#4ab0ff', envelope(t)));
      rect(m, m, W - 2 * m, PX); rect(m, H - m - PX, W - 2 * m, PX);
      rect(m, m, PX, H - 2 * m); rect(W - m - PX, m, PX, H - 2 * m);
    }
  },

  // Three missiles fly in, then burst with a ")" shock ring
  missile(t) {
    const flight = .4, stagger = .12, target = W * .78;
    [-1, 0, 1].forEach((k, i) => {
      const local = (t - i * stagger) / flight;
      if (local < 0) return;
      const ty = CY + k * 20;
      if (local < 1) {
        const x = lerp(10, target, ease(local)), y = lerp(CY + k * 45, ty, ease(local));
        for (let s = 0; s < 8; s++) { fill(rgba('#c08aff', 1 - s / 8)); px(x - s * 4, y, PX * 2); }
        fill('#ffffff'); px(x, y, PX * 3);
        return;
      }
      const a = (local - 1) * flight / .45;
      if (a > 1) return;
      fill(rgba('#ffffff', 1 - a));
      for (let ang = -1; ang <= 1; ang += .1) px(target + Math.cos(ang) * a * 40, ty + Math.sin(ang) * a * 40, PX);
      for (let s = 0; s < 8; s++) px(target + Math.cos(s / 8 * TAU) * a * 30, ty + Math.sin(s / 8 * TAU) * a * 30);
    });
  },

  // Night sky: twinkling stars, a crescent moon, rising Zs, a shooting star
  sleep(t) {
    const e = envelope(t);
    fill(rgba('#0a0a2a', .85 * e)); rect(0, 0, W, H);
    for (let i = 0; i < 60; i++) {
      fill(rgba('#ffffff', (.5 + .5 * Math.sin(t * 30 + i)) * e));
      px(hash(i) * W, hash(i + 100) * H * .8, i % 7 ? PX : PX * 2);
    }
    const mx = W * .78, my = H * .25, r = 22;
    fill(rgba('#ffeeaa', e));
    for (let y = -r; y <= r; y += PX) for (let x = -r; x <= r; x += PX)
      if (Math.hypot(x, y) < r && Math.hypot(x - 9, y + 4) > r - 3) px(mx + x, my + y);
    [0, 1, 2].forEach(k => {
      const p = (t * 2 + k / 3) % 1;
      fill(rgba('#cfd8ff', (1 - p) * e));
      drawZ(CX - 30 + k * 18 + Math.sin(p * 6) * 4, CY + 30 - p * 80, 3 + k * 2);
    });
    const s = (t * 1.5) % 1;
    for (let i = 0; i < 8; i++) { fill(rgba('#ffffff', (1 - i / 8) * e)); px(lerp(W, 0, s) + i * 4, lerp(0, H * .5, s) - i * 2); }
  },

  // Purple lightning strikes in from every edge
  thunder(t) {
    const e = envelope(t);
    fill(rgba('#8a3aff', .25 * e * (.5 + .5 * Math.sin(t * 60)))); rect(0, 0, W, H);
    randomSeed(Math.floor(t * 16));
    for (let b = 0; b < 12; b++) {
      const side = b % 4;
      let x = side === 1 ? W : side === 3 ? 0 : random(W), y = side === 0 ? 0 : side === 2 ? H : random(H);
      const len = Math.hypot(CX - x, CY - y), dx = (CX - x) / len, dy = (CY - y) / len;
      for (let s = 0; s < random(12, 20); s++) {
        x += dx * 4 + random(-4, 4); y += dy * 4 + random(-4, 4);
        fill(rgba('#c58aff', e)); px(x, y, PX * 2);
        fill(rgba('#ffffff', e)); px(x, y);
      }
    }
    fill(rgba('#c58aff', 1 - t)); ring(CX, CY, t * W * .7, PX * 2);
  },

};

// ---- Sketchpad (a box in the page; drawn on the full-screen canvas) ----
function updatePad() {
  const r = $('pad').getBoundingClientRect();
  Object.assign(pad, { x: r.left / PIXEL_SCALE, y: r.top / PIXEL_SCALE, w: r.width / PIXEL_SCALE, h: r.height / PIXEL_SCALE });
  Object.assign(pad, { cx: pad.x + pad.w / 2, cy: pad.y + pad.h / 2, size: Math.min(pad.w, pad.h) });
}

function drawRune() {
  const r = pad.size * RUNE_RATIO;
  fill(60, 50, 100);
  for (let a = 0; a < TAU; a += 1 / r) px(pad.cx + Math.cos(a) * r, pad.cy + Math.sin(a) * r);
}

// The glyph hint is always shown until the gesture is accepted
function drawHint() {
  if (!state.spell || !needs('S') || state.done.S || state.recording) return;
  const g = prepare(strokesOf(glyphsFor(state.spell)[0]));
  fill(255, 255, 255, 80);
  g.forEach((p, i) => i % 2 === 0 && px(pad.cx + p[0] * pad.size * HINT_RATIO, pad.cy + p[1] * pad.size * HINT_RATIO));
}

function drawStroke() {
  fill(STROKE_COLOR);
  [...state.strokes, state.stroke].forEach(s => s.forEach(p => px(p[0], p[1], PX * 2)));
}

// The typed incantation appears with the animation
function drawSpellText(t) {
  const e = envelope(t);
  textFont('monospace'); textStyle(BOLD); textAlign(CENTER, CENTER); textSize(TEXT_SIZE);
  fill(rgba('#000000', e)); text(state.anim.words, W * .1 + 1, H * .75 + 1, W * .8, H * .2);
  fill(rgba('#ffffff', e)); text(state.anim.words, W * .1, H * .75, W * .8, H * .2);
}

// ---- p5 lifecycle ----
function fit() {
  W = Math.ceil(windowWidth / PIXEL_SCALE); H = Math.ceil(windowHeight / PIXEL_SCALE);
  CX = W / 2; CY = H / 2;
  resizeCanvas(W, H);
}

function windowResized() { fit(); }

function setup() {
  createCanvas(1, 1).id('fx');
  pixelDensity(1);
  fit();
  $('typed').oninput = onType;
  $('typed').onkeydown = e => { if (e.key === 'Enter') cast(); };
  $('cast').onclick = cast;
  $('drawGlyph').onclick = toggleRecording;
  $('resetGlyph').onclick = resetGlyph;
  $('saveWords').onclick = saveWords;
  $('resetWords').onclick = resetWords;
  $('typed').maxLength = MAX_WORDS_LENGTH;
  $('exportBook').onclick = downloadBook;
  $('importBook').onclick = () => $('importFile').click();
  $('importFile').onchange = importBook;
  setupPicker();
  renderPicker(); renderSpells(); renderInventory(); renderStatus();
}

function draw() {
  clear();
  noStroke();
  updatePad();
  drawRune();
  drawHint();
  drawStroke();
  if (!state.anim) return;
  const t = (millis() - state.anim.start) / DURATION_MS;
  if (t >= 1) { state.anim = null; resetCast(); return; }
  ANIMATIONS[state.anim.key](t);
  drawSpellText(t);
}

// Mouse events also fire for touch in p5
const inPad = () => mouseX >= pad.x && mouseX < pad.x + pad.w && mouseY >= pad.y && mouseY < pad.y + pad.h;
const canDraw = () => state.spell && (state.recording || needs('S')) && !state.anim && inPad();

function mousePressed() {
  if (!canDraw()) return;
  clearTimeout(state.timer);                       // still drawing the same gesture
  if (state.settled) {                             // otherwise start a fresh gesture
    state.strokes = []; state.settled = false;
    if (!state.recording) { state.done.S = false; renderStatus(); }
  }
  state.drawing = true;
  state.stroke = [[mouseX, mouseY]];
}

function mouseDragged() {
  if (state.drawing) state.stroke.push([mouseX, mouseY]);
}

function mouseReleased() {
  if (!state.drawing) return;
  state.drawing = false;
  state.strokes.push(state.stroke);
  state.stroke = [];
  state.timer = setTimeout(finishGesture, STROKE_PAUSE_MS);
}
