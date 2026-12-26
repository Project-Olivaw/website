/** The button beside a row that is wider than the screen: not every mouse can scroll sideways. At the end it goes back to the start. */
export function row(): void {
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-row]')) {
    const list = document.getElementById(button.dataset.row!)!;
    const wide = (): boolean => list.scrollWidth > list.clientWidth + 8;
    const show = (): void => void (button.hidden = !wide());
    new ResizeObserver(show).observe(list);
    button.addEventListener('click', () => {
      const end = list.scrollLeft + list.clientWidth > list.scrollWidth - 8;
      list.scrollTo({ left: end ? 0 : list.scrollLeft + list.clientWidth * 0.7, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    });
  }
}
