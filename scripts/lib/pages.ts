/** Reads the built site: its pages, what they link to, and what they load first. */
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, extname, join, relative } from 'node:path';
import { small } from './serve.ts';
import { traces } from './place.ts';

export async function files(folder: string): Promise<string[]> {
  const found = await readdir(folder, { recursive: true, withFileTypes: true });
  return found.filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name));
}

const all = (text: string, what: RegExp): string[] => [...text.matchAll(what)].map((m) => m[1]!);

/** Problems of the built pages, in words. */
export async function pageProblems(dist: string, site: string): Promise<string[]> {
  const wrong: string[] = [];
  const pages = (await files(dist)).filter((f) => f.endsWith('.html'));
  const html = new Map(await Promise.all(pages.map(async (page) => [page, await readFile(page, 'utf8')] as const)));
  const target = (address: string): string => join(dist, address.endsWith('/') ? `${address}index.html` : address);

  for (const [page, text] of html) {
    const name = `/${relative(dist, page)}`;
    const say = (problem: string): void => void wrong.push(`${name}: ${problem}`);
    const links = [...all(text, /\s(?:href|src|poster)="([^"]+)"/g), ...all(text, /\s(?:srcset|imagesrcset)="([^"]+)"/g).flatMap((set) => set.split(',').map((s) => s.trim().split(' ')[0]!))];
    for (const link of new Set(links)) {
      const address = link.startsWith(site) ? link.slice(site.length) : link;
      if (/^(https:|data:|mailto:)/.test(address)) continue;
      if (/^http:/.test(address)) say(`${address} is not https`);
      const [path, anchor] = address.split('#') as [string, string?];
      const file = path ? target(decodeURIComponent(path)) : page;
      if (!existsSync(file)) say(`links to ${address}, which does not exist`);
      else if (anchor && !(html.get(file) ?? '').includes(`id="${anchor}"`)) say(`links to ${address}, but nothing there is called ${anchor}`);
    }
    const titles = all(text, /<(h1)[\s>]/g).length;
    if (titles !== 1) say(`has ${titles} main titles (h1), not one`);
    for (const image of text.match(/<img[^>]*>/g) ?? []) if (!/\salt[=\s>]/.test(image)) say(`a picture without a description: ${image.slice(0, 90)}`);
    if (!/<meta name="description" content="[^"]{20,}"/.test(text)) say('has no description');
    if (!/<html lang="(en|es)"/.test(text)) say('does not say its language');
  }
  return wrong;
}

/** Compressed size of the scripts a page loads before anybody touches it, with everything they import. */
export async function firstScripts(dist: string, page: string): Promise<number> {
  const text = await readFile(join(dist, page, 'index.html'), 'utf8');
  const open = all(text, /<script[^>]+src="([^"]+)"/g).concat(all(text, /<link rel="modulepreload" href="([^"]+)"/g)).map((s) => join(dist, s));
  const seen = new Set<string>();
  let total = all(text, /<script(?![^>]+src=)[^>]*>([\s\S]*?)<\/script>/g).reduce((sum, code) => sum + small(Buffer.from(code)).length, 0);
  while (open.length) {
    const file = open.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const code = await readFile(file);
    total += small(code).length;
    for (const next of all(code.toString(), /(?:^|[;}\s])(?:import|export)\s*(?:[\w${}*,\s]+from)?\s*["'](\.[^"']+)["']/g)) open.push(join(dirname(file), next));
  }
  return total;
}

const TEXT = new Set(['.astro', '.ts', '.mjs', '.js', '.json', '.yaml', '.yml', '.md', '.css', '.html', '.xml', '.txt', '.svg', '.toml', '.rs', '.sh', '.py', '']);
const MEDIA = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.mp4', '.mov', '.mp3', '.heic']);

/** Things that must not go out: where something was filmed, paths of somebody's computer, addresses, and `words` somebody asks for. */
export async function leaks(paths: string[], root: string, words: string[]): Promise<string[]> {
  const wrong: string[] = [];
  for (const path of paths) {
    const [name, kind] = [relative(root, path), extname(path).toLowerCase()];
    const bytes = await readFile(path);
    if (MEDIA.has(kind)) {
      const found = traces(bytes);
      if (found.length) wrong.push(`${name} says where it was taken (${found.join(', ')})`);
    }
    const text = bytes.toString('latin1');
    if (TEXT.has(kind) || kind === '.wasm' || kind === '.parts') {
      const home = /\/(?:Users|home)\/[a-z][\w.-]+\//i.exec(text)?.[0];
      if (home && home !== '/home/runner/') wrong.push(`${name} has a path of somebody's computer in it (${home})`);
    }
    if (TEXT.has(kind) && !name.endsWith('pnpm-lock.yaml')) {
      const mail = /[\w.+-]+@[\w-]+\.(?:com|co|org|net|io|dev)\b/.exec(text)?.[0];
      if (mail) wrong.push(`${name} has a mail address in it (${mail})`);
    }
    for (const word of words) if (`${name}\n${text}`.toLowerCase().includes(word.toLowerCase())) wrong.push(`${name} has the private word no. ${words.indexOf(word) + 1} in it`);
  }
  return wrong;
}
