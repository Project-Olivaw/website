/**
 * Turns a video that was dropped into a project's `footage` folder into what the site needs.
 *
 *   pnpm footage                 every new video
 *   pnpm footage potro           only that project
 *
 *   --poster=4.2                 the second the still picture is taken from (default: a third of the way)
 *   --sound                      keep the sound (the page plays without it until somebody asks)
 *   --simulated                  it shows a simulation, not a real robot
 *   --again                      make it again
 *
 * For `src/content/projects/potro/footage/first-steps.mov` it writes the folder `first-steps/` with two sizes in two formats, a
 * poster and `clip.yaml`. Every trace of where it was filmed is dropped, and the result is searched for one before it is kept.
 */
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { basename, extname, join, relative } from 'node:path';
import { parseArgs, promisify } from 'node:util';
import { dump } from 'js-yaml';
import sharp from 'sharp';
import { tracesIn } from './lib/place.ts';
import { readYaml } from './lib/yaml.ts';

const run = promisify(execFile);
const ROOT = join(import.meta.dirname, '..');
export const PROJECTS = join(ROOT, 'src/content/projects');
export const VIDEO = /\.(mov|mp4|m4v|webm|mkv|avi)$/i;

export interface Options {
  poster?: number;
  sound?: boolean;
  simulated?: boolean;
  again?: boolean;
}

interface Probe {
  streams: { codec_type: string; width?: number; height?: number; color_transfer?: string; side_data_list?: { rotation?: number }[] }[];
  format: { duration: string; tags?: Record<string, string> };
}

