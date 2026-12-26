/** How far a tall block with a sticky picture has been scrolled: 0 when it fills the screen, 1 when it is about to leave. */
export function scrolled(block: HTMLElement): number {
  const { top, height } = block.getBoundingClientRect();
  const way = height - innerHeight;
  return way <= 0 ? 0 : Math.min(1, Math.max(0, -top / way));
}

/** 0 before `from`, 1 after `to`, smooth in between. */
export const phase = (x: number, from: number, to: number): number => ease(Math.min(1, Math.max(0, (x - from) / (to - from))));

export const ease = (t: number): number => t * t * (3 - 2 * t);
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
