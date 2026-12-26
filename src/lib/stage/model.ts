/** What `tools/models/pack.py` writes, and what the graphics card gets. */
export interface Part {
  /** name in the CAD */ n: string;
  /** colour */ c: number;
  /** body: what it moves with */ b: number;
  /** first vertex, how many */ v: [number, number];
  /** first triangle, how many */ t: [number, number];
  /** middle */ m: [number, number, number];
  /** where it goes when the robot comes apart */ e: [number, number, number];
  /** its lowest and highest corner, measured while unpacking */ box: [[number, number, number], [number, number, number]];
}

export interface Header {
  points: number;
  triangles: number;
  low: [number, number, number];
  high: [number, number, number];
  step: number;
  colours: string[];
  bodies: string[];
  parts: Part[];
}

export interface Model {
  header: Header;
  /** Three corners for each triangle, STRIDE bytes each: place, part, normal, distance to the lines. */
  corners: ArrayBuffer;
}

export const STRIDE = 16;

/** Unpacks a file (after gunzip). Runs in a worker: tens of milliseconds on a phone. */
export function decode(file: ArrayBuffer): Model {
  const bytes = new Uint8Array(file);
  if (String.fromCharCode(...bytes.subarray(0, 4)) !== 'OLV1') throw new Error('not a model file');
  const length = new DataView(file).getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + length))) as Header;
  const { points, triangles } = header;
  let at = 8 + length;

  const [n3, places] = [points * 3, new Float32Array(points * 3)];
  const plane = (k: number, i: number): number => bytes[at + k * n3 + i]!;
  for (const part of header.parts) {
    const [first, count] = part.v;
    part.box = [[0, 0, 0], [0, 0, 0]];
    for (let axis = 0; axis < 3; axis++) {
      let [sum, low, high] = [0, Infinity, 0];
      for (let i = first; i < first + count; i++) {
        const j = axis * points + i;
        const z = plane(0, j) | (plane(1, j) << 8) | (plane(2, j) << 16);
        sum += (z >>> 1) ^ -(z & 1);
        places[i * 3 + axis] = sum;
        if (sum < low) low = sum;
        if (sum > high) high = sum;
      }
      part.box[0][axis] = header.low[axis]! + low * header.step;
      part.box[1][axis] = header.low[axis]! + high * header.step;
    }
  }
  at += n3 * 3;

  const corner = new Uint32Array(triangles * 3);
  for (const { v: [firstPoint], t: [first, count] } of header.parts) {
    let top = 0;
    for (let i = first * 3; i < (first + count) * 3; i++) {
      const v = top - (bytes[at + i]! | (bytes[at + triangles * 3 + i]! << 8));
      if (v >= top) top = v + 1;
      corner[i] = firstPoint + v;
    }
  }
  at += triangles * 6;
  return { header, corners: build(header, places, corner, bytes.subarray(at, at + triangles)) };
}

/** Smooth normals across every edge that is not a real edge of the part; the real ones stay sharp and become lines. */
function build(header: Header, places: Float32Array, corner: Uint32Array, lines: Uint8Array): ArrayBuffer {
  const count = corner.length;
  const face = new Float32Array(count);
  for (let i = 0; i < count; i += 3) {
    const [a, b, c] = [corner[i]! * 3, corner[i + 1]! * 3, corner[i + 2]! * 3];
    const [ux, uy, uz] = [places[b]! - places[a]!, places[b + 1]! - places[a + 1]!, places[b + 2]! - places[a + 2]!];
    const [vx, vy, vz] = [places[c]! - places[a]!, places[c + 1]! - places[a + 1]!, places[c + 2]! - places[a + 2]!];
    face[i] = uy * vz - uz * vy;
    face[i + 1] = uz * vx - ux * vz;
    face[i + 2] = ux * vy - uy * vx;
  }
  // Corners at the same point that meet across a smooth edge share a normal: join them.
  const parent = new Uint32Array(count).map((_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  const seen = new Map<number, number>();
  for (let t = 0; t < count / 3; t++) {
    for (let e = 0; e < 3; e++) {
      if (lines[t]! & (1 << e)) continue;
      const [i, j] = [t * 3 + e, t * 3 + ((e + 1) % 3)];
      const [a, b] = [corner[i]!, corner[j]!];
      const key = a < b ? a * 1048576 + b : b * 1048576 + a;
      const other = seen.get(key);
      if (other === undefined) {
        seen.set(key, a < b ? i * 3 + (j % 3) : j * 3 + (i % 3));
      } else {
        const low = Math.floor(other / 3);
        const high = low - (low % 3) + (other % 3);
        parent[root(a < b ? i : j)] = root(low);
        parent[root(a < b ? j : i)] = root(high);
      }
    }
  }
  const sum = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const [r, f] = [root(i) * 3, i - (i % 3)];
    sum[r] = sum[r]! + face[f]!;
    sum[r + 1] = sum[r + 1]! + face[f + 1]!;
    sum[r + 2] = sum[r + 2]! + face[f + 2]!;
  }

  const out = new ArrayBuffer(count * STRIDE);
  const [place16, part16, bytes8] = [new Uint16Array(out), new Uint16Array(out), new Int8Array(out)];
  const line8 = new Uint8Array(out);
  header.parts.forEach(({ t: [first, n] }, index) => {
    for (let i = first * 3; i < (first + n) * 3; i++) {
      const [p, at, k, mask] = [corner[i]! * 3, i * STRIDE, i % 3, lines[Math.floor(i / 3)]!];
      place16[at / 2] = places[p]!;
      place16[at / 2 + 1] = places[p + 1]!;
      place16[at / 2 + 2] = places[p + 2]!;
      part16[at / 2 + 3] = index;
      const r = root(i) * 3;
      const l = Math.hypot(sum[r]!, sum[r + 1]!, sum[r + 2]!) || 1;
      for (let axis = 0; axis < 3; axis++) bytes8[at + 8 + axis] = Math.round((sum[r + axis]! / l) * 127);
      // Distance to edge e: 0 at both of its ends, 1 at the corner opposite; 1 everywhere when it is not a line.
      for (let e = 0; e < 3; e++) line8[at + 12 + e] = !(mask & (1 << e)) || k === (e + 2) % 3 ? 255 : 0;
    }
  });
  return out;
}
