import { pad2, toIso } from '../jobs/dates';

/** Where Report a problem sends its email. Readable inside the public installer. */
export const REPORT_ADDRESS = 'drg4860@g.rit.edu';

/** One file a day: a second report on the same day replaces the first, with the newer logs. `today` is the local date. */
export function problemReportName(today: string): string {
  return `RailBoard problem report ${today}.txt`;
}

/** What WebView2 tells about Windows and itself (navigator.userAgentData); empty when it tells nothing. */
export interface SystemVersions {
  platformVersion?: string;
  fullVersionList?: { brand: string; version: string }[];
}

/** The user agent says "Windows NT 10.0" on Windows 10 and 11 alike, and only WebView2's first number, so ask for more. */
export async function systemVersions(): Promise<SystemVersions> {
  const data = (navigator as { userAgentData?: { getHighEntropyValues(hints: string[]): Promise<SystemVersions> } }).userAgentData;
  // No answer is no reason to lose the report: the header then says "unknown".
  return (await data?.getHighEntropyValues(['platformVersion', 'fullVersionList']).catch(() => undefined)) ?? {};
}

/** The first lines of the report. */
export function problemReportHeader(version: string, system: SystemVersions, userAgent: string, now: Date): string {
  const webView2 = system.fullVersionList?.find((b) => b.brand === 'Microsoft Edge WebView2')?.version;
  return [
    `RailBoard ${version}`,
    windowsLine(system.platformVersion),
    webView2 ? `WebView2 ${webView2}` : 'WebView2 version unknown',
    `User agent: ${userAgent}`,
    `Saved ${toIso(now)} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`,
  ].join('\n');
}

/** Microsoft's mapping: platform version 1 to 10 is Windows 10, 13 and up is Windows 11. */
function windowsLine(platformVersion: string | undefined): string {
  if (!platformVersion) return 'Windows version unknown';
  const major = Number(platformVersion.split('.')[0]);
  const name = major >= 13 ? 'Windows 11' : major >= 1 && major <= 10 ? 'Windows 10' : 'Windows';
  return `${name} (platform version ${platformVersion})`;
}

export function problemReportMailto(address: string, fileName: string): string {
  const body = `Drag the file "${fileName}" from your Desktop into this email.\n\nWhat happened:\n`;
  return `mailto:${address}?subject=${encodeURIComponent('RailBoard problem')}&body=${encodeURIComponent(body)}`;
}
