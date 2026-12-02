// Car physics: one arcade model shared by the player and the rivals.
// Forward speed, steering that bites less at speed, lateral grip that pulls
// the velocity back toward the heading (weak on gravel, so the car drifts),
// damage that caps top speed, repair pads that heal, and off-road drag.
// Particles (dirt spray, smoke, debris, skid marks) live here too, because
// they are born from the same steps.

import { CAR, DAMAGE_CRIPPLED_AT, DAMAGE_SMOKE_AT, REPAIR, STEP, TRACK_WIDTH } from './config.js';
import { gripAt, gripUnder } from './gripzones.js';
import { hitDamage, obstacleHit, smashObstacle, OBSTACLE_RADIUS } from './obstacles.js';
import { nearestSample, sampleDistance } from './trackgen.js';

export const EVENT_SMASH = 1;
export const EVENT_SCRAPE = 2;
export const EVENT_LAP = 4;
export const EVENT_FINISH = 8;
export const EVENT_REPAIR = 16;

/** A car on the track: position, heading, velocity, damage, progress. */
export function makeCar(x, y, angle, color, name, isPlayer) {
  return {
    x, y, angle,
    vx: 0, vy: 0,
    speed: 0,
    steer: 0,
    throttle: 0,
    handbrake: false,
    damage: 0,
    sample: 0,
    dist: 0,
    prevDist: 0,
    lap: 1,
    totalProgress: 0,
    finished: false,
    finishTime: 0,
    lapStart: 0,
    lastLap: 0,
    bestLap: 0,
    offRoad: false,
    onPad: false,
    smoking: false,
    driftAmount: 0,
    color, name, isPlayer,
    spin: 0,
    topFactor: 1,
    number: 0,
  };
}

/** Top speed after grip and damage. Damage past the smoke line costs speed;
 * a crippled car crawls until a repair pad heals it. */
export function topSpeedFor(car, grip) {
  let top = 520 * grip.top * (car.topFactor || 1);
  if (car.damage >= DAMAGE_CRIPPLED_AT) top *= 0.3;
  else if (car.damage >= DAMAGE_SMOKE_AT) top *= 1 - (car.damage - DAMAGE_SMOKE_AT) / 220;
  return top;
}

/** The particle pools: dirt, smoke, debris and skid marks. */
export function makeParticles() {
  return { dirt: [], smoke: [], debris: [], skids: [] };
}

function spawnDirt(particles, x, y, angle, amount) {
  for (let i = 0; i < amount; i += 1) {
    const a = angle + Math.PI + (i * 0.7 - amount * 0.35);
    particles.dirt.push({
      x, y,
      vx: Math.cos(a) * (60 + i * 22),
      vy: Math.sin(a) * (60 + i * 22),
      life: 0.5 + i * 0.05,
      size: 3 + (i % 3),
    });
  }
  if (particles.dirt.length > 220) particles.dirt.splice(0, particles.dirt.length - 220);
}

function spawnSmoke(particles, x, y, amount) {
  for (let i = 0; i < amount; i += 1) {
    particles.smoke.push({
      x: x + (i - amount / 2) * 7,
      y: y - 8,
      vx: (i % 2 === 0 ? -16 : 16),
      vy: -30 - i * 7,
      life: 1.3 + i * 0.15,
      size: 10 + i * 3,
    });
  }
  if (particles.smoke.length > 160) particles.smoke.splice(0, particles.smoke.length - 160);
}

function spawnDebris(particles, x, y, kind) {
  const n = kind === 'fence' ? 7 : 5;
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2;
    particles.debris.push({
      x, y,
      vx: Math.cos(a) * (120 + i * 30),
      vy: Math.sin(a) * (120 + i * 30),
      life: 1.2 + i * 0.08,
      size: 6 + (i % 3) * 2,
      spin: (i - n / 2) * 2.2,
      angle: a,
      kind,
    });
  }
}

