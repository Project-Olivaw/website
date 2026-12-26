import { readFile } from 'node:fs/promises';
import { load } from 'js-yaml';

export const readYaml = async (path: string): Promise<unknown> => load(await readFile(path, 'utf8'));
