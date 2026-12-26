/** 4 x 4 matrices, column by column. Millimetres, x forward, y left, z up. */
export type Mat4 = Float32Array;
export type Vec3 = readonly [number, number, number];

export const identity = (): Mat4 => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

export function mul(a: Mat4, b: Mat4): Mat4 {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r]! * b[c * 4]! + a[4 + r]! * b[c * 4 + 1]! + a[8 + r]! * b[c * 4 + 2]! + a[12 + r]! * b[c * 4 + 3]!;
    }
  }
  return o;
}

export const chain = (...m: Mat4[]): Mat4 => m.reduce(mul);

export function move(x: number, y: number, z: number): Mat4 {
  const m = identity();
  m[12] = x;
  m[13] = y;
  m[14] = z;
  return m;
}

/** Turn round an axis through the origin, against the clock when the axis points at you. */
export function turn(axis: 'x' | 'y' | 'z', angle: number): Mat4 {
  const [c, s, m] = [Math.cos(angle), Math.sin(angle), identity()];
  const [i, j] = axis === 'x' ? [1, 2] : axis === 'y' ? [2, 0] : [0, 1];
  m[i * 4 + i] = c;
  m[i * 4 + j] = s;
  m[j * 4 + i] = -s;
  m[j * 4 + j] = c;
  return m;
}

/** Turn round an axis through the point `at`. */
export const turnAt = (axis: 'x' | 'y' | 'z', angle: number, at: Vec3): Mat4 =>
  chain(move(at[0], at[1], at[2]), turn(axis, angle), move(-at[0], -at[1], -at[2]));

/** The rigid move in the side view (x, z) that takes the segment p0 p1 onto q0 q1. */
export function moveSegment(p0: readonly [number, number], p1: readonly [number, number], q0: readonly [number, number], q1: readonly [number, number]): Mat4 {
  const angle = Math.atan2(q1[1] - q0[1], q1[0] - q0[0]) - Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
  // A positive angle here turns x towards z, which is a negative turn round y.
  return chain(move(q0[0], 0, q0[1]), turn('y', -angle), move(-p0[0], 0, -p0[1]));
}

export function lookAt(eye: Vec3, at: Vec3): Mat4 {
  const f = unit([at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]]);
  const r = unit(cross(f, Math.abs(f[2]) > 0.999 ? [1, 0, 0] : [0, 0, 1]));
  const u = cross(r, f);
  return new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, eye), -dot(u, eye), dot(f, eye), 1]);
}

/** `shift`: moves the picture on the screen, in half screens, without changing the perspective. */
export function lens(fov: number, aspect: number, near: number, far: number, shift: readonly [number, number] = [0, 0]): Mat4 {
  const f = 1 / Math.tan((fov * Math.PI) / 360);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, -shift[0], -shift[1], (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
}

export function flat(size: number, near: number, far: number): Mat4 {
  return new Float32Array([1 / size, 0, 0, 0, 0, 1 / size, 0, 0, 0, 0, 2 / (near - far), 0, 0, 0, (far + near) / (near - far), 1]);
}

export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export function unit(v: Vec3): Vec3 {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
