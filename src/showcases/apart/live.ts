import { calm, type Start } from '../../lib/live';
import { apart, rest, roomOf } from '../../lib/robots';
import { named, Viewer } from '../../lib/stage/viewer';
import { ease, phase, scrolled } from '../../lib/scroll';

interface Settings { slug: string; model: string; real: string[]; az: number; el: number }

export const start: Start = async ({ root, at, set, wake }) => {
  const { slug, model, real, az, el } = set as unknown as Settings;
  const canvas = at<HTMLCanvasElement>('canvas');
  const viewer = await Viewer.open(canvas, { model, real }, wake);
  const { stage } = viewer;
  rest(slug, stage);
  const [radius, middle, far, isReal, colours] = [stage.view.radius, stage.view.at, roomOf(stage), named(real), at<HTMLButtonElement>('colours')];
  let [painted, paint, moved] = [false, 0, -1];
  // Parts leave one after the other: what sits outside goes first.
  const order = stage.parts.map(({ e }) => Math.hypot(...e));
  const furthest = Math.max(1, ...order);

  colours.addEventListener('click', () => {
    painted = !painted;
    colours.setAttribute('aria-pressed', String(painted));
    wake();
  });
  addEventListener('scroll', wake, { passive: true });

  return {
    frame(dt) {
      const p = calm() ? 0.5 : scrolled(root);
      const open = calm() ? 1 : phase(p, 0.16, 0.5) * (1 - phase(p, 0.78, 0.98));
      const wide = canvas.clientWidth > canvas.clientHeight * 1.15;
      stage.view.shift = wide ? [0.3, -0.02] : [0, -0.26];
      const margin = wide ? 1.02 : 1.12;
      apart(stage, open, { at: middle, radius: radius * margin }, { at: far.at, radius: far.radius * margin });
      stage.spread = (_, i) => ease(Math.min(1, Math.max(0, open * 1.7 - 0.7 * (1 - order[i]! / furthest))));

      const goal = painted ? 1 : 0;
      paint += Math.sign(goal - paint) * Math.min(Math.abs(goal - paint), calm() ? 1 : dt / 1.6);
      // Painted from the bed up, over the height the parts have now.
      const [low, high] = [stage.ground - 4 - 130 * open, stage.ground + radius * 2.1 + 200 * open];
      stage.plane = paint <= 0 ? -1e4 : paint >= 1 ? 1e4 : low + (high - low) * ease(paint);
      if (moved < 0) stage.exists(isReal);
      const swing = viewer.draw(dt, az - 34 + 78 * p, el + 6 * open);
      const still = p === moved && paint === goal;
      moved = p;
      return swing || !still;
    },
    resize: () => viewer.resize(),
    theme: () => viewer.theme(),
  };
};
