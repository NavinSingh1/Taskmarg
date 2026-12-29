/** Reads CSV text into rows. Handles quotes, commas and line breaks inside quotes, semicolons and tabs as separators, and a byte order mark. */
export function parseCsv(text: string): string[][] {
  const s = text.replace(/^\ufeff/, '');
  const firstLine = s.slice(0, s.search(/\r?\n|$/));
  const separator = [',', ';', '\t'].map((c) => [c, firstLine.split(c).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === separator) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      rows.push([...row, cell]);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows.map((r) => r.map((v) => v.trim())).filter((r) => r.some(Boolean));
}

export const IMPORT_FIELDS = ['title', 'description', 'status', 'priority', 'label', 'assignee', 'start', 'due'] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];

const NAMES: Record<ImportField, RegExp> = {
  title: /^(title|task|name|task name|summary|subject)$/i,
  description: /^(description|notes?|details?)$/i,
  status: /^(status|state|column|section)$/i,
  priority: /^priority$/i,
  label: /^(labels?|tags?|category|type)$/i,
  assignee: /^(assignee|assigned to|owner|assignee email|email)$/i,
  start: /^(start|start date|begins?)$/i,
  due: /^(due|due date|deadline|end|end date)$/i,
};
/** Guesses which column holds which field from the headings. -1 means "not in the file". */
export const guessColumns = (header: string[]): Record<ImportField, number> =>
  Object.fromEntries(IMPORT_FIELDS.map((f) => [f, header.findIndex((h) => NAMES[f].test(h.trim()))])) as Record<ImportField, number>;

/** Turns 2026-12-31, 31/12/2026, 31.12.2026 or 31-12-2026 into 2026-12-31. Day comes first, as in most of the world. Other text is returned as it is, so the API can point to it. */
export function toIsoDay(value: string): string {
  const m = value.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  return m ? `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}` : value;
}
