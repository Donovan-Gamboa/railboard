import { TestBed } from '@angular/core/testing';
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
    TestBed.configureTestingModule({ providers: [{ provide: CustomFieldsRepository, useValue: repo }] });
    return { repo, store: TestBed.inject(FieldsStore) };
  }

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

  it('says how many jobs use a field, and reloads after removing it', async () => {
    const { repo, store } = setup();
    expect(await store.countUsed(1)).toBe(2);
    await store.remove(1);
    expect(repo.remove).toHaveBeenCalledWith(1);
    expect(repo.list).toHaveBeenCalledTimes(1);
  });
});
