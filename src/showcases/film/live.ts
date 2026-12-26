import { calm, type Start } from '../../lib/live';
import { apart, roomOf } from '../../lib/robots';
import { Floor, posePotro } from '../../lib/robots/potro';
import { mix, phase } from '../../lib/scroll';
import { Viewer } from '../../lib/stage/viewer';

/** Where the robot stands on the canvas. The still picture in Piece.astro has the same place. */
const place = (wide: boolean, w: number, h: number) =>
  wide ? { shift: [0.3, -0.08] as const, radius: 158 } : { shift: [0, w / h > 0.62 ? -0.03 : -0.14] as const, radius: (158 / 1.18) * Math.max(1, Math.min(1.35, (w / h) * 1.9)) };

export const start: Start = async ({ root, at, set, wake }) => {
  const { model, real } = set as { model: string; real: string[] };
  const canvas = at<HTMLCanvasElement>('canvas');
  const viewer = await Viewer.open(canvas, { model, real }, wake);
  const { stage } = viewer;
  Object.assign(stage, { ground: 0 });
  Object.assign(stage.view, { at: [0, 0, 82], radius: 158 });
  posePotro(stage, 0.6);
  const [far, floor] = [roomOf(stage), new Floor()];
  let [crank, pace] = [0.6, 0];
  const words = [...root.querySelectorAll<HTMLElement>('.step > div:first-child')];
  addEventListener('scroll', wake, { passive: true });

  return {
    frame(dt) {
      const [w, h] = [canvas.clientWidth, canvas.clientHeight];
      const wide = w >= 960;
      // Screens scrolled since the top of the page.
      const p = calm() ? 0 : Math.max(0, -root.getBoundingClientRect().top / innerHeight);
      const [printed, open, off] = [phase(p, 0.55, 1.75), phase(p, 1.95, 2.45) * (1 - phase(p, 2.75, 3.2)), phase(p, 3.25, 3.5)];

      const goal = calm() ? 0 : 1 - phase(p, 0.35, 0.6) + off;
      pace += (goal - pace) * Math.min(1, dt * 3);
      if (pace < 0.002) pace = 0;
      crank += dt * 1.9 * pace;
      const walked = floor.step(posePotro(stage, crank));

      // On a phone the words come up over the robot: they appear when they are above it.
      for (const word of words) word.style.opacity = wide || calm() ? '' : (1 - phase(word.getBoundingClientRect().top / h, 0.1, 0.24)).toFixed(2);

      const { shift, radius } = place(wide, w, h);
      stage.view.shift = [mix(shift[0], wide ? 0.34 : 0, open), mix(shift[1], wide ? -0.03 : -0.2, open)];
      apart(stage, open, { at: [0, 0, 82], radius }, { at: far.at, radius: far.radius * (wide ? 0.98 : 0.86) });
      stage.plane = p < 0.5 ? -1e4 : printed >= 1 ? 1e4 : mix(-3, 212, printed);
      stage.ruler = { x: walked, y: -78, step: 63, strength: 1 - open };
      const swing = viewer.draw(dt, mix(38, 66, phase(p, 0.5, 2.2)) - 52 * phase(p, 2.4, 3.4), 14 + 7 * open - 5 * off);
      return swing || pace > 0;
    },
    resize: () => viewer.resize(),
    theme: () => viewer.theme(),
  };
};
