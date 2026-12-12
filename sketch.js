// Load order: config.js, spells.js, recognizer.js, animations.js, sketch.js

let W, H, CX, CY;                    // full-screen canvas size and centre (canvas units)
const pad = {};                      // sketchpad rectangle in canvas units

// ---- Saved data (localStorage) and spellbook files ----
// A spellbook is { format, version, known, owned, glyphs, words }

// Shape checks, so a damaged or hand-edited file cannot break the app
const isPoint = p => Array.isArray(p) && p.length === POINT_SIZE && p.every(Number.isFinite);
const isStroke = s => Array.isArray(s) && s.length > 0 && s.every(isPoint);
const isTemplate = t => Array.isArray(t) && t.length > 0 && (isStroke(t) || t.every(isStroke));

// Keep only what we understand: known spell names, known items, valid glyphs, short text
// A book without an inventory (older saves) gets the default one
function cleanBook(data) {
  const book = data && typeof data === 'object' ? data : {};
  const names = new Set(SPELLS.map(spell => spell.name));
  const itemIds = new Set(Object.keys(ITEMS));
  const pick = (obj, isValid) => Object.fromEntries(
    Object.entries(obj && typeof obj === 'object' ? obj : {})
      .filter(([name, value]) => names.has(name) && isValid(value)));
  return {
    known: (Array.isArray(book.known) ? book.known : []).filter(name => names.has(name)),
    owned: Array.isArray(book.owned) ? book.owned.filter(id => itemIds.has(id)) : DEFAULT_OWNED,
    glyphs: pick(book.glyphs, g => Array.isArray(g) && g.length > 0 && g.every(isTemplate)),
    words: pick(book.words, w => typeof w === 'string' && w.trim() && w.length <= MAX_WORDS_LENGTH),
  };
}

function loadSaved() {
  try { return cleanBook(JSON.parse(localStorage.getItem(STORE_KEY))); }
  catch { return cleanBook({}); }
}

const saved = loadSaved();

const state = {
  // what the player is doing
  spell: null, open: false, closed: new Set(), done: {}, offered: new Set(), anim: null,
  // the gesture being drawn
  strokes: [], stroke: [], drawing: false, settled: false, timer: null,
  recording: null,                   // { gestures: [] } while drawing a custom glyph
  editing: false, levelFilter: 'all',
  // what the player owns and has saved
  owned: new Set(saved.owned),       // items in the inventory
  known: new Set(saved.known),       // spells the player picked
  glyphs: saved.glyphs,              // custom glyphs: spell name -> two templates
  words: saved.words,                // custom incantations: spell name -> text
};

const currentBook = () => ({
  format: BOOK_FORMAT, version: BOOK_VERSION,
  known: [...state.known], owned: [...state.owned], glyphs: state.glyphs, words: state.words,
});

function saveProgress() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(currentBook())); }
  catch { /* storage unavailable: the app still works, it just will not remember */ }
}

function downloadBook() {
  const json = JSON.stringify(currentBook(), null, JSON_INDENT);
  const link = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([json], { type: 'application/json' })),
    download: BOOK_FILENAME,
  });
  link.click();
  URL.revokeObjectURL(link.href);
}

// Read a file and return a cleaned spellbook (rejects if it is not one)
function readBook(file) {
  return file.text().then(text => {
    const data = JSON.parse(text);
    if (data.format !== BOOK_FORMAT) throw new Error('not a spellbook');
    return cleanBook(data);
  });
}

// ---- Small helpers ----
const $ = id => document.getElementById(id);
const setNote = text => { $('note').textContent = text; };
const needs = component => state.spell && state.spell.comps.includes(component);
const hasMaterials = (spell, items) => spell.mats.every(group => group.some(id => items.has(id)));
const materialText = spell => spell.mats.map(group => group.map(id => ITEMS[id].name).join(' / ')).join(' + ');
const missing = () => [...'SVM'].filter(c => needs(c) && !state.done[c]);
const ready = () => !!state.spell && !state.anim && missing().length === 0;
const glyphsFor = spell => state.glyphs[spell.name] || [GLYPHS[spell.glyph]];
const wordsFor = spell => state.words[spell.name] || spell.words;
const levelName = n => LEVEL_NAMES[n] || `${n}th level`;
const esc = text => String(text).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);   // player text goes through innerHTML

