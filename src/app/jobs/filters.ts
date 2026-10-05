import { CustomField, customText } from './custom-fields';
import { digitsOnly, formatPhone } from './format';
import { Filter, Job, JobRow } from './job';
import { LEVEL_LABEL, daysInShop, levelOf } from './levels';

export const FILTERS: Filter[] = ['open', 'late', 'very-late', 'done', 'all'];

export const FILTER_LABEL: Record<Filter, string> = { open: 'Open', ...LEVEL_LABEL, done: 'Done', all: 'All' };

export function toRows(jobs: Job[], today: string): JobRow[] {
  return jobs.map((job) => {
    try {
      return { ...job, days: daysInShop(job, today), level: levelOf(job, today) };
    } catch {
      // One stored date that cannot be read must not empty the whole list: the row stays, with no number, to be opened and fixed.
      return { ...job, days: null, level: null };
    }
  });
}

export function matchesFilter(row: JobRow, filter: Filter): boolean {
  switch (filter) {
    case 'open':
      return row.status === 'open';
    case 'done':
      return row.status === 'done';
    case 'all':
      return true;
    case 'late':
      // A chip is a view, not a level: "Late" in plain words includes very late.
      return row.level === 'late' || row.level === 'very-late';
    default:
      return row.level === filter;
  }
}

export function matchesSearch(row: JobRow, query: string, fields: CustomField[] = []): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  // Yes or No is left out: typing "no" would match almost every job.
  const custom = fields.filter((f) => f.type !== 'yesno').map((f) => customText(f, row.custom[f.id]));
  const text = [row.jobNumber, row.name, row.address, row.notes, formatPhone(row.phone), ...custom].join(' ').toLowerCase();
  if (text.includes(q)) return true;
  const qDigits = digitsOnly(q);
  return qDigits.length >= 3 && digitsOnly(row.phone).includes(qDigits);
}

export function visibleRows(rows: JobRow[], filter: Filter, query: string, fields: CustomField[] = []): JobRow[] {
  return rows.filter((r) => matchesFilter(r, filter) && matchesSearch(r, query, fields));
}

export function countByFilter(rows: JobRow[]): Record<Filter, number> {
  return Object.fromEntries(
    FILTERS.map((f) => [f, rows.filter((r) => matchesFilter(r, f)).length]),
  ) as Record<Filter, number>;
}
