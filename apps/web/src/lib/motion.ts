/** True when the person asked their device for less movement. */
export const calm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion:reduce)').matches;

/** Switches light and dark. The new colours open as a circle from the button that was pressed. */
export function switchTheme(from: Element) {
  const root = document.documentElement;
  const flip = () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('taskmarg.theme', root.dataset.theme); } catch { /* private windows may refuse storage */ }
  };
  if (calm() || !document.startViewTransition) return flip();
  const b = from.getBoundingClientRect();
  const x = b.left + b.width / 2;
  const y = b.top + b.height / 2;
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.startViewTransition(flip).ready.then(() => root.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] }, { duration: 520, easing: 'ease-in-out', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
}
