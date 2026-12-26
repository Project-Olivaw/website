import { calm, type Start } from '../../lib/live';
import { Owl } from '../../lib/minds/minds';
import { ease } from '../../lib/scroll';
import { chain, move, turn } from '../../lib/stage/mat4';
import type { Glass } from '../../lib/stage/stage';
import { Viewer } from '../../lib/stage/viewer';

/** From the owl's params.toml: the height of its pitch axis and where the displays are, in millimetres. */
const AXIS = 84.5;
const [GLASS, SPACING, EYE, LIT] = [16.05, 30, 0.4, [21.74, 10.86]] as const;
const RAD = Math.PI / 180;

const display = (side: 1 | -1): Glass => ({
  body: 'head',
  corner: [GLASS + 0.05, (side * SPACING) / 2 - LIT[0] / 2, AXIS + EYE + LIT[1] / 2],
  across: [0, LIT[0], 0],
  down: [0, 0, -LIT[1]],
});

export const start: Start = async ({ root, at, set, wake }) => {
  const { model, real } = set as { model: string; real: string[] };
  const canvas = at<HTMLCanvasElement>('canvas');
  const [viewer, owl] = await Promise.all([Viewer.open(canvas, { model, real }, wake), Owl.wake(20261225)]);
  const { stage } = viewer;
  stage.displays(display(1), display(-1));
  await stage.ready();
  Object.assign(stage.view, { at: [0, 0, 64], radius: 74 });

  const [colours, asleep] = [at<HTMLButtonElement>('colours'), at('asleep').firstElementChild as HTMLElement];
  let [painted, paint, clock, heard, looked, drawn] = [false, 0, 0, 0, 0, -1];
  /** While it reacts to news it does not follow the pointer. */
  let busy = 0;

  const news = (message: Record<string, unknown>): void => {
    heard = clock;
    owl.say(message);
    wake();
  };
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-state]')) {
    button.addEventListener('click', () => {
      busy = clock + 3.2;
      const state = button.dataset.state!;
      news({ do: 'clear' });
      news({ do: 'state', state, source: 'website/visitor', ...(state === 'message' && { count: 3, icon: 'mail' }) });
    });
  }
  let hand = 0;
  const pat = (): void => {
    hand = clock + 0.35;
    owl.touch(true);
    heard = clock;
    wake();
  };
  at('pat').addEventListener('click', pat);
  colours.addEventListener('click', () => {
    painted = !painted;
    colours.setAttribute('aria-pressed', String(painted));
    wake();
  });
  let down = { x: 0, y: 0, t: 0 };
  canvas.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY, t: e.timeStamp }));
  canvas.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 7 && e.timeStamp - down.t < 350) pat();
  });
  owl.say({ do: 'hello', v: 1 });
  owl.say({ do: 'beat' });
  addEventListener(
    'pointermove',
    ({ clientX, clientY }) => {
      if (clock < busy || clock - looked < 0.09 || viewer.hand.held) return;
      const box = canvas.getBoundingClientRect();
      if (box.bottom < 0 || box.top > innerHeight) return;
      // The visitor sits about 300 mm in front of the owl; its head fills a third of the picture.
      const mm = 150 / Math.min(box.width, box.height);
      const [x, y] = [(clientX - box.left - box.width / 2) * mm, (box.top + box.height * 0.36 - clientY) * mm];
      looked = clock;
      news({ do: 'look', yaw: Math.round(Math.atan2(x, 170) / RAD + stage.view.az), pitch: Math.round(Math.atan2(y, 170) / RAD), speed: 0.8, hold_ms: 2500 });
    },
    { passive: true },
  );

  return {
    frame(dt) {
      clock += dt;
      if (hand && clock > hand) {
        owl.touch(false);
        hand = 0;
      }
      // A program that is alive says so. When nobody is here the page goes quiet, and the owl falls asleep by itself.
      if (clock - heard < 30 && Math.floor(clock / 4) !== Math.floor((clock - dt) / 4)) owl.say({ do: 'beat' });
      owl.live(dt);
      if (asleep.hidden === owl.asleep) asleep.hidden = !owl.asleep;

      const axis = move(0, 0, AXIS);
      const neck = chain(axis, turn('z', owl.yaw * RAD), move(0, 0, -AXIS));
      stage.pose('neck', neck);
      stage.pose('head', chain(neck, axis, turn('y', -owl.pitch * RAD), move(0, 0, -AXIS)));
      const picture = Math.floor(clock * 25);
      if (picture !== drawn) {
        drawn = picture;
        owl.eyes().forEach((dots, i) => stage.dots(i, dots));
      }

      const goal = painted ? 1 : 0;
      paint += Math.sign(goal - paint) * Math.min(Math.abs(goal - paint), calm() ? 1 : dt / 1.8);
      stage.plane = paint <= 0 ? -1e4 : paint >= 1 ? 1e4 : 128 * ease(paint) - 2;
      viewer.draw(dt, 14, 8);
      return true;
    },
    resize: () => viewer.resize(),
    theme: () => viewer.theme(),
  };
};
