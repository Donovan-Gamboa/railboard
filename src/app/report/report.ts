import { pad2, toIso } from '../jobs/dates';
import { formatDate } from '../jobs/format';
import { JobRow, Level } from '../jobs/job';

/** The open jobs on one day, split by level (spec §6). Done jobs are not in a report. */
export interface Report {
  /** YYYY-MM-DD, local. */
  date: string;
  open: number;
  veryLate: JobRow[];
  late: JobRow[];
  onTrack: JobRow[];
  /** Open jobs whose production date cannot be read: counted in `open`, with no days to give them a level (see toRows). */
  dateUnread: JobRow[];
}

/** Longest in the shop first; the same number of days reads in job-number order (J2 before J10). */
function worstFirst(a: JobRow, b: JobRow): number {
  return (b.days ?? 0) - (a.days ?? 0) || a.jobNumber.localeCompare(b.jobNumber, 'en', { numeric: true });
}

export function buildReport(rows: readonly JobRow[], date: string): Report {
  const at = (level: Level) => rows.filter((r) => r.level === level).sort(worstFirst);
  const [veryLate, late, onTrack] = [at('very-late'), at('late'), at('on-track')];
  const dateUnread = rows.filter((r) => r.status === 'open' && !r.level).sort(worstFirst);
  return { date, open: veryLate.length + late.length + onTrack.length + dateUnread.length, veryLate, late, onTrack, dateUnread };
}

/** Job numbers only: the boss sees why the lists below hold fewer jobs than the count. */
export function dateUnreadLine(r: Report): string {
  return `Days not counted, because the production date cannot be read: ${r.dateUnread.map((j) => j.jobNumber).join(', ')}.`;
}

export function summaryLine(r: Report): string {
  return `${r.open} open ${r.open === 1 ? 'job' : 'jobs'} · ${r.veryLate.length} very late · ${r.late.length} late`;
}

/** Measured on the encoded body: the whole mailto link then stays under about 2,000 characters, which Windows passes on safely. */
export const MAX_BODY = 1500;
const NL = '\r\n';
const FULL = 'The full list is in the attached PDF.';
const MORE = '…see attached PDF for the full list.';
const VERY_LATE = 'Very late (90 days or more)';
const LATE = 'Late (21 to 89 days)';

function fits(lines: string[], ending: string): boolean {
  return encodeURIComponent([...lines, '', ending].join(NL)).length <= MAX_BODY;
}

export function reportEmail(r: Report): { subject: string; body: string } {
  const lines = [summaryLine(r)];
  if (r.dateUnread.length) lines.push(dateUnreadLine(r));
  for (const [title, jobs] of [[VERY_LATE, r.veryLate], [LATE, r.late]] as const) {
    // A name is one line: a line break typed into it must not break the list.
    if (jobs.length) lines.push('', title, ...jobs.map((j) => `${j.jobNumber}  ${j.name.replace(/\s+/g, ' ')}  ${j.days} days`));
  }
  let ending = FULL;
  if (!fits(lines, FULL)) {
    ending = MORE;
    while (lines.length > 1 && !fits(lines, MORE)) lines.pop();
    // Never end on a section's title with no job under it.
    while (lines.length > 1 && ['', VERY_LATE, LATE].includes(lines.at(-1)!)) lines.pop();
  }
  return { subject: `Job status – ${formatDate(r.date)}`, body: [...lines, '', ending].join(NL) };
}

/** A new email in Dad's mail app. mailto cannot attach files: the PDF is dragged in by hand (spec §6). */
export function reportMailto(to: string, r: Report): string {
  const { subject, body } = reportEmail(r);
  // Mail apps want the @ as it is; everything else that could end the address is encoded.
  const address = encodeURIComponent(to.trim()).replace(/%40/g, '@');
  return `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** Job status 2026-10-01 1432.pdf: date and time, so a report from an earlier minute (perhaps still open) is kept. A second one in the same minute replaces the first. */
export function reportFileName(now: Date): string {
  return `Job status ${toIso(now)} ${pad2(now.getHours())}${pad2(now.getMinutes())}.pdf`;
}
