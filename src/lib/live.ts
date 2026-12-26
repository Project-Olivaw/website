/**
 * Runs the moving pieces of a page. A piece is a folder in `src/showcases` with a `live.ts` that exports `start`.
 * Its code is fetched when the visitor comes near it, it runs only while it is on the screen, and it may sleep in between.
 */
export interface Piece {
  /** Draws. `dt`: seconds since the last call. Return true to be called again; otherwise it sleeps until `wake`. */
  frame(dt: number, now: number): boolean | void;
  /** The canvas or the page's colours changed. */
  resize?(): void;
  theme?(): void;
  /** Left the screen. */
  rest?(): void;
}

export interface Host {
  root: HTMLElement;
  /** Asks for a frame. */
  wake(): void;
  /** Settings from the page: `data-set` as JSON. */
  set: Record<string, unknown>;
  /** An element of the piece by its `data-at`. */
  at<T extends Element = HTMLElement>(name: string): T;
}

export type Start = (host: Host) => Promise<Piece> | Piece;

const still = matchMedia('(prefers-reduced-motion: reduce)');
/** The visitor asked for less motion: nothing moves by itself. */
export const calm = (): boolean => still.matches;

const awake = new Set<Runner>();
let last = 0;
let running = false;

function tick(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  for (const runner of awake) runner.run(dt, now / 1000);
  running = awake.size > 0;
  if (running) requestAnimationFrame(tick);
}

class Runner {
  private piece?: Piece;
  private seen = false;

  constructor(
    private readonly root: HTMLElement,
    private readonly start: () => Promise<{ start: Start }>,
  ) {}

  async open(): Promise<void> {
    const { root } = this;
    if (root.dataset.live !== undefined) return;
    root.dataset.live = 'loading';
    try {
      const { start } = await this.start();
      this.piece = await start({
        root,
        wake: () => this.wake(),
        set: JSON.parse(root.dataset.set ?? '{}') as Record<string, unknown>,
        at: <T extends Element>(name: string) => root.querySelector<T>(`[data-at="${name}"]`)!,
      });
      new ResizeObserver(() => {
        this.piece?.resize?.();
        this.wake();
      }).observe(root);
      new MutationObserver(() => this.recolour()).observe(document.documentElement, { attributeFilter: ['data-theme'] });
      matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => this.recolour());
      this.piece.frame(0, performance.now() / 1000);
      root.dataset.live = 'yes';
      this.wake();
    } catch (reason) {
      // The still picture stays: that is the fallback for old browsers and machines without a graphics card.
      root.dataset.live = 'no';
      console.info(`${root.dataset.piece}: ${reason instanceof Error ? reason.message : String(reason)}`);
    }
  }

  see(seen: boolean): void {
    this.seen = seen;
    if (seen) this.wake();
    else {
      awake.delete(this);
      this.piece?.rest?.();
    }
  }

  wake(): void {
    if (!this.seen || !this.piece) return;
    awake.add(this);
    if (running) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(tick);
  }

  run(dt: number, now: number): void {
    if (!this.piece!.frame(dt, now)) awake.delete(this);
  }

  private recolour(): void {
    this.piece?.theme?.();
    this.wake();
  }
}

/** Finds the pieces of a page. `find` gives the code of a piece by its name. */
export function live(find: (name: string) => (() => Promise<{ start: Start }>) | undefined): void {
  const runners = new Map<Element, Runner>();
  const near = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        near.unobserve(target);
        void runners.get(target)!.open();
      }
    },
    { rootMargin: '60% 0px' },
  );
  const seen = new IntersectionObserver((entries) => entries.forEach(({ target, isIntersecting }) => runners.get(target)!.see(isIntersecting)), { rootMargin: '5% 0px' });
  for (const root of document.querySelectorAll<HTMLElement>('[data-piece]')) {
    const start = find(root.dataset.piece!);
    if (!start) continue;
    runners.set(root, new Runner(root, start));
    near.observe(root);
    seen.observe(root);
  }
}
