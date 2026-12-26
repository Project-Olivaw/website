import { describe, expect, test } from 'vitest';
import { Estel, type Controller } from '../src/lib/robots/estel';

const DEGREES = 180 / Math.PI;

function shove(controller: Controller, impulse: number, seconds = 8): { peak: number; fallen: boolean; robot: Estel } {
  const robot = new Estel(controller);
  robot.live(6);
  robot.push(impulse);
  let peak = 0;
  for (let t = 0; t < seconds; t += 0.01) {
    robot.live(0.01);
    peak = Math.max(peak, Math.abs(robot.tilt) * DEGREES);
  }
  return { peak, fallen: robot.fallen, robot };
}

describe.each(['pid', 'lqr'] as const)('E.S.T.E.L. with %s', (controller) => {
  test('stands still by itself', () => {
    const robot = new Estel(controller);
    robot.live(12);
    expect(Math.abs(robot.tilt) * DEGREES).toBeLessThan(0.3);
  });
  test('survives the push of the page', () => expect(shove(controller, 0.25).fallen).toBe(false));
  test('falls when the push is too hard', () => expect(shove(controller, 1).fallen).toBe(true));
});

test('the standard push tilts it by about as much as in its own simulator', () => {
  // docs/design/2026-12-redesign-d.md: 7.6 degrees for 0.25 N s at 80 mm, with the LQR.
  const { peak, robot } = shove('lqr', 0.25);
  expect(peak).toBeGreaterThan(6.4);
  expect(peak).toBeLessThan(9.2);
  expect(Math.abs(robot.x)).toBeLessThan(0.03);
});
