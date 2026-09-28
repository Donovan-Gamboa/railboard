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
});
