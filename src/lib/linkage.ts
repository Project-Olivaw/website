/**
 * POTRO's leg, solved. Theo Jansen's eleven lengths with POTRO's crank and frame: the same numbers and the same steps as
 * `sim/linkage.py` in the robot's repository, where every dimension comes from `hardware/params.toml`.
 */
export type Point = readonly [number, number];
export type JointName = 'O' | 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';
export type Joints = Readonly<Record<JointName, Point>>;

/** Millimetres. a, l: from the crank's axle to the fixed pivot B. m: the crank. The rest are the bars. */
export const LENGTHS = { a: 38, l: 7.8, m: 15, j: 50, k: 61.9, b: 41.5, d: 40.1, e: 55.8, c: 39.3, f: 39.4, g: 36.7, i: 49, h: 65.7 } as const;

/** Between the two axles, front to rear. */
export const AXLES = 64;
/** The sole is an arc of this radius round G. */
export const SOLE = 9;
/** The chains are set one tooth of ten back: the rear cranks follow 36 degrees behind. */
export const REAR_BEHIND = (36 * Math.PI) / 180;

/** Where two bars meet: r0 from p0 and r1 from p1, on the given side. */
function meet(p0: Point, r0: number, p1: Point, r1: number, side: 1 | -1): Point {
  const [dx, dz] = [p1[0] - p0[0], p1[1] - p0[1]];
  const far = Math.hypot(dx, dz);
  if (far > r0 + r1 || far < Math.abs(r0 - r1)) throw new Error('the linkage cannot close');
  const along = (r0 * r0 - r1 * r1 + far * far) / (2 * far);
  const off = side * Math.sqrt(Math.max(r0 * r0 - along * along, 0));
  const [ux, uz] = [dx / far, dz / far];
  return [p0[0] + along * ux - off * uz, p0[1] + along * uz + off * ux];
}

/** All joints of one leg for a crank angle, seen from the side, the axle at the origin. */
export function solve(angle: number): Joints {
  const n = LENGTHS;
  const A: Point = [n.m * Math.cos(angle), n.m * Math.sin(angle)];
  const B: Point = [-n.a, -n.l];
  const C = meet(A, n.j, B, n.b, -1);
  const E = meet(A, n.k, B, n.c, 1);
  const D = meet(B, n.d, C, n.e, 1);
  const F = meet(D, n.f, E, n.g, -1);
  const G = meet(E, n.i, F, n.h, 1);
  return { O: [0, 0], A, B, C, D, E, F, G };
}

export const LEGS = { fl: [1, 1], fr: [1, -1], rl: [-1, 1], rr: [-1, -1] } as const satisfies Record<string, readonly [1 | -1, 1 | -1]>;
export type Leg = keyof typeof LEGS;

/** One leg in the robot: x forward from the middle between the axles, z up from them. A growing crank angle walks forward. */
export function legJoints(leg: Leg, crank: number, rearBehind = REAR_BEHIND): Joints {
  const [fore, side] = LEGS[leg];
  const own = crank + (side > 0 ? 0 : Math.PI) - (fore < 0 ? rearBehind : 0);
  const p = solve(fore > 0 ? own : Math.PI - own);
  return Object.fromEntries(Object.entries(p).map(([name, [x, z]]) => [name, [fore * (AXLES / 2 - x), z]])) as unknown as Joints;
}
