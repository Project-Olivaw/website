import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import { slug, take } from '../scripts/footage';
import { tracesIn } from '../scripts/lib/place';
import { readYaml } from '../scripts/lib/yaml';

const folder = mkdtempSync(join(tmpdir(), 'footage-'));
afterAll(() => rmSync(folder, { recursive: true }));

const tool = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

it('makes a plain name of any file name', () => expect(slug('Primeros pasos (POTRO) ñ 2')).toBe('primeros-pasos-potro-n-2'));

it.skipIf(!tool)('turns a phone video with a place into clean files', { timeout: 60_000 }, async () => {
  const [film, target] = [join(folder, 'film.mov'), join(folder, 'film')];
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=30:duration=1', '-metadata', 'com.apple.quicktime.location.ISO6709=+00.0000+000.0000/', '-movflags', 'use_metadata_tags', film]);
  expect(await tracesIn(film)).not.toEqual([]);
  await take(film, target, {}, { en: 'A test', es: 'Una prueba' });
  expect(readdirSync(target).sort()).toEqual(['240.av1.mp4', '240.mp4', 'clip.yaml', 'poster.jpg']);
  for (const name of readdirSync(target)) expect(await tracesIn(join(target, name))).toEqual([]);
  expect(await readYaml(join(target, 'clip.yaml'))).toMatchObject({ seconds: 1, width: 320, height: 240, kind: 'real', sound: false });
});

it('leaves nothing behind when a file is not a video', async () => {
  const target = join(folder, 'broken');
  await expect(take(join(import.meta.dirname, 'place.test.ts'), target, {}, undefined)).rejects.toThrow();
  expect(existsSync(target)).toBe(false);
});
