// Grip zones: what the road does to a car. Tarmac grips and lets the car
// run flat out; gravel slides, so the tail steps out; mud drags, so the car
// slows and churns. One lookup per car per step.

import { GRIP_GRAVEL, GRIP_MUD, GRIP_TARMAC } from './trackgen.js';

/** Handling numbers per surface: top-speed factor, acceleration factor, how
 * hard the tyres pull the velocity back to the car's heading, and steering. */
const GRIP_TABLE = {
  [GRIP_TARMAC]: { top: 1.0, accel: 1.0, lateral: 1.0, steer: 1.0, label: 'TARMAC' },
  [GRIP_GRAVEL]: { top: 0.86, accel: 0.85, lateral: 0.5, steer: 0.9, label: 'GRAVEL' },
  [GRIP_MUD]: { top: 0.64, accel: 0.7, lateral: 0.72, steer: 0.75, label: 'MUD' },
};

/** The grip zone covering a distance along the lap. */
export function gripAt(track, dist) {
  const d = ((dist % track.length) + track.length) % track.length;
  for (let i = 0; i < track.zones.length; i += 1) {
    const zone = track.zones[i];
    if (d >= zone.from && d < zone.to) return zone;
  }
  return track.zones[track.zones.length - 1];
}

/** The handling numbers for a zone. */
export function gripNumbers(zone) {
  return GRIP_TABLE[zone.grip];
}

/** The grip zone under a car, from its centreline distance. */
export function gripUnder(track, dist) {
  return gripNumbers(gripAt(track, dist));
}
