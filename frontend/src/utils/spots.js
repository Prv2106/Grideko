// Gallery spotlights: three lamps hang at fixed points along the ceiling and aim where you look.

export const LAMP_AXES = [0.25, 0.5, 0.75];
const IDLE_AFTER_MS = 3500;

/**
 * Where spot `i` should point this frame (px, relative to the room) and how wide its ellipse is.
 * All three close in on a focused binder; otherwise they follow the pointer side by side, sweep slowly
 * when it has been still for a while, and with no pointer at all (animations off) each lamp lights the wall below it.
 */
export function spotTarget(i, { width, height, focus, pointer, now }) {
  if (focus) {
    return {
      x: focus.left + focus.width / 2 + (i - 1) * 14,
      y: focus.top + focus.height / 2 + 10,
      rx: Math.max(170, focus.width * 1.15),
      ry: Math.max(210, focus.height * 1.05),
    };
  }
  if (!pointer) return { x: width * LAMP_AXES[i], y: height * 0.55, rx: 260, ry: 300 };
  if (now - pointer.t > IDLE_AFTER_MS) {
    return {
      x: width * (LAMP_AXES[i] + Math.sin(now / 2600 + i * 2.1) * 0.12),
      y: height * (0.5 + Math.sin(now / 3300 + i) * 0.16),
      rx: 220,
      ry: 260,
    };
  }
  return { x: pointer.x + (i - 1) * 150, y: pointer.y + Math.abs(i - 1) * 30, rx: 200, ry: 240 };
}

/** Moves a spot toward its target, frame-rate independent (dt = Infinity snaps); each lamp lags more than the one before. */
export function approach(spot, target, dt, i) {
  const k = 1 - Math.exp(-dt / (220 + i * 110));
  for (const key of ["x", "y", "rx", "ry"]) spot[key] += (target[key] - spot[key]) * k;
}

/** The cone of light from lamp `i` down to its spot, as SVG polygon points. */
export function beamPoints(i, spot, width) {
  const lx = width * LAMP_AXES[i];
  return `${lx - 8},20 ${lx + 8},20 ${spot.x + spot.rx * 0.75},${spot.y} ${spot.x - spot.rx * 0.75},${spot.y}`;
}

/** Lamp rotation (deg) so it faces its spot. */
export function lampAngle(i, spot, width) {
  return (Math.atan2(spot.x - width * LAMP_AXES[i], spot.y) * -180) / Math.PI;
}

/** How brightly the cones light a dust mote at (x, y): 0 outside every cone, up to 1 on a cone's axis. */
export function moteLight(x, y, spots, width) {
  let light = 0;
  spots.forEach((spot, i) => {
    if (y > spot.y + spot.ry * 0.5) return;
    const lx = width * LAMP_AXES[i];
    const k = Math.max(0, Math.min(1, y / spot.y));
    light = Math.max(light, 1 - Math.abs(x - (lx + (spot.x - lx) * k)) / (8 + spot.rx * 0.75 * k));
  });
  return light;
}
