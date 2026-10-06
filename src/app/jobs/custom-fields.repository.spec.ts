import { TestBed } from '@angular/core/testing';
import { CustomFieldsRepository, FieldHalfRemovedError } from './custom-fields.repository';
import { DB_LOADER, SqlDb } from './jobs.repository';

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
