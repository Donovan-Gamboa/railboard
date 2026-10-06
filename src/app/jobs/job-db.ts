import { CustomValue } from './custom-fields';
import { Job, JobDraft, JobStatus } from './job';

export interface JobDbRow {
  id: number;
  job_number: string;
  name: string;
  phone: string;
  address: string;
  sign_off_date: string | null;
  production_date: string;
  price_cents: number | null;
  notes: string;
  status: JobStatus;
  completed_at: string | null;
  custom: string;
}

/** Column order used by INSERT/UPDATE; must match draftParams(). */
export const DRAFT_COLUMNS = [
  'job_number', 'name', 'phone', 'address', 'sign_off_date',
  'production_date', 'price_cents', 'notes', 'custom',
] as const;

export function fromDbRow(r: JobDbRow): Job {
  return {
    id: r.id,
    jobNumber: r.job_number,
    name: r.name,
    phone: r.phone,
    address: r.address,
    signOffDate: r.sign_off_date,
    productionDate: r.production_date,
    priceCents: r.price_cents,
    notes: r.notes,
    status: r.status,
    completedAt: r.completed_at,
    custom: parseCustom(r.custom),
  };
}

/** A damaged value must not stop the jobs from loading: it reads as "no custom values". */
function parseCustom(text: string): Record<string, CustomValue> {
  try {
    const value: unknown = JSON.parse(text);
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, CustomValue>) : {};
  } catch {
    return {};
  }
}

export function draftParams(d: JobDraft): unknown[] {
  return [
    d.jobNumber, d.name, d.phone, d.address, d.signOffDate,
    d.productionDate, d.priceCents, d.notes, JSON.stringify(d.custom),
  ];
}

export class DuplicateJobNumberError extends Error {
  constructor(readonly jobNumber: string) {
    super(`Job number ${jobNumber} is already used by another job.`);
  }
}

/** An update that changed no row: the job was deleted since the list was read. */
export class JobGoneError extends Error {
  constructor() {
    super('This job is no longer in RailBoard');
  }
}

export function isUniqueJobNumberError(e: unknown): boolean {
  return String(e).includes('UNIQUE constraint failed: jobs.job_number');
}
