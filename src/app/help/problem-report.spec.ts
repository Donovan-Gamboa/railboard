import { todayIso } from '../jobs/dates';
import { REPORT_ADDRESS, problemReportHeader, problemReportMailto, problemReportName } from './problem-report';

describe('the problem report', () => {
  // 23:30 in Eastern time is already the next day in UTC.
  const lateEvening = new Date(2026, 9, 17, 23, 30);

  it('is named for the local date', () => {
    expect(problemReportName(todayIso(lateEvening))).toBe('RailBoard problem report 2026-10-17.txt');
  });

  it('starts with the version, the Windows and WebView2 versions, and the local date and time, one to a line', () => {
    const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0';
    expect(problemReportHeader('0.1.2', ua, lateEvening).split('\n')).toEqual(['RailBoard 0.1.2', `Windows and WebView2: ${ua}`, 'Saved 2026-10-17 23:30']);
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
