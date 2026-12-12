// ---- Spell animations ----
// Each animation draws one frame for progress t (0..1).
// They read the screen size globals W, H, CX, CY defined in sketch.js.

// ---- Helpers ----
const px = (x, y, size = PX) => rect(Math.floor(x / PX) * PX, Math.floor(y / PX) * PX, size, size);
const ease = t => t * t * (3 - 2 * t);
const envelope = t => Math.min(1, t * FADE_SPEED, (1 - t) * FADE_SPEED);   // fade in and out
const rgba = (hex, alpha) => { const c = color(hex); c.setAlpha(255 * alpha); return c; };
const hash = n => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };   // stable "random" 0..1

function ring(cx, cy, radius, size = PX) {
  for (let a = 0; a < FULL_TURN; a += 1 / Math.max(radius, 1)) {
    px(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, size);
  }
}

function drawLetterZ(x, y, steps) {
  for (let i = 0; i <= steps; i++) {
    px(x + i * PX, y);                              // top bar
    px(x + (steps - i) * PX, y + i * PX);           // diagonal
    px(x + i * PX, y + steps * PX);                 // bottom bar
  }
}

// ---- Settings for each animation ----
const DETECT = {
  coarseCell: 48, bright: '#6ad0ff', dim: '#3a3a8f', brightAbove: 0.6, dimAbove: -0.2,
  ringFrequency: 0.15, spokes: 6, spiral: 0.04, fadeOutSpeed: 4,
};
const ARMOR = { color: '#4ab0ff', frames: 4, frameGap: 7, blinksPerAnimation: 24 };
const MISSILE = {
  offsets: [-1, 0, 1], spread: 20, startSpread: 45, startX: 10, targetX: 0.78,   // targetX: share of width
  flightShare: 0.4, stagger: 0.12, burstShare: 0.45,
  trailLength: 8, trailGap: 4, trailColor: '#c08aff',
  arcHalfAngle: 1, arcStep: 0.1, arcRadius: 40, ringPoints: 8, ringRadius: 30,
};
const SLEEP = {
  sky: '#0a0a2a', skyAlpha: 0.85, stars: 60, twinkleSpeed: 30, bigStarEvery: 7,
  moon: '#ffeeaa', moonX: 0.78, moonY: 0.25, moonRadius: 22, moonBiteX: 9, moonBiteY: -4, moonRim: 3,
  zColor: '#cfd8ff', zCount: 3, zRiseSpeed: 2, zRiseHeight: 80, zSway: 4, zStartSize: 3, zGrowth: 2,
  shootingSpeed: 1.5, shootingTail: 8,
};
const THUNDER = {
  color: '#c58aff', flash: '#8a3aff', flashAlpha: 0.25, flashSpeed: 60, redrawsPerSecond: 16,
  bolts: 12, sides: 4, minSteps: 12, maxSteps: 20, stepLength: 4, jitter: 4, ringSpeed: 0.7,
};

