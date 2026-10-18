import { TestBed } from '@angular/core/testing';
import { Desktop } from '../desktop';
import { HelpDialog } from './help-dialog';
import { REPORT_ADDRESS, problemReportMailto } from './problem-report';

const NAME = 'RailBoard problem report 2026-10-17.txt';
const PATH = `C:\\Users\\Dad\\Desktop\\${NAME}`;
const WORKED = 'A report file is on your Desktop, and an email to Donovan is open. Drag the selected file into the email, write what happened, then press Send.';
const NOT_SAVED = 'The report could not be saved. Your jobs stay as they are. Call Donovan.';
const NO_EMAIL = 'A report file is on your Desktop, but the email could not be opened. Call Donovan to ask where to send it.';

describe('HelpDialog', () => {
  async function render(arrange: (desktop: Mocks['desktop']) => void = () => {}) {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 17, 23, 30)); // late evening: already the 18th in UTC
    const calls: string[] = [];
    const desktop = {
      appVersion: vi.fn(async () => '0.1.2'),
      saveProblemReport: vi.fn(async (fileName: string, _header: string) => {
        calls.push('save');
        return `C:\\Users\\Dad\\Desktop\\${fileName}`;
      }),
      openUrl: vi.fn(async (_url: string) => void calls.push('email')),
      showInFolder: vi.fn(async (_path: string) => void calls.push('folder')),
      log: vi.fn(),
    };
    arrange(desktop);
    await TestBed.configureTestingModule({ imports: [HelpDialog], providers: [{ provide: Desktop, useValue: desktop }] }).compileComponents();
    const fixture = TestBed.createComponent(HelpDialog);
    fixture.componentRef.setInput('visible', true);
    await fixture.whenStable();
    const body = () => document.querySelector('.p-dialog')!.textContent!.replace(/\s+/g, ' ');
    const reportButton = () => [...document.querySelectorAll<HTMLButtonElement>('.p-dialog button')].find((b) => b.textContent!.includes('Report a problem'))!;
    const report = async () => {
      reportButton().click();
      await fixture.whenStable();
    };
    return { fixture, desktop, calls, body, reportButton, report };
  }
  type Mocks = Awaited<ReturnType<typeof render>>;

  /** What WebView2 answers about itself; the test DOM has no navigator.userAgentData. */
  function answerVersions(getHighEntropyValues: () => Promise<object>) {
    Object.defineProperty(navigator, 'userAgentData', { configurable: true, value: { getHighEntropyValues } });
  }

  afterEach(() => {
    vi.useRealTimers();
    delete (navigator as { userAgentData?: unknown }).userAgentData;
  });

  it('is titled Help, says what a report holds, and shows the version', async () => {
    const { body } = await render();
    expect(document.querySelector('.p-dialog-title')!.textContent).toBe('Help');
    expect(body()).toContain('If RailBoard does something wrong, send Donovan a report. It holds what RailBoard was doing, not your jobs or your customers.');
    expect(body()).toContain('RailBoard version 0.1.2');
  });

  it('says "version unknown" when the version cannot be read', async () => {
    const { body } = await render((d) => d.appVersion.mockRejectedValue(new Error('no')));
    expect(body()).toContain('RailBoard version unknown');
  });

  it('saves the report, then opens the email, then shows the file, and says what to do next', async () => {
    answerVersions(async () => ({ platformVersion: '19.0.0', fullVersionList: [{ brand: 'Microsoft Edge WebView2', version: '155.0.4283.62' }] }));
    const { desktop, calls, body, report } = await render();
    await report();
    expect(calls).toEqual(['save', 'email', 'folder']);
    const [name, header] = desktop.saveProblemReport.mock.calls[0];
    expect(name).toBe(NAME); // the local date, not the UTC one
    expect(header.split('\n')).toEqual([
      'RailBoard 0.1.2',
      'Windows 11 (platform version 19.0.0)',
      'WebView2 155.0.4283.62',
      `User agent: ${navigator.userAgent}`,
      'Saved 2026-10-17 23:30',
    ]);
    expect(desktop.openUrl).toHaveBeenCalledWith(problemReportMailto(REPORT_ADDRESS, NAME));
    expect(desktop.showInFolder).toHaveBeenCalledWith(PATH);
    expect(body()).toContain(WORKED);
    expect(document.querySelector('[data-report-message]')!.getAttribute('role')).toBe('status');
  });

  it('still saves the report when WebView2 will not say the versions, and says they are unknown', async () => {
    answerVersions(() => Promise.reject(new Error('not allowed')));
    const { desktop, body, report } = await render();
    await report();
    expect(desktop.saveProblemReport.mock.calls[0][1].split('\n').slice(1, 3)).toEqual(['Windows version unknown', 'WebView2 version unknown']);
    expect(body()).toContain(WORKED);
  });

  it('says to call Donovan when the file cannot be saved, opens no email, and can be pressed again', async () => {
    const { desktop, body, report, reportButton } = await render((d) => d.saveProblemReport.mockRejectedValue('access denied'));
    await report();
    expect(body()).toContain(NOT_SAVED);
    expect(body()).not.toContain(WORKED);
    expect(desktop.openUrl).not.toHaveBeenCalled();
    expect(document.querySelector('[data-report-message]')!.getAttribute('role')).toBe('status'); // the same region for every result
    await vi.waitFor(() => expect(reportButton().disabled).toBe(false));
    await report();
    expect(desktop.saveProblemReport).toHaveBeenCalledTimes(2);
  });

  it('says where the file is when no email program opens, and still shows the file', async () => {
    const { desktop, body, report } = await render((d) => d.openUrl.mockRejectedValue(new Error('no mail program')));
    await report();
    expect(body()).toContain(NO_EMAIL);
    expect(body()).not.toContain(WORKED);
    expect(desktop.showInFolder).toHaveBeenCalledWith(PATH);
    expect(document.querySelector('[data-report-message]')!.getAttribute('role')).toBe('status'); // the same region for every result
  });

  it('has its message area on the page from the start, so a screen reader reads out the result when it arrives', async () => {
    const { report } = await render();
    const region = document.querySelector('[data-report-message]');
    expect(region?.getAttribute('role')).toBe('status');
    expect(region!.textContent!.trim()).toBe('');
    await report();
    expect(document.querySelector('[data-report-message]')).toBe(region);
    expect(region!.textContent!.replace(/\s+/g, ' ')).toContain(WORKED);
  });

  it('takes the last message away while it tries again, so a second press visibly does something', async () => {
    const { fixture, desktop, body, report, reportButton } = await render((d) => d.saveProblemReport.mockRejectedValueOnce('access denied'));
    await report();
    expect(body()).toContain(NOT_SAVED);
    await vi.waitFor(() => expect(reportButton().disabled).toBe(false));
    let finish!: (path: string) => void;
    desktop.saveProblemReport.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    reportButton().click();
    await fixture.whenStable();
    expect(body()).not.toContain(NOT_SAVED);
    finish(PATH);
    await vi.waitFor(() => expect(body()).toContain(WORKED));
  });

  it('still gives the next step when only File Explorer fails to open, and logs why', async () => {
    const { desktop, body, report } = await render((d) => d.showInFolder.mockRejectedValue(new Error('explorer')));
    await report();
    expect(body()).toContain(WORKED);
    expect(desktop.log).toHaveBeenCalledWith('error', expect.stringContaining('explorer'));
  });

  it('is busy while it works, and a second press starts nothing', async () => {
    let finish!: (path: string) => void;
    const { fixture, desktop, reportButton } = await render((d) => d.saveProblemReport.mockReturnValue(new Promise((resolve) => (finish = resolve))));
    reportButton().click();
    await fixture.whenStable();
    expect(reportButton().disabled).toBe(true);
    reportButton().click();
    finish(PATH);
    await fixture.whenStable();
    await vi.waitFor(() => expect(reportButton().disabled).toBe(false));
    expect(desktop.saveProblemReport).toHaveBeenCalledTimes(1);
    expect(desktop.openUrl).toHaveBeenCalledTimes(1);
  });

  it('starts without the last message when it is opened again', async () => {
    const { fixture, body, report } = await render();
    await report();
    fixture.componentRef.setInput('visible', false);
    await fixture.whenStable();
    fixture.componentRef.setInput('visible', true);
    await fixture.whenStable();
    await vi.waitFor(() => expect(document.querySelector('.p-dialog')).not.toBeNull());
    expect(body()).not.toContain(WORKED);
  });
});
