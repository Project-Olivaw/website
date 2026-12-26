import { LEGS, legJoints, type JointName, type Joints, type Leg, type Point } from '../../lib/linkage';
import { stance } from '../../lib/robots/potro';

/** The walker from its right side, in millimetres, for an SVG: x to the right is forward, y is down. */
export const NAMES = Object.keys(LEGS) as Leg[];
export const START = 2.2;
/** The leg to look at: the one that is closest to the visitor, who sees the robot from its right. */
export const NEAR: Leg = 'fr';
/** The picture in millimetres, the floor at 0, y down. */
export const BOX = { x: -165, y: -206, w: 330, h: 222 } as const;

const xy = ([x, z]: Point): string => `${x.toFixed(2)} ${(-z).toFixed(2)}`;
const line = (p: Joints, ...names: JointName[]): string => `M${names.map((n) => xy(p[n])).join('L')}`;

/** One path for each moving part of a leg. */
export const PARTS: Record<string, (p: Joints) => string> = {
  k: (p) => line(p, 'A', 'E'),
  j: (p) => line(p, 'A', 'C'),
  c: (p) => line(p, 'B', 'E'),
  f: (p) => line(p, 'D', 'F'),
  upper: (p) => `${line(p, 'B', 'C', 'D')}Z`,
  lower: (p) => `${line(p, 'E', 'F', 'G')}Z`,
};
export const pins = (p: Joints): string => (['A', 'B', 'C', 'D', 'E', 'F'] as const).map((n) => `M${xy(p[n])}h0`).join('');

/** The way of a foot through one turn, as dots at equal times: close together where it is slow. */
export function footprint(leg: Leg, dots = 48): Point[] {
  return Array.from({ length: dots }, (_, i) => legJoints(leg, (i / dots) * 2 * Math.PI).G);
}

/** Where the body is: it rises and leans a little with every step. */
export function body(crank: number): string {
  const { height, pitch } = stance(crank);
  return `translate(0 ${(-height).toFixed(2)}) rotate(${((-pitch * 180) / Math.PI).toFixed(3)})`;
}

/** How high the near foot is over the ground. */
export function lift(crank: number): number {
  const { height, pitch } = stance(crank);
  const [x, z] = legJoints(NEAR, crank).G;
  return Math.max(0, height - 9 + z * Math.cos(pitch) + x * Math.sin(pitch));
}
