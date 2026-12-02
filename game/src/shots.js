// The screenshot scenes behind ?shot=cover|start|drift|finish. Each one runs
// the real race forward from a fresh start for a fixed number of steps, so the
// frame is what a short race really looks like and the same seed always gives
// the same frame. The player car is driven by the same rival autopilot the
// title demo uses.

import { STEP } from './config.js';
import { driveRival } from './ai.js';
import { gripAt } from './gripzones.js';

/** Move three live obstacles onto the player's path, a short way ahead along
 * its heading and spread across it, so the car runs into one however it is
 * cutting the corner. Returns the obstacles placed. */
function plantSmash(race, aheadPx) {
  const track = race.track;
  const p = race.player;
  const hx = Math.cos(p.angle);
  const hy = Math.sin(p.angle);
  const nx = -hy;
  const ny = hx;
  const cx = p.x + hx * aheadPx;
  const cy = p.y + hy * aheadPx;
  const placed = [];
  for (let i = 0; i < track.obstacles.length && placed.length < 3; i += 1) {
    const ob = track.obstacles[i];
    if (!ob.alive) continue;
    // Only reuse obstacles far from the player, never one already in view.
    let gap = ob.dist - p.dist;
    if (gap < -track.length / 2) gap += track.length;
    if (gap > track.length / 2) gap -= track.length;
    if (gap > -100 && gap < 600) continue;
    const lateral = (placed.length - 1) * 30;
    ob.x = cx + nx * lateral;
    ob.y = cy + ny * lateral;
    ob.angle = p.angle;
    ob.dist = p.dist + aheadPx;
    placed.push(ob);
  }
  return placed;
}

/** Step the demo race forward, with the player on autopilot unless `drive` steers it. */
function stepDemo(race, seconds, drive) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (race.phase === 'results') break;
    const control = drive ? drive(race) : null;
    race.step(control);
  }
}

/**
 * Set `race` to the named scene and return the screen to draw over it.
 * cover: a muddy corner, two barrels and a fence smashed, dirt and smoke.
 * start: the countdown lights on stage 1.
 * drift: a gravel drift with the pack still close behind.
 * finish: the results sheet after three laps.
 */
export function stageShot(name, race) {
  if (name === 'start') {
    race.startRace(false);
    // Two lights lit, cars on the grid, engines waiting.
    race.countdown = 1.6;
    race.lights = 2;
    return { screen: 'play' };
  }

  if (name === 'drift') {
    race.startRace(true);
    // Drive the demo player with a handbrake through gravel corners, and stop
    // the moment the tail is properly out with the pack still close behind.
    const drive = (r) => {
      const control = driveRival(r.player, { topFactor: 0.95, lookahead: 190, aggression: 1 }, r.track, r.player.totalProgress);
      const zone = gripAt(r.track, r.player.dist).grip;
      control.handbrake = zone === 'gravel' && Math.abs(control.steer) > 0.45 && r.player.speed > 220;
      return control;
    };
    let waited = 0;
    while (waited < 25) {
      if (race.phase === 'results') break;
      race.step(drive(race));
      waited += STEP;
      if (race.phase !== 'race' || waited < 5) continue;
      const p = race.player;
      if (p.driftAmount > 0.35 && p.speed > 200) break;
    }
    return { screen: 'play' };
  }

  if (name === 'finish') {
    race.startRace(true);
    // A whole demo race: three laps, then the results sheet.
    for (let i = 0; i < 60 * 240 && race.phase !== 'results'; i += 1) {
      race.step(null);
    }
    return { screen: 'results' };
  }

  // Cover: mud, smashed barrels, dirt spray, damage smoke. The rivals run
  // slower for this staging so the player reaches the mud zone alone and the
  // wall is theirs to hit; their pace is restored afterwards.
  race.startRace(true);
  const savedTop = race.cars.map((c) => c.topFactor);
  for (const c of race.cars) if (!c.isPlayer) c.topFactor = 0.72;
  const mudZone = race.track.zones.find((z) => z.grip === 'mud' && z.from > 600) || race.track.zones[0];
  const smashAt = mudZone.from + (mudZone.to - mudZone.from) * 0.5;
  let waited = 0;
  let wall = [];
  let plants = 0;
  const wrapGap = (d) => {
    let g = d;
    if (g < -race.track.length / 2) g += race.track.length;
    if (g > race.track.length / 2) g -= race.track.length;
    return g;
  };
  while (waited < 60) {
    if (race.phase === 'results') break;
    race.step(null);
    waited += STEP;
    if (race.phase !== 'race') continue;
    if (race.player.damage >= 12 && waited > 8) break;
    if (race.player.damage >= 12) continue;
    // Plant the wall on the player's own path as it nears the middle of the
    // mud zone; if it rolls past untouched, plant a fresh one just ahead.
    const wallAlive = wall.some((o) => o.alive);
    if (plants < 4 && !wallAlive) {
      const gapToMud = wrapGap(smashAt - race.player.dist);
      if (gapToMud > 0 && gapToMud < 500) {
        wall = plantSmash(race, 200);
        plants += 1;
      } else if (gapToMud < -100) {
        wall = plantSmash(race, 200);
        plants += 1;
      }
    }
  }
  // A few more steps so the debris and smoke spread across the frame, but not
  // so many that the smash site falls behind the camera.
  stepDemo(race, 0.15, null);
  for (let i = 0; i < race.cars.length; i += 1) race.cars[i].topFactor = savedTop[i];
  return { screen: 'play' };
}
