import { DuplicateJobNumberError, draftParams, fromDbRow, isUniqueJobNumberError } from './job-db';

describe('job-db', () => {
  it('maps a DB row to a Job', () => {
    const job = fromDbRow({
      id: 7, job_number: 'J7', name: 'Ann', phone: '9085551234', address: 'a', sign_off_date: null,
      production_date: '2026-09-01', price_cents: 500, notes: '', status: 'open', completed_at: null,
    });
    expect(job).toMatchObject({ id: 7, jobNumber: 'J7', priceCents: 500 });
  });

  it('orders draft params to match the SQL column list', () => {
    expect(
      draftParams({
        jobNumber: 'J1', name: 'N', phone: '1', address: 'A', signOffDate: null, productionDate: '2026-09-01',
        priceCents: null, notes: '',
      }),
    ).toEqual(['J1', 'N', '1', 'A', null, '2026-09-01', null, '']);
  });

  it('recognises the SQLite unique error on job_number only', () => {
    expect(isUniqueJobNumberError('error returned from database: (code: 2067) UNIQUE constraint failed: jobs.job_number')).toBe(true);
    expect(isUniqueJobNumberError(new Error('database is locked'))).toBe(false);
  });

  it('has a message dad can act on', () => {
    expect(new DuplicateJobNumberError('J0042').message).toBe('Job number J0042 is already used by another job.');
  });
});
