import { calm } from '../lib/live';

/** Clips play without sound while they are on the screen. Who asks for less motion, or saves data, starts them by hand. */
export function clips(): void {
  const byHand = calm() || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  const stopped = new WeakSet<HTMLVideoElement>();
  const seen = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        const video = target as HTMLVideoElement;
        if (!isIntersecting) video.pause();
        else if (!stopped.has(video)) void video.play().catch(() => stopped.add(video));
      }
    },
    { threshold: 0.35 },
  );
  for (const clip of document.querySelectorAll('[data-clip]')) {
    const [video, button] = [clip.querySelector('video')!, clip.querySelector('button')!];
    video.controls = false;
    button.hidden = false;
    const label = (): void => void (button.textContent = (video.paused ? button.dataset.play : button.dataset.pause) ?? '');
    for (const event of ['play', 'pause']) video.addEventListener(event, label);
    label();
    button.addEventListener('click', () => {
      if (video.paused) {
        stopped.delete(video);
        void video.play();
      } else {
        stopped.add(video);
        video.pause();
      }
    });
    if (byHand) stopped.add(video);
    seen.observe(video);
  }
}
