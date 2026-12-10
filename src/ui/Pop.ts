/** One-shot floating text (CSS animation removes it), e.g. "Drift!" over the cab. */
export function popText(parent: HTMLElement, text: string, cls: string, x: number, y: number): void {
  const el = document.createElement('div');
  el.className = cls;
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  parent.appendChild(el);
  el.addEventListener('animationend', () => el.remove());
}
