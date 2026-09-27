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
  installBy: string | null;
  /** "No 3-week limit": builders and some custom jobs. */
  noLimit: boolean;
}

/** What the edit form produces; status is changed separately via the Done checkbox. */
export type JobDraft = Omit<Job, 'id' | 'status' | 'completedAt'>;

export type Level = 'very-late' | 'late' | 'due-soon' | 'on-track';

export interface JobRow extends Job {
  days: number;
  /** null for done jobs. */
  level: Level | null;
}

export type Filter = 'open' | 'late' | 'very-late' | 'due-soon' | 'done' | 'all';
