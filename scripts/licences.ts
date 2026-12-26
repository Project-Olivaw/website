/**
 * Compares what the site says about licences with the repositories themselves, when they lie beside this one.
 * A repository that is not there is skipped and named, so nobody takes silence for a check.
 */
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { LICENCES, type Licence, type LicenceId } from '../src/lib/licences.ts';
import { readYaml } from './lib/yaml.ts';

const ROOT = join(import.meta.dirname, '..');
const PROJECTS = join(ROOT, 'src/content/projects');

const wrong: string[] = [];
const absent = new Set<string>();
let seen = 0;
for (const slug of await readdir(PROJECTS)) {
  const { repository, licence, credit } = (await readYaml(join(PROJECTS, slug, 'project.yaml'))) as { repository?: string; licence?: LicenceId; credit?: string };
  if (!repository) continue;
  const folder = join(ROOT, '..', repository);
  if (!existsSync(folder)) {
    absent.add(repository);
    continue;
  }
  seen++;
  const text = async (name: string): Promise<string> => (existsSync(join(folder, name)) ? await readFile(join(folder, name), 'utf8') : '');
  const [file, notice, several] = await Promise.all(['LICENSE', 'NOTICE', 'LICENSES.md'].map(text));
  const found = several ? 'mixed' : (Object.entries(LICENCES) as [string, Licence][]).find(([, { starts }]) => starts && file!.trimStart().startsWith(starts))?.[0];
  if (found !== licence) wrong.push(`${slug}: the site says ${licence ?? 'no licence'}, the repository says ${found ?? 'none'}.`);
  const line = /^\s*(Based on .+)$/m.exec(notice!)?.[1]?.trim();
  if (line !== credit) wrong.push(`${slug}: the site's credit line is "${credit ?? 'missing'}", the NOTICE says "${line ?? 'nothing'}".`);
}
console.log(`Licences: ${seen} projects compared with their repositories${absent.size ? `. Not here, so not compared: ${[...absent].join(', ')}` : ''}.`);
if (wrong.length) {
  console.error(wrong.map((w) => `  ${w}`).join('\n'));
  process.exitCode = 1;
}
