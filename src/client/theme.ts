/** Dark or light: what the system says, until the visitor chooses. */
export function theme(): void {
  const button = document.querySelector<HTMLButtonElement>('#theme');
  if (!button) return;
  const root = document.documentElement;
  button.hidden = false;
  button.addEventListener('click', () => {
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    const next = dark ? 'light' : 'dark';
    const swap = (): void => {
      root.dataset.theme = next;
      localStorage.setItem('theme', next);
    };
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return swap();
    // The other colours are printed over the page: see `data-swap` in motion.css.
    root.dataset.swap = '';
    void document.startViewTransition(swap).finished.finally(() => delete root.dataset.swap);
  });
}
