import { pad2, toIso } from '../jobs/dates';

/** Where Report a problem sends its email. Readable inside the public installer. */
export const REPORT_ADDRESS = 'drg4860@g.rit.edu';

/** One file a day: a second report on the same day replaces the first, with the newer logs. `today` is the local date. */
export function problemReportName(today: string): string {
  return `RailBoard problem report ${today}.txt`;
}

/** The first lines of the report. The user agent carries the Windows and WebView2 versions. */
export function problemReportHeader(version: string, userAgent: string, now: Date): string {
  return [`RailBoard ${version}`, `Windows and WebView2: ${userAgent}`, `Saved ${toIso(now)} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`].join('\n');
}

export function problemReportMailto(address: string, fileName: string): string {
  const body = `Drag the file "${fileName}" from your Desktop into this email.\n\nWhat happened:\n`;
  return `mailto:${address}?subject=${encodeURIComponent('RailBoard problem')}&body=${encodeURIComponent(body)}`;
}
