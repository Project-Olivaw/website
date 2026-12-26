import type { Pose } from './mapper';

/** An invented flat, in metres. The robot starts at 0, 0 and looks along x. */
export type Wall = readonly [x0: number, y0: number, x1: number, y1: number];

const loop = (...p: [number, number][]): Wall[] => p.map((a, i) => [...a, ...p[(i + 1) % p.length]!] as unknown as Wall);
const box = (x: number, y: number, w: number, h: number): Wall[] => loop([x, y], [x + w, y], [x + w, y + h], [x, y + h]);

export const ROOM: readonly Wall[] = [
  ...loop([-3.4, -2.2], [0.9, -2.2], [0.9, -2.9], [4.6, -2.9], [4.6, 1.1], [5.4, 1.1], [5.4, 3.3], [-0.6, 3.3], [-0.6, 2.5], [-3.4, 2.5]),
  // a wall in the middle, with a way round it
  ...box(0.7, 0.55, 2.5, 0.12),
  ...box(0.7, -1.15, 0.12, 1.7),
  // a sofa, a table's legs, a box, a cupboard
  ...box(-3.4, -0.6, 0.8, 1.7),
  ...box(-1.9, -1.55, 0.07, 0.07), ...box(-0.75, -1.55, 0.07, 0.07), ...box(-1.9, -0.95, 0.07, 0.07), ...box(-0.75, -0.95, 0.07, 0.07),
  ...box(3.55, -2.9, 1.05, 0.5),
  ...box(2.0, 2.7, 0.9, 0.6),
];

/** A round trip through both halves, back to where it began: corners the robot steers towards. */
export const TOUR: readonly (readonly [number, number])[] = [[-0.4, 0.2], [-0.5, 1.45], [1.5, 1.75], [3.7, 1.9], [3.95, 0.6], [3.6, -1.4], [2.1, -1.9], [1.7, -0.6], [2.6, -0.3], [3.9, -0.4], [4.0, 1.2], [3.4, 1.8], [0.4, 1.7], [-0.6, 1.4], [-1.6, 1.5], [-2.1, 0.4], [-1.2, -0.3], [0, 0]];

/** Distance from a point along a ray to the first wall, or Infinity. */
export function cast(x: number, y: number, dx: number, dy: number, walls: readonly Wall[] = ROOM): number {
  let near = Infinity;
  for (const [x0, y0, x1, y1] of walls) {
    const [ex, ey] = [x1 - x0, y1 - y0];
    const across = dx * ey - dy * ex;
    if (Math.abs(across) < 1e-9) continue;
    const t = ((x0 - x) * ey - (y0 - y) * ex) / across;
    const s = ((x0 - x) * dy - (y0 - y) * dx) / across;
    if (t > 0 && t < near && s >= 0 && s <= 1) near = t;
  }
  return near;
}

export const RAYS = 500;
const REACH = 12;

/** One turn of the lidar: what a sensor with 500 points a turn and about 1 cm of noise would report. */
export function scan({ x, y, a }: Pose, random: () => number = Math.random): Float32Array {
  const points: number[] = [];
  for (let i = 0; i < RAYS; i++) {
    const own = (i / RAYS) * 2 * Math.PI;
    const far = cast(x, y, Math.cos(a + own), Math.sin(a + own));
    if (far > REACH) continue;
    const seen = far + (random() + random() + random() - 1.5) * 0.02;
    points.push(seen * Math.cos(own), seen * Math.sin(own));
  }
  return new Float32Array(points);
}

/** Distance to the nearest wall in eight directions: enough to keep the robot out of them. */
export function room(x: number, y: number): number {
  let near = Infinity;
  for (let i = 0; i < 16; i++) near = Math.min(near, cast(x, y, Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)));
  return near;
}
