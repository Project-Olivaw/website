import { calm, type Start } from '../../lib/live';
import { Estel, WHEEL, type Controller } from '../../lib/robots/estel';
import { mix } from '../../lib/scroll';
import { chain, move, turnAt } from '../../lib/stage/mat4';
import { Viewer } from '../../lib/stage/viewer';

const DEGREES = 180 / Math.PI;
/** What the curve shows: seconds, and degrees up and down. */
const [SPAN, REACH] = [6, 15];

export const start: Start = async ({ root, at, set, wake }) => {
  const { model, real } = set as { model: string; real: string[] };
  const viewer = await Viewer.open(at<HTMLCanvasElement>('canvas'), { model, real }, wake);
  const { stage } = viewer;
  const robot = new Estel('lqr');
  Object.assign(stage, { ground: 0 });
  const [chart, again, fell, lean] = [at<HTMLCanvasElement>('chart'), at('again'), at('fell'), at('lean')];
  const pen = chart.getContext('2d')!;
  const curve: [number, number][] = [];
  let [clock, camera, busy] = [0, 0, true];
  let ink = '';

  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-push]')) {
    button.addEventListener('click', () => {
      if (robot.fallen) robot.stand();
      robot.push(Number(button.dataset.push));
      wake();
    });
  }
  const controllers = [...root.querySelectorAll<HTMLButtonElement>('[data-controller]')];
  for (const button of controllers) {
    button.addEventListener('click', () => {
      controllers.forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
      robot.controller = button.dataset.controller as Controller;
      robot.stand();
      wake();
    });
  }
  again.addEventListener('click', () => (robot.stand(), wake()));

  const draw = (): void => {
    const [w, h, sharp] = [chart.clientWidth, chart.clientHeight, Math.min(2, devicePixelRatio)];
    if (chart.width !== Math.round(w * sharp)) Object.assign(chart, { width: Math.round(w * sharp), height: Math.round(h * sharp) });
    pen.setTransform(sharp, 0, 0, sharp, 0, 0);
    pen.clearRect(0, 0, w, h);
    ink ||= getComputedStyle(chart).getPropertyValue('--ink');
    pen.fillStyle = ink;
    pen.fillRect(0, h / 2 - 0.5, w, 1);
    pen.strokeStyle = '#f95b16';
    pen.lineWidth = 3;
    pen.lineJoin = 'round';
    pen.beginPath();
    for (const [t, v] of curve) pen.lineTo(w - 4 - ((clock - t) / SPAN) * w, h / 2 - (Math.max(-REACH, Math.min(REACH, v)) / REACH) * (h / 2 - 3));
    pen.stroke();
  };

  return {
    frame(dt) {
      clock += dt;
      robot.live(dt);
      const tilt = robot.tilt * DEGREES;
      curve.push([clock, tilt]);
      while (curve[0]![0] < clock - SPAN) curve.shift();
      fell.hidden = !robot.fallen;
      lean.textContent = `${tilt.toFixed(1)}°`;

      // The camera follows with a delay, so one sees it roll away and come back.
      camera = mix(camera, robot.x * 1000, Math.min(1, dt * 2.8));
      const lie = robot.fallen ? -6 : 0;
      const body = chain(move(robot.x * 1000, 0, lie), turnAt('y', robot.tilt, [0, 0, WHEEL * 1000]));
      stage.poseAll(body);
      const wheels = chain(move(robot.x * 1000, 0, lie), turnAt('y', robot.turned / WHEEL + robot.tilt, [0, 0, WHEEL * 1000]));
      for (const wheel of ['wheel_left', 'wheel_right']) stage.pose(wheel, wheels);
      stage.view.at = [camera, 0, 118];
      stage.view.radius = 184;
      stage.view.shift = [0, -0.02];
      stage.ruler = { x: 0, y: -128, step: 100, strength: 1 };
      const swing = viewer.draw(dt, 52, 9);
      draw();
      busy = !calm() || Math.abs(tilt) > 0.05 || Math.abs(robot.v) > 0.002;
      return swing || busy;
    },
    resize: () => viewer.resize(),
    theme: () => {
      ink = '';
      viewer.theme();
    },
  };
};
