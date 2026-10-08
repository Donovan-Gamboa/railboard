import { ValidatorFn } from '@angular/forms';
import { fromIso, toIso } from '../jobs/dates';
import { formatPhone, storedPhone } from '../jobs/format';
import { CustomField, CustomValue } from '../jobs/custom-fields';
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

/** A stored date that cannot be read opens as an empty box, to be typed again. */
const toDate = (iso: string | null) => {
  try {
    return iso ? fromIso(iso) : null;
  } catch {
    return null;
  }
};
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
    phone: storedPhone(v.phone),
    address: v.address.trim(),
    signOffDate: toIsoOrNull(v.signOffDate),
    productionDate: toIso(v.productionDate),
    priceCents: v.price === null ? null : Math.round(v.price * 100),
    notes: v.notes.trim(),
    custom,
  };
}

export type CustomFormValue = string | number | boolean | Date | null;

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** One form value per field. A stored value of the wrong shape shows as empty, never as an error. */
export function toCustomForm(fields: CustomField[], custom: Record<string, CustomValue>): Record<string, CustomFormValue> {
  return Object.fromEntries(
    fields.map((f): [string, CustomFormValue] => {
      const v = custom[f.id];
      switch (f.type) {
        case 'text':
          return [String(f.id), typeof v === 'string' ? v : ''];
        case 'number':
          return [String(f.id), typeof v === 'number' ? v : null];
        case 'date':
          return [String(f.id), typeof v === 'string' && ISO.test(v) ? fromIso(v) : null];
        case 'yesno':
          return [String(f.id), v === true];
      }
    }),
  );
}

/** Only what is filled in, and only for fields that still exist. */
export function fromCustomForm(fields: CustomField[], form: Record<string, CustomFormValue>): Record<string, CustomValue> {
  const out: Record<string, CustomValue> = {};
  for (const f of fields) {
    const v = form[f.id];
    if (f.type === 'text' && typeof v === 'string' && v.trim()) out[f.id] = v.trim();
    else if (f.type === 'number' && typeof v === 'number' && Number.isFinite(v)) out[f.id] = v;
    else if (f.type === 'date' && v instanceof Date) out[f.id] = toIso(v);
    else if (f.type === 'yesno' && v === true) out[f.id] = true;
  }
  return out;
}
