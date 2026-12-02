// Drawing only: the race state in, pixels out. The world is drawn in world
// coordinates through the camera, then the HUD and panels in the fixed
// 1280x800 logical frame. Flat canvas shapes, no images, no external files.

import { FONT, PALETTE, TRACK_WIDTH, VIEW } from './config.js';
import { GRIP_GRAVEL, GRIP_MUD, GRIP_TARMAC } from './trackgen.js';
import { OBSTACLE_RADIUS } from './obstacles.js';
import { PHASE_COUNTDOWN, PHASE_RACE, PHASE_RESULTS, PHASE_TITLE } from './race.js';

const ZONE_COLOR = {
  [GRIP_TARMAC]: PALETTE.tarmac,
  [GRIP_GRAVEL]: PALETTE.gravel,
  [GRIP_MUD]: PALETTE.mud,
};

/** A rally car drawn from above: shadow, body, roof, windshield, number. */
function drawCar(context, car) {
  const w = 46;
  const h = 24;
  context.save();
  context.translate(car.x, car.y);
  // Soft shadow, offset down-right so the car reads as sitting on the road.
  context.fillStyle = 'rgba(0,0,0,0.35)';
  context.beginPath();
  context.ellipse(5, 7, 26, 15, car.angle, 0, Math.PI * 2);
  context.fill();
  context.rotate(car.angle);
  // Body with a darker nose and tail so the direction reads at a glance.
  context.fillStyle = car.color;
  roundRect(context, -w / 2, -h / 2, w, h, 7);
  context.fill();
  context.fillStyle = 'rgba(0,0,0,0.25)';
  context.fillRect(w / 2 - 9, -h / 2 + 2, 7, h - 4);
  context.fillStyle = 'rgba(255,255,255,0.85)';
  context.fillRect(-6, -h / 2 + 3, 12, h - 6);
  context.fillStyle = 'rgba(20,24,20,0.85)';
  context.fillRect(-2, -h / 2 + 4, 5, h - 8);
  // Wheels: four dark stubs that stick out when the car drifts.
  context.fillStyle = '#16181a';
  const drift = car.driftAmount > 0.3 ? 2 : 0;
  context.fillRect(-16, -h / 2 - 3 - drift, 10, 4);
  context.fillRect(8, -h / 2 - 3 - drift, 10, 4);
  context.fillRect(-16, h / 2 - 1 + drift, 10, 4);
  context.fillRect(8, h / 2 - 1 + drift, 10, 4);
  // Number roundel on the roof.
  context.fillStyle = '#f4f1e6';
  context.beginPath();
  context.arc(0, 0, 7, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#20261a';
  context.font = `bold 9px ${FONT}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(String(car.number || 1), 0, 0.5);
  context.restore();
}

function roundRect(context, x, y, w, h, r) {
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
}

function drawObstacle(context, ob) {
  context.save();
  context.translate(ob.x, ob.y);
  context.rotate(ob.angle);
  if (ob.kind === 'barrel') {
    context.fillStyle = '#c94f2e';
    context.beginPath();
    context.arc(0, 0, 13, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#8f3418';
    context.beginPath();
    context.arc(0, 0, 8, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#e8e4d8';
    context.fillRect(-13, -2, 26, 4);
  } else if (ob.kind === 'fence') {
    context.fillStyle = '#d8c49a';
    context.fillRect(-18, -4, 36, 8);
    context.fillStyle = '#8a6f3f';
    context.fillRect(-18, -4, 4, 8);
    context.fillRect(14, -4, 4, 8);
    context.fillRect(-2, -6, 4, 12);
  } else if (ob.kind === 'hay') {
    context.fillStyle = '#d9b45c';
    context.beginPath();
    context.arc(0, 0, 17, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#a8842f';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(0, 0, 11, 0, Math.PI * 2);
    context.stroke();
    context.beginPath();
    context.arc(0, 0, 5, 0, Math.PI * 2);
    context.stroke();
  } else {
    // Tyre stack: three dark rings.
    context.fillStyle = '#1d1f22';
    context.beginPath();
    context.arc(0, 0, 15, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#3a3d40';
    context.beginPath();
    context.arc(0, 0, 10, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#141618';
    context.beginPath();
    context.arc(0, 0, 5, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

export function createRenderer(canvas, camera) {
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

  function strokeRoad(samples, from, to, width, color) {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(samples[from].x, samples[from].y);
    for (let i = from + 1; i <= to; i += 1) context.lineTo(samples[i].x, samples[i].y);
    context.stroke();
  }

  function drawTrack(track) {
    const { samples, zones } = track;
    const n = samples.length;
    /** First and last centreline index inside a grip zone. */
    function spanFor(zone) {
      let a = -1;
      let b = -1;
      for (let i = 0; i < n; i += 1) {
        if (samples[i].dist >= zone.from && a === -1) a = i;
        if (samples[i].dist < zone.to) b = i;
      }
      return [a, b];
    }
    // Grass base: far larger than the track, so a car that runs wide off the
    // road still sees grass, not the backdrop.
    context.fillStyle = PALETTE.grass;
    context.fillRect(-3000, -3000, 9600, 8600);
    // Scenery first so the road paints over anything it crosses.
    for (const s of track.scenery) {
      if (s.kind === 'tree') {
        context.fillStyle = 'rgba(0,0,0,0.25)';
        context.beginPath();
        context.ellipse(s.x + 4, s.y + 6, s.size * 0.8, s.size * 0.6, 0, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#2f5c22';
        context.beginPath();
        context.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#3f7a2e';
        context.beginPath();
        context.arc(s.x - s.size * 0.25, s.y - s.size * 0.25, s.size * 0.55, 0, Math.PI * 2);
        context.fill();
      } else {
        context.fillStyle = '#3a6b2a';
        context.beginPath();
        context.arc(s.x, s.y, s.size * 0.6, 0, Math.PI * 2);
        context.fill();
      }
    }
    // Road: one thick stroke per grip zone, so tarmac, gravel and mud read.
    for (const zone of zones) {
      const [a, b] = spanFor(zone);
      if (a === -1 || b <= a) continue;
      strokeRoad(samples, a, b, TRACK_WIDTH + 14, '#2c2f26');
      strokeRoad(samples, a, b, TRACK_WIDTH, ZONE_COLOR[zone.grip]);
      if (zone.grip === GRIP_MUD) {
        // Ruts: darker dashes down the muddy stretch.
        context.strokeStyle = PALETTE.mudDark;
        context.lineWidth = 5;
        context.setLineDash([18, 26]);
        context.beginPath();
        context.moveTo(samples[a].x, samples[a].y);
        for (let i = a + 1; i <= b; i += 1) context.lineTo(samples[i].x, samples[i].y);
        context.stroke();
        context.setLineDash([]);
      }
    }
    // Centre dashes on the tarmac stretches.
    context.strokeStyle = 'rgba(232,228,216,0.7)';
    context.lineWidth = 3;
    context.setLineDash([24, 30]);
    for (const zone of zones) {
      if (zone.grip !== GRIP_TARMAC) continue;
      const [a, b] = spanFor(zone);
      if (a === -1 || b <= a) continue;
      context.beginPath();
      context.moveTo(samples[a].x, samples[a].y);
      for (let i = a + 1; i <= b; i += 1) context.lineTo(samples[i].x, samples[i].y);
      context.stroke();
    }
    context.setLineDash([]);

    // Start / finish line: a checkered band across the road.
    const s0 = samples[0];
    const nx = Math.cos(s0.angle + Math.PI / 2);
    const ny = Math.sin(s0.angle + Math.PI / 2);
    for (let i = 0; i < 8; i += 1) {
      const off = -TRACK_WIDTH / 2 + (i + 0.5) * (TRACK_WIDTH / 8);
      context.fillStyle = i % 2 === 0 ? '#111111' : '#f2f2e8';
      context.save();
      context.translate(s0.x + nx * off, s0.y + ny * off);
      context.rotate(s0.angle);
      context.fillRect(-8, -TRACK_WIDTH / 16, 16, TRACK_WIDTH / 8);
      context.restore();
    }

    // Repair pads: green bands with a white cross.
    for (const pad of track.pads) {
      context.save();
      context.translate(pad.x, pad.y);
      context.rotate(pad.angle);
      context.fillStyle = PALETTE.repair;
      context.fillRect(-pad.length / 2, -TRACK_WIDTH / 2, pad.length, TRACK_WIDTH);
      context.fillStyle = PALETTE.repairMark;
      context.fillRect(-8, -TRACK_WIDTH / 2, 16, TRACK_WIDTH);
      context.font = `bold 15px ${FONT}`;
      context.fillStyle = PALETTE.repairMark;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText('+ REPAIR +', 0, 0);
      context.restore();
    }
  }

  function drawParticles(particles) {
    for (const s of particles.skids) {
      context.strokeStyle = 'rgba(20,18,14,0.45)';
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(s.x1, s.y1);
      context.lineTo(s.x2, s.y2);
      context.stroke();
    }
    for (const p of particles.dirt) {
      context.fillStyle = `rgba(122,92,56,${Math.min(1, p.life * 1.6)})`;
      context.beginPath();
      context.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      context.fill();
    }
    for (const p of particles.debris) {
      context.save();
      context.translate(p.x, p.y);
      context.rotate(p.angle);
      context.fillStyle = p.kind === 'barrel' ? '#c94f2e' : p.kind === 'fence' ? '#d8c49a' : p.kind === 'hay' ? '#d9b45c' : '#1d1f22';
      context.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
      context.restore();
    }
    for (const p of particles.smoke) {
      context.fillStyle = `rgba(154,160,163,${Math.min(0.55, p.life * 0.5)})`;
      context.beginPath();
      context.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      context.fill();
    }
  }

  /** Paint one frame of the world (no HUD): track, obstacles, cars, particles. */
  function drawWorld(race) {
    const cam = camera.view;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const scale = cam.scale;
    const ox = cam.x + (VIEW.width / 2 - cam.cx) * scale;
    const oy = cam.y + (VIEW.height / 2 - cam.cy) * scale;
    context.setTransform(scale, 0, 0, scale, ox, oy);
    drawTrack(race.track);
    drawParticles(race.particles);
    for (const ob of race.track.obstacles) {
      if (ob.alive) drawObstacle(context, ob);
    }
    // Rivals first so the player paints on top in a pile-up.
    for (const car of race.cars) if (!car.isPlayer) drawCar(context, car);
    drawCar(context, race.player);
    context.setTransform(1, 0, 0, 1, 0, 0);
    // Frame transform for the HUD: logical 1280x800 scaled to the window.
    context.setTransform(cam.scale, 0, 0, cam.scale, cam.x, cam.y);
  }

  return { drawWorld, text, context };
}
