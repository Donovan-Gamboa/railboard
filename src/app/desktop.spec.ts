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
      return 'C:\\Users\\x\\Documents\\RailBoard Backups\\railboard-2026-09-30.db';
    });
    await expect(new Desktop().backup('railboard-2026-09-30.db')).resolves.toContain('RailBoard Backups');
    expect(asked).toEqual([{ fileName: 'railboard-2026-09-30.db' }]);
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
});
