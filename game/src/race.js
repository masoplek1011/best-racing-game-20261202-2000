// The race itself: one stage's track, the player and seven rivals on the
// grid, the countdown lights, the clock, the lap and position sheets, and
// the finish. No drawing here — the renderer reads this state.

import { COUNTDOWN_SECONDS, LAPS, PLAYER_COLOR, PLAYER_NAME, RIVAL_COLORS, RIVAL_COUNT, RIVAL_NAMES, STAGES, STEP } from './config.js';
import { createRandom } from './random.js';
import { buildTrack, nearestSample, sampleDistance } from './trackgen.js';
import { driveRival, gridSlot, makeRivalSkill } from './ai.js';
import { EVENT_FINISH, EVENT_LAP, makeCar, makeParticles, separateCars, stepCar, stepWorldParticles } from './physics.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_RESULTS = 'results';

export function createRace(stageIndex, seed) {
  const stage = STAGES[stageIndex];
  const random = createRandom(seed + stage.seed * 7919);
  const track = buildTrack(stage, random);
  const particles = makeParticles();

  const cars = [];
  const playerSlot = gridSlot(0, track);
  const player = makeCar(playerSlot.x, playerSlot.y, playerSlot.angle, PLAYER_COLOR, PLAYER_NAME, true);
  cars.push(player);
  for (let i = 0; i < RIVAL_COUNT; i += 1) {
    const slot = gridSlot(i + 1, track);
    const rival = makeCar(slot.x, slot.y, slot.angle, RIVAL_COLORS[i], RIVAL_NAMES[i], false);
    rival.skill = makeRivalSkill(random, i);
    rival.topFactor = rival.skill.topFactor;
    cars.push(rival);
  }
  // Cars start just past the line: their lap distance is the grid slot's,
  // so the first crossing of the line ends lap 1 instead of starting it.
  for (let i = 0; i < cars.length; i += 1) {
    const car = cars[i];
    car.number = i + 1;
    car.sample = nearestSample(track, car.x, car.y, 0);
    car.dist = sampleDistance(track, car.sample);
    car.prevDist = car.dist;
  }

  const race = {
    stageIndex,
    stage,
    track,
    particles,
    cars,
    player,
    phase: PHASE_TITLE,
    countdown: COUNTDOWN_SECONDS,
    lights: 0,
    time: 0,
    position: 1,
    standings: [],
    message: '',
    messageTime: 0,
    results: null,
    demo: true,
  };

  /** Place every car back on the grid and clear the clock. */
  function reset() {
    for (let i = 0; i < cars.length; i += 1) {
      const slot = gridSlot(i, track);
      const car = cars[i];
      car.x = slot.x;
      car.y = slot.y;
      car.angle = slot.angle;
      car.vx = 0;
      car.vy = 0;
      car.speed = 0;
      car.damage = 0;
      car.sample = 0;
      car.dist = 0;
      car.prevDist = 0;
      car.lap = 1;
      car.totalProgress = 0;
      car.finished = false;
      car.finishTime = 0;
      car.lapStart = 0;
      car.lastLap = 0;
      car.bestLap = 0;
      car.smoking = false;
      car.spin = 0;
      car.topFactor = car.isPlayer ? 1 : car.topFactor;
      car.sample = nearestSample(track, car.x, car.y, 0);
      car.dist = sampleDistance(track, car.sample);
      car.prevDist = car.dist;
    }
    // Rebuild the track's destructible obstacles so a retry is a fresh race.
    const fresh = buildTrack(stage, createRandom(seed + stage.seed * 7919));
    track.obstacles = fresh.obstacles;
    track.pads = fresh.pads;
    race.particles = makeParticles();
    race.time = 0;
    race.position = 1;
    race.results = null;
    race.message = '';
  }

  /** Start the countdown. In demo mode the cars drive themselves. */
  function startRace(demo) {
    reset();
    race.demo = demo;
    race.phase = PHASE_COUNTDOWN;
    race.countdown = COUNTDOWN_SECONDS;
    race.lights = 0;
  }

  /** Rank the cars by progress along the race, finished cars first. */
  function rankCars() {
    const order = cars.slice().sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      return b.totalProgress - a.totalProgress;
    });
    race.standings = order;
    for (let i = 0; i < order.length; i += 1) {
      if (order[i].isPlayer) race.position = i + 1;
    }
    return order;
  }

  function showMessage(text) {
    race.message = text;
    race.messageTime = 2.4;
  }

  /**
   * One fixed step. `playerControl` drives the player car; in demo mode the
   * autopilot drives it instead. Returns event flags from the cars.
   */
  function step(playerControl) {
    let events = 0;
    if (race.phase === PHASE_COUNTDOWN) {
      race.countdown -= STEP;
      race.lights = Math.min(3, 3 - Math.floor(race.countdown));
      if (race.countdown <= 0) {
        race.phase = PHASE_RACE;
        race.time = 0;
        for (const car of cars) car.lapStart = 0;
        showMessage('GO!');
      }
      // Cars sit still on the grid while the lights run.
      stepWorldParticles(race.particles, STEP);
      return events;
    }
    if (race.phase !== PHASE_RACE) return events;

    race.time += STEP;
    if (race.messageTime > 0) race.messageTime -= STEP;

    // The player: keyboard in a real race, autopilot in the demo/title race,
    // or the control the caller passed in (the screenshot driver steers it).
    player.topFactor = race.demo ? 0.93 : 1;
    const control = playerControl
      || (race.demo
        ? driveRival(player, { topFactor: 0.93, lookahead: 190, aggression: 1 }, track, player.totalProgress)
        : { steer: 0, throttle: 0, brake: false, handbrake: false });
    const playerEvents = stepCar(player, control, track, race.particles, race.time, STEP);
    events |= playerEvents;

    for (let i = 1; i < cars.length; i += 1) {
      const rival = cars[i];
      const rivalControl = driveRival(rival, rival.skill, track, player.totalProgress);
      events |= stepCar(rival, rivalControl, track, race.particles, race.time, STEP);
    }

    // Cars cannot pass through each other.
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        separateCars(cars[i], cars[j]);
      }
    }

    stepWorldParticles(race.particles, STEP);
    rankCars();

    if (playerEvents & EVENT_LAP) {
      if (player.lap > LAPS) {
        player.finished = true;
        player.finishTime = race.time;
        events |= EVENT_FINISH;
        finishRace();
      } else {
        showMessage(`LAP ${player.lap}/${LAPS}`);
      }
    }
    return events;
  }

  /** The player crossed the line: freeze the sheet as the results. */
  function finishRace() {
    const order = rankCars();
    race.results = order.map((car, i) => ({
      place: i + 1,
      name: car.name,
      color: car.color,
      isPlayer: car.isPlayer,
      time: car.finished ? car.finishTime : 0,
      bestLap: car.bestLap,
      laps: car.lap,
    }));
    race.phase = PHASE_RESULTS;
  }

  race.reset = reset;
  race.startRace = startRace;
  race.step = step;
  race.rankCars = rankCars;
  race.showMessage = showMessage;
  race.finishRace = finishRace;
  return race;
}
