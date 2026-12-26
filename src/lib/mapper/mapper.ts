/** The door into `mapper.wasm`: the car's own mapping code (olivaw-slam). See tools/mapper. */
interface Exports extends WebAssembly.Exports {
  memory: WebAssembly.Memory;
  start(size: number, cell: number): number;
  scan_at(): number;
  step(points: number): number;
  pose(which: number): number;
  keyframes(): number;
  loops(): number;
  map_at(): number;
}

export interface Pose {
  /** metres */
  x: number;
  y: number;
  /** radians, against the clock */
  a: number;
}

export interface Step {
  pose: Pose;
  /** one byte per cell, 0 free, 128 not known, 255 wall; only when it changed */
  map?: Uint8Array;
  keyframes: number;
  loops: number;
}

export class Mapper {
  private constructor(
    private readonly wasm: Exports,
    readonly size: number,
  ) {}

  static async from(source: BufferSource | WebAssembly.Module, size: number, cell: number): Promise<Mapper> {
    const module = source instanceof WebAssembly.Module ? source : await WebAssembly.compile(source);
    const wasm = (await WebAssembly.instantiate(module, {})).exports as Exports;
    if (!wasm.start(size, cell)) throw new Error('the map settings are not valid');
    return new Mapper(wasm, size);
  }

  /** `scan`: x and y of each point, metres, as the sensor sees them. */
  step(scan: Float32Array): Step {
    const { wasm, size } = this;
    new Float32Array(wasm.memory.buffer, wasm.scan_at(), scan.length).set(scan);
    const changed = wasm.step(scan.length / 2);
    const pose = { x: wasm.pose(0), y: wasm.pose(1), a: wasm.pose(2) };
    const result: Step = { pose, keyframes: wasm.keyframes(), loops: wasm.loops() };
    if (changed) result.map = new Uint8Array(wasm.memory.buffer, wasm.map_at(), size * size).slice();
    return result;
  }
}
