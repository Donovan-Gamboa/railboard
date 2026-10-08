import { FormControl } from '@angular/forms';
import { CustomField } from '../jobs/custom-fields';
import { makeJob } from '../jobs/testing';
import { emptyFormValue, fromCustomForm, notBlank, realDate, toCustomForm, toDraft, toFormValue } from './job-form';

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

  const fields: CustomField[] = [
    { id: 1, label: 'Colour', type: 'text' },
    { id: 2, label: 'Posts', type: 'number' },
    { id: 3, label: 'Inspection', type: 'date' },
    { id: 4, label: 'Gate', type: 'yesno' },
  ];

  it('fills the form from the stored values, and blanks for what is missing or the wrong shape', () => {
    const form = toCustomForm(fields, { '1': 'Black', '2': 12, '3': '2026-09-20', '4': true });
    expect(form).toEqual({ '1': 'Black', '2': 12, '3': new Date(2026, 8, 20), '4': true });
    expect(toCustomForm(fields, { '2': 'twelve', '3': 'soon', '4': 'yes' })).toEqual({ '1': '', '2': null, '3': null, '4': false });
  });

  it('stores only what was filled in, and nothing for a field that is gone', () => {
    const form = { '1': '  Black ', '2': 12.5, '3': new Date(2026, 8, 20), '4': true, '99': 'left over' };
    expect(fromCustomForm(fields, form)).toEqual({ '1': 'Black', '2': 12.5, '3': '2026-09-20', '4': true });
    expect(fromCustomForm(fields, { '1': '   ', '2': null, '3': null, '4': false })).toEqual({});
  });

  it('opens a job whose stored date cannot be read with that date empty, to be typed again', () => {
    expect(toFormValue(makeJob({ productionDate: '202-09-20' })).productionDate).toBeNull();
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

  it('keeps a phone that is not a plain ten-digit number as typed, through save and reopen', () => {
    for (const phone of ['(908) 555-010 ext 4', '555-0199', '908-555-12345']) {
      const draft = toDraft({ ...emptyFormValue(), jobNumber: 'J1', name: 'Ann', phone: ` ${phone} `, productionDate: new Date(2026, 8, 1) }, {});
      expect(draft.phone).toBe(phone);
      expect(toFormValue(makeJob({ phone: draft.phone })).phone).toBe(phone);
    }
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
