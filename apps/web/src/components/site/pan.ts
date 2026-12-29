import { calm } from '@/lib/motion';

/** Where a picture of the app looks: a board column, screens to the right of where a timeline starts, and how far down (0 top, 1 end). */
export interface Look { col?: number; ahead?: number; down?: number }

const start = new WeakMap<Element, number>();
const slide = (el: Element, to: ScrollToOptions) => el.scrollTo({ ...to, behavior: calm() ? 'auto' : 'smooth' });

/** Slides what does not fit into view, like a finger would. Where everything fits, nothing moves. */
export function look(page: Element | null | undefined, { col = 0, ahead = 0, down = 0 }: Look) {
  if (!page) return;
  const board = page.querySelector('.board');
  const columns = board?.querySelectorAll<HTMLElement>('.col');
  if (board && columns?.[col]) slide(board, { left: columns[col].offsetLeft - columns[0]!.offsetLeft });
  const line = page.querySelector('.gantt');
  if (line) {
    if (!start.has(line)) start.set(line, line.scrollLeft); // it opens at today
    slide(line, { left: start.get(line)! + ahead * line.clientWidth * 0.5 });
  }
  slide(page, { top: down * (page.scrollHeight - page.clientHeight) });
}
