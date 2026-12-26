import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { Mapper } from '../src/lib/mapper/mapper';
import { room, scan, TOUR } from '../src/lib/mapper/room';

test('the mapping code finds its way through the invented flat', { timeout: 120_000 }, async () => {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const mapper = await Mapper.from(readFileSync(new URL('../src/lib/mapper/mapper.wasm', import.meta.url)), 260, 0.05);
  const at = { x: 0, y: 0, a: 0 };
  let [worst, last, closest, loops] = [0, 0, Infinity, 0];
  mapper.step(scan(at, random));
  for (const [gx, gy] of TOUR) {
    for (let i = 0; i < 200 && Math.hypot(gx - at.x, gy - at.y) > 0.12; i++) {
      const turn = Math.atan2(Math.sin(Math.atan2(gy - at.y, gx - at.x) - at.a), Math.cos(Math.atan2(gy - at.y, gx - at.x) - at.a));
      at.a += Math.max(-0.1, Math.min(0.1, turn));
      const go = 0.06 * Math.max(0, Math.cos(turn));
      at.x += go * Math.cos(at.a);
      at.y += go * Math.sin(at.a);
      closest = Math.min(closest, room(at.x, at.y));
      const step = mapper.step(scan(at, random));
      loops = step.loops;
      last = Math.hypot(step.pose.x - at.x, step.pose.y - at.y);
      worst = Math.max(worst, last);
    }
  }
  expect(closest).toBeGreaterThan(0.3);
  expect(last).toBeLessThan(0.05);
  expect(worst).toBeLessThan(0.08);
  expect(loops).toBeGreaterThan(0);
});
