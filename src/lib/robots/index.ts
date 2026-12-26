import { mix } from '../scroll';
import type { Vec3 } from '../stage/mat4';
import type { Stage } from '../stage/stage';
import { posePotro } from './potro';

/** How a robot stands when nobody moves it, when that is not how its CAD is drawn. By project folder. */
const REST: Record<string, (stage: Stage) => void> = {
  potro: (stage) => {
    posePotro(stage, 0.6);
    stage.ground = 0;
    stage.view.at = [0, 0, 82];
    stage.view.radius = 158;
  },
  buho: (stage) => {
    stage.view.radius = 82;
  },
};

export function rest(slug: string, stage: Stage): void {
  REST[slug]?.(stage);
}

/** What the camera looks at, and how many millimetres round it are in the picture. */
export interface Room {
  at: Vec3;
  radius: number;
}

/** Opens the picture as a robot comes apart: the parts need more room than the robot, and most of them go up. */
export function apart(stage: Stage, amount: number, near: Room, far: Room): void {
  stage.apart = amount;
  stage.shadows = Math.max(0, 1 - amount * 3);
  stage.view.radius = mix(near.radius, far.radius, amount);
  stage.view.at = near.at.map((v, i) => mix(v, far.at[i]!, amount)) as unknown as Vec3;
}

/** The room that every part needs when the robot is apart, in the pose it has now. */
export function roomOf(stage: Stage): Room {
  const corners = stage.parts.flatMap((part) => {
    const m = stage.poseOf(part);
    return [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
      const [x, y, z] = part.e.map((v, i) => v + part.box[(k >> i) & 1]![i]!) as [number, number, number];
      return [0, 1, 2].map((r) => m[r]! * x + m[4 + r]! * y + m[8 + r]! * z + m[12 + r]!);
    });
  });
  const at = [0, 1, 2].map((i) => {
    const all = corners.map((c) => c[i]!);
    return (Math.min(...all) + Math.max(...all)) / 2;
  }) as unknown as Vec3;
  return { at, radius: Math.max(...corners.map((c) => Math.hypot(...c.map((v, i) => v - at[i]!)))) };
}
