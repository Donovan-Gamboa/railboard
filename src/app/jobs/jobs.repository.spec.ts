import { TestBed } from '@angular/core/testing';
import { DB_LOADER, JobsRepository, SqlDb } from './jobs.repository';
import { DuplicateJobNumberError, JobGoneError } from './job-db';

const draft = {
  jobNumber: 'J0042', name: 'Ann', phone: '', address: '', signOffDate: null, productionDate: '2026-09-01',
  priceCents: null, notes: '', custom: {},
};

describe('JobsRepository', () => {
  let db: { select: ReturnType<typeof vi.fn>; execute: ReturnType<typeof vi.fn> };
  let repo: JobsRepository;

  beforeEach(() => {
    db = { select: vi.fn().mockResolvedValue([]), execute: vi.fn().mockResolvedValue({ rowsAffected: 1 }) };
    TestBed.configureTestingModule({
      providers: [{ provide: DB_LOADER, useValue: () => Promise.resolve(db as unknown as SqlDb) }],
    });
    repo = TestBed.inject(JobsRepository);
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