function stepParticles(particles, dt) {
  for (const list of [particles.dirt, particles.smoke, particles.debris]) {
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0) {
        list.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 2.2 * dt;
      p.vy *= 1 - 2.2 * dt;
      if (p.spin !== undefined) p.angle += p.spin * dt;
    }
  }
  for (let i = particles.skids.length - 1; i >= 0; i -= 1) {
    particles.skids[i].life -= dt;
    if (particles.skids[i].life <= 0) particles.skids.splice(i, 1);
  }
  if (particles.skids.length > 400) particles.skids.splice(0, particles.skids.length - 400);
}

/**
 * One fixed step for one car. `control` is {steer -1..1, throttle 0..1,
 * brake, handbrake}. Returns event flags. `raceTime` is the race clock, used
 * for lap times. The track and its obstacles are read, never written, except
 * an obstacle this car smashes.
 */
export function stepCar(car, control, track, particles, raceTime, dt) {
  let events = 0;
  const grip = gripUnder(track, car.dist);
  const top = topSpeedFor(car, grip);

  // Steering: full lock at low speed, half as much flat out.
  const speedFactor = Math.max(0.35, 1 - Math.abs(car.speed) / 900);
  car.angle += control.steer * CAR.steerRate * grip.steer * speedFactor * dt * (car.speed >= 0 ? 1 : -1);
  if (car.spin !== 0) {
    car.angle += car.spin * dt;
    car.spin *= 1 - 3 * dt;
    if (Math.abs(car.spin) < 0.05) car.spin = 0;
  }

  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);

  // Throttle and brake along the heading.
  if (control.throttle > 0) {
    const push = CAR.engine * grip.accel * control.throttle;
    car.vx += fx * push * dt;
    car.vy += fy * push * dt;
  }
  if (control.brake) {
    const forwardNow = car.vx * fx + car.vy * fy;
    const slow = Math.min(Math.abs(forwardNow), CAR.brake * dt);
    const dir = forwardNow >= 0 ? 1 : -1;
    car.vx -= fx * slow * dir;
    car.vy -= fy * slow * dir;
    if (Math.abs(forwardNow) < 8 && control.throttle <= 0) {
      car.vx -= fx * CAR.reverseTop * dt * 0.4;
      car.vy -= fy * CAR.reverseTop * dt * 0.4;
    }
  }

  // Lateral grip pulls the velocity toward the heading; a handbrake lets go.
  // The forward speed is read after throttle and brake, so their push survives.
  const forwardSpeed = car.vx * fx + car.vy * fy;
  const lateralGrip = CAR.gripLateral * grip.lateral * (control.handbrake ? 0.22 : 1);
  const rx = -fy;
  const ry = fx;
  const lateralSpeed = car.vx * rx + car.vy * ry;
  const keep = Math.exp(-lateralGrip * dt);
  car.vx = fx * forwardSpeed + rx * lateralSpeed * keep;
  car.vy = fy * forwardSpeed + ry * lateralSpeed * keep;

  // Cap the forward speed at the surface and damage limit.
  const fwd = car.vx * fx + car.vy * fy;
  if (fwd > top) {
    const excess = fwd - top;
    car.vx -= fx * excess;
    car.vy -= fy * excess;
  }
  if (fwd < -CAR.reverseTop) {
    const excess = fwd + CAR.reverseTop;
    car.vx -= fx * excess;
    car.vy -= fy * excess;
  }

  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);
  car.driftAmount = Math.abs(lateralSpeed) / Math.max(1, car.speed);

  // Where the car is on the lap, and whether it left the road.
  car.sample = nearestSample(track, car.x, car.y, car.sample);
  car.prevDist = car.dist;
  car.dist = sampleDistance(track, car.sample);
  const sample = track.samples[car.sample];
  const offX = car.x - sample.x;
  const offY = car.y - sample.y;
  const offDist = Math.hypot(offX, offY);
  car.offRoad = offDist > TRACK_WIDTH / 2 + 6;
  if (car.offRoad) {
    car.vx *= 1 - CAR.offRoadDrag * dt;
    car.vy *= 1 - CAR.offRoadDrag * dt;
  }

  // Repair pads heal a damaged car that crosses them.
  car.onPad = false;
  for (let i = 0; i < track.pads.length; i += 1) {
    const pad = track.pads[i];
    let along = car.dist - pad.dist;
    if (along < -track.length / 2) along += track.length;
    if (along > track.length / 2) along -= track.length;
    if (Math.abs(along) < pad.length / 2 && offDist < TRACK_WIDTH / 2) {
      car.onPad = true;
      if (car.damage > 0) {
        car.damage = Math.max(0, car.damage - REPAIR.healPerSecond * dt);
        events |= EVENT_REPAIR;
      }
    }
  }

  // Lap crossing: the distance wraps from the end of the lap to the start.
  let delta = car.dist - car.prevDist;
  if (delta < -track.length / 2) {
    car.lap += 1;
    const lapTime = raceTime - car.lapStart;
    car.lapStart = raceTime;
    car.lastLap = lapTime;
    if (car.bestLap === 0 || lapTime < car.bestLap) car.bestLap = lapTime;
    events |= EVENT_LAP;
  } else if (delta > track.length / 2) {
    car.lap = Math.max(1, car.lap - 1);
  }
  car.totalProgress = (car.lap - 1) * track.length + car.dist;

  // Dirt and smoke: kicked up off the racing line, and from a hurt engine.
  const zoneGrip = gripAt(track, car.dist).grip;
  if ((car.offRoad || zoneGrip === 'mud' || zoneGrip === 'gravel') && car.speed > 140) {
    spawnDirt(particles, car.x - fx * 16, car.y - fy * 16, car.angle, car.offRoad ? 2 : 1);
  }
  car.smoking = car.damage >= DAMAGE_SMOKE_AT;
  if (car.smoking && Math.floor(raceTime * 20) % 3 === 0) {
    spawnSmoke(particles, car.x, car.y, 1);
  }

  // Skid marks while the tail is out.
  if (car.driftAmount > 0.32 && car.speed > 150) {
    const bx = car.x - fx * 18;
    const by = car.y - fy * 18;
    particles.skids.push({ x1: bx - rx * 9, y1: by - ry * 9, x2: bx + rx * 9, y2: by + ry * 9, life: 2.2 });
    events |= EVENT_SCRAPE;
  }

  // Obstacles: a hit smashes one, damages the car and throws it sideways.
  const hit = obstacleHit(track.obstacles, car.x, car.y, CAR.radius * 0.8);
  if (hit !== null) {
    smashObstacle(hit);
    const dmg = hitDamage(car.speed);
    car.damage = Math.min(100, car.damage + dmg);
    car.vx *= CAR.hitSpeedKeep;
    car.vy *= CAR.hitSpeedKeep;
    car.spin = (car.x < hit.x ? -1 : 1) * 1.4;
    spawnDebris(particles, hit.x, hit.y, hit.kind);
    spawnDirt(particles, hit.x, hit.y, car.angle, 6);
    spawnSmoke(particles, car.x, car.y, 3);
    events |= EVENT_SMASH;
  }

  return events;
}

/** Advance the particle pools one fixed step. */
export function stepWorldParticles(particles, dt) {
  stepParticles(particles, dt);
}

/** Push two overlapping cars apart so they cannot drive through each other. */
export function separateCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = CAR.radius * 1.7;
  if (d === 0 || d >= min) return;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const swap = 0.35;
  const avx = a.vx;
  const avy = a.vy;
  a.vx = a.vx * (1 - swap) + b.vx * swap;
  a.vy = a.vy * (1 - swap) + b.vy * swap;
  b.vx = b.vx * (1 - swap) + avx * swap;
  b.vy = b.vy * (1 - swap) + avy * swap;
}
