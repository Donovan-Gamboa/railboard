import { TestBed } from '@angular/core/testing';
import { AppUpdate, Desktop } from '../desktop';
import { SettingsRepository } from '../settings/settings.repository';
import { UpdateStore } from './update.store';

describe('UpdateStore', () => {
  let logs: string[];
  let saved: Record<string, string>;

  function make(desktop: Partial<Desktop>): UpdateStore {
    TestBed.configureTestingModule({
      providers: [
        { provide: Desktop, useValue: { log: (_level: string, message: string) => void logs.push(message), ...desktop } },
        { provide: SettingsRepository, useValue: { all: async () => saved, set: async (k: string, v: string) => void (saved[k] = v) } },
      ],
    });
    return TestBed.inject(UpdateStore);
  }
  const found = (install: AppUpdate['install']): Partial<Desktop> => ({ findUpdate: async () => ({ version: '0.1.1', install }) });
  const never = () => new Promise<void>(() => {});

  beforeEach(() => {
    logs = [];
    saved = {};
  });

  it('shows nothing and writes one log line when it cannot ask', async () => {
    const store = make({ findUpdate: () => Promise.reject(new Error('no internet')) });
    await store.check();
    expect(store.state()).toBe('none');
    expect(logs).toHaveLength(1);
  });

  it('shows nothing when this is the newest version', async () => {
    const store = make({ findUpdate: async () => null });
    await store.check();
    expect(store.state()).toBe('none');
    expect(logs).toHaveLength(1);
  });

  it('is ready when a newer version is out', async () => {
    const store = make(found(never));
    await store.check();
    expect(store.state()).toBe('ready');
  });

  it('Later hides it for this run', async () => {
    const store = make(found(never));
    await store.check();
    store.later();
    expect(store.state()).toBe('none');
  });

  it('counts the download in percent, and has none while the size is unknown', async () => {
    let bytes!: (chunk: number, total: number | null) => void;
    const store = make(found((onBytes) => ((bytes = onBytes), never())));
    await store.check();
    void store.install();
    expect(store.state()).toBe('getting');
    expect(store.percent()).toBeNull();
    bytes(25, 100);
    expect(store.percent()).toBe(25);
    bytes(75, 100);
    expect(store.percent()).toBe(100);
    bytes(10, null);
    expect(store.percent()).toBeNull();
  });

  it('a failed download says so and can be tried again', async () => {
    let tries = 0;
    const store = make(found(() => (++tries === 1 ? Promise.reject(new Error('timed out')) : never())));
    await store.check();
    await store.install();
    expect(store.state()).toBe('failed');
    void store.install();
    expect(store.state()).toBe('getting');
  });

  it('a second press while it downloads starts nothing', async () => {
    let starts = 0;
    const store = make(found(() => (starts++, never())));
    await store.check();
    void store.install();
    void store.install();
    expect(starts).toBe(1);
  });

  it('Later does nothing while it downloads', async () => {
    const store = make(found(never));
    await store.check();
    void store.install();
    store.later();
    expect(store.state()).toBe('getting');
  });

  it('names the new version once after an update, and never on a first install', async () => {
    const store = make({ appVersion: async () => '0.1.1' });
    expect(await store.newVersionSinceLastRun()).toBeNull(); // first install
    expect(saved['lastVersion']).toBe('0.1.1');
    saved['lastVersion'] = '0.1.0';
    expect(await store.newVersionSinceLastRun()).toBe('0.1.1');
    expect(await store.newVersionSinceLastRun()).toBeNull(); // the start after that
  });
});
