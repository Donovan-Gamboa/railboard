import { TestBed } from '@angular/core/testing';
import { sqliteDb } from '../../testing/sqlite-db';
import { DB_LOADER, JobsRepository } from '../jobs/jobs.repository';
import { makeJob } from '../jobs/testing';
import { AttachmentsRepository } from './attachments.repository';

describe('AttachmentsRepository', () => {
  let repo: AttachmentsRepository;
  let jobs: JobsRepository;
  const CONTRACT = 'C:\\Users\\Dad\\Documents\\Contracts\\contract.pdf';
  const PHOTO = 'D:\\Photos\\porch.jpg';
  const paths = async (jobId: number) => (await repo.list(jobId)).map((a) => a.path);
  const addJob = async (jobNumber: string) => {
    await jobs.create(makeJob({ jobNumber }));
    return (await jobs.list()).find((j) => j.jobNumber === jobNumber)!.id;
  };

  beforeEach(() => {
    const db = sqliteDb();
    TestBed.configureTestingModule({ providers: [{ provide: DB_LOADER, useValue: () => Promise.resolve(db) }] });
    repo = TestBed.inject(AttachmentsRepository);
    jobs = TestBed.inject(JobsRepository);
  });

  it('keeps each job its own list, oldest first', async () => {
    const a = await addJob('J1');
    const b = await addJob('J2');
    await repo.add(a, CONTRACT);
    await repo.add(a, PHOTO);
    await repo.add(b, PHOTO);
    expect(await repo.list(a)).toEqual([
      { id: expect.any(Number), jobId: a, path: CONTRACT },
      { id: expect.any(Number), jobId: a, path: PHOTO },
    ]);
    expect(await paths(b)).toEqual([PHOTO]);
  });

  it('keeps the same file once per job', async () => {
    const a = await addJob('J1');
    await repo.add(a, CONTRACT);
    await repo.add(a, CONTRACT);
    expect(await paths(a)).toEqual([CONTRACT]);
  });

  it('points a shortcut at where the file is now', async () => {
    const a = await addJob('J1');
    await repo.add(a, CONTRACT);
    const [shortcut] = await repo.list(a);
    await repo.relink(shortcut.id, PHOTO);
    expect(await repo.list(a)).toEqual([{ id: shortcut.id, jobId: a, path: PHOTO }]);
  });

  it('leaves one shortcut when a file is found again where another shortcut already points', async () => {
    const a = await addJob('J1');
    await repo.add(a, CONTRACT);
    await repo.add(a, PHOTO);
    const [first] = await repo.list(a);
    await repo.relink(first.id, PHOTO);
    expect(await paths(a)).toEqual([PHOTO]);
  });

  it('removes one shortcut', async () => {
    const a = await addJob('J1');
    await repo.add(a, CONTRACT);
    await repo.add(a, PHOTO);
    await repo.remove((await repo.list(a))[0].id);
    expect(await paths(a)).toEqual([PHOTO]);
  });

  it("removes a job's shortcuts when the job is deleted", async () => {
    const a = await addJob('J1');
    const b = await addJob('J2');
    await repo.add(a, CONTRACT);
    await repo.add(b, PHOTO);
    await jobs.remove(a);
    expect(await paths(a)).toEqual([]);
    expect(await paths(b)).toEqual([PHOTO]);
  });
});
