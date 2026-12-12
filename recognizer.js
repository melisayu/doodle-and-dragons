// ---- $P point-cloud recognizer (multi-stroke) ----
// A gesture is a list of strokes; a stroke is a list of [x, y] points.
// Pure functions only.

const strokesOf = glyph => Array.isArray(glyph[0][0]) ? glyph : [glyph];   // one stroke or several
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const pathLength = points => points.slice(1).reduce((sum, p, i) => sum + distance(p, points[i]), 0);

// Resample all strokes together into n evenly spaced points, each tagged with its stroke number
function resample(strokes, n) {
  const points = strokes.flatMap((stroke, id) => stroke.map(p => [p[0], p[1], id]));
  const spacing = strokes.reduce((sum, s) => sum + pathLength(s), 0) / (n - 1);
  const out = [points[0]];
  let travelled = 0;
  for (let i = 1; i < points.length; i++) {
    if (points[i][2] !== points[i - 1][2]) continue;      // lifting the pen adds no length
    const d = distance(points[i - 1], points[i]);
    if (d > 0 && travelled + d >= spacing) {
      const t = (spacing - travelled) / d;
      const prev = points[i - 1];
      out.push([prev[0] + t * (points[i][0] - prev[0]), prev[1] + t * (points[i][1] - prev[1]), points[i][2]]);
      points.splice(i, 0, out[out.length - 1]);
      travelled = 0;
    } else travelled += d;
  }
  while (out.length < n) out.push(points[points.length - 1]);
  return out.slice(0, n);
}

// Centre on the origin and scale the longest side to 1
function normalize(points) {
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) || 1;
  const cx = xs.reduce((a, b) => a + b) / points.length;
  const cy = ys.reduce((a, b) => a + b) / points.length;
  return points.map(p => [(p[0] - cx) / size, (p[1] - cy) / size, p[2]]);
}

const prepare = strokes => normalize(resample(strokes, CLOUD_POINTS));

// Pair each point of a with the nearest unused point of b, starting at index `start`.
// Points matched first weigh more, so a good match early counts for more.
function weightedMatch(a, b, start) {
  const n = a.length, used = new Array(n).fill(false);
  let sum = 0;
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n;
    let best = Infinity, bestIndex = 0;
    b.forEach((q, j) => {
      if (!used[j] && distance(a[i], q) < best) { best = distance(a[i], q); bestIndex = j; }
    });
    used[bestIndex] = true;
    sum += (1 - k / n) * best;
  }
  return sum;
}

// Average distance per point between two clouds (0 = identical)
function cloudDistance(a, b) {
  const n = a.length;
  const startStep = Math.floor(Math.sqrt(n));             // try about sqrt(n) different starting points
  let best = Infinity;
  for (let start = 0; start < n; start += startStep) {
    best = Math.min(best, weightedMatch(a, b, start), weightedMatch(b, a, start));
  }
  return best / ((n + 1) / 2);                            // (n + 1) / 2 is the sum of all the weights
}

const matchesGlyph = (strokes, glyph) => cloudDistance(prepare(strokes), prepare(strokesOf(glyph))) < MATCH_DISTANCE;

// Store a gesture as a small, normalised point cloud grouped back into strokes
function toTemplate(strokes) {
  const groups = [];
  prepare(strokes).forEach(([x, y, id]) => {
    (groups[id] = groups[id] || []).push([+x.toFixed(TEMPLATE_DECIMALS), +y.toFixed(TEMPLATE_DECIMALS)]);
  });
  return groups.filter(Boolean);
}
