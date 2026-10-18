import { TestBed } from '@angular/core/testing';
import { Desktop } from '../desktop';
import { SettingsRepository } from './settings.repository';
import { SettingsStore } from './settings.store';

describe('SettingsStore', () => {
  function setup(saved: Record<string, string> = {}) {
    const repo = { all: vi.fn(async () => saved), set: vi.fn(async (_key: string, _value: string) => {}) };
    TestBed.configureTestingModule({ providers: [{ provide: SettingsRepository, useValue: repo }] });
    return { store: TestBed.inject(SettingsStore), repo };
  }
  afterEach(() => {
    document.documentElement.style.removeProperty('font-size');
    localStorage.clear();
  });

  it('applies the saved text size to the whole page on load', async () => {
    const { store } = setup({ textSize: 'extra-large', bossEmail: 'boss@example.com' });
    await store.load();
    expect(store.textSize()).toBe('extra-large');
    expect(document.documentElement.style.fontSize).toBe('20px');
    expect(store.bossEmail()).toBe('boss@example.com');
  });

  it('shows the last size at the next start before the jobs file opens, and even when it never does', async () => {
    await setup({ textSize: 'extra-large' }).store.load();
    document.documentElement.style.removeProperty('font-size');
    TestBed.resetTestingModule();
    const { store } = setup(); // the next start: load() never runs when the jobs file cannot open
    expect(store.textSize()).toBe('extra-large');
    expect(document.documentElement.style.fontSize).toBe('20px');
  });

  it('starts at Normal when no size was shown before', () => {
    const { store } = setup();
    expect(store.textSize()).toBe('normal');
    expect(document.documentElement.style.fontSize).toBe('');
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

  it('goes back to the size that is saved when the new one cannot be saved, and passes the error on', async () => {
    const { store, repo } = setup();
    await store.setTextSize('large');
    repo.set.mockRejectedValue(new Error('database is locked'));
    await expect(store.setTextSize('extra-large')).rejects.toThrow('database is locked');
    expect(store.textSize()).toBe('large'); // or the next launch would shrink the screen with no warning
    expect(document.documentElement.style.fontSize).toBe('18px');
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

  it('logs that a damaged column layout was dropped, and nothing when the layout reads fine or was never saved', async () => {
    const log = vi.fn();
    const load = async (saved: Record<string, string>) => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({ providers: [{ provide: SettingsRepository, useValue: { all: async () => saved } }, { provide: Desktop, useValue: { log } }] });
      await TestBed.inject(SettingsStore).load();
    };
    await load({});
    await load({ columns: '[{"key":"phone","shown":false}]' });
    expect(log).not.toHaveBeenCalled();
    await load({ columns: '{{{' });
    expect(log.mock.calls).toEqual([['error', 'the saved column layout could not be read in full; the usual layout is used for the rest']]);
  });

  it('saves the columns as one setting', async () => {
    const { store, repo } = setup({});
    await store.setColumns([{ key: 'days', shown: true }]);
    expect(store.columns()).toEqual([{ key: 'days', shown: true }]);
    expect(repo.set).toHaveBeenCalledWith('columns', '[{"key":"days","shown":true}]');
  });
});
