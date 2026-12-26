import type { ImageMetadata } from 'astro';
import { getCollection, type CollectionEntry } from 'astro:content';
import { STAGES } from '../content.config';

export type Project = CollectionEntry<'projects'>;
export type Clip = CollectionEntry<'footage'>;
export type Stage = (typeof STAGES)[number];

const byFolder = <T>(files: Record<string, T>): Map<string, T> => new Map(Object.entries(files).map(([path, value]) => [path.split('/projects/')[1]!, value]));

const models = byFolder(import.meta.glob<string>('/src/content/projects/*/model.parts', { query: '?url', import: 'default', eager: true }));
const stills = byFolder(import.meta.glob<ImageMetadata>('/src/content/projects/*/stills/*.webp', { import: 'default', eager: true }));
const rows = byFolder(import.meta.glob<{ width: number; height: number }>('/src/content/projects/*/stills/row.json', { import: 'default', eager: true }));
const videos = byFolder(import.meta.glob<string>('/src/content/projects/*/footage/*/*.mp4', { query: '?url', import: 'default', eager: true }));

export async function allProjects(): Promise<Project[]> {
  return (await getCollection('projects')).sort((a, b) => a.data.order - b.data.order);
}

/** Tools without a story are a line in a list; everything else has a page. */
export const hasPage = ({ data }: Project): boolean => data.group !== 'tools' || data.story.length > 0;

export const modelOf = (project: Project): string | undefined => models.get(`${project.id}/model.parts`);

export type StillName = 'now-light' | 'now-dark' | 'whole-light' | 'whole-dark' | 'apart-light' | 'apart-dark' | 'row-light' | 'row-dark' | 'row-whole';

export function still(project: Project, name: StillName): ImageMetadata {
  const picture = stills.get(`${project.id}/stills/${name}.webp`);
  if (!picture) throw new Error(`${project.id} has a model but no picture "${name}". Run: pnpm stills ${project.id}`);
  return picture;
}

/** Width and height of a robot in the row, millimetres. */
export function sizeOf(project: Project): { width: number; height: number } {
  const size = rows.get(`${project.id}/stills/row.json`);
  if (!size) throw new Error(`${project.id} has no stills/row.json. Run: pnpm stills ${project.id}`);
  return size;
}

export function videoOf(clip: Clip, file: string): string {
  const url = videos.get(`${clip.id.replace('/', '/footage/')}/${file}`);
  if (!url) throw new Error(`The clip ${clip.id} names the file ${file}, but it is not there. Run: pnpm footage`);
  return url;
}

export async function clipOf(project: Project, name: string): Promise<Clip | undefined> {
  return (await getCollection('footage')).find((clip) => clip.id === `${project.id}/${name}`);
}

/** What happened outside the computer. */
export const OUTSIDE: readonly Stage[] = ['printed', 'built', 'moves'];
export { STAGES };
