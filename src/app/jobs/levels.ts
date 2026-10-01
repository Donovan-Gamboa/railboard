import { daysBetween } from './dates';
import { Job, Level } from './job';

export const LATE_AFTER_DAYS = 21;
export const VERY_LATE_AFTER_DAYS = 90;

export const LEVEL_LABEL: Record<Level, string> = {
  'very-late': 'Very late',
  late: 'Late',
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
  return days >= LATE_AFTER_DAYS ? 'late' : 'on-track';
}
