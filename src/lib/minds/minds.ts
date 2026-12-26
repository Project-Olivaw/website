/** The door into `minds.wasm`: the owl's mind and the eyes, the same Rust that is written for the robots. See tools/minds. */
import url from './minds.wasm?url';

interface Exports extends WebAssembly.Exports {
  memory: WebAssembly.Memory;
  line_at(): number;
  dots_at(): number;
  owl_new(seed: number): void;
  owl_line(now: number, length: number): void;
  owl_touch(now: number, down: number): void;
  owl_tick(now: number): void;
  owl_yaw(): number;
  owl_pitch(): number;
  owl_asleep(): number;
  owl_draw(now: number): void;
  eyes_new(pair: number, salt: number): void;
  eyes_cue(pair: number, now: number, expression: number, seed: number): void;
  eyes_feel(pair: number, speed: number, turn: number, tilt: number, distance: number, bearing: number, battery: number): void;
  eyes_draw(pair: number, now: number): number;
}

let shared: Promise<Exports> | undefined;
const open = (): Promise<Exports> =>
  (shared ??= fetch(url)
    .then((r) => r.arrayBuffer())
    .then((bytes) => WebAssembly.instantiate(bytes, {}))
    .then(({ instance }) => instance.exports as Exports));

/** Two pictures of 1024 bytes, left eye first, in the layout of an SSD1306. */
const pictures = (wasm: Exports): [Uint8Array, Uint8Array] => {
  const at = wasm.dots_at();
  return [new Uint8Array(wasm.memory.buffer, at, 1024), new Uint8Array(wasm.memory.buffer, at + 1024, 1024)];
};

export type OwlState = 'working' | 'needs_you' | 'message' | 'done' | 'failed';

export class Owl {
  yaw = 0;
  pitch = 0;
  private now = 0;
  private late = 0;

  private constructor(private readonly wasm: Exports) {}

  static async wake(seed: number): Promise<Owl> {
    const wasm = await open();
    wasm.owl_new(seed);
    return new Owl(wasm);
  }

  /** One line of the protocol, as a program on your computer would send it. */
  say(message: Record<string, unknown>): void {
    const bytes = new TextEncoder().encode(JSON.stringify(message));
    new Uint8Array(this.wasm.memory.buffer, this.wasm.line_at(), 320).set(bytes);
    this.wasm.owl_line(this.now, bytes.length);
  }

  touch(down: boolean): void {
    this.wasm.owl_touch(this.now, down ? 1 : 0);
  }

  get asleep(): boolean {
    return !!this.wasm.owl_asleep();
  }

  /** Lets time pass in steps of 20 ms, like the servo loop on the robot. */
  live(seconds: number): void {
    this.late = Math.min(200, this.late + seconds * 1000);
    for (; this.late >= 20; this.late -= 20) this.wasm.owl_tick((this.now += 20));
    [this.yaw, this.pitch] = [this.wasm.owl_yaw(), this.wasm.owl_pitch()];
  }

  eyes(): [Uint8Array, Uint8Array] {
    this.wasm.owl_draw(this.now);
    return pictures(this.wasm);
  }
}

export class Eyes {
  /** The expression of the last picture. When one ends, the eyes switch off and this changes. */
  playing = -1;

  private constructor(
    private readonly wasm: Exports,
    private readonly pair: number,
  ) {}

  /** `pair`: 0 to 23, one for each pair of eyes on the page. */
  static async open(pair: number, salt: number): Promise<Eyes> {
    const wasm = await open();
    wasm.eyes_new(pair, salt);
    return new Eyes(wasm, pair);
  }

  show(expression: number, ms: number, seed = 1): void {
    this.wasm.eyes_cue(this.pair, ms, expression, seed);
  }

  /** Where something is: millimetres away, degrees to the left. The eyes follow it. */
  see(distance: number, bearing: number): void {
    this.wasm.eyes_feel(this.pair, 0, 0, 0, distance, bearing * 100, 900);
  }

  draw(ms: number): [Uint8Array, Uint8Array] {
    this.playing = this.wasm.eyes_draw(this.pair, ms);
    return pictures(this.wasm);
  }
}

/** Puts a picture of the display on a small canvas, one dot for one dot. */
export function paint(context: CanvasRenderingContext2D, pages: Uint8Array, colour: readonly [number, number, number]): void {
  const image = context.createImageData(128, 64);
  for (let i = 0; i < 8192; i++) {
    if (!((pages[(i >> 10) * 128 + (i & 127)]! >> ((i >> 7) & 7)) & 1)) continue;
    image.data.set([...colour, 255], i * 4);
  }
  context.putImageData(image, 0, 0);
}
