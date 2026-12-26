/** Measures the built site: Lighthouse as a phone, frames while scrolling, and how fast the pieces answer on a slow processor. */
import lighthouse from 'lighthouse';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
import { chrome } from './chrome.ts';

export interface Loading {
  page: string;
  score: number;
  access: number;
  /** milliseconds */
  lcp: number;
  shift: number;
  /** the longest task, milliseconds, as the simulated phone (a processor four times slower) */
  task: number;
  /** kilobytes over the network */
  weight: number;
}

/** Lighthouse, mobile, simulated slow 4G and a processor four times slower: its own defaults. The middle one of `runs`. */
export async function loading(url: string, page: string, runs = 3): Promise<Loading> {
  const results: Loading[] = [];
  for (let i = 0; i < runs; i++) {
    const browser = await puppeteer.launch(chrome());
    try {
      const port = Number(new URL(browser.wsEndpoint()).port);
      const { lhr } = (await lighthouse(`${url}${page}`, { port, logLevel: 'silent', onlyCategories: ['performance', 'accessibility'] }))!;
      const number = (id: string): number => lhr.audits[id]?.numericValue ?? NaN;
      const tasks = (lhr.audits['long-tasks']?.details as { items?: { duration: number }[] } | undefined)?.items ?? [];
      results.push({
        page,
        score: Math.round((lhr.categories.performance!.score ?? 0) * 100),
        access: Math.round((lhr.categories.accessibility!.score ?? 0) * 100),
        lcp: Math.round(number('largest-contentful-paint')),
        shift: Math.round(number('cumulative-layout-shift') * 1000) / 1000,
        task: Math.round(Math.max(0, ...tasks.map((t) => t.duration))),
        weight: Math.round(number('total-byte-weight') / 1024),
      });
    } finally {
      await browser.close();
    }
  }
  return results.sort((a, b) => a.score - b.score || b.lcp - a.lcp)[Math.floor(runs / 2)]!;
}

export interface Frames {
  page: string;
  /** frames a second while scrolling, and the share of them that came late */
  rate: number;
  late: number;
}

/** Scrolls through the whole page like a wheel does and counts the frames. The size is a laptop's. */
export async function scrolling(browser: Browser, url: string, page: string): Promise<Frames> {
  const tab = await open(browser, `${url}${page}`, 1440, 900);
  // Once through, so that every piece has fetched its code; then the measured run.
  await roll(tab, 2200);
  const gaps = await roll(tab, 1100);
  await tab.close();
  const time = gaps.reduce((a, b) => a + b, 0);
  return { page, rate: Math.round((gaps.length / time) * 1000 * 10) / 10, late: Math.round((gaps.filter((g) => g > 25).length / gaps.length) * 1000) / 10 };
}

const roll = async (tab: Page, speed: number): Promise<number[]> =>
  (await tab.evaluate(`new Promise((done) => {
    const gaps = []; let last = 0, at = 0; scrollTo(0, 0);
    const step = (now) => {
      if (last) { gaps.push(now - last); at += (now - last) / 1000 * ${speed}; scrollTo({ top: at, behavior: 'instant' }); }
      last = now;
      at < document.documentElement.scrollHeight - innerHeight ? requestAnimationFrame(step) : done(gaps.slice(5));
    };
    requestAnimationFrame(step);
  })`)) as number[];

/** Presses every control of the given pieces on a processor four times slower. Returns the slowest answer in milliseconds. */
export async function answers(browser: Browser, url: string, page: string, controls: string[]): Promise<number> {
  const tab = await open(browser, `${url}${page}`, 390, 844);
  await tab.evaluate(`window.slow = 0; new PerformanceObserver((list) => { for (const e of list.getEntries()) if (e.interactionId) window.slow = Math.max(window.slow, e.duration); }).observe({ type: 'event', durationThreshold: 16, buffered: true });`);
  const session = await tab.createCDPSession();
  await session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  for (const control of controls) {
    const node = await tab.$(control);
    if (!node) throw new Error(`${page}: there is no ${control} to press.`);
    await node.scrollIntoView();
    await wait(1600);
    await node.click();
    await wait(500);
  }
  const slow = (await tab.evaluate('window.slow')) as number;
  await tab.close();
  return slow;
}

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
async function open(browser: Browser, address: string, width: number, height: number): Promise<Page> {
  const tab = await browser.newPage();
  await tab.setViewport({ width, height, deviceScaleFactor: width < 500 ? 3 : 2, isMobile: width < 500, hasTouch: width < 500 });
  await tab.goto(address, { waitUntil: 'load' });
  await wait(1200);
  return tab;
}
