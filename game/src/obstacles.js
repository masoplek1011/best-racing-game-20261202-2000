// Destructible obstacles: barrels, fence panels, hay bales and tyre stacks.
// A car that hits one at speed smashes it — debris flies, the car takes
// damage and loses speed. A slow nudge still breaks it, but gently.

export const OBSTACLE_RADIUS = {
  barrel: 13,
  fence: 16,
  hay: 17,
  tires: 15,
};

/** Points of damage a hit deals, scaled by impact speed in step(). */
export function hitDamage(speed) {
  const hard = Math.min(1, Math.max(0, (speed - 120) / 380));
  return 10 + hard * 16;
}

/**
 * Test a car (a circle at x, y) against every live obstacle. Returns the
 * obstacle hit, or null. The caller smashes it and applies the damage.
 */
export function obstacleHit(obstacles, x, y, radius) {
  for (let i = 0; i < obstacles.length; i += 1) {
    const ob = obstacles[i];
    if (!ob.alive) continue;
    const r = OBSTACLE_RADIUS[ob.kind] + radius;
    const dx = ob.x - x;
    const dy = ob.y - y;
    if (dx * dx + dy * dy < r * r) return ob;
  }
  return null;
}

/** Mark an obstacle smashed. It stays down for the rest of the race. */
export function smashObstacle(obstacle) {
  obstacle.alive = false;
}

/** How many obstacles are still standing. */
export function obstaclesLeft(obstacles) {
  let left = 0;
  for (let i = 0; i < obstacles.length; i += 1) if (obstacles[i].alive) left += 1;
  return left;
}
