// Boot and the one loop: input is read every frame, the race advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title
// (a demo race runs behind the menu), play, paused and results.
//
// ?seed=N fixes the track and the field. ?shot=cover|start|drift|finish
// (with &seed=N and &stage=N) stages that scene instead of running the loop,
// paints it twice and sets window.__shotReady for a screenshot.

import { LAPS, STAGES, STEP } from './config.js';
import { createRace } from './race.js';
import { createCamera } from './camera.js';
import { createRenderer } from './render.js';
import { createHud, readBestLap, saveBestLap } from './hud.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_NEXT_STAGE, ACTION_PAUSE, ACTION_TITLE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { EVENT_FINISH, EVENT_LAP, EVENT_SMASH } from './physics.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
/** Fixed seed when the page carries none, so every visit builds the same race. */
const DEFAULT_SEED = 20261202;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : DEFAULT_SEED;
const stageParam = Number.parseInt(params.get('stage') ?? '', 10);
const shotStage = { cover: 2, start: 0, drift: 1, finish: 0 }[shot] ?? 0;
const startStage = Number.isInteger(stageParam) && stageParam >= 0 && stageParam < STAGES.length
  ? stageParam
  : shot ? shotStage : 0;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const camera = createCamera();
const renderer = createRenderer(canvas, camera);
const hud = createHud(canvas);
const audio = createAudio();
const input = createInput(canvas);

let stageIndex = startStage;
let race = createRace(stageIndex, seed);
let screen = 'title';
let titleButtons = [];
let bestLap = readBestLap(stageIndex);
let lastLights = 0;

function announce(message) {
  status.textContent = message;
}

/** Swap to another stage: a fresh race, a fresh demo behind the title. */
function pickStage(index) {
  stageIndex = index;
  race = createRace(stageIndex, seed);
  bestLap = readBestLap(stageIndex);
  startDemo();
  announce(`${STAGES[stageIndex].name}. Press Space to race.`);
}

/** The title screen's backdrop: the cars race themselves. */
function startDemo() {
  screen = 'title';
  race.startRace(true);
}

/** Lights change during the countdown: beep low for red, high for GO. */
function countdownBeeps() {
  if (race.phase !== 'countdown' && race.phase !== 'race') return;
  if (race.lights !== lastLights) {
    lastLights = race.lights;
    if (race.phase === 'countdown') audio.beep(false);
  }
}

function startRealRace() {
  audio.ensure();
  race.startRace(false);
  screen = 'play';
  lastLights = 0;
  announce(`Racing ${race.stage.name}. Three laps.`);
}

function finishRace() {
  screen = 'results';
  if (race.player.bestLap > 0) {
    saveBestLap(stageIndex, race.player.bestLap);
    bestLap = readBestLap(stageIndex);
  }
  const place = race.results?.find((r) => r.isPlayer)?.place ?? 8;
  announce(`Finished ${place} of 8. Best lap ${race.player.bestLap > 0 ? race.player.bestLap.toFixed(3) : '—'}.`);
}

function runShot(name) {
  camera.resize(canvas);
  window.addEventListener('resize', () => camera.resize(canvas));
  const scene = stageShot(name, race);
  screen = scene.screen;
  camera.follow(race.player.x, race.player.y, race.player.vx, race.player.vy);
  let painted = 0;
  function paint() {
    renderer.drawWorld(race);
    if (screen === 'play') {
      hud.drawHud(race, screen);
      if (race.phase === 'countdown') hud.drawLights(race);
    } else if (screen === 'results') {
      hud.drawHud(race, screen);
      hud.drawResults(race);
    }
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let accumulator = 0;
  let last = performance.now();
  startDemo();
  announce('Rally Chaos. Pick a stage with keys 1 to 5, Space to race.');

  function handleActions() {
    const actions = input.takeActions();
    const pick = input.takeStagePick();
    if (pick >= 0 && pick < STAGES.length && screen === 'title') pickStage(pick);
    if (actions & ACTION_MUTE) {
      audio.ensure();
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (screen === 'title') {
      if (actions & ACTION_CONFIRM) startRealRace();
    } else if (screen === 'play') {
      if (actions & ACTION_PAUSE) {
        screen = 'paused';
        announce('Paused.');
      } else if (actions & ACTION_TITLE) {
        startDemo();
      }
    } else if (screen === 'paused') {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = 'play';
        announce('Racing.');
      } else if (actions & ACTION_TITLE) {
        startDemo();
      }
    } else if (screen === 'results') {
      if (actions & ACTION_CONFIRM) startRealRace();
      else if (actions & ACTION_TITLE) startDemo();
      else if (actions & ACTION_NEXT_STAGE) pickStage((stageIndex + 1) % STAGES.length);
    }
  }

  function handlePointer() {
    const pointer = input.takePointer();
    if (pointer === null) return;
    audio.ensure();
    if (screen === 'title') {
      const frame = camera.clientToFrame(pointer.x, pointer.y, canvas);
      for (const button of titleButtons) {
        if (frame.x >= button.x && frame.x <= button.x + button.w && frame.y >= button.y && frame.y <= button.y + button.h) {
          pickStage(button.stage);
          return;
        }
      }
      startRealRace();
    } else if (screen === 'results') {
      startRealRace();
    } else if (screen === 'paused') {
      screen = 'play';
      announce('Racing.');
    }
  }

  function step() {
    if (screen === 'title' && race.phase === 'results') {
      // The demo finished its race: start another one behind the menu.
      race.startRace(true);
      return;
    }
    if (screen !== 'play' && screen !== 'title') return;
    const control = screen === 'play' ? input.control() : null;
    const events = race.step(control);
    if (events & EVENT_SMASH) audio.thud();
    if (events & EVENT_LAP) audio.beep(race.player.lap > LAPS);
    if (events & EVENT_FINISH) finishRace();
    countdownBeeps();
    audio.update(race.player.speed, race.player.driftAmount > 0.3, screen === 'play');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handlePointer();
    while (accumulator >= STEP && (screen === 'play' || screen === 'title')) {
      step();
      accumulator -= STEP;
    }
    if (screen !== 'play' && screen !== 'title') accumulator = 0;
    camera.follow(race.player.x, race.player.y, race.player.vx, race.player.vy);
    renderer.drawWorld(race);
    if (screen === 'title') {
      hud.drawHud(race, screen);
      titleButtons = hud.drawTitle(race, stageIndex, bestLap);
    } else if (screen === 'play') {
      hud.drawHud(race, screen);
      if (race.phase === 'countdown') hud.drawLights(race);
    } else if (screen === 'paused') {
      hud.drawHud(race, screen);
      hud.drawPaused();
    } else if (screen === 'results') {
      hud.drawHud(race, screen);
      hud.drawResults(race);
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') {
      screen = 'paused';
      announce('Paused.');
    }
  });

  camera.resize(canvas);
  window.addEventListener('resize', () => camera.resize(canvas));
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
