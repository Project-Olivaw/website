import { expect, test } from 'vitest';
import { LENGTHS, legJoints, solve } from '../src/lib/linkage';
import { Floor, stance } from '../src/lib/robots/potro';

const far = (a: readonly [number, number], b: readonly [number, number]): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

test('every bar keeps its length through a whole turn', () => {
  for (let i = 0; i < 360; i++) {
    const p = solve((i * Math.PI) / 180);
    expect(far(p.A, p.C)).toBeCloseTo(LENGTHS.j, 6);
    expect(far(p.A, p.E)).toBeCloseTo(LENGTHS.k, 6);
    expect(far(p.D, p.F)).toBeCloseTo(LENGTHS.f, 6);
    expect(far(p.F, p.G)).toBeCloseTo(LENGTHS.h, 6);
    expect(far(p.E, p.G)).toBeCloseTo(LENGTHS.i, 6);
  }
});

test('the numbers on the page: the foot lifts 22.5 mm and one turn is two steps of about 63 mm', () => {
  const heights = Array.from({ length: 720 }, (_, i) => legJoints('fl', (i * Math.PI) / 360).G[1]);
  expect(Math.max(...heights) - Math.min(...heights)).toBeCloseTo(22.5, 0);
  const floor = new Floor();
  for (let i = 0; i <= 720; i++) floor.step(stance((i * Math.PI) / 360));
  expect(floor.x).toBeGreaterThan(122);
  expect(floor.x).toBeLessThan(130);
});
