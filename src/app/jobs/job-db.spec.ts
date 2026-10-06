import { DRAFT_COLUMNS, DuplicateJobNumberError, draftParams, fromDbRow, isUniqueJobNumberError } from './job-db';

describe('job-db', () => {
  it('maps a DB row to a Job', () => {
    const job = fromDbRow({
      id: 7, job_number: 'J7', name: 'Ann', phone: '9085551234', address: 'a', sign_off_date: null,
      production_date: '2026-09-01', price_cents: 500, notes: '', status: 'open', completed_at: null, custom: '{}',
    });
    expect(job).toMatchObject({ id: 7, jobNumber: 'J7', priceCents: 500, custom: {} });
  });

  it('orders draft params to match the SQL column list', () => {
    expect(
      draftParams({
        jobNumber: 'J1', name: 'N', phone: '1', address: 'A', signOffDate: null, productionDate: '2026-09-01',
        priceCents: null, notes: '', custom: {},
      }),
    ).toEqual(['J1', 'N', '1', 'A', null, '2026-09-01', null, '', '{}']);
  });

  it('reads custom values, and unreadable ones as none', () => {
    const row = { id: 1, job_number: 'J1', name: 'N', phone: '', address: '', sign_off_date: null, production_date: '2026-09-01', price_cents: null, notes: '', status: 'open' as const, completed_at: null };
    expect(fromDbRow({ ...row, custom: '{"1":"Black","2":12,"4":true}' }).custom).toEqual({ '1': 'Black', '2': 12, '4': true });
    for (const bad of ['', 'not json', '[1,2]', 'null', '"text"']) {
      expect(fromDbRow({ ...row, custom: bad }).custom).toEqual({});
    }
  });

  it('says when custom values were dropped, so the caller can log it, and keeps the values it can read', () => {
    const row = { id: 1, job_number: 'J1', name: 'N', phone: '', address: '', sign_off_date: null, production_date: '2026-09-01', price_cents: null, notes: '', status: 'open' as const, completed_at: null };
    const dropped = vi.fn();
    fromDbRow({ ...row, custom: '{"1":"Black","2":12,"4":true}' }, dropped);
    fromDbRow({ ...row, custom: '{}' }, dropped);
    expect(dropped).not.toHaveBeenCalled();
    for (const bad of ['', 'not json', '[1,2]', 'null', '{"1":{"a":1}}']) fromDbRow({ ...row, custom: bad }, dropped);
    expect(dropped).toHaveBeenCalledTimes(5);
    // A value that is not text, a number or yes/no cannot be shown or edited: only that one is dropped.
    expect(fromDbRow({ ...row, custom: '{"1":"Black","2":{"a":1},"3":[1],"4":null}' }, dropped).custom).toEqual({ '1': 'Black' });
    expect(dropped).toHaveBeenCalledTimes(6);
  });

  it('writes custom values as JSON, last', () => {
    const d = { jobNumber: 'J1', name: 'N', phone: '', address: '', signOffDate: null, productionDate: '2026-09-01', priceCents: null, notes: '', custom: { '1': 'Black' } };
    expect(draftParams(d).at(-1)).toBe('{"1":"Black"}');
    expect(DRAFT_COLUMNS.at(-1)).toBe('custom');
    expect(DRAFT_COLUMNS.length).toBe(draftParams(d).length);
  });

  it('recognises the SQLite unique error on job_number only', () => {
    expect(isUniqueJobNumberError('error returned from database: (code: 2067) UNIQUE constraint failed: jobs.job_number')).toBe(true);
    expect(isUniqueJobNumberError(new Error('database is locked'))).toBe(false);
  });

  it('has a message dad can act on', () => {
    expect(new DuplicateJobNumberError('J0042').message).toBe('Job number J0042 is already used by another job.');
  });
});
