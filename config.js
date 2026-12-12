// All tunable numbers and names live here. Load this file first.

// ---- Display ----
const PIXEL_SCALE = 3;          // each canvas pixel is shown this many times larger
const PX = 2;                   // size of one "fat pixel" in canvas units
const FULL_TURN = Math.PI * 2;  // p5's TAU is not ready when spells.js loads, so we own this one
const DURATION_MS = 4000;       // every spell animation (keep under 5 seconds)
const FADE_SPEED = 5;           // higher = quicker fade in/out at the ends of an animation

// ---- Sketchpad ----
const STROKE_COLOR = '#ffd84a';
const STROKE_SIZE = PX * 2;
const RUNE_COLOR = [60, 50, 100];
const RUNE_RATIO = 0.42;        // rune circle radius, relative to the pad's shorter side
const HINT_RATIO = 0.55;        // glyph hint size, relative to the pad's shorter side
const HINT_ALPHA = 80;
const HINT_POINT_STEP = 2;      // draw every 2nd point of the hint, so it looks dotted
const STROKE_PAUSE_MS = 800;    // pause this long after a stroke to finish the gesture
const MIN_GESTURE_POINTS = 10;

// ---- Gesture recognizer ----
const CLOUD_POINTS = 32;        // points each gesture is resampled to
const MATCH_DISTANCE = 0.09;    // lower = stricter
const TEMPLATE_DECIMALS = 3;    // precision of saved custom glyphs

// ---- Sprites and text ----
const SPRITE_SIZE = 8;
const OUTLINE = '#1a1a2e';
const HIGHLIGHT = '#ffffff';
const TEXT_SIZE = 14;
const MAX_WORDS_LENGTH = 60;    // longest incantation a player can type or save

// ---- Saved data and spellbook files ----
const STORE_KEY = 'spellcaster.v1';
const BOOK_FORMAT = 'dnd-spellcaster-spellbook';  // marks a file as one of our spellbooks
const BOOK_VERSION = 1;
const BOOK_FILENAME = 'spellbook.json';
const JSON_INDENT = 2;
const POINT_SIZE = 2;           // a point is [x, y]
const DEFAULT_OWNED = ['feather', 'incense', 'petals', 'cricket', 'sand'];   // inventory on a first visit

// ---- Display names ----
const LEVEL_NAMES = ['Cantrips', '1st level', '2nd level', '3rd level'];
const COMPONENT_NAMES = { S: 'somatic', V: 'verbal', M: 'material' };