const ANIMATIONS = {
  // Fog of coarse pixels sharpens into a clear magic pattern
  detect(t) {
    const smallest = PX * 2;
    const cell = Math.max(smallest, Math.round(lerp(DETECT.coarseCell, smallest, ease(t))));
    const alpha = Math.min(1, (1 - t) * DETECT.fadeOutSpeed);
    for (let y = 0; y < H; y += cell) for (let x = 0; x < W; x += cell) {
      const dx = x + cell / 2 - CX, dy = y + cell / 2 - CY;
      const radius = Math.hypot(dx, dy);
      const wave = Math.sin(radius * DETECT.ringFrequency) +
        Math.sin(Math.atan2(dy, dx) * DETECT.spokes + radius * DETECT.spiral);
      if (wave > DETECT.brightAbove) fill(rgba(DETECT.bright, 0.9 * alpha));
      else if (wave > DETECT.dimAbove) fill(rgba(DETECT.dim, 0.6 * alpha));
      else continue;
      rect(x, y, cell, cell);
    }
  },

  // Blinking blue frames around the screen
  armor(t) {
    const blink = Math.floor(t * ARMOR.blinksPerAnimation);
    for (let i = 0; i < ARMOR.frames; i++) {
      if ((blink + i) % 2) continue;
      const m = i * ARMOR.frameGap + PX;
      fill(rgba(ARMOR.color, envelope(t)));
      rect(m, m, W - 2 * m, PX); rect(m, H - m - PX, W - 2 * m, PX);
      rect(m, m, PX, H - 2 * m); rect(W - m - PX, m, PX, H - 2 * m);
    }
  },

  // Three missiles fly in, then burst with a ")" shock ring
  missile(t) {
    const targetX = W * MISSILE.targetX;
    MISSILE.offsets.forEach((offset, i) => {
      const flight = (t - i * MISSILE.stagger) / MISSILE.flightShare;   // 0..1 while flying
      if (flight < 0) return;
      const targetY = CY + offset * MISSILE.spread;
      if (flight < 1) {
        const x = lerp(MISSILE.startX, targetX, ease(flight));
        const y = lerp(CY + offset * MISSILE.startSpread, targetY, ease(flight));
        for (let s = 0; s < MISSILE.trailLength; s++) {
          fill(rgba(MISSILE.trailColor, 1 - s / MISSILE.trailLength));
          px(x - s * MISSILE.trailGap, y, PX * 2);
        }
        fill('#ffffff'); px(x, y, PX * 3);
        return;
      }
      const burst = (flight - 1) * MISSILE.flightShare / MISSILE.burstShare;   // 0..1 while bursting
      if (burst > 1) return;
      fill(rgba('#ffffff', 1 - burst));
      for (let a = -MISSILE.arcHalfAngle; a <= MISSILE.arcHalfAngle; a += MISSILE.arcStep) {
        px(targetX + Math.cos(a) * burst * MISSILE.arcRadius, targetY + Math.sin(a) * burst * MISSILE.arcRadius);
      }
      for (let s = 0; s < MISSILE.ringPoints; s++) {
        const a = s / MISSILE.ringPoints * FULL_TURN;
        px(targetX + Math.cos(a) * burst * MISSILE.ringRadius, targetY + Math.sin(a) * burst * MISSILE.ringRadius);
      }
    });
  },

  // Night sky: twinkling stars, a crescent moon, rising Zs, a shooting star
  sleep(t) {
    const e = envelope(t);
    fill(rgba(SLEEP.sky, SLEEP.skyAlpha * e)); rect(0, 0, W, H);

    for (let i = 0; i < SLEEP.stars; i++) {
      fill(rgba('#ffffff', (0.5 + 0.5 * Math.sin(t * SLEEP.twinkleSpeed + i)) * e));
      px(hash(i) * W, hash(i + SLEEP.stars) * H * 0.8, i % SLEEP.bigStarEvery ? PX : PX * 2);
    }

    const moonX = W * SLEEP.moonX, moonY = H * SLEEP.moonY, r = SLEEP.moonRadius;
    fill(rgba(SLEEP.moon, e));
    for (let y = -r; y <= r; y += PX) for (let x = -r; x <= r; x += PX) {
      const insideMoon = Math.hypot(x, y) < r;
      const insideBite = Math.hypot(x - SLEEP.moonBiteX, y - SLEEP.moonBiteY) <= r - SLEEP.moonRim;
      if (insideMoon && !insideBite) px(moonX + x, moonY + y);
    }

    for (let k = 0; k < SLEEP.zCount; k++) {
      const rise = (t * SLEEP.zRiseSpeed + k / SLEEP.zCount) % 1;
      fill(rgba(SLEEP.zColor, (1 - rise) * e));
      drawLetterZ(CX - 30 + k * 18 + Math.sin(rise * 6) * SLEEP.zSway, CY + 30 - rise * SLEEP.zRiseHeight,
        SLEEP.zStartSize + k * SLEEP.zGrowth);
    }

    const shot = (t * SLEEP.shootingSpeed) % 1;
    for (let i = 0; i < SLEEP.shootingTail; i++) {
      fill(rgba('#ffffff', (1 - i / SLEEP.shootingTail) * e));
      px(lerp(W, 0, shot) + i * 4, lerp(0, H * 0.5, shot) - i * 2);
    }
  },

  // Purple lightning strikes in from every edge
  thunder(t) {
    const e = envelope(t);
    fill(rgba(THUNDER.flash, THUNDER.flashAlpha * e * (0.5 + 0.5 * Math.sin(t * THUNDER.flashSpeed)))); rect(0, 0, W, H);

    randomSeed(Math.floor(t * THUNDER.redrawsPerSecond));    // same seed = bolts hold still between redraws
    for (let b = 0; b < THUNDER.bolts; b++) {
      const side = b % THUNDER.sides;                        // 0 top, 1 right, 2 bottom, 3 left
      let x = side === 1 ? W : side === 3 ? 0 : random(W);
      let y = side === 0 ? 0 : side === 2 ? H : random(H);
      const length = Math.hypot(CX - x, CY - y);
      const dx = (CX - x) / length, dy = (CY - y) / length;
      const steps = random(THUNDER.minSteps, THUNDER.maxSteps);   // picked once per bolt
      for (let s = 0; s < steps; s++) {
        x += dx * THUNDER.stepLength + random(-THUNDER.jitter, THUNDER.jitter);
        y += dy * THUNDER.stepLength + random(-THUNDER.jitter, THUNDER.jitter);
        fill(rgba(THUNDER.color, e)); px(x, y, PX * 2);
        fill(rgba('#ffffff', e)); px(x, y);
      }
    }
    fill(rgba(THUNDER.color, 1 - t)); ring(CX, CY, t * W * THUNDER.ringSpeed, PX * 2);
  },
};
