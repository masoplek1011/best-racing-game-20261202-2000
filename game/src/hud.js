// The interface: lap and position, speed, damage, timers, the countdown
// lights, the minimap, and the title, pause and results panels. Everything
// sits at the edges of the frame, off the road, in the fixed 1280x800 frame.

import { BEST_KEY, FONT, LAPS, PALETTE, VIEW } from './config.js';
import { gripAt } from './gripzones.js';

export function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  const whole = Math.floor(s);
  const frac = Math.floor((s - whole) * 1000);
  return `${m}:${String(whole).padStart(2, '0')}.${String(frac).padStart(3, '0')}`;
}

function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

export function createHud(canvas) {
  const context = canvas.getContext('2d');
  const fonts = new Map();

  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? weight + ' ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function chip(x, y, w, h) {
    context.fillStyle = 'rgba(16,20,12,0.72)';
    context.beginPath();
    context.roundRect(x, y, w, h, 10);
    context.fill();
  }

  function drawHud(race, screen) {
    const player = race.player;
    const speedKmh = Math.round(player.speed * 0.36);
    // Top-left: stage and lap.
    chip(16, 14, 250, 64);
    text(race.stage.name.toUpperCase(), 30, 40, 17, PALETTE.muted, 'left', 'bold');
    text(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 30, 66, 24, PALETTE.text, 'left', 'bold');
    // Top-centre: position, big.
    chip(VIEW.width / 2 - 90, 14, 180, 64);
    text(ordinal(race.position), VIEW.width / 2, 70, 32, race.position <= 3 ? PALETTE.accent : PALETTE.text, 'center', 'bold');
    text(`of 8  •  ${formatTime(race.time)}`, VIEW.width / 2, 33, 12, PALETTE.muted, 'center');
    // Top-right: speed.
    chip(VIEW.width - 216, 14, 200, 64);
    text(`${speedKmh}`, VIEW.width - 40, 70, 34, PALETTE.text, 'right', 'bold');
    text('km/h', VIEW.width - 96, 70, 15, PALETTE.muted, 'right');
    const zone = gripAt(race.track, player.dist);
    text(zone.grip.toUpperCase(), VIEW.width - 40, 33, 13, PALETTE.accent, 'right', 'bold');
    // Bottom-left: damage bar and lap times.
    chip(16, VIEW.height - 78, 300, 64);
    text('DAMAGE', 30, VIEW.height - 52, 13, PALETTE.muted, 'left', 'bold');
    const barX = 30;
    const barY = VIEW.height - 42;
    const barW = 200;
    context.fillStyle = '#3a3f35';
    context.fillRect(barX, barY, barW, 12);
    context.fillStyle = player.damage < 40 ? PALETTE.repair : player.damage < 90 ? PALETTE.accent : PALETTE.danger;
    context.fillRect(barX, barY, (barW * player.damage) / 100, 12);
    text(`${Math.round(player.damage)}%`, barX + barW + 10, VIEW.height - 30, 14, PALETTE.text, 'left', 'bold');
    if (player.onPad) text('REPAIRING…', 240, VIEW.height - 30, 13, PALETTE.repair, 'left', 'bold');
    text(`LAP ${formatTime(player.lastLap)}   BEST ${formatTime(player.bestLap)}`, 30, VIEW.height - 22, 12, PALETTE.muted, 'left');
    // Bottom-right: minimap.
    drawMinimap(race);
    // Centre flash message (GO!, LAP 2/3).
    if (race.messageTime > 0 && race.message) {
      text(race.message, VIEW.width / 2, 210, 44, PALETTE.accent, 'center', 'bold');
    }
    // Off-road and wrong-way warnings.
    if (screen === 'play' && player.offRoad) {
      text('OFF ROAD — SLOWING', VIEW.width / 2, 250, 18, PALETTE.danger, 'center', 'bold');
      // A guide arrow: the camera never rotates, so the world direction to
      // the nearest piece of road is the screen direction too.
      const sample = race.track.samples[player.sample];
      const angle = Math.atan2(sample.y - player.y, sample.x - player.x);
      const ax = VIEW.width / 2;
      const ay = 320;
      context.save();
      context.translate(ax, ay);
      context.rotate(angle);
      context.fillStyle = PALETTE.accent;
      context.beginPath();
      context.moveTo(26, 0);
      context.lineTo(-14, -16);
      context.lineTo(-6, 0);
      context.lineTo(-14, 16);
      context.closePath();
      context.fill();
      context.restore();
      text('BACK TO THE TRACK', ax, ay + 52, 15, PALETTE.accent, 'center', 'bold');
    }
    if (screen === 'play' && player.damage >= 90) {
      text('CRIPPLED — CROSS A GREEN REPAIR PAD', VIEW.width / 2, 280, 18, PALETTE.danger, 'center', 'bold');
    }
  }

  function drawMinimap(race) {
    const w = 190;
    const h = 130;
    const x0 = VIEW.width - w - 16;
    const y0 = VIEW.height - h - 14;
    chip(x0 - 6, y0 - 6, w + 12, h + 12);
    const track = race.track;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const s of track.samples) {
      if (s.x < minX) minX = s.x;
      if (s.y < minY) minY = s.y;
      if (s.x > maxX) maxX = s.x;
      if (s.y > maxY) maxY = s.y;
    }
    const scale = Math.min(w / (maxX - minX), h / (maxY - minY)) * 0.92;
    const ox = x0 + (w - (maxX - minX) * scale) / 2;
    const oy = y0 + (h - (maxY - minY) * scale) / 2;
    const px = (wx) => ox + (wx - minX) * scale;
    const py = (wy) => oy + (wy - minY) * scale;
    context.strokeStyle = '#e8e4d8';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(px(track.samples[0].x), py(track.samples[0].y));
    for (let i = 1; i < track.samples.length; i += 1) context.lineTo(px(track.samples[i].x), py(track.samples[i].y));
    context.closePath();
    context.stroke();
    for (const car of race.cars) {
      context.fillStyle = car.isPlayer ? PALETTE.accent : car.color;
      context.beginPath();
      context.arc(px(car.x), py(car.y), car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawLights(race) {
    const cy = 120;
    const cx = VIEW.width / 2;
    for (let i = 0; i < 3; i += 1) {
      const lit = i < race.lights;
      context.fillStyle = 'rgba(16,20,12,0.72)';
      context.beginPath();
      context.arc(cx - 64 + i * 64, cy, 26, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = lit ? '#ff3b30' : '#4a4f45';
      context.beginPath();
      context.arc(cx - 64 + i * 64, cy, 20, 0, Math.PI * 2);
      context.fill();
    }
    text('GET READY', cx, cy + 64, 20, PALETTE.text, 'center', 'bold');
  }

  function panel(title, lines, prompt, width) {
    const w = width || 640;
    const lineH = 30;
    const h = 150 + lines.length * lineH;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2;
    context.fillStyle = 'rgba(24,30,20,0.94)';
    context.beginPath();
    context.roundRect(x, y, w, h, 14);
    context.fill();
    context.strokeStyle = PALETTE.accent;
    context.lineWidth = 2;
    context.stroke();
    text(title, VIEW.width / 2, y + 62, 40, PALETTE.accent, 'center', 'bold');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], VIEW.width / 2, y + 112 + i * lineH, 19, PALETTE.text, 'center');
    }
    if (prompt) text(prompt, VIEW.width / 2, y + h - 30, 18, PALETTE.muted, 'center');
    return { x, y, w, h };
  }

  function drawTitle(race, stageIndex, bestLap) {
    const lines = [
      '5 stages  •  7 rivals  •  3 laps each',
      'Barrels, fences, hay bales, tyre stacks — smash them, take damage,',
      'find the green repair pads. Tarmac grips, gravel slides, mud drags.',
      '',
      `Stage ${stageIndex + 1}: ${race.stage.name} — ${race.stage.tag}`,
      bestLap > 0 ? `Best lap here: ${formatTime(bestLap)}` : 'No best lap yet on this stage.',
    ];
    const box = panel('RALLY CHAOS', lines, 'Press 1–5 to pick a stage, Space to race', 680);
    // Stage buttons under the panel, for the mouse.
    const buttons = [];
    const bw = 118;
    const gap = 10;
    const total = 5 * bw + 4 * gap;
    let bx = (VIEW.width - total) / 2;
    const by = box.y + box.h + 18;
    for (let i = 0; i < 5; i += 1) {
      const selected = i === stageIndex;
      context.fillStyle = selected ? PALETTE.accent : 'rgba(16,20,12,0.85)';
      context.beginPath();
      context.roundRect(bx, by, bw, 40, 8);
      context.fill();
      context.fillStyle = selected ? '#20261a' : PALETTE.text;
      context.font = `bold 14px ${FONT}`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(`${i + 1} · ${['Meadow', 'Pines', 'Quarry', 'Coast', 'Mud'][i]}`, bx + bw / 2, by + 21);
      buttons.push({ x: bx, y: by, w: bw, h: 40, stage: i });
      bx += bw + gap;
    }
    return buttons;
  }

  function drawResults(race) {
    const results = race.results || [];
    const playerRow = results.find((r) => r.isPlayer);
    const title = playerRow ? `YOU FINISHED ${ordinal(playerRow.place).toUpperCase()}` : 'RACE OVER';
    const lines = results.map((r) => {
      const time = r.time > 0 ? formatTime(r.time) : `lap ${Math.min(r.laps, LAPS)}/${LAPS}`;
      const best = r.bestLap > 0 ? `best ${formatTime(r.bestLap)}` : '';
      return `${ordinal(r.place)}   ${r.name}   ${time}   ${best}`;
    });
    panel(title, lines, 'Space: race again  •  T: title  •  N: next stage', 640);
  }

  function drawPaused() {
    panel('PAUSED', ['The rally waits for no one. Except now.'], 'P or Space to resume', 480);
  }

  return { drawHud, drawLights, drawTitle, drawResults, drawPaused, panel, text, ordinal };
}

export function readBestLap(stageIndex) {
  try {
    const raw = window.localStorage.getItem(BEST_KEY) || '{}';
    const parsed = JSON.parse(raw);
    return Number(parsed[stageIndex] || 0) || 0;
  } catch {
    return 0;
  }
}

export function saveBestLap(stageIndex, seconds) {
  try {
    const raw = window.localStorage.getItem(BEST_KEY) || '{}';
    const parsed = JSON.parse(raw);
    if (!parsed[stageIndex] || seconds < parsed[stageIndex]) {
      parsed[stageIndex] = seconds;
      window.localStorage.setItem(BEST_KEY, JSON.stringify(parsed));
    }
  } catch {
    // Storage off: the best lap lasts this visit only.
  }
}