// ---- Casting flow ----
function clearDrawing() {
  clearTimeout(state.timer);
  Object.assign(state, { strokes: [], stroke: [], drawing: false, settled: false });
}

function resetCast() {
  state.done = {};
  state.offered.clear();
  clearDrawing();
  $('typed').value = '';
  renderStatus();
  renderInventory();
}

function selectSpell(spell) {
  state.spell = spell;
  state.open = true;
  state.recording = null;
  setNote('');
  resetCast();
  renderSpells();
}

// The material component is done when every required group has an offered item
function updateMaterialDone() {
  state.done.M = needs('M') && state.spell.mats.every(group => group.some(id => state.offered.has(id)));
}

function offerItem(id) {
  if (!needs('M') || state.anim || !state.owned.has(id)) return;
  state.offered.has(id) ? state.offered.delete(id) : state.offered.add(id);
  updateMaterialDone();
  renderInventory();
  renderStatus();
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

// Runs after the player pauses: all strokes so far count as one gesture
function finishGesture() {
  if (!state.spell || state.anim || !state.strokes.length) return;
  if (state.strokes.flat().length < MIN_GESTURE_POINTS) {
    clearDrawing();
    return setNote('Too short. Draw it again.');
  }
  state.settled = true;
  if (state.recording) recordGesture();
  else {
    state.done.S = glyphsFor(state.spell).some(glyph => matchesGlyph(state.strokes, glyph));
    setNote(state.done.S ? 'Gesture accepted.' : 'Gesture not recognised. Draw it again.');
    if (!state.done.S) clearDrawing();
  }
  renderStatus();
}

// ---- Custom glyphs: draw twice, saved in localStorage ----
function toggleRecording() {
  if (!state.spell || !needs('S') || state.anim) return;
  state.recording = state.recording ? null : { gestures: [] };
  clearDrawing();
  state.done.S = false;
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
    saveProgress();
    renderSpells();
    setNote('Custom glyph saved. Draw it to cast.');
  } else {
    state.recording.gestures = [];
    setNote('The two drawings differ too much. Start again (1 of 2).');
  }
}

function resetGlyph() {
  if (!state.spell) return;
  delete state.glyphs[state.spell.name];
  state.recording = null;
  clearDrawing();
  state.done.S = false;
  saveProgress();
  renderSpells();
  renderStatus();
  setNote('Default glyph restored.');
}

// ---- Custom incantations ----
function saveWords() {
  const text = $('typed').value.trim();
  if (!state.spell || state.anim) return;
  if (!text) return setNote('Type your words first, then save them.');
  state.words[state.spell.name] = text;
  saveProgress();
  renderSpells();
  renderStatus();
  setNote('Incantation saved.');
}

function resetWords() {
  if (!state.spell) return;
  delete state.words[state.spell.name];
  saveProgress();
  renderSpells();
  renderStatus();
  setNote('Default incantation restored.');
}

// ---- Spellbook import ----
function applyBook(book) {
  Object.assign(state, {
    known: new Set(book.known), owned: new Set(book.owned), glyphs: book.glyphs, words: book.words,
    spell: null, recording: null,
  });
  resetCast();
  saveProgress();
  renderPicker();
  renderSpells();
}

function importBook(event) {
  const file = event.target.files[0];
  event.target.value = '';                         // allows importing the same file again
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
  if (!picked && state.spell === spell) {
    state.spell = null;
    state.recording = null;
    resetCast();
  }
  saveProgress();
  renderSpells();
}

function setupPicker() {
  const levels = [...new Set(SPELLS.map(s => s.level))].sort((a, b) => a - b);
  $('levelFilter').innerHTML = '<option value="all">All levels</option>' +
    levels.map(level => `<option value="${level}">${levelName(level)}</option>`).join('');
  $('levelFilter').onchange = e => { state.levelFilter = e.target.value; renderPicker(); };
  $('editSpells').onclick = () => { state.editing = !state.editing; renderPicker(); };
  state.editing = state.known.size === 0;          // first visit: start by choosing spells
}

// ---- Rendering the page (spell tome, inventory, status) ----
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

