import { calm } from '../live';
import { load } from './load';
import type { Part } from './model';
import type { Vec3 } from './mat4';
import { Stage, type Look } from './stage';

/** A page's colours are the drawing's colours: the canvas reads them from its own place in the page. */
export function lookOf(element: Element): Look {
  const style = getComputedStyle(element);
  const colour = (name: string): Vec3 => {
    const hex = parseInt(style.getPropertyValue(name).trim().slice(1), 16);
    return [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
  };
  return { sheet: colour('--sheet'), ink: colour('--line'), glow: [0.976, 0.357, 0.086], night: style.getPropertyValue('--night').trim() === '1' };
}

/** Names from a project file: `leg_*` means every part whose name starts with `leg_`. */
export function named(patterns: readonly string[]): (part: Part) => boolean {
  const tests = patterns.map((p) => new RegExp(`^${p.replace(/[.+?^$()|[\]\\]/g, '\\$&').replaceAll('*', '.*')}$`));
  return ({ n }) => tests.some((t) => t.test(n));
}

/** Too slow without a graphics card: those visitors keep the still picture. */
function hasCard(canvas: HTMLCanvasElement): boolean {
  const gl = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  const name = info ? String(gl!.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return !!gl && !/swiftshader|llvmpipe|software/i.test(name);
}
let card: boolean | undefined;

export interface ViewerOptions {
  model: string;
  /** names of the parts that exist outside the computer */
  real?: readonly string[];
  /** false: the visitor cannot turn it */
  turns?: boolean;
}

/** A stage that fills its canvas, takes the page's colours and turns when somebody drags it or uses the arrow keys. */
export class Viewer {
  /** What the visitor added to the view, degrees. */
  readonly hand = { az: 0, el: 0, held: false };
  private speed = 0;
  private sharp = Math.min(2, devicePixelRatio || 1);
  private slow = 0;

  private constructor(
    readonly canvas: HTMLCanvasElement,
    readonly stage: Stage,
    private readonly wake: () => void,
    turns: boolean,
  ) {
    if (turns) this.hands();
  }

  static async open(canvas: HTMLCanvasElement, { model, real = [], turns = true }: ViewerOptions, wake: () => void): Promise<Viewer> {
    card ??= hasCard(document.createElement('canvas'));
    if (!card) throw new Error('no graphics card');
    const stage = new Stage(canvas, await load(model), lookOf(canvas));
    stage.exists(named(real));
    await stage.ready();
    const viewer = new Viewer(canvas, stage, wake, turns);
    viewer.resize();
    return viewer;
  }

  resize(): void {
    const { canvas, sharp } = this;
    const [w, h] = [Math.round(canvas.clientWidth * sharp), Math.round(canvas.clientHeight * sharp)];
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
  }

  theme(): void {
    this.stage.look = lookOf(this.canvas);
  }

  /** Draws from a direction, plus what the visitor turned. True while it is still swinging. */
  draw(dt: number, az: number, el: number): boolean {
    const { hand, stage } = this;
    if (!hand.held) {
      hand.az += this.speed * dt;
      this.speed *= Math.exp(-3.2 * dt);
      hand.el *= Math.exp(-1.6 * dt);
    }
    stage.view.az = az - hand.az;
    stage.view.el = Math.max(-4, Math.min(82, el + hand.el));
    this.pace(dt);
    stage.draw();
    return hand.held || Math.abs(this.speed) > 0.5 || Math.abs(hand.el) > 0.1;
  }

  /** Fewer dots when the card cannot keep up. */
  private pace(dt: number): void {
    this.slow = dt > 0.024 && dt < 0.2 ? this.slow + 1 : Math.max(0, this.slow - 0.5);
    if (this.slow > 24 && this.sharp > 1) {
      this.sharp = Math.max(1, this.sharp * 0.75);
      this.slow = 0;
      this.resize();
    }
  }

  private hands(): void {
    const { canvas, hand } = this;
    let [x, y, t] = [0, 0, 0];
    canvas.addEventListener('pointerdown', (e) => {
      hand.held = true;
      [x, y, t, this.speed] = [e.clientX, e.clientY, e.timeStamp, 0];
      canvas.setPointerCapture(e.pointerId);
      this.wake();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!hand.held) return;
      const step = ((e.clientX - x) / canvas.clientWidth) * 200;
      hand.az += step;
      if (e.pointerType === 'mouse') hand.el += ((e.clientY - y) / canvas.clientHeight) * 90;
      const spent = Math.max(4, e.timeStamp - t) / 1000;
      this.speed = this.speed * 0.6 + (step / spent) * 0.4;
      [x, y, t] = [e.clientX, e.clientY, e.timeStamp];
      this.wake();
    });
    const drop = (): void => {
      hand.held = false;
      if (calm()) this.speed = 0;
      this.wake();
    };
    canvas.addEventListener('pointerup', drop);
    canvas.addEventListener('pointercancel', drop);
    canvas.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, 10], ArrowDown: [0, -10] }[e.key];
      if (!step) return;
      e.preventDefault();
      hand.az += step[0]!;
      hand.el += step[1]!;
      this.wake();
    });
  }
}
