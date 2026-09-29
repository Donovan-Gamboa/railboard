import { digitsOnly, formatPhone } from './format';
import { Filter, Job, JobRow } from './job';
import { LEVEL_LABEL, daysInShop, levelOf } from './levels';

export const FILTERS: Filter[] = ['open', 'late', 'very-late', 'due-soon', 'done', 'all'];

export const FILTER_LABEL: Record<Filter, string> = { open: 'Open', ...LEVEL_LABEL, done: 'Done', all: 'All' };

export function toRows(jobs: Job[], today: string): JobRow[] {
  return jobs.map((job) => ({ ...job, days: daysInShop(job, today), level: levelOf(job, today) }));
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

export function matchesSearch(row: JobRow, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const text = [row.jobNumber, row.name, row.address, row.notes, formatPhone(row.phone)].join(' ').toLowerCase();
  if (text.includes(q)) return true;
  const qDigits = digitsOnly(q);
  return qDigits.length >= 3 && row.phone.includes(qDigits);
}

export function visibleRows(rows: JobRow[], filter: Filter, query: string): JobRow[] {
  return rows.filter((r) => matchesFilter(r, filter) && matchesSearch(r, query));
}

export function countByFilter(rows: JobRow[]): Record<Filter, number> {
  return Object.fromEntries(
    FILTERS.map((f) => [f, rows.filter((r) => matchesFilter(r, f)).length]),
  ) as Record<Filter, number>;
}
