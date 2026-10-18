import { todayIso } from '../jobs/dates';
import { REPORT_ADDRESS, problemReportHeader, problemReportMailto, problemReportName } from './problem-report';

describe('the problem report', () => {
  // 23:30 in Eastern time is already the next day in UTC.
  const lateEvening = new Date(2026, 9, 17, 23, 30);

  it('is named for the local date', () => {
    expect(problemReportName(todayIso(lateEvening))).toBe('RailBoard problem report 2026-10-17.txt');
  });

  // The user agent says "Windows NT 10.0" on Windows 10 and 11 alike, and only WebView2's first number.
  const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36 Edg/155.0.0.0';
  const webView2 = [
    { brand: 'Microsoft Edge WebView2', version: '155.0.4283.62' },
    { brand: 'Chromium', version: '155.0.8059.85' },
  ];

  it('starts with the version, Windows, WebView2, the user agent, and the local date and time, one to a line', () => {
    expect(problemReportHeader('0.1.2', { platformVersion: '19.0.0', fullVersionList: webView2 }, ua, lateEvening).split('\n')).toEqual([
      'RailBoard 0.1.2',
      'Windows 11 (platform version 19.0.0)',
      'WebView2 155.0.4283.62',
      `User agent: ${ua}`,
      'Saved 2026-10-17 23:30',
    ]);
  });

  // Microsoft's mapping: 1 to 10 is Windows 10, 13 and up is Windows 11.
  it.each([
    ['13.0.0', 'Windows 11 (platform version 13.0.0)'],
    ['10.0.0', 'Windows 10 (platform version 10.0.0)'],
    ['1.0.0', 'Windows 10 (platform version 1.0.0)'],
    ['0.3.0', 'Windows (platform version 0.3.0)'],
  ])('names platform version %s as %s', (platformVersion, line) => {
    expect(problemReportHeader('0.1.2', { platformVersion }, ua, lateEvening).split('\n')[1]).toBe(line);
  });

  it('says unknown when WebView2 does not tell its or the Windows version', () => {
    expect(problemReportHeader('0.1.2', {}, ua, lateEvening).split('\n').slice(1, 3)).toEqual(['Windows version unknown', 'WebView2 version unknown']);
  });

  it('opens an email to Donovan that names the file to drag in', () => {
    const name = 'RailBoard problem report 2026-10-17.txt';
    const url = problemReportMailto(REPORT_ADDRESS, name);
    expect(url.startsWith(`mailto:${REPORT_ADDRESS}?`)).toBe(true);
    const query = new URLSearchParams(url.slice(url.indexOf('?') + 1));
    expect(query.get('subject')).toBe('RailBoard problem');
    expect(query.get('body')).toBe(`Drag the file "${name}" from your Desktop into this email.\n\nWhat happened:\n`);
    expect(url).not.toContain(' '); // encoded, so the mail program gets all of it
  });
});
