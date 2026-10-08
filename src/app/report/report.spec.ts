import { toIso } from '../jobs/dates';
import { toRows } from '../jobs/filters';
import { makeJob } from '../jobs/testing';
import { MAX_BODY, buildReport, reportEmail, reportFileName, reportMailto, summaryLine } from './report';

const TODAY = '2026-10-01';
/** A made-up open job that has been in the shop for `days`. */
function job(id: number, days: number, name = `Customer ${id}`) {
  return makeJob({ id, jobNumber: `J${id}`, name, productionDate: toIso(new Date(2026, 9, 1 - days)) });
}
const report = (...jobs: ReturnType<typeof job>[]) => buildReport(toRows(jobs, TODAY), TODAY);

describe('buildReport', () => {
  it('puts each open job in its level, worst first, and leaves done jobs out', () => {
    const r = report(job(1, 5), job(2, 21), job(3, 89), job(4, 90), job(5, 200), job(6, 20), { ...job(7, 300), status: 'done', completedAt: TODAY });
    expect(r.veryLate.map((j) => j.jobNumber)).toEqual(['J5', 'J4']);
    expect(r.late.map((j) => j.jobNumber)).toEqual(['J3', 'J2']);
    expect(r.onTrack.map((j) => j.jobNumber)).toEqual(['J6', 'J1']);
    expect(r.open).toBe(6);
  });

  it('orders jobs with the same days by job number, 2 before 10', () => {
    expect(report(job(10, 30), job(2, 30)).late.map((j) => j.jobNumber)).toEqual(['J2', 'J10']);
  });
});

describe('an open job whose production date cannot be read', () => {
  const unread = (id: number, name?: string) => ({ ...job(id, 0, name), productionDate: '202-09-20' });

  it('is counted as open, as the Open list counts it, and kept apart from the three levels', () => {
    const r = report(job(1, 5), unread(12), unread(3), { ...unread(9), status: 'done' as const });
    expect(r.open).toBe(3);
    expect(r.dateUnread.map((j) => j.jobNumber)).toEqual(['J3', 'J12']);
    expect(summaryLine(r)).toBe('3 open jobs · 0 very late · 0 late');
  });

  it('is named under the summary of the email, by job number only', () => {
    const { body } = reportEmail(report(job(2, 30, 'Bob Jones'), unread(12, 'Dee Unread'), unread(3)));
    expect(body.split('\r\n').slice(0, 4)).toEqual([
      '3 open jobs · 0 very late · 1 late',
      'Days not counted, because the production date cannot be read: J3, J12.',
      '',
      'Late (21 to 89 days)',
    ]);
    expect(body).not.toContain('Dee Unread');
  });
});

describe('summaryLine', () => {
  it('counts open, very late and late', () => {
    expect(summaryLine(report(job(1, 5), job(2, 30), job(3, 95)))).toBe('3 open jobs · 1 very late · 1 late');
  });

  it('says "1 open job" and still reads with nothing open', () => {
    expect(summaryLine(report(job(1, 5)))).toBe('1 open job · 0 very late · 0 late');
    expect(summaryLine(report())).toBe('0 open jobs · 0 very late · 0 late');
  });
});

describe('reportEmail', () => {
  it('has the dated subject, the summary, then the very late and late jobs', () => {
    const { subject, body } = reportEmail(report(job(1, 5), job(2, 30, 'Bob Jones'), job(3, 95, 'Carol White')));
    expect(subject).toBe('Job status – 10/01/2026');
    expect(body.split('\r\n')).toEqual([
      '3 open jobs · 1 very late · 1 late',
      '',
      'Very late (90 days or more)',
      'J3  Carol White  95 days',
      '',
      'Late (21 to 89 days)',
      'J2  Bob Jones  30 days',
      '',
      'The full list is in the attached PDF.',
    ]);
  });

  it('leaves out a section with no jobs, and never shows a price', () => {
    const { body } = reportEmail(report(job(1, 5), job(2, 30)));
    expect(body).not.toContain('Very late (');
    expect(body).not.toContain('$');
    expect(reportEmail(report()).body).toBe('0 open jobs · 0 very late · 0 late\r\n\r\nThe full list is in the attached PDF.');
  });

  it('stops at the cap with whole lines and points to the PDF', () => {
    const many = Array.from({ length: 60 }, (_, i) => job(i + 1, 100 + i, `Customer Number ${i + 1}`));
    const { body } = reportEmail(report(...many));
    expect(encodeURIComponent(body).length).toBeLessThanOrEqual(MAX_BODY);
    const lines = body.split('\r\n');
    expect(lines.at(-1)).toBe('…see attached PDF for the full list.');
    expect(lines.at(-3)).toMatch(/^J\d+ {2}Customer Number \d+ {2}\d+ days$/); // a whole job line, not a title or half a name
  });
});

describe('reportMailto', () => {
  it('addresses the boss and survives awkward names', () => {
    const url = reportMailto(' boss@example.com ', report(job(1, 30, 'Smith & Sons #2 (José)?'), job(2, 31, 'Line\nBreak 50%')));
    expect(url.startsWith('mailto:boss@example.com?subject=Job%20status%20%E2%80%93%2010%2F01%2F2026&body=')).toBe(true);
    const body = new URL(url).searchParams.get('body')!;
    expect(body).toContain('J1  Smith & Sons #2 (José)?  30 days');
    expect(body).toContain('J2  Line Break 50%  31 days');
    expect(url.split('?')).toHaveLength(2); // nothing in a name starts a second query
  });

  it('opens an email with no address when none is saved', () => {
    expect(reportMailto('', report()).startsWith('mailto:?subject=')).toBe(true);
  });
});

describe('reportFileName', () => {
  it('carries the local date and time', () => {
    expect(reportFileName(new Date(2026, 9, 1, 9, 5))).toBe('Job status 2026-10-01 0905.pdf');
  });

  it('keeps the local date late in the evening, when UTC is already on the next day', () => {
    expect(reportFileName(new Date(2026, 9, 1, 23, 30))).toBe('Job status 2026-10-01 2330.pdf');
  });
});
