import { AXLES, LEGS, SOLE, legJoints, type JointName, type Leg } from '../linkage';
import { chain, move, moveSegment, turn, turnAt, type Mat4 } from '../stage/mat4';

interface Posable {
  pose(body: string, m: Mat4): void;
}

/** The two joints that say where each member is. */
const MEMBERS: Record<string, readonly [JointName, JointName]> = { k: ['A', 'E'], j: ['A', 'C'], c: ['B', 'E'], f: ['D', 'F'], upper: ['B', 'C'], lower: ['E', 'F'] };
const NAMES = Object.keys(LEGS) as Leg[];
/** The CAD is drawn at crank angle 0 with both axles in step. */
const DRAWN = Object.fromEntries(NAMES.map((leg) => [leg, legJoints(leg, 0, 0)])) as Record<Leg, ReturnType<typeof legJoints>>;

export interface Stance {
  /** height of the axles over the floor, millimetres */
  height: number;
  /** nose up, radians */
  pitch: number;
  /** x of the foot that carries most, to know how fast the floor passes */
  foot: number;
}

/** How the robot stands for a crank angle: on the lower foot of each axle. */
export function stance(crank: number, rearBehind?: number): Stance {
  const feet = NAMES.map((leg) => legJoints(leg, crank, rearBehind).G);
  const [front, rear] = [feet[0]![1] < feet[1]![1] ? feet[0]! : feet[1]!, feet[2]![1] < feet[3]![1] ? feet[2]! : feet[3]!];
  const pitch = Math.atan2(rear[1] - front[1], front[0] - rear[0]);
  return { height: SOLE - (front[1] + ((rear[1] - front[1]) * front[0]) / (front[0] - rear[0])), pitch, foot: front[0] };
}

/** Moves the walker's bodies to a crank angle. Returns how it stands, so that a page can move the floor under it. */
export function posePotro(stage: Posable, crank: number, { grounded = true, rearBehind }: { grounded?: boolean; rearBehind?: number } = {}): Stance {
  const at = stance(crank, rearBehind);
  const whole = grounded ? chain(move(0, 0, at.height), turn('y', -at.pitch)) : move(0, 0, 0);
  stage.pose('body', whole);
  for (const side of ['chain_left', 'chain_right']) stage.pose(side, whole);
  // Seen from the left (y towards you) a positive crank angle turns x towards z at the rear, and the other way at the front.
  for (const [name, fore] of [['axle_front', 1], ['axle_rear', -1]] as const) {
    const [now, then] = [legJoints(fore > 0 ? 'fl' : 'rl', crank, rearBehind), DRAWN[fore > 0 ? 'fl' : 'rl']];
    const angle = Math.atan2(now.A[1], now.A[0] - now.O[0]) - Math.atan2(then.A[1], then.A[0] - then.O[0]);
    stage.pose(name, chain(whole, turnAt('y', -angle, [(fore * AXLES) / 2, 0, 0])));
  }
  for (const leg of NAMES) {
    const [now, then] = [legJoints(leg, crank, rearBehind), DRAWN[leg]];
    for (const [member, [p, q]] of Object.entries(MEMBERS)) {
      stage.pose(`${leg}_${member}`, chain(whole, moveSegment(then[p], then[q], now[p], now[q])));
    }
  }
  return at;
}

/** Keeps count of the floor that passes under a walking robot: the foot that carries stays where it is. */
export class Floor {
  /** millimetres walked */
  x = 0;
  private foot: number | undefined;

  step({ foot }: Stance): number {
    const gone = this.foot === undefined ? 0 : this.foot - foot;
    // When the other foot takes over, the number jumps by a whole step.
    if (Math.abs(gone) < 30) this.x += gone;
    this.foot = foot;
    return this.x;
  }
}
