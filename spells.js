// ---- Items: id, name, sprite shape, colour ----
const ITEMS = Object.fromEntries([
  ['feather', 'Feather', 'feather', '#f2f2ff'], ['sand', 'Fine sand', 'pile', '#e8d28a'],
  ['petals', 'Rose petals', 'leaf', '#ff7aa8'], ['cricket', 'Cricket', 'bug', '#5a5a3a'],
  ['leather', 'Cured leather', 'sheet', '#8a5a3a'], ['incense', 'Incense', 'stick', '#a67c52'],
].map(([id, name, shape, color]) => [id, { id, name, shape, color }]));

// 8x8 sprites: 1 = item colour, 2 = outline, 3 = highlight
const SPRITES = {
  leaf: ['......22', '.....211', '...22111', '..211311', '.2111112', '2111112.', '21122...', '22......'],
  pile: ['........', '........', '...22...', '..2112..', '.211311.', '21111112', '21111112', '.222222.'],
  stick: ['.......2', '......21', '.....21.', '....21..', '...21...', '..21....', '.21.....', '2.......'],
  sheet: ['.222222.', '.211112.', '.213112.', '.211112.', '.211112.', '.211112.', '.211112.', '.222222.'],
  bug: ['.2....2.', '..2..2..', '..2222..', '.211112.', '21133112', '.211112.', '2.2..2.2', '........'],
  feather: ['......22', '.....211', '....2113', '...21112', '..21112.', '.21112..', '2112....', '22......'],
};

// ---- Gesture glyphs: minimal shapes in unit coordinates ----
const TAU = Math.PI * 2;
const curve = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));
const rotate = (pts, a) => pts.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]);
// Closed almond outline: out along the top, back along the bottom
const almond = k => curve(40, t => {
  const u = t < .5 ? t * 2 : 2 - t * 2;
  return [u, (t < .5 ? -1 : 1) * Math.sin(Math.PI * u) * k];
});

const GLYPHS = {
  eye: almond(.3),
  feather: rotate(almond(.1), -Math.PI / 4),
  shield: [[0, 0], [1, 0], [1, .6], [.5, 1], [0, .6], [0, 0]],
  arrow: [[0, .5], [.6, .5], [.45, .3], [.6, .5], [.45, .7], [.6, .5], [.8, .3], [.9, .5], [.8, .7]],
  zzz: [[0, 0], [1, 0], [0, 1], [1, 1]],
  spikes: Array.from({ length: 17 }, (_, i) => {
    const r = i % 2 ? .6 : 1, a = i / 16 * TAU;
    return [Math.cos(a) * r, Math.sin(a) * r];
  }),
  cat: [[.1, 0], [.2, .3], [.8, .3], [.9, 0], [1, .7], [.5, 1], [0, .7], [.1, 0]],
};

// ---- Spells: name, components, materials, incantation, glyph, animation key ----
// materials: "a|b" = any one of, "," = all groups required
const SPELLS = [
  ['Magic Missile', 'VS', '', 'Missilia arcana', 'arrow', 'missile'],
  ['Sleep', 'VSM', 'sand|petals|cricket', 'Somnus venit', 'zzz', 'sleep'],
].map(([name, comps, mats, words, glyph, anim]) => ({
  name, comps, words, glyph, anim,
  mats: mats ? mats.split(',').map(group => group.split('|')) : [],
}));
