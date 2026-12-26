/**
 * From page to page the robot that somebody pressed flies to its place on the next page, and back to the same place on return.
 * Only that one gets the name of the transition: with a name on all of them, robots would cross the screen from far away.
 */
export function fly(): void {
  document.addEventListener('click', ({ target }) => {
    const link = (target as Element).closest<HTMLElement>('a[data-robot]');
    const robot = link?.querySelector<HTMLElement>('[data-flies]');
    if (!robot) return;
    for (const other of document.querySelectorAll<HTMLElement>('[data-flies]')) other.style.viewTransitionName = '';
    robot.style.viewTransitionName = `robot-${link!.dataset.robot}`;
  });
}
