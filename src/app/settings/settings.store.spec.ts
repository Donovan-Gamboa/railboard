import { TestBed } from '@angular/core/testing';
import { SettingsRepository } from './settings.repository';
import { SettingsStore } from './settings.store';

describe('SettingsStore', () => {
  function setup(saved: Record<string, string> = {}) {
    const repo = { all: vi.fn(async () => saved), set: vi.fn(async (_key: string, _value: string) => {}) };
    TestBed.configureTestingModule({ providers: [{ provide: SettingsRepository, useValue: repo }] });
    return { store: TestBed.inject(SettingsStore), repo };
  }
  afterEach(() => document.documentElement.style.removeProperty('font-size'));

  it('applies the saved text size to the whole page on load', async () => {
    const { store } = setup({ textSize: 'extra-large', bossEmail: 'boss@example.com' });
    await store.load();
    expect(store.textSize()).toBe('extra-large');
    expect(document.documentElement.style.fontSize).toBe('20px');
    expect(store.bossEmail()).toBe('boss@example.com');
  });

  it.each<Record<string, string>>([{}, { textSize: 'huge' }, { textSize: 'toString' }])('falls back to Normal for %j', async (saved) => {
    const { store } = setup(saved);
    await store.load();
    expect(store.textSize()).toBe('normal');
    expect(document.documentElement.style.fontSize).toBe('16px');
  });

  it('changes the size at once and saves it', async () => {
    const { store, repo } = setup();
    await store.setTextSize('large');
    expect(document.documentElement.style.fontSize).toBe('18px');
    expect(store.textPx()).toBe(18);
    expect(repo.set).toHaveBeenCalledWith('textSize', 'large');
  });

  it('keeps the new size on screen even if saving fails, and passes the error on', async () => {
    const { store, repo } = setup();
    repo.set.mockRejectedValue(new Error('database is locked'));
    await expect(store.setTextSize('large')).rejects.toThrow('database is locked');
    expect(store.textSize()).toBe('large');
  });

  it('remembers which backup the jobs were restored from until it is dismissed', async () => {
    const { store, repo } = setup({ restoredFrom: '2026-09-28' });
    await store.load();
    expect(store.restoredFrom()).toBe('2026-09-28');
    await store.setRestoredFrom('');
    expect(store.restoredFrom()).toBe('');
    expect(repo.set).toHaveBeenCalledWith('restoredFrom', '');
  });

  it('reads the saved columns, and none when they are damaged', async () => {
    const a = setup({ columns: '[{"key":"phone","shown":false}]' });
    await a.store.load();
    expect(a.store.columns()).toEqual([{ key: 'phone', shown: false }]);
    TestBed.resetTestingModule();
    const b = setup({ columns: '{{{' });
    await b.store.load();
    expect(b.store.columns()).toEqual([]);
  });

  it('saves the columns as one setting', async () => {
    const { store, repo } = setup({});
    await store.setColumns([{ key: 'days', shown: true }]);
    expect(store.columns()).toEqual([{ key: 'days', shown: true }]);
    expect(repo.set).toHaveBeenCalledWith('columns', '[{"key":"days","shown":true}]');
  });
});
