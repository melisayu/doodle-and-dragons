// ---- Config ----
const PIXEL_SCALE = 3, PX = 2;             // each canvas pixel is shown PIXEL_SCALE times larger
const STROKE_COLOR = '#ffd84a';
const RUNE_RATIO = .42, HINT_RATIO = .55;  // relative to the sketchpad's shorter side
const DURATION_MS = 4000;                  // every animation, under 5 seconds
const RESAMPLE_POINTS = 48, MIN_STROKE_POINTS = 10, MATCH_DISTANCE = 0.25;
const OUTLINE = '#1a1a2e', HIGHLIGHT = '#ffffff';
const TEXT_SIZE = 14;

let W, H, CX, CY;                          // full-screen canvas size and centre
const pad = {};                            // sketchpad rectangle in canvas units

// ---- Saved data (localStorage) ----
const STORE_KEY = 'spellcaster.v1';
const loadSaved = () => { try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; } };
const saved = loadSaved();

function saveProgress() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify({ known: [...state.known], glyphs: state.glyphs })); }
  catch { /* storage unavailable: the app still works, it just won't remember */ }
}

const state = {
  spell: null, open: false, closed: new Set(), done: {}, offered: new Set(), anim: null,
  owned: new Set(['feather', 'incense', 'petals', 'cricket', 'sand']),
  stroke: [], drawing: false,
  recording: null,                          // { strokes: [] } while drawing a custom glyph
  editing: false, levelFilter: 'all',
  known: new Set(saved.known || []),        // spells the player picked
  glyphs: saved.glyphs || {},               // custom glyphs: spell name -> two templates
};

const $ = id => document.getElementById(id);
const needs = c => state.spell && state.spell.comps.includes(c);
const hasMaterials = (spell, set) => spell.mats.every(group => group.some(id => set.has(id)));
const materialText = spell => spell.mats.map(g => g.map(id => ITEMS[id].name).join(' / ')).join(' + ');
const missing = () => [...'SVM'].filter(c => needs(c) && !state.done[c]);
const ready = () => state.spell && !state.anim && missing().length === 0;

// ---- $1-style gesture recognizer ----
const pathLength = pts => pts.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);

function resample(input, n) {
  const pts = input.map(p => p.slice());
  const step = pathLength(pts) / (n - 1);
  const out = [pts[0]];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (d > 0 && acc + d >= step) {
      const t = (step - acc) / d;
      const q = [pts[i - 1][0] + t * (pts[i][0] - pts[i - 1][0]), pts[i - 1][1] + t * (pts[i][1] - pts[i - 1][1])];
      out.push(q);
      pts.splice(i, 0, q);
      acc = 0;
    } else acc += d;
  }
  while (out.length < n) out.push(pts[pts.length - 1]);
  return out;
}

// Centre on the origin and scale the longest side to 1
function normalize(pts) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) || 1;
  const cx = xs.reduce((a, b) => a + b) / pts.length, cy = ys.reduce((a, b) => a + b) / pts.length;
  return pts.map(p => [(p[0] - cx) / size, (p[1] - cy) / size]);
}

const avgDistance = (a, b) => a.reduce((sum, p, i) => sum + Math.hypot(p[0] - b[i][0], p[1] - b[i][1]), 0) / a.length;

// Closed shapes can be started anywhere, and any shape can be drawn backwards
function glyphVariants(glyph) {
  const g = normalize(resample(glyph, RESAMPLE_POINTS));
  const closed = Math.hypot(g[0][0] - g[g.length - 1][0], g[0][1] - g[g.length - 1][1]) < 0.2;
  const shifts = closed ? [...g.keys()] : [0];
  return [g, [...g].reverse()].flatMap(path => shifts.map(s => [...path.slice(s), ...path.slice(0, s)]));
}

function matchesGlyph(stroke, glyph) {
  const s = normalize(resample(stroke, RESAMPLE_POINTS));
  return glyphVariants(glyph).some(v => avgDistance(s, v) < MATCH_DISTANCE);
}

const glyphsFor = spell => state.glyphs[spell.name] || [GLYPHS[spell.glyph]];

// ---- Casting flow ----
const setNote = text => { $('note').textContent = text; };

function resetCast() {
  state.done = {}; state.offered.clear(); state.stroke = []; state.drawing = false;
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
const toTemplate = stroke => normalize(resample(stroke, RESAMPLE_POINTS)).map(p => p.map(v => +v.toFixed(3)));

function toggleRecording() {
  if (!state.spell || !needs('S') || state.anim) return;
  state.recording = state.recording ? null : { strokes: [] };
  state.stroke = []; state.done.S = false;
  setNote(state.recording ? 'Draw your glyph (1 of 2).' : '');
  renderStatus();
}

function recordStroke() {
  const strokes = state.recording.strokes;
  if (state.stroke.length < MIN_STROKE_POINTS) { state.stroke = []; return setNote('Too short. Draw it again.'); }
  strokes.push(state.stroke.map(p => p.slice()));
  if (strokes.length === 1) return setNote('Now draw it once more (2 of 2).');
  if (matchesGlyph(strokes[1], strokes[0])) {
    state.glyphs[state.spell.name] = strokes.map(toTemplate);
    state.recording = null; state.stroke = [];
    saveProgress(); renderSpells();
    setNote('Custom glyph saved. Draw it to cast.');
  } else {
    state.recording.strokes = [];
    setNote('The two drawings differ too much. Start again (1 of 2).');
  }
}

function resetGlyph() {
  if (!state.spell) return;
  delete state.glyphs[state.spell.name];
  state.recording = null; state.stroke = []; state.done.S = false;
  saveProgress(); renderSpells(); renderStatus();
  setNote('Default glyph restored.');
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
      li.innerHTML = `<span class="comps">${[...spell.comps].join(' ')}</span><b>${spell.name}</b><br><i>${spell.words}</i>` +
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
  const g = normalize(resample(glyphsFor(state.spell)[0], RESAMPLE_POINTS));
  fill(255, 255, 255, 80);
  g.forEach((p, i) => i % 2 === 0 && px(pad.cx + p[0] * pad.size * HINT_RATIO, pad.cy + p[1] * pad.size * HINT_RATIO));
}

function drawStroke() {
  fill(STROKE_COLOR);
  state.stroke.forEach(p => px(p[0], p[1], PX * 2));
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
  if (canDraw()) { state.drawing = true; state.stroke = [[mouseX, mouseY]]; }
}

function mouseDragged() {
  if (state.drawing) state.stroke.push([mouseX, mouseY]);
}

function mouseReleased() {
  if (!state.drawing) return;
  state.drawing = false;
  if (state.recording) recordStroke();
  else {
    state.done.S = state.stroke.length >= MIN_STROKE_POINTS && glyphsFor(state.spell).some(g => matchesGlyph(state.stroke, g));
    setNote(state.done.S ? 'Gesture accepted.' : 'Gesture not recognised. Draw it again.');
    if (!state.done.S) state.stroke = [];
  }
  renderStatus();
}
