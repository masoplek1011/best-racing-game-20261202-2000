// Track building: a closed Catmull-Rom spline through a stage's control
// points, sampled into a dense centreline, with grip zones, destructible
// obstacles, repair pads and scenery placed from the same seeded generator.
// Everything here is pure data: no drawing, no browser.

import { TRACK_WIDTH, REPAIR } from './config.js';
import { shuffled } from './random.js';

/** Samples per spline span; more samples make the road smoother. */
const SAMPLES_PER_SPAN = 48;

export const GRIP_TARMAC = 'tarmac';
export const GRIP_GRAVEL = 'gravel';
export const GRIP_MUD = 'mud';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Sample the closed spline into a dense centreline of {x, y} points. */
function sampleCentreline(points) {
  const out = [];
  const n = points.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SPAN; s += 1) {
      out.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SPAN));
    }
  }
  return out.map(([x, y]) => ({ x, y }));
}

/**
 * Build one stage's track. `stage` is a STAGES entry; `random` is the seeded
 * generator. Returns the centreline with tangents and cumulative distance,
 * the grip zones, the obstacles, the repair pads and the scenery.
 */
export function buildTrack(stage, random) {
  const raw = sampleCentreline(stage.points);
  const count = raw.length;
  const samples = [];
  let length = 0;
  for (let i = 0; i < count; i += 1) {
    const a = raw[i];
    const b = raw[(i + 1) % count];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const seg = Math.hypot(dx, dy);
    samples.push({ x: a.x, y: a.y, angle: Math.atan2(dy, dx), dist: length });
    length += seg;
  }

  // Grip zones: the stage's mix, shuffled, laid end to end around the lap.
  const zones = [];
  const mix = shuffled(random, stage.grip.map(([grip, frac]) => ({ grip, frac })));
  let cursor = 0;
  for (const part of mix) {
    const span = part.frac * length;
    zones.push({ grip: part.grip, from: cursor, to: cursor + span });
    cursor += span;
  }
  // Any rounding gap belongs to the last zone.
  zones[zones.length - 1].to = length;

  // Obstacles: seeded distance along the lap, seeded side of the road, seeded
  // type. Kept clear of the start straight so the launch is clean.
  const types = ['barrel', 'fence', 'hay', 'tires'];
  const obstacles = [];
  for (let i = 0; i < stage.obstacles; i += 1) {
    const dist = 260 + random() * (length - 520);
    const side = random() < 0.62 ? 1 : -1;
    const offset = side * (TRACK_WIDTH * 0.32 + random() * TRACK_WIDTH * 0.3);
    const sample = sampleAt(samples, length, dist);
    const nx = Math.cos(sample.angle + Math.PI / 2);
    const ny = Math.sin(sample.angle + Math.PI / 2);
    obstacles.push({
      kind: types[Math.floor(random() * types.length)],
      x: sample.x + nx * offset,
      y: sample.y + ny * offset,
      angle: sample.angle + (random() - 0.5) * 0.9,
      alive: true,
      dist,
    });
  }

  // Two repair pads, on straights, far apart around the lap.
  const pads = [];
  const firstPad = length * (0.3 + random() * 0.1);
  for (const at of [firstPad, firstPad + length * 0.5]) {
    const d = at % length;
    const sample = sampleAt(samples, length, d);
    pads.push({ dist: d, x: sample.x, y: sample.y, angle: sample.angle, length: REPAIR.length });
  }

  // Scenery: trees and bushes scattered outside the road, never on it.
  const scenery = [];
  for (let i = 0; i < 90; i += 1) {
    const dist = random() * length;
    const side = random() < 0.5 ? 1 : -1;
    const offset = side * (TRACK_WIDTH * 0.75 + random() * 320);
    const sample = sampleAt(samples, length, dist);
    const nx = Math.cos(sample.angle + Math.PI / 2);
    const ny = Math.sin(sample.angle + Math.PI / 2);
    scenery.push({
      kind: random() < 0.55 ? 'tree' : 'bush',
      x: sample.x + nx * offset,
      y: sample.y + ny * offset,
      size: 14 + random() * 22,
    });
  }

  return { samples, length, zones, obstacles, pads, scenery, stage };
}

/** The centreline sample nearest a distance along the lap. */
export function sampleAt(samples, length, dist) {
  const d = ((dist % length) + length) % length;
  let best = samples[0];
  let bestGap = Infinity;
  for (let i = 0; i < samples.length; i += 1) {
    const gap = Math.abs(samples[i].dist - d);
    const wrapped = Math.min(gap, length - gap);
    if (wrapped < bestGap) {
      bestGap = wrapped;
      best = samples[i];
    }
  }
  return best;
}

/**
 * Nearest centreline sample to a point, searching a window around the last
 * known index first (cars move a little each step) and scanning the whole
 * loop only when the window misses.
 */
export function nearestSample(track, x, y, hint) {
  const { samples } = track;
  const n = samples.length;
  let best = hint;
  let bestD = Infinity;
  const scan = (from, to) => {
    for (let k = from; k <= to; k += 1) {
      const i = ((k % n) + n) % n;
      const dx = samples[i].x - x;
      const dy = samples[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  };
  scan(hint - 60, hint + 60);
  if (bestD > TRACK_WIDTH * TRACK_WIDTH) scan(0, n - 1);
  return best;
}

/** Distance along the lap of a centreline sample index. */
export function sampleDistance(track, index) {
  return track.samples[((index % track.samples.length) + track.samples.length) % track.samples.length].dist;
}
