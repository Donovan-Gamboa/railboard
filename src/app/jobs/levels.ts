import { daysBetween } from './dates';
import { Job, Level } from './job';

export const LATE_AFTER_DAYS = 21;
export const VERY_LATE_AFTER_DAYS = 90;
export const DUE_SOON_WITHIN_DAYS = 7;

export const LEVEL_LABEL: Record<Level, string> = {
  'very-late': 'Very late',
  late: 'Late',
  'due-soon': 'Due soon',
  'on-track': 'On track',
};

export function daysInShop(
  job: Pick<Job, 'status' | 'completedAt' | 'productionDate'>,
  today: string,
): number {
  const end = job.status === 'done' && job.completedAt ? job.completedAt : today;
  return Math.max(0, daysBetween(job.productionDate, end));
}

export function levelOf(job: Job, today: string): Level | null {
  if (job.status === 'done') return null;
  const days = daysInShop(job, today);
  if (days >= VERY_LATE_AFTER_DAYS) return 'very-late';
  // ISO dates compare correctly as strings.
  const pastInstallBy = job.installBy !== null && today > job.installBy;
  if ((days >= LATE_AFTER_DAYS && !job.noLimit) || pastInstallBy) return 'late';
  if (job.installBy !== null && daysBetween(today, job.installBy) <= DUE_SOON_WITHIN_DAYS) {
    return 'due-soon';
  }
  return 'on-track';
}
