/**
 * Draws the still pictures of every robot that has a `model.parts`, with the same engine as the site.
 * `pnpm stills` draws all of them, `pnpm stills potro` one. Needs Google Chrome.
 */
import { readdir, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { createServer } from 'vite';
import { chrome } from '../../scripts/lib/chrome.ts';
import { readYaml } from '../../scripts/lib/yaml.ts';

const ROOT = join(import.meta.dirname, '../..');
const PROJECTS = join(ROOT, 'src/content/projects');
const SIZE = 1280;

const wanted = process.argv.slice(2);
const slugs = (wanted.length ? wanted : await readdir(PROJECTS)).filter((slug) => existsSync(join(PROJECTS, slug, 'model.parts')));
const server = await createServer({ root: ROOT, configFile: false, logLevel: 'error', server: { port: 0 }, assetsInclude: ['**/*.parts'] });
await server.listen();
const base = server.resolvedUrls!.local[0]!;
const browser = await puppeteer.launch(chrome());
try {
  for (const slug of slugs) {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.error(e));
    await page.goto(`${base}tools/stills/index.html`, { waitUntil: 'networkidle0' });
    const { model } = (await readYaml(join(PROJECTS, slug, 'project.yaml'))) as { model?: { real?: string[]; az?: number; el?: number } };
    const order = { slug, real: model?.real ?? [], az: model?.az ?? 38, el: model?.el ?? 14, size: SIZE };
    const shots = (await page.evaluate(`stills(${JSON.stringify(order)})`)) as Record<string, { png: string; mm: number }>;
    const folder = join(PROJECTS, slug, 'stills');
    await mkdir(folder, { recursive: true });
    const row: Record<string, number> = {};
    // Both looks of the row are cut to the same box, or one would jump when it turns into the other.
    const box = await sharp(Buffer.from(shots['row-whole']!.png, 'base64')).trim({ threshold: 4 }).toBuffer({ resolveWithObject: true });
    const cut = { left: -box.info.trimOffsetLeft!, top: -box.info.trimOffsetTop!, width: box.info.width, height: box.info.height };
    for (const [name, { png, mm }] of Object.entries(shots)) {
      let picture = sharp(Buffer.from(png, 'base64'));
      if (name.startsWith('row')) {
        picture = picture.extract(cut);
        Object.assign(row, { width: Math.round(cut.width * mm), height: Math.round(cut.height * mm) });
      }
      await picture.webp({ quality: 88, alphaQuality: 90, effort: 6 }).toFile(join(folder, `${name}.webp`));
    }
    await writeFile(join(folder, 'row.json'), `${JSON.stringify(row)}\n`);
    console.log(slug, row);
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
