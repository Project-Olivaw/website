/**
 * Everything that must be true before the site goes out: `pnpm verify`.
 *
 *   --fast    without the measurements in Chrome (about a minute less)
 *
 * PRIVATE_WORDS="one,two" also searches for words that must not be published. They are never printed.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { answers, loading, scrolling } from './lib/budgets.ts';
import { chrome } from './lib/chrome.ts';
import { files, firstScripts, leaks, pageProblems } from './lib/pages.ts';
import { serve } from './lib/serve.ts';

const ROOT = join(import.meta.dirname, '..');
const DIST = join(ROOT, 'dist');
const SITE = 'https://polivaw.grisu.co';

/** What we promise to visitors. Change a number here only with a reason in the commit. */
const BUDGET = { score: 95, access: 95, lcp: 2000, shift: 0.05, task: 100, scripts: 60, rate: 58, late: 2, answer: 200 };
const PAGES = ['/', '/projects/potro/'];
const SCROLLED = ['/', '/projects/potro/', '/showcases/'];

const wrong: string[] = [];
const title = (text: string): void => console.log(`\n${text}`);
const must = (fine: boolean, text: string): void => {
  console.log(`  ${fine ? 'ok     ' : 'FAILED '} ${text}`);
  if (!fine) wrong.push(text);
};
const run = (name: string, ...command: string[]): void => {
  title(name);
  try {
    execFileSync('pnpm', ['-s', ...command], { cwd: ROOT, stdio: 'inherit' });
  } catch {
    must(false, name);
  }
};

run('Types', 'astro', 'check', '--minimumFailingSeverity', 'warning');
run('Tests', 'test');
run('Licences', 'licences');
rmSync(DIST, { recursive: true, force: true });
run('Build', 'astro', 'build', '--silent');
if (wrong.length) finish();

title('Pages');
const problems = await pageProblems(DIST, SITE);
must(problems.length === 0, `links, titles and descriptions${problems.map((p) => `\n            ${p}`).join('')}`);
const kept = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean);
const there = new Set((await files(DIST)).concat(kept.map((f) => join(ROOT, f)).filter((f) => !f.includes('/node_modules/'))));
const out = await leaks([...there].filter((f) => existsSync(f)), ROOT, (process.env.PRIVATE_WORDS ?? '').split(',').filter(Boolean));
must(out.length === 0, `no places, private paths or addresses in ${there.size} files${out.map((p) => `\n            ${p}`).join('')}`);
for (const page of SCROLLED) {
  const size = (await firstScripts(DIST, page)) / 1024;
  must(size < BUDGET.scripts, `${page} loads ${size.toFixed(1)} kB of script first (at most ${BUDGET.scripts})`);
}

if (!process.argv.includes('--fast')) {
  const { url, server } = await serve(DIST);
  title('Loading, as Lighthouse sees a phone (the middle one of three)');
  for (const page of PAGES) {
    const r = await loading(url, page);
    must(r.score >= BUDGET.score, `${page} performance ${r.score} (at least ${BUDGET.score})`);
    must(r.access >= BUDGET.access, `${page} accessibility ${r.access} (at least ${BUDGET.access})`);
    must(r.lcp < BUDGET.lcp, `${page} largest picture or text after ${r.lcp} ms (under ${BUDGET.lcp})`);
    must(r.shift < BUDGET.shift, `${page} layout shift ${r.shift} (under ${BUDGET.shift})`);
    must(r.task <= BUDGET.task, `${page} longest task ${r.task} ms (at most ${BUDGET.task})`);
    console.log(`          ${r.weight} kB in all`);
  }
  title('Moving');
  const browser = await puppeteer.launch(chrome());
  for (const page of SCROLLED) {
    const { rate, late } = await scrolling(browser, url, page);
    must(rate >= BUDGET.rate && late <= BUDGET.late, `${page} ${rate} frames a second while scrolling, ${late} % late (at least ${BUDGET.rate}, at most ${BUDGET.late} %)`);
  }
  const slow = await answers(browser, url, '/showcases/', ['[data-push]', '[data-controller="pid"]', '[data-piece="owl"] button', '[data-piece="leg"] [data-at="walk"]', '[data-piece="map"] [data-at="tour"]', '[data-mood="3"]', '[data-piece="apart"] button']);
  must(slow <= BUDGET.answer, `the slowest press takes ${Math.round(slow)} ms on a processor four times slower (at most ${BUDGET.answer})`);
  await browser.close();
  server.close();
}
finish();

function finish(): never {
  console.log(wrong.length ? `\nNot ready: ${wrong.length} thing${wrong.length > 1 ? 's' : ''} to fix.` : '\nAll good.');
  process.exit(wrong.length ? 1 : 0);
}