const probe = async (file: string): Promise<Probe> => JSON.parse((await run('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file])).stdout) as Probe;
const ffmpeg = (...args: string[]): Promise<unknown> => run('ffmpeg', ['-v', 'error', '-y', ...args], { maxBuffer: 1e8 });

export const slug = (name: string): string =>
  name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Phones film in HDR; a browser would show that grey. macOS can convert it, this ffmpeg may not. */
async function plain(file: string, transfer: string | undefined, folder: string): Promise<string> {
  if (transfer !== 'arib-std-b67' && transfer !== 'smpte2084') return file;
  if (process.platform !== 'darwin') throw new Error(`${basename(file)} is an HDR video. Export it as SDR first (on a Mac this script does it by itself).`);
  const out = join(folder, 'sdr.mov');
  await run('avconvert', ['--source', file, '--output', out, '--preset', 'Preset1920x1080', '--replace']);
  return out;
}

/** What the project file says about this shot already: the text of the empty place. */
async function wantedText(project: string, name: string): Promise<unknown> {
  const { story = [] } = (await readYaml(join(PROJECTS, project, 'project.yaml'))) as { story?: { show?: { footage?: string; wanted?: unknown } }[] };
  return story.find(({ show }) => show?.footage === name)?.show?.wanted;
}

export async function take(file: string, target: string, { poster, sound = false, simulated = false }: Options, text: unknown): Promise<void> {
  const info = await probe(file);
  const video = info.streams.find((s) => s.codec_type === 'video');
  if (!video) throw new Error(`${basename(file)} has no picture in it.`);
  await rm(target, { recursive: true, force: true });
  await mkdir(target, { recursive: true });
  try {
    const source = await plain(file, video.color_transfer, target);
    const seconds = Number(info.format.duration);
    const turned = Math.abs(video.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? 0) % 180 === 90;
    const [w, h] = turned ? [video.height!, video.width!] : [video.width!, video.height!];
    const short = Math.min(w, h);
    const sizes = [...new Set([1080, 720].map((s) => Math.min(s, short)))];

    // -map_metadata -1 and -map 0:v drop the place, the phone and the data tracks of the camera.
    const clean = ['-map_metadata', '-1', '-map_chapters', '-1', '-fflags', '+bitexact', '-flags:v', '+bitexact'];
    const tracks = sound ? ['-map', '0:v:0', '-map', '0:a:0?', '-c:a', 'aac', '-b:a', '128k'] : ['-map', '0:v:0', '-an'];
    const files: { file: string; type: string; height: number }[] = [];
    for (const size of sizes) {
      const scale = w >= h ? `scale=-2:${size}` : `scale=${size}:-2`;
      const common = ['-i', source, ...tracks, ...clean, '-vf', `${scale},fps=30,format=yuv420p`, '-movflags', '+faststart'];
      await ffmpeg(...common, '-c:v', 'libsvtav1', '-crf', '38', '-preset', '6', '-svtav1-params', 'lp=4', join(target, `${size}.av1.mp4`));
      await ffmpeg(...common, '-c:v', 'libx264', '-profile:v', 'high', '-crf', '25', '-preset', 'slow', join(target, `${size}.mp4`));
      files.push({ file: `${size}.av1.mp4`, type: 'video/mp4; codecs="av01.0.08M.08"', height: size }, { file: `${size}.mp4`, type: 'video/mp4; codecs="avc1.640028"', height: size });
    }
    const still = join(target, 'still.png');
    await ffmpeg('-ss', String(poster ?? seconds / 3), '-i', source, '-frames:v', '1', still);
    // Written again from its dots alone: sharp hands no metadata over.
    const { width, height } = await sharp(still).resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 86, mozjpeg: true }).toFile(join(target, 'poster.jpg'));
    await rm(still);
    await rm(join(target, 'sdr.mov'), { force: true });

    for (const name of await readdir(target)) {
      const found = await tracesIn(join(target, name));
      if (found.length) throw new Error(`${name} still says where it was filmed (${found.join(', ')}). Nothing was kept.`);
    }
    const said = info.format.tags?.['com.apple.quicktime.creationdate'] ?? info.format.tags?.creation_time;
    if (!said) console.log('  The video does not say when it was filmed. The day of the file is used: check `filmed` in clip.yaml.');
    const filmed = new Date(said ?? (await stat(file)).mtime);
    const clip = {
      title: text ?? '',
      alt: text ?? '',
      kind: simulated ? 'simulated' : 'real',
      filmed: filmed.toLocaleDateString('sv-SE'), // the day where the camera was, as 2026-12-31
      seconds: Math.round(seconds * 10) / 10,
      width,
      height,
      sound,
      poster: './poster.jpg',
      files,
    };
    await writeFile(join(target, 'clip.yaml'), dump(clip, { lineWidth: 200, noRefs: true }));
  } catch (reason) {
    await rm(target, { recursive: true, force: true });
    throw reason;
  }
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { poster: { type: 'string' }, sound: { type: 'boolean' }, simulated: { type: 'boolean' }, again: { type: 'boolean' } },
  });
  const projects = positionals.length ? positionals : await readdir(PROJECTS);
  let made = 0;
  for (const project of projects) {
    const folder = join(PROJECTS, project, 'footage');
    if (!existsSync(join(PROJECTS, project))) throw new Error(`There is no project "${project}" in src/content/projects.`);
    if (!existsSync(folder)) continue;
    for (const file of (await readdir(folder)).filter((name) => VIDEO.test(name))) {
      const name = slug(basename(file, extname(file)));
      const target = join(folder, name);
      if (existsSync(join(target, 'clip.yaml')) && !values.again) continue;
      console.log(`${project}: ${file}`);
      const text = await wantedText(project, name);
      await take(join(folder, file), target, { ...values, poster: values.poster ? Number(values.poster) : undefined } as Options, text);
      made++;
      console.log(`  ${relative(ROOT, target)}/ is ready.`);
      console.log(text ? '  Its title and description are the text of the empty place. Read them once in clip.yaml.' : '  Now write its title and what one sees (alt) in clip.yaml. The site does not build without them.');
      console.log(`  Show it with "show: { footage: ${name} }" in ${project}/project.yaml.`);
    }
  }
  if (!made) console.log('No new videos. Drop one into src/content/projects/<project>/footage/ and run this again.');
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  main().catch((reason: Error) => {
    console.error(`Not done: ${reason.message}`);
    process.exitCode = 1;
  });
}
