import { calm, type Start } from '../../lib/live';
import { Eyes, paint } from '../../lib/minds/minds';
import { MOODS, VOICES } from './moods';

const WHITE = [237, 246, 250] as const;
const CALM = MOODS.indexOf('neutral');
const voices = import.meta.glob<string>('./voices/*.mp3', { query: '?url', import: 'default' });

export const start: Start = async ({ root, at, wake }) => {
  const canvases = (nodes: Iterable<HTMLCanvasElement>): CanvasRenderingContext2D[] => [...nodes].map((c) => c.getContext('2d')!);
  const big = canvases([at<HTMLCanvasElement>('left'), at<HTMLCanvasElement>('right')]);
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-mood]')];
  const small = buttons.map((b) => canvases(b.querySelectorAll('canvas')));
  const [face, ...rest] = await Promise.all([Eyes.open(0, 7), ...buttons.map((_, i) => Eyes.open(i + 1, i + 11))]);
  const sound = at<HTMLInputElement>('sound');
  let [mood, clock, turn, chosen] = [0, 0, 0, 0];
  let playing: HTMLAudioElement | undefined;

  /** Whole milliseconds, like the clock on the robot. It does not start at zero, so that all of them are awake already. */
  const now = (): number => Math.floor(clock) + 2000;

  const show = (which: number): void => {
    mood = which;
    chosen = clock;
    face!.show(which, now(), now() + which);
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === which)));
    wake();
  };
  const speak = async (which: number): Promise<void> => {
    const file = VOICES[MOODS[which]!];
    playing?.pause();
    if (!sound.checked || !file) return;
    playing = new Audio(await voices[`./voices/${file}.mp3`]!());
    void playing.play();
  };
  buttons.forEach((button, i) => button.addEventListener('click', () => (show(i), void speak(i))));
  // Every small pair keeps its own mood. They start one after the other, so that the wall never blinks in step.
  rest.forEach((eyes, i) => eyes.show(i, now() - i * 90, i));
  show(0);

  // The big pair looks at the pointer: what the lidar tells the real one, in degrees to the left.
  addEventListener(
    'pointermove',
    (e) => {
      if (root.dataset.live !== 'yes' || e.pointerType === 'touch') return;
      const box = big[0]!.canvas.getBoundingClientRect();
      if (box.bottom < 0 || box.top > innerHeight) return;
      face!.see(400, Math.max(-60, Math.min(60, (0.5 - e.clientX / innerWidth) * 120)));
    },
    { passive: true },
  );

  return {
    frame(dt) {
      clock += dt * 1000;
      face!.draw(now()).forEach((dots, i) => paint(big[i]!, dots, WHITE));
      // Two of the twenty small pairs in each frame: six pictures a second for each is enough.
      for (let k = 0; k < (dt === 0 ? rest.length : 3); k++, turn = (turn + 1) % rest.length) {
        rest[turn]!.draw(now()).forEach((dots, i) => paint(small[turn]![i]!, dots, WHITE));
        if (rest[turn]!.playing !== turn) rest[turn]!.show(turn, now(), now());
      }
      // Expressions end by themselves. Then the eyes are calm for a moment, and the chosen one comes back.
      if (face!.playing !== mood && face!.playing !== CALM) face!.show(CALM, now());
      if (clock - chosen > 5200) show(mood);
      return !calm() || clock - chosen < 2600;
    },
  };
};
