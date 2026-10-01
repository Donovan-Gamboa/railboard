import { TestBed } from '@angular/core/testing';
import { DB_LOADER, SqlDb } from '../jobs/jobs.repository';
import { SettingsRepository } from './settings.repository';

describe('SettingsRepository', () => {
  it('reads every setting and saves one by key', async () => {
    const db = { select: vi.fn(async () => [{ key: 'textSize', value: 'large' }]), execute: vi.fn(async () => ({})) };
    TestBed.configureTestingModule({ providers: [{ provide: DB_LOADER, useValue: () => Promise.resolve(db as unknown as SqlDb) }] });
    const repo = TestBed.inject(SettingsRepository);
    expect(await repo.all()).toEqual({ textSize: 'large' });
    await repo.set('textSize', 'normal');
    expect(db.execute).toHaveBeenCalledWith(expect.stringMatching(/^INSERT INTO settings .* ON CONFLICT\(key\) DO UPDATE/), ['textSize', 'normal']);
  });
});
