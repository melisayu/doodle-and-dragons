// ---- Items: id, name, sprite shape, colour ----
const ITEMS = Object.fromEntries([
  ['feather', 'Feather', 'feather', '#f2f2ff'], ['sand', 'Fine sand', 'pile', '#e8d28a'],
  ['petals', 'Rose petals', 'leaf', '#ff7aa8'], ['cricket', 'Cricket', 'bug', '#5a5a3a'],
  ['leather', 'Cured leather', 'sheet', '#8a5a3a'], ['incense', 'Incense', 'stick', '#a67c52'],
  ['rotten', 'Rotten food', 'pile', '#8a9a3a'], ['charcoal', 'Charcoal', 'pile', '#5a5a66'],
  ['herbs', 'Herbs', 'leaf', '#6aa84f'],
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
// A glyph is one stroke (a list of [x, y] points) or several strokes (a list of those lists).
const ALMOND_POINTS = 40;
const SPIKE_POINTS = 17;      // 8 spikes = 16 segments + closing point
const CHIN_POINTS = 9;
const DROP_SIZE = 0.09;

const sampleCurve = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));

// Closed almond outline: out along the top, back along the bottom
const almond = k => sampleCurve(ALMOND_POINTS, t => {
  const u = t < .5 ? t * 2 : 2 - t * 2;
  return [u, (t < .5 ? -1 : 1) * Math.sin(Math.PI * u) * k];
});

// A small closed teardrop centred on (cx, cy)
const droplet = (cx, cy) => [
  [cx, cy - DROP_SIZE], [cx + DROP_SIZE * .6, cy + DROP_SIZE * .5], [cx, cy + DROP_SIZE],
  [cx - DROP_SIZE * .6, cy + DROP_SIZE * .5], [cx, cy - DROP_SIZE],
];

// Cat head: two ears on top, a round chin underneath
const catHead = () => [
  [0, 0], [.25, .2], [.75, .2], [1, 0],
  ...sampleCurve(CHIN_POINTS, t => [.5 + .5 * Math.cos(t * Math.PI), .55 + .45 * Math.sin(t * Math.PI)]),
  [0, 0],
];

const GLYPHS = {
  eye: almond(.3),
  shield: [[0, 0], [1, 0], [1, .6], [.5, 1], [0, .6], [0, 0]],
  arrow: [[0, .5], [.6, .5], [.45, .3], [.6, .5], [.45, .7], [.6, .5], [.8, .3], [.9, .5], [.8, .7]],
  zzz: [[0, 0], [1, 0], [0, 1], [1, 1]],
  spikes: Array.from({ length: SPIKE_POINTS }, (_, i) => {
    const radius = i % 2 ? .6 : 1, angle = i / (SPIKE_POINTS - 1) * FULL_TURN;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  }),
  // A "W" with a droplet above each of its three upper points (4 strokes)
  droplets: [
    [[0, .4], [.25, 1], [.5, .5], [.75, 1], [1, .4]],
    droplet(0, .15), droplet(.5, .15), droplet(1, .15),
  ],
  cat: catHead(),
};

// Spell text. Acid Stream is not in the SRD: its description is a short paraphrase
// of the Unearthed Arcana version, so replace it with your own source if you have one.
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
 },
 "Acid Stream": {
  "level": 1,
  "school": "Evocation",
  "time": "1 action",
  "range": "Self (30-foot line)",
  "duration": "Concentration, up to 1 minute",
  "ritual": false,
  "concentration": true,
  "components": [
   "V",
   "S",
   "M"
  ],
  "material": "A bit of rotten food.",
  "desc": [
   "A stream of acid shoots out from you in a line 30 feet long and 5 feet wide, in a direction you choose. Each creature in the line must make a Dexterity saving throw. On a failed save, the creature is covered in acid for the duration.",
   "A creature covered in the acid takes 3d4 acid damage at the start of each of its turns."
  ],
  "higher": "When you cast this spell using a spell slot of 2nd level or higher, the damage increases by 1d4 for each slot level above 1st."
 },
 "Find Familiar": {
  "level": 1,
  "school": "Conjuration",
  "time": "1 hour",
  "range": "10 feet",
  "duration": "Instantaneous",
  "ritual": true,
  "concentration": false,
  "components": [
   "V",
   "S",
   "M"
  ],
  "material": "10 gp worth of charcoal, incense, and herbs that must be consumed by fire in a brass brazier.",
  "desc": [
   "You gain the service of a familiar, a spirit that takes an animal form of your choice, such as a bat, cat, owl, raven, or weasel. The familiar has the statistics of that animal, but it is a celestial, fey, or fiend (your choice) instead of a beast. If you already have a familiar, the spell turns it into a new form.",
   "Your familiar acts independently of you but obeys your commands, and it can’t attack. While it is within 100 feet of you, you can communicate with it telepathically, and you can use your action to see through its eyes and hear through its ears until the start of your next turn.",
   "When you cast a spell with a range of touch, your familiar can deliver the touch as if it had cast the spell."
  ],
  "higher": ""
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
  ['Acid Stream', 'VSM', 'rotten', 'Acidum fluit', 'droplets', 'acid'],
  ['Find Familiar', 'VSM', 'charcoal,incense,herbs', 'Famulus veni', 'cat', 'familiar'],
].map(([name, comps, mats, words, glyph, anim]) => ({
  name, comps, words, glyph, anim, ...SRD[name],
  mats: mats ? mats.split(',').map(group => group.split('|')) : [],
}));
