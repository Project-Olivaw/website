/**
 * E.S.T.E.L.'s balance: the nonlinear model of `docs/derivations/01-model.md` and the two controllers of its firmware, with
 * the numbers of the robot in its shell (`docs/design/2026-12-redesign-d.md`). Metres, kilograms, seconds, radians.
 */
const G = 9.80665;
const BODY = 1.32;
const HIGH = 0.0412;
const INERTIA = 5.95e-3;
export const WHEEL = 0.045;
const WHEELS = 0.1111;
const ROLL = 1.652e-4;
const ALL = BODY + WHEELS + ROLL / WHEEL ** 2;

/** The wheels' limits from params.toml: metres per second squared and per second. */
const [ACCEL, SPEED] = [5, 1.2];
const PUSH_AT = 0.08;
const PUSH_FOR = 0.02;
const PERIOD = 1 / 250;
/** It leans on its arms when it falls. */
export const PARKED = (56.8 * Math.PI) / 180;

const LEAN_MAX = 0.1;
/** Discrete LQR gains for tilt, tilt rate, position and speed. */
const K = [-40.8, -5.17, -23.3, -20.4] as const;

const limit = (v: number, most: number): number => Math.max(-most, Math.min(most, v));

/** Pole placement, `sim/src/estel_sim/pid.py`. */
const PID = (() => {
  const d = INERTIA + 2 * BODY * HIGH * WHEEL + ALL * WHEEL ** 2;
  const [alpha, beta] = [(BODY * G * HIGH) / d, (ALL * WHEEL + BODY * HIGH) / d];
  const inner = 2 * Math.PI * 2;
  const outer = inner / 12;
  const kappa = alpha / beta;
  return { kp: (alpha + inner ** 2) / beta, kd: (2 * 0.9 * inner) / beta, kpv: (2 * outer) / kappa, kiv: outer ** 2 / kappa };
})();

export type Controller = 'pid' | 'lqr';

export class Estel {
  tilt = 0.02;
  rate = 0;
  x = 0;
  v = 0;
  fallen = false;
  /** speed of the wheels against the body, metres per second at the rim, and how far they have turned */
  private wheel = 0;
  turned = 0;
  private sum = 0;
  private pushed = 0;
  private force = 0;
  private late = 0;

  constructor(public controller: Controller = 'lqr') {}

  /** A shove at chest height, newton seconds; positive is forward. */
  push(impulse: number): void {
    this.force = impulse / PUSH_FOR;
    this.pushed = PUSH_FOR;
  }

  stand(): void {
    Object.assign(this, { tilt: 0.02, rate: 0, v: 0, wheel: 0, sum: 0, x: 0, fallen: false, pushed: 0 });
  }

  live(seconds: number): void {
    for (this.late += seconds; this.late >= PERIOD; this.late -= PERIOD) this.step();
  }

  private wanted(): number {
    const { tilt, rate, x, v } = this;
    if (this.controller === 'lqr') return limit(-(K[0] * tilt + K[1] * rate + K[2] * x + K[3] * v), ACCEL);
    const candidate = this.sum - v * PERIOD;
    const lean = -PID.kpv * v + PID.kiv * candidate;
    if (Math.abs(lean) <= LEAN_MAX || lean > 0 === v > 0) this.sum = candidate;
    return limit(PID.kp * (tilt - limit(lean, LEAN_MAX)) + PID.kd * rate, ACCEL);
  }

  private step(): void {
    if (this.fallen) return;
    const wheel = limit(this.wheel + this.wanted() * PERIOD, SPEED);
    const u = (wheel - this.wheel) / PERIOD;
    this.wheel = wheel;
    this.turned += wheel * PERIOD;
    const parts = 4;
    const dt = PERIOD / parts;
    for (let i = 0; i < parts; i++) {
      const [s, c] = [Math.sin(this.tilt), Math.cos(this.tilt)];
      const f = this.pushed > 0 ? this.force : 0;
      this.pushed -= dt;
      const d = INERTIA + 2 * BODY * HIGH * WHEEL * c + ALL * WHEEL ** 2;
      const a = (BODY * G * HIGH * s + BODY * HIGH * WHEEL * this.rate ** 2 * s - (ALL * WHEEL + BODY * HIGH * c) * u + f * (WHEEL + PUSH_AT * c)) / d;
      this.rate += a * dt;
      this.tilt += this.rate * dt;
      this.v += (u + WHEEL * a) * dt;
      this.x += this.v * dt;
    }
    if (Math.abs(this.tilt) >= PARKED) Object.assign(this, { tilt: Math.sign(this.tilt) * PARKED, rate: 0, v: 0, wheel: 0, fallen: true });
  }
}
