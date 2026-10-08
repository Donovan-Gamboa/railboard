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

/** `dropped` is called once when any of the row's custom values could not be read, so the caller can log it. */
export function fromDbRow(r: JobDbRow, dropped: () => void = () => {}): Job {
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
    custom: parseCustom(r.custom, dropped),
  };
}

const isCustomValue = (v: unknown): v is CustomValue => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';

/** A damaged value must not stop the jobs from loading: what cannot be read is left out, down to "no custom values". */
function parseCustom(text: string, dropped: () => void): Record<string, CustomValue> {
  try {
    const value: unknown = JSON.parse(text);
    if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('not an object');
    const all = Object.entries(value);
    const readable = all.filter((entry): entry is [string, CustomValue] => isCustomValue(entry[1]));
    if (readable.length < all.length) dropped();
    return Object.fromEntries(readable);
  } catch {
    dropped();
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
