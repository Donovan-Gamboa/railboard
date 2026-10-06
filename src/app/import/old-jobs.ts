import { parseUsDate, toIso } from '../jobs/dates';
import { digitsOnly, formatDate, formatPhone, formatPrice, storedPhone } from '../jobs/format';
import { Job, JobDraft } from '../jobs/job';

/** The columns the old FC_Helper app wrote (spec §8). */
export const OLD_COLUMNS = [
  'Sign Off Date', 'Name', 'Phone Number', 'Location', 'Production Date', 'Price', 'Notes', 'Job Number', 'Status',
] as const;
type OldColumn = (typeof OLD_COLUMNS)[number];

export interface ImportJob {
  draft: JobDraft;
  done: boolean;
  /** OLD-<row> or <number>-2: made up by the import. It says where the row was, not which job it is. */
  standIn: boolean;
  /** Excel row; the header is row 1. */
  row: number;
}

export interface ImportNote {
  row: number;
  jobNumber: string;
  name: string;
  reason: string;
}

export interface ImportPlan {
  jobs: ImportJob[];
  /** Imported, but worth a look. */
  attention: ImportNote[];
  /** Not imported: fix the row in Excel and import again. */
  skipped: ImportNote[];
  /** Exact duplicate rows folded into one job. */
  merged: number;
}

export class NotOldJobsFileError extends Error {
  constructor(readonly missing: string[]) {
    // Most columns missing: another file, or not a spreadsheet at all. A list of names would only be noise.
    super(
      missing.length > OLD_COLUMNS.length / 2
        ? 'It does not hold the list of jobs, so nothing was imported.'
        : `It has no ${missing.join(', ')} column${missing.length === 1 ? '' : 's'}.`,
    );
  }
}

const DATE_TEXT = /^(\d{4})-(\d{2})-(\d{2})( 00:00:00)?$/;
const pad = (n: number) => String(n).padStart(2, '0');

function text(v: unknown): string {
  if (v === null || v === undefined) return '';
  // readOldJobsFile asks for dates whose UTC reading is what the cell shows, so the laptop's time zone never moves the day.
  if (v instanceof Date) return `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`;
  return String(v).trim();
}

/** YYYY-MM-DD, null for blank, 'invalid' for anything else. */
function cellDate(v: unknown): string | null | 'invalid' {
  const t = text(v);
  if (!t) return null;
  const iso = DATE_TEXT.exec(t);
  const d = iso ? parseUsDate(`${iso[2]}/${iso[3]}/${iso[1]}`) : parseUsDate(t);
  return d instanceof Date ? toIso(d) : 'invalid';
}

/** Cents for each price in the cell. Letters and symbols in front were the payment method: dropped, never kept. */
export function parsePrices(v: unknown): number[] | 'unreadable' {
  if (typeof v === 'number') return v < 0 ? 'unreadable' : [Math.round(v * 100)];
  const prices: number[] = [];
  for (const token of text(v).split(/\s+/).filter(Boolean)) {
    if (/^([a-z]{1,2}|[$&]+)$/i.test(token)) continue; // "cc 5700": the prefix standing alone (words like "call" stay unreadable)
    const m = /^[a-z$&]*([\d.,]+)$/i.exec(token);
    if (!m) return 'unreadable';
    let n = m[1].replaceAll(',', '');
    if (/^\d+\.\d{3}$/.test(n)) n = n.replace('.', ''); // 22.200 = 22,200
    if (!/^\d+(\.\d{1,2})?$/.test(n)) return 'unreadable';
    prices.push(Math.round(Number(n) * 100));
  }
  return prices;
}

/** Ten clean digits (a leading 1 dropped), blank when it is just the job number, otherwise as typed. */
export function cleanPhone(v: unknown, jobNumber: string): string {
  const typed = text(v);
  const digits = digitsOnly(typed);
  return digits && digits === digitsOnly(jobNumber) ? '' : storedPhone(typed);
}

