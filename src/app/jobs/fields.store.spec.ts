import { TestBed } from '@angular/core/testing';
import { SettingsRepository } from '../settings/settings.repository';
import { SettingsStore } from '../settings/settings.store';
import { CustomFieldsRepository } from './custom-fields.repository';
import { FieldsStore } from './fields.store';

describe('FieldsStore', () => {
  function setup() {
    const repo = {
      list: vi.fn(async () => [{ id: 1, label: 'Colour', type: 'text' as const }]),
      add: vi.fn(async () => {}),
      rename: vi.fn(async () => {}),
      countUsed: vi.fn(async () => 2),
      remove: vi.fn(async () => {}),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: CustomFieldsRepository, useValue: repo },
        { provide: SettingsRepository, useValue: { all: vi.fn(async () => ({})), set: vi.fn(async () => {}) } },
      ],
    });
    return { repo, store: TestBed.inject(FieldsStore) };
  }

  it('lists the columns from the saved layout and the fields', async () => {
    const { store } = setup();
    await store.load();
    await TestBed.inject(SettingsStore).setColumns([{ key: 'custom:1', shown: true }]);
    expect(store.columns()[0]).toMatchObject({ key: 'custom:1', label: 'Colour', shown: true });
    expect(store.columns().at(-1)!.key).toBe('days');
  });

  it('loads the fields, and reloads after adding or renaming one', async () => {
    const { repo, store } = setup();
    expect(store.fields()).toEqual([]);
    await store.load();
    expect(store.fields().map((f) => f.label)).toEqual(['Colour']);
    await store.add('Posts', 'number');
    await store.rename(1, 'Color');
    expect(repo.add).toHaveBeenCalledWith('Posts', 'number');
    expect(repo.rename).toHaveBeenCalledWith(1, 'Color');
    expect(repo.list).toHaveBeenCalledTimes(3);
  });

  it('knows whether the fields were loaded, so a failed load is not taken for no fields', async () => {
    const { repo, store } = setup();
    repo.list.mockRejectedValueOnce('database is locked');
    await expect(store.load()).rejects.toBe('database is locked');
    expect(store.loaded()).toBe(false);
    await store.load();
    expect(store.loaded()).toBe(true);
  });

  it('says how many jobs use a field, and drops a removed field without reading the list again', async () => {
    const { repo, store } = setup();
    await store.load();
    expect(await store.countUsed(1)).toBe(2);
    repo.list.mockRejectedValue('database is locked'); // a removal that worked must not fail on a re-read
    await store.remove(1);
    expect(repo.remove).toHaveBeenCalledWith(1);
    expect(store.fields()).toEqual([]);
  });
});
