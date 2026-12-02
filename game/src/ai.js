// Rival drivers: each one chases a point ahead on the centreline, brakes for
// sharp corners, and runs a little faster when it falls behind the player and
// a little slower when it pulls away, so the field stays close for a whole race.

import { sampleAt } from './trackgen.js';

/** Per-rival skill: top-speed factor and how far ahead it looks. */
export function makeRivalSkill(random, index) {
  return {
    topFactor: 0.88 + random() * 0.11 - index * 0.004,
    lookahead: 150 + random() * 90,
    aggression: 0.7 + random() * 0.5,
  };
}

/**
 * Steer one rival for a step. Returns {steer, throttle, brake, handbrake}.
 * `playerProgress` is the player's total progress, for rubber-banding.
 */
export function driveRival(car, skill, track, playerProgress) {
  const ahead = sampleAt(track.samples, track.length, car.dist + skill.lookahead + car.speed * 0.35);
  const tx = ahead.x - car.x;
  const ty = ahead.y - car.y;
  const targetAngle = Math.atan2(ty, tx);
  let diff = targetAngle - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.2));

  // Brake for a corner that is coming up sharp: compare the heading now with
  // the heading further along the lap.
  const far = sampleAt(track.samples, track.length, car.dist + 320 + car.speed * 0.5);
  let corner = far.angle - ahead.angle;
  while (corner > Math.PI) corner -= Math.PI * 2;
  while (corner < -Math.PI) corner += Math.PI * 2;
  const sharp = Math.abs(corner) > 0.55;
  const brake = sharp && car.speed > 260;

  // Rubber-band: a rival far behind the player finds a little extra pace, a
  // rival far ahead eases off, so the pack never strings out.
  const gap = playerProgress - car.totalProgress;
  let throttle = 0.92;
  if (gap > 500) throttle = 1;
  else if (gap < -500) throttle = 0.82;
  if (brake) throttle = 0.25;

  return { steer, throttle, brake, handbrake: false };
}

/** The grid slots past the start line, staggered two by two, so the first
 * crossing of the line is the end of lap 1, not the start of it. Slot 0 is
 * the front of the grid; higher slots sit further back behind it. */
export function gridSlot(index, track) {
  const start = track.samples[0];
  const ahead = 30 + (3 - Math.floor(index / 2)) * 58;
  const side = index % 2 === 0 ? -34 : 34;
  const fx = Math.cos(start.angle);
  const fy = Math.sin(start.angle);
  const nx = -fy;
  const ny = fx;
  return {
    x: start.x + fx * ahead + nx * side,
    y: start.y + fy * ahead + ny * side,
    angle: start.angle,
  };
}
