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
  shield: [[0, 0], [1, 0], [1, .6], [.5, 1], [0, .6], [0, 0]],
  arrow: [[0, .5], [.6, .5], [.45, .3], [.6, .5], [.45, .7], [.6, .5], [.8, .3], [.9, .5], [.8, .7]],
  zzz: [[0, 0], [1, 0], [0, 1], [1, 1]],
  spikes: Array.from({ length: 17 }, (_, i) => {
    const r = i % 2 ? .6 : 1, a = i / 16 * TAU;
    return [Math.cos(a) * r, Math.sin(a) * r];
  }),
};

// ---- Official spell text ----
// Source: System Reference Document 5.1 by Wizards of the Coast LLC, licensed under CC BY 4.0
// (https://creativecommons.org/licenses/by/4.0/legalcode)
const SRD = {
 "Detect Magic": {
  "level": 1,
  "school": "Divination",
  "time": "1 action",
  "range": "Self",
  "duration": "Up to 10 minutes",
  "ritual": true,
  "concentration": true,
  "components": [
   "V",
   "S"
  ],
  "material": "",
  "desc": [
   "For the duration, you sense the presence of magic within 30 feet of you. If you sense magic in this way, you can use your action to see a faint aura around any visible creature or object in the area that bears magic, and you learn its school of magic, if any.",
   "The spell can penetrate most barriers, but it is blocked by 1 foot of stone, 1 inch of common metal, a thin sheet of lead, or 3 feet of wood or dirt."
  ],
  "higher": ""
 },
 "Mage Armor": {
  "level": 1,
  "school": "Abjuration",
  "time": "1 action",
  "range": "Touch",
  "duration": "8 hours",
  "ritual": false,
  "concentration": false,
  "components": [
   "V",
   "S",
   "M"
  ],
  "material": "A piece of cured leather.",
  "desc": [
   "You touch a willing creature who isn’t wearing armor, and a protective magical force surrounds it until the spell ends. The target’s base AC becomes 13 + its Dexterity modifier. The spell ends if the target dons armor or if you dismiss the spell as an action."
  ],
  "higher": ""
 },
 "Magic Missile": {
  "level": 1,
  "school": "Evocation",
  "time": "1 action",
  "range": "120 feet",
  "duration": "Instantaneous",
  "ritual": false,
  "concentration": false,
  "components": [
   "V",
   "S"
  ],
  "material": "",
  "desc": [
   "You create three glowing darts of magical force. Each dart hits a creature of your choice that you can see within range. A dart deals 1d4 + 1 force damage to its target. The darts all strike simultaneously, and you can direct them to hit one creature or several."
  ],
  "higher": "When you cast this spell using a spell slot of 2nd level or higher, the spell creates one more dart for each slot level above 1st."
 },
 "Sleep": {
  "level": 1,
  "school": "Enchantment",
  "time": "1 action",
  "range": "90 feet",
  "duration": "1 minute",
  "ritual": false,
  "concentration": false,
  "components": [
   "V",
   "S",
   "M"
  ],
  "material": "A pinch of fine sand, rose petals, or a cricket.",
  "desc": [
   "This spell sends creatures into a magical slumber. Roll 5d8; the total is how many hit points of creatures this spell can affect. Creatures within 20 feet of a point you choose within range are affected in ascending order of their current hit points (ignoring unconscious creatures).",
   "Starting with the creature that has the lowest current hit points, each creature affected by this spell falls unconscious until the spell ends, the sleeper takes damage, or someone uses an action to shake or slap the sleeper awake. Subtract each creature’s hit points from the total before moving on to the creature with the next lowest hit points. A creature’s hit points must be equal to or less than the remaining total for that creature to be affected.",
   "Undead and creatures immune to being charmed aren’t affected by this spell."
  ],
  "higher": "When you cast this spell using a spell slot of 2nd level or higher, roll an additional 2d8 for each slot level above 1st."
 },
 "Thunderwave": {
  "level": 1,
  "school": "Evocation",
  "time": "1 action",
  "range": "Self",
  "duration": "Instantaneous",
  "ritual": false,
  "concentration": false,
  "components": [
   "V",
   "S"
  ],
  "material": "",
  "desc": [
   "A wave of thunderous force sweeps out from you. Each creature in a 15-foot cube originating from you must make a constitution saving throw. On a failed save, a creature takes 2d8 thunder damage and is pushed 10 feet away from you. On a successful save, the creature takes half as much damage and isn’t pushed.",
   "In addition, unsecured objects that are completely within the area of effect are automatically pushed 10 feet away from you by the spell’s effect, and the spell emits a thunderous boom audible out to 300 feet."
  ],
  "higher": "When you cast this spell using a spell slot of 2nd level or higher, the damage increases by 1d8 for each slot level above 1st."
 }
};

// ---- Spells: name, components, materials, incantation, glyph, animation key ----
// materials: "a|b" = any one of, "," = all groups required
const SPELLS = [
  ['Detect Magic', 'VS', '', 'Arcana revela', 'eye', 'detect'],
  ['Mage Armor', 'VSM', 'leather', 'Armatura magi', 'shield', 'armor'],
  ['Magic Missile', 'VS', '', 'Missilia arcana', 'arrow', 'missile'],
  ['Sleep', 'VSM', 'sand|petals|cricket', 'Somnus venit', 'zzz', 'sleep'],
  ['Thunderwave', 'VS', '', 'Tonitrus unda', 'spikes', 'thunder'],
].map(([name, comps, mats, words, glyph, anim]) => ({
  name, comps, words, glyph, anim, ...SRD[name],
  mats: mats ? mats.split(',').map(group => group.split('|')) : [],
}));