/** Spec §8: turns the old sheet's rows (header first) into jobs to write, rows to look at and rows left out. */
export function parseOldJobs(rows: unknown[][]): ImportPlan {
  const header = (rows[0] ?? []).map(text);
  const missing = OLD_COLUMNS.filter((c) => !header.includes(c));
  if (missing.length) throw new NotOldJobsFileError(missing);
  const at = (r: unknown[], c: OldColumn): unknown => r[header.indexOf(c)];

  const plan: ImportPlan = { jobs: [], attention: [], skipped: [], merged: 0 };
  const byNumber = new Map<string, string>(); // lower-case job number -> what the job holds
  const standIns = new Set<string>(); // what each OLD- job holds: their numbers differ, so compare the rest

  rows.slice(1).forEach((r, i) => {
    const row = i + 2;
    if (r.every((v) => text(v) === '')) return;
    const typed = text(at(r, 'Job Number')).replace(/^j[o0]b\s*#\s*/i, '').trim();
    const name = text(at(r, 'Name'));
    const note = (list: ImportNote[], reason: string, jobNumber = typed): void => void list.push({ row, jobNumber, name, reason });

    const production = cellDate(at(r, 'Production Date'));
    if (production === null || production === 'invalid') {
      return note(plan.skipped, production === null ? 'no production date' : `production date "${text(at(r, 'Production Date'))}" can't be read`);
    }
    const noNumber = !typed ? 'no job number' : /^enter/i.test(typed) ? 'no job number' : DATE_TEXT.test(typed) ? 'the job number was a date' : null;
    const read = parsePrices(at(r, 'Price'));
    const prices = read === 'unreadable' ? [] : read;
    const nums = noNumber ? [] : (typed.match(/\d+/g) ?? []);
    const split = nums.length > 1 && /^[\d\s-]+$/.test(typed) && prices.length === nums.length;
    if (!split && prices.length > 1) {
      return note(plan.skipped, `${prices.length} prices but not a job number for each one; type one job number for each price with a space between them, or one total price`);
    }

    const signOff = cellDate(at(r, 'Sign Off Date'));
    const location = text(at(r, 'Location'));
    const base = {
      name: name || '(no name)',
      phone: cleanPhone(at(r, 'Phone Number'), typed),
      address: /^enter/i.test(location) ? '' : location,
      signOffDate: signOff === 'invalid' ? null : signOff,
      productionDate: production,
      notes: text(at(r, 'Notes')),
    };
    const done = /^done$/i.test(text(at(r, 'Status')));
    const pairs: [string, number | null][] = split
      ? nums.map((n, k) => [n, prices[k]])
      : [[noNumber ? `OLD-${row}` : typed, prices[0] ?? null]];

    let added = false;
    for (const [number, priceCents] of pairs) {
      const holds = JSON.stringify([base, priceCents, done]);
      let jobNumber = number;
      let standIn = false;
      if (noNumber) {
        if (standIns.has(holds)) { plan.merged++; continue; }
        standIns.add(holds);
        standIn = true;
        note(plan.attention, `${noNumber}; imported as ${jobNumber}`, jobNumber);
      } else if (byNumber.has(number.toLowerCase())) {
        if (byNumber.get(number.toLowerCase()) === holds) { plan.merged++; continue; }
        for (let k = 2; byNumber.has(jobNumber.toLowerCase()); k++) jobNumber = `${number}-${k}`;
        standIn = true;
        note(plan.attention, `job number ${number} is already used by another row; imported as ${jobNumber}`, jobNumber);
      }
      byNumber.set(jobNumber.toLowerCase(), holds);
      plan.jobs.push({ draft: { jobNumber, ...base, priceCents, custom: {} }, done, standIn, row });
      added = true;
    }
    if (!added) return;
    // Reasons never quote the price cell: it can carry the payment prefix.
    if (read === 'unreadable') note(plan.attention, "the price can't be read, so it was left blank", pairs[0][0]);
    if (signOff === 'invalid') note(plan.attention, `sign-off date "${text(at(r, 'Sign Off Date'))}" can't be read, so it was left blank`, pairs[0][0]);
    if (!name) note(plan.attention, 'no name', pairs[0][0]);
  });
  return plan;
}

/** Reads the first sheet of the old app's jobs.xlsx. SheetJS loads only when an import starts. */
export async function readOldJobsFile(bytes: Uint8Array): Promise<ImportPlan> {
  const XLSX = await import('xlsx');
  let sheet: import('xlsx').WorkSheet | undefined;
  try {
    const book = XLSX.read(bytes, { cellDates: true });
    sheet = book.Sheets[book.SheetNames[0]];
  } catch {
    // SheetJS throws on a file that is not a workbook (a Word file or a picture renamed .xlsx).
  }
  if (!sheet) throw new NotOldJobsFileError([...OLD_COLUMNS]);
  // blankrows + header:1 keep array positions equal to Excel rows, which OLD-<row> depends on.
  return parseOldJobs(XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: null, blankrows: true, UTC: true }));
}

