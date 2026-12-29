import { describe, expect, it } from 'vitest';
import { guessColumns, parseCsv, toIsoDay } from './csv.js';

describe('CSV', () => {
  it('reads quotes, separators and line breaks inside cells', () => {
    expect(parseCsv('\ufeffTitle,Notes\r\n"Plan, build","He said ""go""\nnow"\r\n\r\nShip,\n')).toEqual([['Title', 'Notes'], ['Plan, build', 'He said "go"\nnow'], ['Ship', '']]);
    expect(parseCsv('a;b\n1;2')).toEqual([['a', 'b'], ['1', '2']]);
    expect(parseCsv('')).toEqual([]);
  });
  it('matches headings to fields', () => {
    const c = guessColumns(['Task name', 'Due Date', 'Owner']);
    expect([c.title, c.due, c.assignee, c.status]).toEqual([0, 1, 2, -1]);
  });
  it('reads day-first dates', () => {
    expect([toIsoDay('5/3/2027'), toIsoDay('2027-03-05'), toIsoDay('soon')]).toEqual(['2027-03-05', '2027-03-05', 'soon']);
  });
});
