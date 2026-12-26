import { existsSync } from 'node:fs';
import type { LaunchOptions } from 'puppeteer-core';

const PLACES = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];

export function chromePath(): string {
  const path = process.env.CHROME_PATH ?? PLACES.find((p) => existsSync(p));
  if (!path) throw new Error('Google Chrome was not found. Set CHROME_PATH.');
  return path;
}

/** Chrome without a window, with the graphics card where there is one. */
export const chrome = (): LaunchOptions => ({
  executablePath: chromePath(),
  headless: true,
  args: ['--no-first-run', '--hide-scrollbars', '--ignore-gpu-blocklist', '--enable-gpu', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
});
