import { TestBed } from '@angular/core/testing';
import { sqliteDb } from '../../testing/sqlite-db';
import { ImportJob } from '../import/old-jobs';
import { DB_LOADER, JobsRepository } from './jobs.repository';

function job(jobNumber: string, over: Partial<ImportJob['draft']> = {}, flags: Partial<ImportJob> = {}): ImportJob {
  return {
    draft: {
      jobNumber, name: 'Ann Lee', phone: '9085551234', address: '1 Elm St', signOffDate: null, productionDate: '2026-09-10',
      priceCents: 240000, notes: '', custom: {}, ...over,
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

  it('adds new jobs; done ones get no finish date, because the old file does not have one', async () => {
    await repo.importJobs([job('50001'), job('50002', {}, { done: true })]);
    expect(await find('50001')).toMatchObject({ status: 'open', completedAt: null, priceCents: 240000 });
    expect(await find('50002')).toMatchObject({ status: 'done', completedAt: null });
  });

  it('never changes a job that is already in RailBoard, whatever the case of its number', async () => {
    await repo.create(job('a50').draft);
    const before = await repo.list();
    await repo.importJobs([job('A50', { name: 'Someone Else', priceCents: 1, notes: 'from the file' }, { done: true })]);
    expect(await repo.list()).toEqual(before);
  });

  it('adds only the missing jobs when the same file is imported again', async () => {
    const file = [job('50001'), job('50002', {}, { done: true }), job('OLD-4', {}, { standIn: true })];
    await repo.importJobs(file.slice(0, 2));
    const first = await repo.list();
    await repo.importJobs(file);
    const second = await repo.list();
    expect(second).toHaveLength(3);
    expect(second.filter((j) => j.jobNumber !== 'OLD-4')).toEqual(first.filter((j) => j.jobNumber !== 'OLD-4'));
    await repo.importJobs(file);
    expect(await repo.list()).toEqual(second);
  });

  it('imports more rows than fit in one statement', async () => {
    await repo.importJobs(Array.from({ length: 2001 }, (_, i) => job(`N${i}`)));
    expect(await repo.list()).toHaveLength(2001);
  });

  it('does nothing for an empty file', async () => {
    await repo.importJobs([]);
    expect(await repo.list()).toEqual([]);
  });
});