export interface ImportDifference {
  /** The job as RailBoard has it. */
  jobNumber: string;
  name: string;
  field: string;
  file: string;
  here: string;
}

export interface ImportPreview {
  /** Not in RailBoard yet: the only jobs an import writes. */
  toAdd: ImportJob[];
  /** Already in RailBoard: an import never changes them (spec §8). */
  alreadyHere: number;
  differences: ImportDifference[];
}

type Compared = Pick<Job, 'name' | 'phone' | 'address' | 'signOffDate' | 'productionDate' | 'priceCents' | 'notes'> & { done: boolean };

/** Each compared field as it reads on screen, so "9085551234" and "(908) 555-1234" are not a difference. */
const COMPARED: [string, (job: Compared) => string][] = [
  ['Name', (j) => j.name],
  ['Phone', (j) => formatPhone(j.phone)],
  ['Address', (j) => j.address],
  ['Sign off date', (j) => formatDate(j.signOffDate)],
  ['Production date', (j) => formatDate(j.productionDate)],
  ['Price', (j) => formatPrice(j.priceCents)],
  ['Notes', (j) => j.notes],
  ['Status', (j) => (j.done ? 'Done' : 'Not done')],
];

/** What an import will do, given the jobs already in RailBoard (matched by job number ignoring case, like the database). */
export function importPreview(jobs: readonly ImportJob[], existing: readonly Job[]): ImportPreview {
  const byNumber = new Map(existing.map((j) => [j.jobNumber.toLowerCase(), j]));
  const nameAndDate = (j: Pick<Job, 'name' | 'productionDate'>) => `${j.name.trim().toLowerCase()}|${j.productionDate}`;
  const here = new Set(existing.map(nameAndDate));
  const preview: ImportPreview = { toAdd: [], alreadyHere: 0, differences: [] };
  for (const job of jobs) {
    const ours = byNumber.get(job.draft.jobNumber.toLowerCase());
    if (!ours) {
      // A made-up number may have had its real one typed over it since: the same name and production date is that job.
      if (job.standIn && here.has(nameAndDate(job.draft))) preview.alreadyHere++;
      else preview.toAdd.push(job);
      continue;
    }
    preview.alreadyHere++;
    if (job.standIn) continue; // a made-up number says where the row was, not which job it is
    const inFile = { ...job.draft, done: job.done };
    const inApp = { ...ours, done: ours.status === 'done' };
    for (const [field, show] of COMPARED) {
      const [file, here] = [show(inFile) || '(blank)', show(inApp) || '(blank)'];
      if (file !== here) preview.differences.push({ jobNumber: ours.jobNumber, name: ours.name, field, file, here });
    }
  }
  return preview;
}
