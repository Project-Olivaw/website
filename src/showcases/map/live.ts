import { calm, type Start } from '../../lib/live';
import type { Ask, Answer } from '../../lib/mapper/mapper.worker';
import type { Pose } from '../../lib/mapper/mapper';
import { cast, room, scan, TOUR } from '../../lib/mapper/room';
import { VIEW } from './view';

const [SIZE, CELL] = [260, 0.05];
/** metres and radians a second, and how close to a wall */
const [FAST, ROUND, NEAR] = [0.62, 1.3, 0.2];
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export const start: Start = async ({ at, wake }) => {
  const [canvas, tour] = [at<HTMLCanvasElement>('canvas'), at<HTMLButtonElement>('tour')];
  const pen = canvas.getContext('2d')!;
  const paper = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE });
  const map = paper.getContext('2d')!;
  let worker: Worker;
  let [here, guess]: [Pose, Pose] = [{ x: 0, y: 0, a: 0 }, { x: 0, y: 0, a: 0 }];
  /** The scan that the last answer was about, and the one the worker is thinking about. */
  let [points, sent]: [Float32Array, Float32Array] = [new Float32Array(), new Float32Array()];
  let trail: [number, number][] = [];
  let [waiting, since, scans, leg, alone, seen] = [true, 0, 0, 0, false, false];
  let target: [number, number] | undefined;
  const keys = new Set<string>();
  let colours = { ink: '', free: '', soft: '' };
  let last: Uint8Array | undefined;

  /** Walls in ink, free floor in the colour of the page; what nobody has seen stays grey. */
  const colour = (cells: Uint8Array): void => {
    last = cells;
    const image = map.createImageData(SIZE, SIZE);
    const [ink, free] = [colours.ink, colours.free].map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
    cells.forEach((value, i) => {
      const o = ((SIZE - 1 - Math.floor(i / SIZE)) * SIZE + (i % SIZE)) * 4;
      if (value > 150) image.data.set([...ink!, Math.min(255, (value - 128) * 3)], o);
      else if (value < 118) image.data.set([...free!, Math.min(255, (128 - value) * 4)], o);
    });
    map.putImageData(image, 0, 0);
  };

  const open = async (): Promise<void> => {
    worker?.terminate();
    worker = new Worker(new URL('../../lib/mapper/mapper.worker.ts', import.meta.url), { type: 'module' });
    const ready = new Promise<void>((done, fail) => {
      worker.onmessage = () => done();
      worker.onerror = (e) => fail(new Error(e.message));
    });
    worker.postMessage({ size: SIZE, cell: CELL } satisfies Ask);
    await ready;
    worker.onmessage = ({ data }: MessageEvent<Answer>) => {
      waiting = false;
      scans++;
      [guess, points] = [data.pose, sent];
      if (data.map) colour(data.map);
      at('error').textContent = `${Math.round(Math.hypot(guess.x - here.x, guess.y - here.y) * 100)} cm`;
      at('scans').textContent = String(scans);
      at('loops').textContent = String(data.loops);
      wake();
    };
  };

  const forget = async (): Promise<void> => {
    [here, guess, trail, points, scans, leg, waiting, target] = [{ x: 0, y: 0, a: 0 }, { x: 0, y: 0, a: 0 }, [], new Float32Array(), 0, 0, true, undefined];
    map.clearRect(0, 0, SIZE, SIZE);
    await open();
    waiting = false;
    since = 1;
    wake();
  };

  const drive = (on: boolean): void => {
    alone = on;
    tour.setAttribute('aria-pressed', String(on));
    if (on) target = undefined;
    wake();
  };

  /** Steers to a point and stops before a wall. Returns true when it is there. */
  const steer = (x: number, y: number, dt: number): boolean => {
    const left = Math.hypot(x - here.x, y - here.y);
    if (left < 0.1) return true;
    const turn = wrap(Math.atan2(y - here.y, x - here.x) - here.a);
    go(dt, Math.max(0, Math.cos(turn)) ** 3, Math.max(-1, Math.min(1, turn * 3)));
    return false;
  };
  const go = (dt: number, ahead: number, round: number): void => {
    here.a = wrap(here.a + round * ROUND * dt);
    const step = ahead * FAST * dt;
    const [x, y] = [here.x + step * Math.cos(here.a), here.y + step * Math.sin(here.a)];
    const way = Math.sign(step);
    if (step && cast(here.x, here.y, way * Math.cos(here.a), way * Math.sin(here.a)) > NEAR + 0.05 && (room(x, y) > NEAR || room(x, y) > room(here.x, here.y))) Object.assign(here, { x, y });
  };

  const theme = (): void => {
    const style = getComputedStyle(canvas);
    colours = { ink: style.getPropertyValue('--ink').trim(), free: style.getPropertyValue('--ground').trim(), soft: style.getPropertyValue('--soft').trim() };
    if (last) colour(last);
  };

  const place = (e: PointerEvent): [number, number] => {
    const box = canvas.getBoundingClientRect();
    return [VIEW.x + ((e.clientX - box.left) / box.width) * VIEW.w, VIEW.y + (1 - (e.clientY - box.top) / box.height) * VIEW.h];
  };
  const head = (e: PointerEvent): void => {
    drive(false);
    target = place(e);
    wake();
  };
  // A finger that moves scrolls the page, so for a finger it is a tap.
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') return;
    canvas.setPointerCapture(e.pointerId);
    head(e);
  });
  canvas.addEventListener('click', (e) => {
    if ((e as PointerEvent).pointerType === 'touch') head(e as PointerEvent);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.buttons && target) target = place(e);
  });
  const arrows = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  canvas.addEventListener('keydown', (e) => {
    if (!arrows.includes(e.key)) return;
    e.preventDefault();
    keys.add(e.key);
    target = undefined;
    drive(false);
  });
  canvas.addEventListener('keyup', (e) => keys.delete(e.key));
  canvas.addEventListener('blur', () => keys.clear());
  tour.addEventListener('click', () => drive(!alone));
  at('again').addEventListener('click', () => void forget());

  theme();
  await open();
  waiting = false;
  if (!calm()) drive(true);

  const draw = (): void => {
    const [w, h, sharp] = [canvas.clientWidth, canvas.clientHeight, Math.min(2, devicePixelRatio)];
    if (canvas.width !== Math.round(w * sharp)) Object.assign(canvas, { width: Math.round(w * sharp), height: Math.round(h * sharp) });
    const m = canvas.width / VIEW.w;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, canvas.width, canvas.height);
    // From here on in metres, y up.
    pen.setTransform(m, 0, 0, -m, -VIEW.x * m, (VIEW.y + VIEW.h) * m);
    const half = (SIZE * CELL) / 2;
    pen.save();
    pen.scale(1, -1);
    pen.imageSmoothingEnabled = false;
    pen.drawImage(paper, -half, -half, 2 * half, 2 * half);
    pen.restore();

    pen.strokeStyle = colours.soft;
    pen.lineWidth = 0.02;
    pen.beginPath();
    for (const [x, y] of trail) pen.lineTo(x, y);
    pen.stroke();

    // What the lidar sees now, put where the robot believes it is.
    const [c, s] = [Math.cos(guess.a), Math.sin(guess.a)];
    pen.fillStyle = '#f95b16';
    for (let i = 0; i < points.length; i += 2) {
      const [px, py] = [points[i]!, points[i + 1]!];
      pen.fillRect(guess.x + c * px - s * py - 0.022, guess.y + s * px + c * py - 0.022, 0.044, 0.044);
    }
    // The car, 250 by 180 mm.
    pen.translate(here.x, here.y);
    pen.rotate(here.a);
    pen.fillStyle = colours.ink;
    for (const [x, y] of [[-0.11, 0.075], [-0.11, -0.115], [0.04, 0.075], [0.04, -0.115]] as const) pen.fillRect(x, y, 0.09, 0.04);
    pen.fillStyle = '#f95b16';
    pen.fillRect(-0.125, -0.08, 0.25, 0.16);
    pen.fillStyle = colours.free;
    pen.beginPath();
    pen.arc(-0.01, 0, 0.045, 0, 7);
    pen.fill();
    pen.fillRect(0.08, -0.05, 0.02, 0.1);
  };

  return {
    frame(dt) {
      // The first scan fixes where the map's zero is: the car stands still until it has been understood.
      if (!scans) dt = Math.min(dt, 0);
      if (keys.size) go(dt, Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown')), Number(keys.has('ArrowLeft')) - Number(keys.has('ArrowRight')));
      else if (target) {
        if (steer(...target, dt)) target = undefined;
      } else if (alone && steer(...TOUR[leg]!, dt)) leg = (leg + 1) % TOUR.length;

      since += scans ? dt : 1;
      // Ten turns a second, like the sensor; fewer when the computer needs longer to understand one.
      const moving = keys.size > 0 || !!target || alone;
      if (!waiting && since > 0.1 && (moving || !seen)) {
        [since, waiting, seen] = [0, true, true];
        sent = scan(here);
        const [x, y] = trail.at(-1) ?? [99, 99];
        if (Math.hypot(here.x - x, here.y - y) > 0.05) trail.push([here.x, here.y]);
        if (trail.length > 900) trail.shift();
        worker.postMessage({ scan: sent } satisfies Ask);
      }
      draw();
      return moving;
    },
    theme,
  };
};
