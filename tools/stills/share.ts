/** Photographs the first screen of the built site for chats and social networks: public/share.jpg. Run `pnpm build` first. */
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { chrome } from '../../scripts/lib/chrome.ts';
import { serve } from '../../scripts/lib/serve.ts';

const ROOT = join(import.meta.dirname, '../..');
const { url, server } = await serve(join(ROOT, 'dist'));
const browser = await puppeteer.launch(chrome());
const page = await browser.newPage();
await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 2 });
await page.goto(url, { waitUntil: 'load' });
await page.addStyleTag({ content: 'header, .sub { visibility: hidden }' });
await new Promise((done) => setTimeout(done, 2500));
await sharp(await page.screenshot({ type: 'png' })).resize(1200, 630).jpeg({ quality: 86, mozjpeg: true }).toFile(join(ROOT, 'public/share.jpg'));
await browser.close();
server.close();