function spellItem(spell) {
  const li = document.createElement('li');
  li.className = (spell === state.spell ? 'sel ' : '') + (hasMaterials(spell, state.owned) ? '' : 'locked');
  li.innerHTML =
    `<span class="comps">${[...spell.comps].join(' ')}</span><b>${spell.name}</b><br><i>${esc(wordsFor(spell))}</i>` +
    (spell.mats.length ? `<small>${materialText(spell)}</small>` : '') +
    (state.glyphs[spell.name] ? '<small>Custom glyph</small>' : '') +
    (spell === state.spell && state.open ? infoHtml(spell) : '');
  li.onclick = () => clickSpell(spell);
  return li;
}

function renderSpells() {
  const list = $('spells');
  list.innerHTML = '';
  const mine = SPELLS.filter(s => state.known.has(s.name));
  if (!mine.length) list.innerHTML = '<small>Your tome is empty. Choose spells to add.</small>';
  [...new Set(mine.map(s => s.level))].sort((a, b) => a - b).forEach(level => {
    const group = document.createElement('details');
    group.open = !state.closed.has(level);
    group.innerHTML = `<summary>${levelName(level)}</summary>`;
    group.ontoggle = () => group.open ? state.closed.delete(level) : state.closed.add(level);
    const ul = document.createElement('ul');
    mine.filter(s => s.level === level).forEach(spell => ul.appendChild(spellItem(spell)));
    group.appendChild(ul);
    list.appendChild(group);
  });
}

// Draw an item's 8x8 sprite onto a small canvas
function icon(item) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SPRITE_SIZE;
  const g = canvas.getContext('2d');
  const palette = { 1: item.color, 2: OUTLINE, 3: HIGHLIGHT };
  SPRITES[item.shape].forEach((row, y) => [...row].forEach((ch, x) => {
    if (!palette[ch]) return;
    g.fillStyle = palette[ch];
    g.fillRect(x, y, 1, 1);
  }));
  return canvas;
}

function toggleOwned(item, owned) {
  if (owned) state.owned.add(item.id);
  else { state.owned.delete(item.id); state.offered.delete(item.id); }
  if (state.spell) updateMaterialDone();
  saveProgress();
  renderInventory();
  renderSpells();
  renderStatus();
}

function renderInventory() {
  const list = $('items');
  list.innerHTML = '';
  Object.values(ITEMS).forEach(item => {
    const owned = state.owned.has(item.id);
    const li = document.createElement('li');
    li.className = (owned ? '' : 'missing ') + (state.offered.has(item.id) ? 'offered' : '');
    const box = Object.assign(document.createElement('input'), { type: 'checkbox', checked: owned });
    box.onclick = e => e.stopPropagation();
    box.onchange = () => toggleOwned(item, box.checked);
    li.append(box, icon(item), item.name);
    li.onclick = () => offerItem(item.id);
    list.appendChild(li);
  });
}

function renderStatus() {
  const s = state.spell;
  [...'SVM'].forEach(c => {
    const unused = !s || !needs(c);
    $('chip' + c).className = 'chip' + (unused ? ' na' : state.done[c] ? ' ok' : '');
  });

  const hasCustomGlyph = !!s && !!state.glyphs[s.name];
  $('drawGlyph').disabled = !s || !needs('S') || !!state.anim;
  $('drawGlyph').textContent = state.recording ? 'Cancel drawing' : hasCustomGlyph ? 'Redraw my glyph' : 'Draw my own glyph';
  $('resetGlyph').disabled = !hasCustomGlyph || !!state.anim;

  $('typed').placeholder = s ? `Say: "${wordsFor(s)}"` : 'Type your incantation';
  $('saveWords').disabled = !s || !!state.anim;
  $('resetWords').disabled = !s || !state.words[s.name] || !!state.anim;

  $('cast').disabled = !ready();
  $('cast').classList.toggle('ready', ready());

  $('msg').textContent = !s ? 'Pick a spell from the tome.'
    : !hasMaterials(s, state.owned) ? `${s.name} needs: ${materialText(s)}. Tick it in your inventory.`
    : `${s.name}: complete each lit component, then cast.`;
}

// ---- Drawing on the full-screen canvas ----
// The sketchpad is a box in the page; the canvas draws on top of it
function updatePad() {
  const r = $('pad').getBoundingClientRect();
  pad.x = r.left / PIXEL_SCALE;
  pad.y = r.top / PIXEL_SCALE;
  pad.w = r.width / PIXEL_SCALE;
  pad.h = r.height / PIXEL_SCALE;
  pad.cx = pad.x + pad.w / 2;
  pad.cy = pad.y + pad.h / 2;
  pad.size = Math.min(pad.w, pad.h);
}

