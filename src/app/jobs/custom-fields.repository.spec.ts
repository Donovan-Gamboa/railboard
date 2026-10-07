import { TestBed } from '@angular/core/testing';
import { sqliteDb } from '../../testing/sqlite-db';
import { Desktop } from '../desktop';
import { CustomValue } from './custom-fields';
import { CustomFieldsRepository, FieldHalfRemovedError } from './custom-fields.repository';
import { DB_LOADER, JobsRepository, SqlDb } from './jobs.repository';
import { makeJob } from './testing';

describe('CustomFieldsRepository on a real database', () => {
  let db: SqlDb;
  let repo: CustomFieldsRepository;
  let jobs: JobsRepository;
  const addJob = (jobNumber: string, custom: Record<string, CustomValue>) => jobs.create(makeJob({ jobNumber, custom }));
  // What an older build or a hand edit could leave behind: text that is not JSON.
  const damage = (jobNumber: string) => db.execute("UPDATE jobs SET custom = 'Colour: Black' WHERE job_number = $1", [jobNumber]);
  const customOf = async () => Object.fromEntries((await jobs.list()).map((j) => [j.jobNumber, j.custom]));

  beforeEach(() => {
    db = sqliteDb();
    TestBed.configureTestingModule({
      providers: [{ provide: DB_LOADER, useValue: () => Promise.resolve(db) }, { provide: Desktop, useValue: { log: vi.fn() } }],
    });
    repo = TestBed.inject(CustomFieldsRepository);
    jobs = TestBed.inject(JobsRepository);
  });

  it('lists fields in the order they were added, and renames one', async () => {
    await repo.add('Colour', 'text');
    await repo.add('Posts', 'number');
    const fields = await repo.list();
    expect(fields).toEqual([
      { id: expect.any(Number), label: 'Colour', type: 'text' },
      { id: expect.any(Number), label: 'Posts', type: 'number' },
    ]);
    await repo.rename(fields[1].id, 'Post count');
    expect((await repo.list()).map((f) => f.label)).toEqual(['Colour', 'Post count']);
  });

  it('counts only the jobs that hold a value in that field', async () => {
    await addJob('J1', { '1': 'Black', '11': 4 });
    await addJob('J2', { '11': 6 });
    await addJob('J3', { '1': 'White' });
    await addJob('J4', {});
    await damage('J3');
    expect(await repo.countUsed(1)).toBe(1);
    expect(await repo.countUsed(11)).toBe(2);
    expect(await repo.countUsed(2)).toBe(0);
  });

  it("takes a removed field's values out of every job, leaves the other values and a job it cannot read, and unlists the field", async () => {
    await repo.add('Colour', 'text');
    await repo.add('Posts', 'number');
    const [colour, posts] = (await repo.list()).map((f) => f.id);
    await addJob('J1', { [colour]: 'Black', [posts]: 4 });
    await addJob('J2', { [posts]: 6 });
    await addJob('J3', { [posts]: 8 });
    await damage('J3');

    await repo.remove(posts);

    expect(await customOf()).toEqual({ J1: { [colour]: 'Black' }, J2: {}, J3: {} });
    expect(await db.select('SELECT custom FROM jobs WHERE job_number = $1', ['J3'])).toEqual([{ custom: 'Colour: Black' }]);
    expect(await repo.list()).toEqual([{ id: colour, label: 'Colour', type: 'text' }]);
    expect(await repo.countUsed(posts)).toBe(0);
  });
});

describe('CustomFieldsRepository', () => {
  function setup(rows: unknown[] = []) {
    const db = { select: vi.fn(async () => rows), execute: vi.fn(async () => ({})) };
    TestBed.configureTestingModule({ providers: [{ provide: DB_LOADER, useValue: () => Promise.resolve(db as unknown as SqlDb) }] });
    return { db, repo: TestBed.inject(CustomFieldsRepository) };
  }

  it('lists, adds and renames fields', async () => {
    const { db, repo } = setup([{ id: 1, label: 'Colour', type: 'text' }]);
    expect(await repo.list()).toEqual([{ id: 1, label: 'Colour', type: 'text' }]);
    expect(db.select).toHaveBeenCalledWith('SELECT id, label, type FROM custom_fields ORDER BY id');
    await repo.add('Posts', 'number');
    expect(db.execute).toHaveBeenCalledWith('INSERT INTO custom_fields (label, type) VALUES ($1, $2)', ['Posts', 'number']);
    await repo.rename(1, 'Color');
    expect(db.execute).toHaveBeenCalledWith('UPDATE custom_fields SET label = $1 WHERE id = $2', ['Color', 1]);
  });

  it('counts the jobs that use a field, and removes the values before the field', async () => {
    const { db, repo } = setup([{ n: 3 }]);
    expect(await repo.countUsed(7)).toBe(3);
    expect(db.select).toHaveBeenCalledWith(expect.stringContaining('json_extract(custom,'), ['7']);
    await repo.remove(7);
    const calls = db.execute.mock.calls as unknown as [string, unknown[]][];
    expect(calls[0][0]).toMatch(/^UPDATE jobs SET custom = json_remove\(custom,/);
    expect(calls[0][1]).toEqual(['7']);
    expect(calls[1]).toEqual(['DELETE FROM custom_fields WHERE id = $1', [7]]);
  });

  it('says which step of a removal failed: only a failed second step leaves the values gone and the field listed', async () => {
    const { db, repo } = setup();
    db.execute.mockRejectedValueOnce('database is locked');
    await expect(repo.remove(7)).rejects.toBe('database is locked');
    db.execute.mockResolvedValueOnce({}).mockRejectedValueOnce('disk full');
    const failure = await repo.remove(7).catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(FieldHalfRemovedError);
    expect((failure as FieldHalfRemovedError).cause).toBe('disk full');
  });

  it('steps over a job whose custom values cannot be read, so one damaged job does not block removing a field', async () => {
    const { db, repo } = setup([{ n: 0 }]);
    await repo.countUsed(7);
    expect(db.select).toHaveBeenCalledWith(expect.stringContaining('CASE WHEN json_valid(custom) THEN json_extract(custom,'), ['7']);
    await repo.remove(7);
    expect((db.execute.mock.calls as unknown as [string][])[0][0]).toMatch(/ WHERE json_valid\(custom\)$/);
  });
});
