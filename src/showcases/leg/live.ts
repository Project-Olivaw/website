import { legJoints } from '../../lib/linkage';
import { calm, type Start } from '../../lib/live';
import { Floor, posePotro, stance } from '../../lib/robots/potro';
import { Viewer } from '../../lib/stage/viewer';
import { BOX, body, lift, NAMES, NEAR, PARTS, pins, START } from './draw';

const TURN = 2 * Math.PI;

/** The near leg's distance from the middle of the robot: the millimetres of the drawing are exact there. */
const PLANE = -52;

/** The robot's CAD under the lines. Without a graphics card the drawing alone does the job. */
async function solid(canvas: HTMLCanvasElement, model: string, wake: () => void): Promise<Viewer | undefined> {
  try {
    const viewer = await Viewer.open(canvas, { model, turns: false }, wake);
    const { stage } = viewer;
    stage.exists((part) => stage.bodyOf(part).startsWith(`${NEAR}_`));
    Object.assign(stage, { ground: 0, shadows: 0, sun: [0.29, -0.84, 0.46] });
    Object.assign(stage.view, { fov: 7, at: [BOX.x + BOX.w / 2, PLANE, -(BOX.y + BOX.h / 2)], radius: BOX.h / 2 });
    return viewer;
  } catch {
    return undefined;
  }
}

export const start: Start = async ({ root, at, set, wake }) => {
  const viewer = await solid(at<HTMLCanvasElement>('canvas'), set.model as string, wake);
  if (viewer) root.dataset.solid = '';
  const [svg, reach, slider, walk] = [root.querySelector('svg')!, at<SVGCircleElement>('reach'), at<HTMLInputElement>('crank'), at<HTMLButtonElement>('walk')];
  const parts = NAMES.flatMap((leg) => [...Object.entries(PARTS), ['pins', pins] as const].map(([part, path]) => ({ leg, path, nodes: root.querySelectorAll(`[data-part="${leg}-${part}"]`) })));
  const [torso, ticks, strides, arm, grip] = [at('body'), at('ticks'), at('strides'), at('arm'), at('grip')];
  const slide = (node: Element, every: number): void => node.setAttribute('transform', `translate(${(-(((way.x % every) + every) % every)).toFixed(2)} 0)`);
  const way = new Floor();
  way.step(stance(START));
  let [crank, shown, walking, held, speed] = [START, NaN, false, false, 0];

  const press = (on: boolean): void => {
    walking = on;
    walk.setAttribute('aria-pressed', String(on));
    walk.textContent = (on ? walk.dataset.stop : walk.dataset.walk)!;
    wake();
  };

  const draw = (): void => {
    if (crank === shown) return;
    // The floor is counted in small steps, however fast somebody turns.
    const steps = Number.isNaN(shown) ? 1 : Math.ceil(Math.abs(crank - shown) / 0.05);
    for (let i = 1; i <= steps; i++) if (!Number.isNaN(shown)) way.step(stance(shown + ((crank - shown) * i) / steps));
    shown = crank;
    const joints = Object.fromEntries(NAMES.map((leg) => [leg, legJoints(leg, crank)]));
    if (viewer) {
      posePotro(viewer.stage, crank);
      viewer.draw(0, -90, 0);
    } else for (const { leg, path, nodes } of parts) for (const node of nodes) node.setAttribute('d', path(joints[leg]!));
    torso.setAttribute('transform', body(crank));
    slide(ticks, 50);
    slide(strides, 63);
    const [x, z] = joints[NEAR]!.A;
    arm.setAttribute('d', `M32 0L${x.toFixed(2)} ${(-z).toFixed(2)}`);
    grip.setAttribute('cx', x.toFixed(2));
    grip.setAttribute('cy', (-z).toFixed(2));
    const degrees = Math.round((((crank % TURN) + TURN) % TURN) * (360 / TURN));
    if (document.activeElement !== slider || walking || held) slider.value = String(degrees);
    at('angle').textContent = `${degrees}°`;
    at('lift').textContent = `${lift(crank).toFixed(1)} mm`;
  };

  /** Angle of the pointer round the axle, in the direction the crank counts. */
  const angle = (e: PointerEvent): number => {
    const box = reach.getBoundingClientRect();
    return -Math.atan2(e.clientY - (box.top + box.height / 2), e.clientX - (box.left + box.width / 2));
  };
  let [from, when] = [0, 0];
  reach.addEventListener('pointerdown', (e) => {
    held = true;
    press(false);
    [from, when, speed] = [angle(e), e.timeStamp, 0];
    reach.setPointerCapture(e.pointerId);
  });
  reach.addEventListener('pointermove', (e) => {
    if (!held) return;
    const to = angle(e);
    // The front crank turns the other way round from the angle on the paper.
    const step = -Math.atan2(Math.sin(to - from), Math.cos(to - from));
    crank += step;
    speed = speed * 0.7 + ((step / Math.max(4, e.timeStamp - when)) * 1000) * 0.3;
    [from, when] = [to, e.timeStamp];
    wake();
  });
  const drop = (): void => {
    held = false;
    if (calm()) speed = 0;
    wake();
  };
  reach.addEventListener('pointerup', drop);
  reach.addEventListener('pointercancel', drop);
  slider.addEventListener('input', () => {
    press(false);
    speed = 0;
    const now = ((crank % TURN) + TURN) % TURN;
    let step = (Number(slider.value) * TURN) / 360 - now;
    if (Math.abs(step) > Math.PI) step -= Math.sign(step) * TURN;
    crank += step;
    wake();
  });
  walk.addEventListener('click', () => press(!walking));
  svg.addEventListener('dragstart', (e) => e.preventDefault());
  if (!calm()) press(true);

  return {
    frame(dt) {
      if (walking) crank += dt * 2.3;
      else if (!held && speed) {
        crank += speed * dt;
        speed *= Math.exp(-2.4 * dt);
        if (Math.abs(speed) < 0.02) speed = 0;
      }
      draw();
      return walking || held || speed !== 0;
    },
    resize: () => {
      viewer?.resize();
      shown = NaN;
    },
    theme: () => {
      viewer?.theme();
      shown = NaN;
    },
  };
};
