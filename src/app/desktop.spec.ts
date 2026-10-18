import { emit } from '@tauri-apps/api/event';
import { clearMocks, mockIPC, mockWindows } from '@tauri-apps/api/mocks';
import { Desktop } from './desktop';

describe('Desktop', () => {
  afterEach(() => clearMocks());

  /** Clicks the window's X with the given guard answer; returns the Tauri commands that ran. */
  async function clickX(canClose: boolean): Promise<string[]> {
    const commands: string[] = [];
    mockWindows('main');
    mockIPC((cmd) => void commands.push(cmd), { shouldMockEvents: true });
    await new Desktop().onCloseRequested(async () => canClose);
    await emit('tauri://close-requested');
    await new Promise((r) => setTimeout(r));
    return commands;
  }

  it('keeps the window open when the guard says no', async () => {
    expect(await clickX(false)).not.toContain('plugin:window|destroy');
  });

  it('closes the window when the guard says yes', async () => {
    expect(await clickX(true)).toContain('plugin:window|destroy');
  });

  it('asks for a backup by file name and returns where it went', async () => {
    const asked: unknown[] = [];
    mockIPC((cmd, args) => {
      if (cmd !== 'backup_database') return;
      asked.push(args);
      return { path: 'C:\\Users\\x\\Documents\\RailBoard Backups\\railboard-2026-09-30.db', csvFailed: true };
    });
    await expect(new Desktop().backup('railboard-2026-09-30.db')).resolves.toEqual({ path: expect.stringContaining('RailBoard Backups'), csvFailed: true });
    expect(asked).toEqual([{ fileName: 'railboard-2026-09-30.db' }]);
  });

  it('asks for a copy before an update and gives back where it went', async () => {
    const seen: unknown[] = [];
    mockIPC((cmd, args) => {
      if (cmd !== 'backup_before_update') return null;
      seen.push(args);
      return { path: 'C:\\Users\\x\\Documents\\RailBoard Backups\\railboard-2026-09-30-before-update.db', csvFailed: false };
    });
    await expect(new Desktop().backupBeforeUpdate('railboard-2026-09-30-before-update.db')).resolves.toEqual({ path: expect.stringContaining('before-update'), csvFailed: false });
    expect(seen).toEqual([{ fileName: 'railboard-2026-09-30-before-update.db' }]);
  });

  it('asks whether the jobs file opens, and restores the latest backup under a time stamp', async () => {
    const asked: [string, unknown][] = [];
    mockIPC((cmd, args) => {
      asked.push([cmd, args]);
      return cmd === 'database_status' ? { state: 'damaged', latestBackup: '2026-09-28' } : '2026-09-28';
    });
    await expect(new Desktop().databaseStatus()).resolves.toEqual({ state: 'damaged', latestBackup: '2026-09-28' });
    await expect(new Desktop().restoreLatestBackup('20260930-214502')).resolves.toBe('2026-09-28');
    expect(asked).toEqual([['database_status', {}], ['restore_latest_backup', { stamp: '20260930-214502' }]]);
  });

  it('asks for a problem report by file name and header, and returns where it went', async () => {
    const asked: unknown[] = [];
    mockIPC((cmd, args) => {
      if (cmd !== 'save_problem_report') return null;
      asked.push(args);
      return 'C:\\Users\\x\\Desktop\\RailBoard problem report 2026-10-17.txt';
    });
    await expect(new Desktop().saveProblemReport('RailBoard problem report 2026-10-17.txt', 'RailBoard 0.1.2')).resolves.toContain('Desktop');
    expect(asked).toEqual([{ fileName: 'RailBoard problem report 2026-10-17.txt', header: 'RailBoard 0.1.2' }]);
  });

  it('picks, opens, shows and checks files through Tauri', async () => {
    const calls: [string, string][] = [];
    mockIPC((cmd, args) => {
      calls.push([cmd, JSON.stringify(args)]);
      if (cmd === 'plugin:dialog|open') return 'C:\\Docs\\contract.pdf';
      if (cmd === 'paths_exist') return [true, false];
      return null;
    });
    const desktop = new Desktop();
    await expect(desktop.pickFile()).resolves.toBe('C:\\Docs\\contract.pdf');
    await desktop.openFile('C:\\Docs\\contract.pdf');
    await desktop.showInFolder('C:\\Docs\\contract.pdf');
    await expect(desktop.pathsExist(['C:\\Docs\\contract.pdf', 'C:\\Docs\\gone.pdf'])).resolves.toEqual([true, false]);
    expect(calls.map(([cmd]) => cmd)).toEqual(['plugin:dialog|open', 'plugin:opener|open_path', 'plugin:opener|reveal_item_in_dir', 'paths_exist']);
    for (const [, args] of calls.slice(1)) expect(args).toContain('contract.pdf');
  });

  it('gives null when the file window is cancelled', async () => {
    mockIPC(() => null);
    await expect(new Desktop().pickFile()).resolves.toBeNull();
  });

  it('writes to the app log', async () => {
    const lines: unknown[] = [];
    mockIPC((cmd, args) => void (cmd === 'plugin:log|log' && lines.push((args as { message: string }).message)));
    new Desktop().log('error', 'Could not load jobs: database is locked');
    await vi.waitFor(() => expect(lines).toEqual(['Could not load jobs: database is locked']));
  });

  it('never throws when the log itself is broken', async () => {
    mockIPC(() => {
      throw new Error('log plugin missing');
    });
    expect(() => new Desktop().log('info', 'x')).not.toThrow();
    await new Promise((r) => setTimeout(r)); // an unhandled rejection here would fail the run
  });

  it('says there is no update when this is the newest version', async () => {
    mockIPC((cmd) => (cmd === 'plugin:updater|check' ? null : undefined));
    await expect(new Desktop().findUpdate()).resolves.toBeNull();
  });

  it('gives the version of a newer RailBoard', async () => {
    mockIPC((cmd) => (cmd === 'plugin:updater|check' ? { rid: 1, currentVersion: '0.1.0', version: '0.1.1', rawJson: {} } : undefined));
    await expect(new Desktop().findUpdate()).resolves.toMatchObject({ version: '0.1.1' });
  });

  it('passes on a check that failed, so the caller decides what to say', async () => {
    mockIPC((cmd) => {
      if (cmd === 'plugin:updater|check') throw new Error('no internet');
    });
    await expect(new Desktop().findUpdate()).rejects.toThrow();
  });

  it('reports each piece of the download against its full size, and gives up after five minutes', async () => {
    type Sent = { onEvent: { onmessage: (event: unknown) => void }; timeout: number };
    let timeout = 0;
    mockIPC((cmd, args) => {
      if (cmd === 'plugin:updater|check') return { rid: 1, currentVersion: '0.1.0', version: '0.1.1', rawJson: {} };
      if (cmd !== 'plugin:updater|download_and_install') return undefined;
      const sent = args as Sent;
      timeout = sent.timeout;
      sent.onEvent.onmessage({ event: 'Started', data: { contentLength: 100 } });
      sent.onEvent.onmessage({ event: 'Progress', data: { chunkLength: 40 } });
      sent.onEvent.onmessage({ event: 'Progress', data: { chunkLength: 60 } });
      sent.onEvent.onmessage({ event: 'Finished' });
      return undefined;
    });
    const onBytes = vi.fn();
    const update = await new Desktop().findUpdate();
    await update!.install(onBytes);
    expect(onBytes.mock.calls).toEqual([[40, 100], [60, 100]]);
    expect(timeout).toBe(300_000);
  });

  it('reports the pieces with no full size when GitHub does not send one', async () => {
    mockIPC((cmd, args) => {
      if (cmd === 'plugin:updater|check') return { rid: 1, currentVersion: '0.1.0', version: '0.1.1', rawJson: {} };
      if (cmd !== 'plugin:updater|download_and_install') return undefined;
      const { onEvent } = args as { onEvent: { onmessage: (event: unknown) => void } };
      onEvent.onmessage({ event: 'Started', data: {} });
      onEvent.onmessage({ event: 'Progress', data: { chunkLength: 40 } });
      return undefined;
    });
    const onBytes = vi.fn();
    await (await new Desktop().findUpdate())!.install(onBytes);
    expect(onBytes.mock.calls).toEqual([[40, null]]);
  });
});
