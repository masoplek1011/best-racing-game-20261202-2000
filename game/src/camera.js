// The camera: it follows the player car, leans a little into the velocity so
// speed reads on screen, and turns window pixels into the game's logical
// 1280x800 frame (and back, for menu clicks).

import { VIEW } from './config.js';

export function createCamera() {
  const view = { scale: 1, x: 0, y: 0, cx: 0, cy: 0 };

  function resize(canvas) {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    view.x = (canvas.width - VIEW.width * view.scale) / 2;
    view.y = (canvas.height - VIEW.height * view.scale) / 2;
  }

  /** Centre the view on a point, leaning into the car's velocity. */
  function follow(x, y, vx, vy) {
    view.cx = x + vx * 0.22;
    view.cy = y + vy * 0.22;
  }

  /** World point to logical frame point (before the window scale). */
  function worldToFrame(wx, wy) {
    return { x: wx - view.cx + VIEW.width / 2, y: wy - view.cy + VIEW.height / 2 };
  }

  /** A client (CSS) pixel to a logical frame point, for menu clicks. */
  function clientToFrame(clientX, clientY, canvas) {
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const px = (clientX - rect.left) * ratio;
    const py = (clientY - rect.top) * ratio;
    return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
  }

  return { view, resize, follow, worldToFrame, clientToFrame };
}
