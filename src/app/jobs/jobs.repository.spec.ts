import { TestBed } from '@angular/core/testing';
import { Desktop } from '../desktop';
import { DB_LOADER, JobsRepository, SqlDb, openOnce } from './jobs.repository';
import { DuplicateJobNumberError, JobGoneError } from './job-db';

const draft = {
  jobNumber: 'J0042', name: 'Ann', phone: '', address: '', signOffDate: null, productionDate: '2026-09-01',
  priceCents: null, notes: '', custom: {},
};

describe('JobsRepository', () => {
  let db: { select: ReturnType<typeof vi.fn>; execute: ReturnType<typeof vi.fn> };
  let repo: JobsRepository;
  const log = vi.fn();

  beforeEach(() => {
    db = { select: vi.fn().mockResolvedValue([]), execute: vi.fn().mockResolvedValue({ rowsAffected: 1 }) };
    log.mockClear();
    TestBed.configureTestingModule({
      providers: [{ provide: DB_LOADER, useValue: () => Promise.resolve(db as unknown as SqlDb) }, { provide: Desktop, useValue: { log } }],
    });
    repo = TestBed.inject(JobsRepository);
  });

  it('logs how many jobs had own-field values it could not read, once, and nothing they held', async () => {
    const row = { id: 1, job_number: 'J1', name: 'Ann Lee', phone: '', address: '', sign_off_date: null, production_date: '2026-09-01', price_cents: null, notes: '', status: 'open', completed_at: null };
    db.select.mockResolvedValue([{ ...row, custom: 'Colour: Black' }, { ...row, id: 2, job_number: 'J2', custom: '{"1":"Black"}' }]);
    expect((await repo.list()).map((j) => j.custom)).toEqual([{}, { '1': 'Black' }]);
    await repo.list(); // every change reads the list again: the same damage is one line, not one per change
    expect(log.mock.calls).toEqual([['error', 'own-field values could not be read and show as empty; jobs affected: 1']]);
  });

  it('inserts drafts with bound parameters', async () => {
    await repo.create(draft);
    const [sql, params] = db.execute.mock.calls[0];
    expect(sql).toMatch(/^INSERT INTO jobs \(job_number, name, .*notes, custom\) VALUES \(\$1, .*\$9\)$/);
    expect(params[0]).toBe('J0042');
  });

  it('turns a duplicate job number into DuplicateJobNumberError', async () => {
    db.execute.mockRejectedValue('error returned from database: (code: 2067) UNIQUE constraint failed: jobs.job_number');
    await expect(repo.update(3, draft)).rejects.toBeInstanceOf(DuplicateJobNumberError);
  });

  it('passes other database errors through untouched', async () => {
    db.execute.mockRejectedValue(new Error('database is locked'));
    await expect(repo.create(draft)).rejects.toThrow('database is locked');
  });

  it('stamps and clears the completion date', async () => {
    await repo.setDone(5, true, '2026-09-30');
    await repo.setDone(5, false, '2026-09-30');
    expect(db.execute.mock.calls[0][1]).toEqual(['done', '2026-09-30', 5]);
    expect(db.execute.mock.calls[1][1]).toEqual(['open', null, 5]);
  });

  it('fails an update or a tick on Done that changed no row: the job is gone', async () => {
    db.execute.mockResolvedValue({ rowsAffected: 0 });
    await expect(repo.update(3, draft)).rejects.toBeInstanceOf(JobGoneError);
    await expect(repo.setDone(3, true, '2026-09-30')).rejects.toBeInstanceOf(JobGoneError);
  });

  it('loads the database once', async () => {
    const loader = vi.fn(() => Promise.resolve(db as unknown as SqlDb));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: DB_LOADER, useValue: loader }] });
    const fresh = TestBed.inject(JobsRepository);
    await fresh.list();
    await fresh.list();
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('tries to open the database again after it failed once', async () => {
    const loader = vi.fn<() => Promise<SqlDb>>().mockRejectedValueOnce('database is locked').mockResolvedValue(db as unknown as SqlDb);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: DB_LOADER, useValue: loader }] });
    const fresh = TestBed.inject(JobsRepository);
    await expect(fresh.list()).rejects.toBe('database is locked');
    await expect(fresh.list()).resolves.toBeDefined();
    await fresh.list();
    expect(loader).toHaveBeenCalledTimes(2); // once failed, once worked, then kept
  });
});

describe('openOnce', () => {
  it('does not open the database a second time in the same run: after a failed first try the update steps would be skipped', async () => {
    const load = vi.fn<() => Promise<string>>().mockRejectedValueOnce('while executing migration 2').mockResolvedValue('opened');
    const open = openOnce(load);
    await expect(open()).rejects.toBe('while executing migration 2');
    await expect(open()).rejects.toBe('while executing migration 2');
    expect(load).toHaveBeenCalledTimes(1);
  });
});
