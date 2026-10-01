import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { TestBed } from '@angular/core/testing';
import { ImportJob } from '../import/old-jobs';
import { DB_LOADER, JobsRepository, SqlDb } from './jobs.repository';

/** The app's migrations in an in-memory SQLite, behind the plugin's interface. */
function sqliteDb(): SqlDb {
  const db = new DatabaseSync(':memory:');
  for (const file of readdirSync('src-tauri/migrations').sort()) db.exec(readFileSync(`src-tauri/migrations/${file}`, 'utf8'));
  type Value = string | number | null;
  // Bound by name ($1 → values[0]): numbered positional binding differs between Node versions.
  const named = (sql: string, values: unknown[]) =>
    Object.fromEntries([...new Set(sql.match(/\$\d+/g) ?? [])].map((p) => [p, values[Number(p.slice(1)) - 1] as Value]));
  return {
    select: async <T>(sql: string, values: unknown[] = []) => db.prepare(sql).all(named(sql, values)) as T,
    execute: async (sql: string, values: unknown[] = []) => db.prepare(sql).run(named(sql, values)),
  };
}

function job(jobNumber: string, over: Partial<ImportJob['draft']> = {}, flags: Partial<ImportJob> = {}): ImportJob {
  return {
    draft: {
      jobNumber, name: 'Ann Lee', phone: '9085551234', address: '1 Elm St', signOffDate: null, productionDate: '2026-09-10',
      priceCents: 240000, notes: '', installBy: null, noLimit: false, ...over,
    },
    done: false, standIn: false, row: 2, ...flags,
  };
}

describe('JobsRepository.importJobs', () => {
  let repo: JobsRepository;
  const find = async (jobNumber: string) => (await repo.list()).find((j) => j.jobNumber === jobNumber)!;

  beforeEach(() => {
    const db = sqliteDb();
    TestBed.configureTestingModule({ providers: [{ provide: DB_LOADER, useValue: () => Promise.resolve(db) }] });
    repo = TestBed.inject(JobsRepository);
  });

  it('adds new jobs, stamping done ones with the import date', async () => {
    await repo.importJobs([job('50001'), job('50002', {}, { done: true })], '2026-09-30');
    expect(await find('50001')).toMatchObject({ status: 'open', completedAt: null, priceCents: 240000 });
    expect(await find('50002')).toMatchObject({ status: 'done', completedAt: '2026-09-30' });
  });

  it('never changes a job that is already in RailBoard, whatever the case of its number', async () => {
    await repo.create({ ...job('a50').draft, installBy: '2026-10-15', noLimit: true });
    const before = await repo.list();
    await repo.importJobs([job('A50', { name: 'Someone Else', priceCents: 1, notes: 'from the file' }, { done: true })], '2026-09-30');
    expect(await repo.list()).toEqual(before);
  });

  it('adds only the missing jobs when the same file is imported again', async () => {
    const file = [job('50001'), job('50002', {}, { done: true }), job('OLD-4', {}, { standIn: true })];
    await repo.importJobs(file.slice(0, 2), '2026-09-30');
    const first = await repo.list();
    await repo.importJobs(file, '2026-10-05');
    const second = await repo.list();
    expect(second).toHaveLength(3);
    expect(second.filter((j) => j.jobNumber !== 'OLD-4')).toEqual(first.filter((j) => j.jobNumber !== 'OLD-4'));
    await repo.importJobs(file, '2026-10-06');
    expect(await repo.list()).toEqual(second);
  });

  it('imports more rows than fit in one statement', async () => {
    await repo.importJobs(Array.from({ length: 2001 }, (_, i) => job(`N${i}`)), '2026-09-30');
    expect(await repo.list()).toHaveLength(2001);
  });

  it('does nothing for an empty file', async () => {
    await repo.importJobs([], '2026-09-30');
    expect(await repo.list()).toEqual([]);
  });
});
