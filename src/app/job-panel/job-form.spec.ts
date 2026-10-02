import { FormControl } from '@angular/forms';
import { makeJob } from '../jobs/testing';
import { emptyFormValue, notBlank, realDate, toDraft, toFormValue } from './job-form';

describe('job-form', () => {
  it('round-trips a job through the form', () => {
    const job = makeJob({ signOffDate: '2026-08-20' });
    const { id, status, completedAt, ...draft } = job;
    expect(toDraft(toFormValue(job), job.custom)).toEqual(draft);
  });

  it('passes the custom values through', () => {
    const job = makeJob({ custom: { '1': 'Black' } });
    expect(toDraft(toFormValue(job), job.custom).custom).toEqual({ '1': 'Black' });
  });

  it('shows phone formatted and price in dollars', () => {
    const v = toFormValue(makeJob({ phone: '9085551234', priceCents: 125050 }));
    expect(v.phone).toBe('(908) 555-1234');
    expect(v.price).toBe(1250.5);
  });

  it('trims text, keeps phone digits, and converts dollars to cents', () => {
    const d = toDraft({
      ...emptyFormValue(),
      jobNumber: '  j0042 ',
      name: ' Ann ',
      phone: '(908) 555-1234',
      productionDate: new Date(2026, 8, 1),
      price: 19.99,
    }, {});
    expect(d).toMatchObject({ jobNumber: 'j0042', name: 'Ann', phone: '9085551234', productionDate: '2026-09-01', priceCents: 1999 });
    expect(d.signOffDate).toBeNull();
  });

  it('refuses a draft with no production date', () => {
    expect(() => toDraft({ ...emptyFormValue(), jobNumber: 'J', name: 'N' }, {})).toThrow();
  });

  it('treats whitespace-only as blank', () => {
    expect(notBlank(new FormControl('   '))).toEqual({ required: true });
    expect(notBlank(new FormControl('J1'))).toBeNull();
  });

  it('accepts only real dates or nothing', () => {
    expect(realDate(new FormControl(null))).toBeNull();
    expect(realDate(new FormControl(new Date(2026, 8, 20)))).toBeNull();
    expect(realDate(new FormControl('09/2'))).toEqual({ date: true });
  });
});
