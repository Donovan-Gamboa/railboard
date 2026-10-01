import { daysBetween } from './dates';
import { Job, Level } from './job';

export const LATE_AFTER_DAYS = 21;
export const VERY_LATE_AFTER_DAYS = 90;

export const LEVEL_LABEL: Record<Level, string> = {
  'very-late': 'Very late',
  late: 'Late',
  'on-track': 'On track',
};

/** null for a done job with no finish date (imported from the old file, which has none): any number would be made up. */
export function daysInShop(
  job: Pick<Job, 'status' | 'completedAt' | 'productionDate'>,
  today: string,
): number | null {
  const end = job.status === 'done' ? job.completedAt : today;
  return end ? Math.max(0, daysBetween(job.productionDate, end)) : null;
}

export function levelOf(job: Job, today: string): Level | null {
  if (job.status === 'done') return null;
  const days = daysBetween(job.productionDate, today);
  if (days >= VERY_LATE_AFTER_DAYS) return 'very-late';
  return days >= LATE_AFTER_DAYS ? 'late' : 'on-track';
}
