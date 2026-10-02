import { ValidatorFn } from '@angular/forms';
import { fromIso, toIso } from '../jobs/dates';
import { digitsOnly, formatPhone } from '../jobs/format';
import { CustomValue } from '../jobs/custom-fields';
import { Job, JobDraft } from '../jobs/job';

export interface JobFormValue {
  jobNumber: string;
  name: string;
  phone: string;
  address: string;
  signOffDate: Date | null;
  productionDate: Date | null;
  price: number | null;
  notes: string;
}

export const notBlank: ValidatorFn = (c) => (String(c.value ?? '').trim() ? null : { required: true });

/** The datepicker keeps unreadable text in the model (keepInvalid); only a Date or nothing may be saved. */
export const realDate: ValidatorFn = (c) => (c.value === null || c.value instanceof Date ? null : { date: true });

const toDate = (iso: string | null) => (iso ? fromIso(iso) : null);
const toIsoOrNull = (d: Date | null) => (d ? toIso(d) : null);

export function emptyFormValue(): JobFormValue {
  return {
    jobNumber: '', name: '', phone: '', address: '', signOffDate: null, productionDate: null,
    price: null, notes: '',
  };
}

export function toFormValue(job: Job): JobFormValue {
  return {
    jobNumber: job.jobNumber,
    name: job.name,
    phone: formatPhone(job.phone),
    address: job.address,
    signOffDate: toDate(job.signOffDate),
    productionDate: toDate(job.productionDate),
    price: job.priceCents === null ? null : job.priceCents / 100,
    notes: job.notes,
  };
}

export function toDraft(v: JobFormValue, custom: Record<string, CustomValue>): JobDraft {
  if (!v.productionDate) throw new Error('Production date is required');
  return {
    jobNumber: v.jobNumber.trim(),
    name: v.name.trim(),
    phone: digitsOnly(v.phone),
    address: v.address.trim(),
    signOffDate: toIsoOrNull(v.signOffDate),
    productionDate: toIso(v.productionDate),
    priceCents: v.price === null ? null : Math.round(v.price * 100),
    notes: v.notes.trim(),
    custom,
  };
}
