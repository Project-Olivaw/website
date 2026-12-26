import { calm, type Start } from '../../lib/live';
import { rest } from '../../lib/robots';
import { posePotro } from '../../lib/robots/potro';
import { ease } from '../../lib/scroll';
import { Viewer } from '../../lib/stage/viewer';

interface Settings { slug: string; model: string; real: string[]; az: number; el: number }

export const start: Start = async ({ at, set, wake }) => {
  const { slug, model, real, az, el } = set as unknown as Settings;
  const canvas = at<HTMLCanvasElement>('canvas');
  const viewer = await Viewer.open(canvas, { model, real }, wake);
  const { stage } = viewer;
  rest(slug, stage);
  const [low, high] = [stage.ground - 3, stage.ground + (stage.view.at[2] - stage.ground) * 2 + stage.view.radius * 0.3];
  const colours = at<HTMLButtonElement>('colours');
  let [painted, paint, clock] = [false, 0, 0];
  colours.addEventListener('click', () => {
    painted = !painted;
    colours.setAttribute('aria-pressed', String(painted));
    wake();
  });
  return {
    frame(dt) {
      clock += dt;
      const [w, h] = [canvas.clientWidth, canvas.clientHeight];
      // On a wide page the robot stands at the right, where the still picture was.
      stage.view.shift = w > h ? [1 - h / w, 0] : [0, 0];
      const goal = painted ? 1 : 0;
      paint += Math.sign(goal - paint) * Math.min(Math.abs(goal - paint), calm() ? 1 : dt / 1.8);
      stage.plane = paint <= 0 ? -1e4 : paint >= 1 ? 1e4 : low + (high - low) * ease(paint);
      if (slug === 'potro' && !calm()) posePotro(stage, 0.6 + clock * 1.6);
      const swing = viewer.draw(dt, calm() ? az : az + 16 * Math.sin(clock * 0.35), el);
      return swing || paint !== goal || !calm();
    },
    resize: () => viewer.resize(),
    theme: () => viewer.theme(),
  };
};
