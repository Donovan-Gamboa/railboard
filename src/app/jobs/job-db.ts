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
  install_by: string | null;
  no_limit: number;
}

/** Column order used by INSERT/UPDATE; must match draftParams(). */
export const DRAFT_COLUMNS = [
  'job_number', 'name', 'phone', 'address', 'sign_off_date',
  'production_date', 'price_cents', 'notes', 'install_by', 'no_limit',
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
    installBy: r.install_by,
    noLimit: r.no_limit === 1,
  };
}

export function draftParams(d: JobDraft): unknown[] {
  return [
    d.jobNumber, d.name, d.phone, d.address, d.signOffDate,
    d.productionDate, d.priceCents, d.notes, d.installBy, d.noLimit ? 1 : 0,
  ];
}

export class DuplicateJobNumberError extends Error {
  constructor(readonly jobNumber: string) {
    super(`Job number ${jobNumber} is already used by another job.`);
  }
}

export function isUniqueJobNumberError(e: unknown): boolean {
  return String(e).includes('UNIQUE constraint failed: jobs.job_number');
}
