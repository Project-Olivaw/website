import { apart, rest, roomOf } from '../../src/lib/robots';
import { load } from '../../src/lib/stage/load';
import { Stage, type Look } from '../../src/lib/stage/stage';
import { named } from '../../src/lib/stage/viewer';

export interface Order {
  slug: string;
  real: string[];
  az: number;
  el: number;
  size: number;
}

/** The colours of src/styles/tokens.css. */
const LOOKS: Record<'light' | 'dark', Look> = {
  light: { sheet: [1, 1, 1], ink: [0.122, 0.114, 0.102], glow: [0.976, 0.357, 0.086], night: false },
  dark: { sheet: [0.118, 0.114, 0.106], ink: [0.925, 0.906, 0.875], glow: [0.976, 0.357, 0.086], night: true },
};

const canvas = document.querySelector('canvas')!;

/** Every still picture of a robot as a PNG, with the size of a dot in millimetres. */
async function stills({ slug, real, az, el, size }: Order): Promise<Record<string, { png: string; mm: number }>> {
  canvas.width = canvas.height = size;
  canvas.style.width = canvas.style.height = `${size / 2}px`;
  const stage = new Stage(canvas, await load(`/src/content/projects/${slug}/model.parts`), LOOKS.light);
  rest(slug, stage);
  await stage.ready();
  const out: Record<string, { png: string; mm: number }> = {};
  const [near, far] = [{ at: stage.view.at, radius: stage.view.radius }, roomOf(stage)];
  const isReal = named(real);
  const take = (name: string): void => {
    stage.draw();
    out[name] = { png: canvas.toDataURL('image/png').split(',')[1]!, mm: (2 * stage.view.radius) / size };
  };
  for (const theme of ['light', 'dark'] as const) {
    stage.look = LOOKS[theme];
    Object.assign(stage.view, { az, el, fov: 20 });
    stage.shadows = 1;
    stage.exists(isReal);
    take(`now-${theme}`);
    apart(stage, 1, near, far);
    take(`apart-${theme}`);
    apart(stage, 0, near, far);
    stage.exists(() => true);
    take(`whole-${theme}`);
    // For the row of robots: from afar and almost level, so that every foot is on the line.
    Object.assign(stage.view, { el: 1.5, fov: 9 });
    stage.shadows = 0;
    if (theme === 'light') take('row-whole');
    stage.exists(isReal);
    take(`row-${theme}`);
  }
  return out;
}

Object.assign(window, { stills });
