import { CustomValue } from './custom-fields';

export type JobStatus = 'open' | 'done';

export interface Job {
  id: number;
  jobNumber: string;
  name: string;
  /** Digits only. */
  phone: string;
  address: string;
  /** YYYY-MM-DD, local date. */
  signOffDate: string | null;
  productionDate: string;
  priceCents: number | null;
  notes: string;
  status: JobStatus;
  completedAt: string | null;
  /** Dad's own fields, keyed by field id. An empty value has no key. */
  custom: Record<string, CustomValue>;
}

/** What the edit form produces; status is changed separately via the Done checkbox. */
export type JobDraft = Omit<Job, 'id' | 'status' | 'completedAt'>;

export type Level = 'very-late' | 'late' | 'on-track';

export interface JobRow extends Job {
  /** null for a done job whose finish date is not known. */
  days: number | null;
  /** null for done jobs. */
  level: Level | null;
}

export type Filter = 'open' | 'late' | 'very-late' | 'done' | 'all';