function drawRune() {
  const radius = pad.size * RUNE_RATIO;
  fill(...RUNE_COLOR);
  for (let a = 0; a < FULL_TURN; a += 1 / radius) px(pad.cx + Math.cos(a) * radius, pad.cy + Math.sin(a) * radius);
}

// The glyph hint is shown until the gesture is accepted
function drawHint() {
  if (!state.spell || !needs('S') || state.done.S || state.recording) return;
  const hint = prepare(strokesOf(glyphsFor(state.spell)[0]));
  fill(255, 255, 255, HINT_ALPHA);
  hint.forEach(([x, y], i) => {
    if (i % HINT_POINT_STEP === 0) px(pad.cx + x * pad.size * HINT_RATIO, pad.cy + y * pad.size * HINT_RATIO);
  });
}

// Strokes are stored relative to the pad, so they move with it when the page scrolls
function drawStrokes() {
  fill(STROKE_COLOR);
  [...state.strokes, state.stroke].forEach(stroke => stroke.forEach(([x, y]) => px(pad.x + x, pad.y + y, STROKE_SIZE)));
}

// The typed incantation appears with the animation
function drawSpellText(t) {
  const e = envelope(t);
  const box = { x: W * 0.1, y: H * 0.75, w: W * 0.8, h: H * 0.2 };
  textFont('monospace'); textStyle(BOLD); textAlign(CENTER, CENTER); textSize(TEXT_SIZE);
  fill(rgba('#000000', e)); text(state.anim.words, box.x + 1, box.y + 1, box.w, box.h);   // shadow
  fill(rgba('#ffffff', e)); text(state.anim.words, box.x, box.y, box.w, box.h);
}

// ---- p5 lifecycle ----
function fit() {
  W = Math.ceil(windowWidth / PIXEL_SCALE);
  H = Math.ceil(windowHeight / PIXEL_SCALE);
  CX = W / 2;
  CY = H / 2;
  resizeCanvas(W, H);
}

function windowResized() { fit(); }

function setup() {
  createCanvas(1, 1).id('fx');
  pixelDensity(1);
  fit();

  $('typed').maxLength = MAX_WORDS_LENGTH;
  $('typed').oninput = onType;
  $('typed').onkeydown = e => { if (e.key === 'Enter') cast(); };
  $('cast').onclick = cast;
  $('drawGlyph').onclick = toggleRecording;
  $('resetGlyph').onclick = resetGlyph;
  $('saveWords').onclick = saveWords;
  $('resetWords').onclick = resetWords;
  $('exportBook').onclick = downloadBook;
  $('importBook').onclick = () => $('importFile').click();
  $('importFile').onchange = importBook;

  setupPicker();
  renderPicker();
  renderSpells();
  renderInventory();
  renderStatus();
}

function draw() {
  clear();
  noStroke();
  updatePad();
  drawRune();
  drawHint();
  drawStrokes();
  if (!state.anim) return;

  const t = (millis() - state.anim.start) / DURATION_MS;
  if (t >= 1) { state.anim = null; resetCast(); return; }
  ANIMATIONS[state.anim.key](t);
  drawSpellText(t);
}

// ---- Mouse input (p5 also fires these for touch) ----
const inPad = () => mouseX >= pad.x && mouseX < pad.x + pad.w && mouseY >= pad.y && mouseY < pad.y + pad.h;
const canDraw = () => state.spell && (state.recording || needs('S')) && !state.anim && inPad();
const padPoint = () => [mouseX - pad.x, mouseY - pad.y];   // mouse position measured from the pad's corner

function mousePressed() {
  if (!canDraw()) return;
  clearTimeout(state.timer);                       // still drawing the same gesture
  if (state.settled) {                             // otherwise start a fresh gesture
    state.strokes = [];
    state.settled = false;
    if (!state.recording) { state.done.S = false; renderStatus(); }
  }
  state.drawing = true;
  state.stroke = [padPoint()];
}

function mouseDragged() {
  if (state.drawing) state.stroke.push(padPoint());
}

function mouseReleased() {
  if (!state.drawing) return;
  state.drawing = false;
  state.strokes.push(state.stroke);
  state.stroke = [];
  state.timer = setTimeout(finishGesture, STROKE_PAUSE_MS);
}
