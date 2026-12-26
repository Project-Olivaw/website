/** Buttons that copy the text beside them. Without a clipboard they stay away, and one can still select the text. */
export function copy(): void {
  if (!navigator.clipboard) return;
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-copy]')) {
    const text = button.parentElement!.querySelector<HTMLElement>('[data-copied]')!;
    const label = button.textContent;
    button.hidden = false;
    button.addEventListener('click', async () => {
      await navigator.clipboard.writeText(text.innerText);
      button.textContent = button.dataset.done!;
      setTimeout(() => (button.textContent = label), 1600);
    });
  }
}
