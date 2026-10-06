import { Job } from '../jobs/job';
import { makeJob } from '../jobs/testing';
import * as XLSX from 'xlsx';
import { ImportJob, NotOldJobsFileError, importPreview, parseOldJobs, readOldJobsFile } from './old-jobs';

const HEAD = ['Sign Off Date', 'Name', 'Phone Number', 'Location', 'Production Date', 'Price', 'Notes', 'Job Number', 'Status'];

/** One old-app row; override only what the test is about. */
function row(over: Record<string, unknown> = {}): unknown[] {
  const cells: Record<string, unknown> = {
    'Sign Off Date': new Date(Date.UTC(2026, 7, 1)),
    Name: 'Ann Lee',
    'Phone Number': '908-555-1234',
    Location: '1 Elm St',
    'Production Date': new Date(Date.UTC(2026, 8, 10)),
    Price: 2400,
    Notes: '',
    'Job Number': 50001,
    Status: 'Not Done',
    ...over,
  };
  return HEAD.map((h) => cells[h]);
}
const parse = (...rows: unknown[][]) => parseOldJobs([HEAD, ...rows]);
const numbers = (...rows: unknown[][]) => parse(...rows).jobs.map((j) => j.draft.jobNumber);

describe('parseOldJobs', () => {
  it('reads a clean row', () => {
    expect(parse(row())).toEqual({
      jobs: [
        {
          draft: {
            jobNumber: '50001', name: 'Ann Lee', phone: '9085551234', address: '1 Elm St', signOffDate: '2026-08-01',
            productionDate: '2026-09-10', priceCents: 240000, notes: '', custom: {},
          },
          done: false, standIn: false, row: 2,
        },
      ],
      attention: [], skipped: [], merged: 0,
    });
  });

  it('reads Done as done and anything else as open', () => {
    expect(parse(row({ Status: 'Done' }), row({ 'Job Number': 50002, Status: 'Not Done' })).jobs.map((j) => j.done)).toEqual([true, false]);
  });

  it('finds the columns by name, in any order', () => {
    const reversed = [...HEAD].reverse();
    const plan = parseOldJobs([reversed, [...row()].reverse()]);
    expect(plan.jobs[0].draft.name).toBe('Ann Lee');
  });

  it('refuses a sheet without the old columns and names what is missing', () => {
    const wrong = () => parseOldJobs([HEAD.filter((h) => h !== 'Job Number' && h !== 'Status')]);
    expect(wrong).toThrow(NotOldJobsFileError);
    expect(wrong).toThrow('It has no Job Number, Status columns.');
    expect(() => parseOldJobs([])).toThrow(NotOldJobsFileError);
  });

  it.each([[[]], [[['hello']]], [[['Name', 'Amount'], ['Ann', 5]]]])('lists no columns when most are missing, because that is another file: %j', (rows) => {
    let message = '';
    try {
      parseOldJobs(rows);
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toBe('It does not hold the list of jobs, so nothing was imported.');
  });

  it('ignores blank rows but keeps counting Excel rows', () => {
    const plan = parse(row(), HEAD.map(() => null), row({ 'Job Number': null }));
    expect(plan.jobs.map((j) => [j.row, j.draft.jobNumber])).toEqual([[2, '50001'], [4, 'OLD-4']]);
  });

  describe('job numbers', () => {
    it.each([
      ['a blank', null],
      ['the old placeholder', 'Enter job number here'],
      ['an Excel date', new Date(Date.UTC(2023, 8, 25))],
      ['a date typed as text', '2023-09-25 00:00:00'],
    ])('gives %s a stand-in number from its row and lists it', (_what, typed) => {
      const plan = parse(row({ 'Job Number': typed }));
      expect(plan.jobs[0]).toMatchObject({ standIn: true, draft: { jobNumber: 'OLD-2' } });
      expect(plan.attention).toEqual([expect.objectContaining({ row: 2, jobNumber: 'OLD-2', name: 'Ann Lee' })]);
      expect(plan.skipped).toEqual([]);
    });

    it("keeps Dad's own stand-ins as typed", () => {
      const plan = parse(row({ 'Job Number': '00000' }), row({ 'Job Number': '111111 2222222', Name: 'Bo' }));
      expect(plan.jobs.map((j) => [j.draft.jobNumber, j.standIn])).toEqual([['00000', false], ['111111 2222222', false]]);
      expect(plan.attention).toEqual([]);
    });

    it('trims and drops a leading "job #"', () => {
      expect(numbers(row({ 'Job Number': '  job #50001 ' }), row({ 'Job Number': 'j0b # 50002' }))).toEqual(['50001', '50002']);
    });

    it('merges exact duplicate rows, with or without a job number', () => {
      const plan = parse(row(), row(), row({ 'Job Number': null }), row({ 'Job Number': null }));
      expect(plan.jobs.map((j) => j.draft.jobNumber)).toEqual(['50001', 'OLD-4']);
      expect(plan.merged).toBe(2);
    });

    it('gives a number already used by a different job a -2 stand-in, ignoring case', () => {
      const plan = parse(row({ 'Job Number': 'a50' }), row({ 'Job Number': 'A50', Name: 'Bo Diaz' }), row({ 'Job Number': 'A50', Name: 'Cy Ek' }));
      expect(plan.jobs.map((j) => [j.draft.jobNumber, j.standIn])).toEqual([['a50', false], ['A50-2', true], ['A50-3', true]]);
      expect(plan.attention.map((n) => [n.row, n.jobNumber])).toEqual([[3, 'A50-2'], [4, 'A50-3']]);
    });
  });

  describe('several job numbers on one row', () => {
    it('splits into one job per number when the prices line up', () => {
      const plan = parse(row({ 'Job Number': '50001 50002 50003', Price: '2400 1490 2530' }));
      expect(plan.jobs.map((j) => [j.draft.jobNumber, j.draft.priceCents, j.row])).toEqual([
        ['50001', 240000, 2], ['50002', 149000, 2], ['50003', 253000, 2],
      ]);
    });

    it.each(['50001 50002', '50010/11', '50020-50021', '50022 / 23'])('keeps "%s" with one total price as one job', (typed) => {
      const plan = parse(row({ 'Job Number': typed, Price: 3000 }));
      expect(plan.jobs.map((j) => [j.draft.jobNumber, j.draft.priceCents])).toEqual([[typed, 300000]]);
    });

    it.each([
      ['50001 50002', '100 200 300', 3],
      ['50001', '100 200', 2],
      ['50010/11', '100 200', 2],
      [null, '100 200', 2],
    ])('skips and lists "%s" with prices "%s": they do not line up', (typed, price, prices) => {
      const plan = parse(row({ 'Job Number': typed, Price: price }));
      expect(plan.jobs).toEqual([]);
      // Never a count of job numbers: "50010/11" is one to RailBoard and two to Dad, and a blank is none.
      const reason = `${prices} prices but not a job number for each one; type one job number for each price with a space between them, or one total price`;
      expect(plan.skipped).toEqual([expect.objectContaining({ row: 2, name: 'Ann Lee', reason })]);
    });
  });

  describe('price', () => {
    it.each([
      [2400, 240000],
      [2400.5, 240050],
      ['cc17,090', 1709000],
      ['22.200', 2220000],
      ['$900', 90000],
      ['cc 5700', 570000],
      ['Ch2400.50', 240050],
      ['&1200', 120000],
      ['e 300', 30000],
      ['', null],
      [null, null],
    ])('reads %j as %j cents', (typed, cents) => {
      expect(parse(row({ Price: typed })).jobs[0].draft.priceCents).toBe(cents);
    });

    it('never keeps the payment prefix anywhere', () => {
      const plan = parse(row({ Price: 'cc 5700', Notes: 'gate' }), row({ 'Job Number': 50002, Price: 'ch call me' }));
      expect(JSON.stringify(plan)).not.toMatch(/cc|ch call/);
    });

    it('imports a job whose price cannot be read without a price, and lists it', () => {
      const plan = parse(row({ Price: 'call him' }));
      expect(plan.jobs[0].draft.priceCents).toBeNull();
      expect(plan.attention).toEqual([expect.objectContaining({ row: 2, jobNumber: '50001' })]);
    });

    it('treats a negative number as a price it cannot read, so one cell never stops the whole import', () => {
      const plan = parse(row({ Price: -500 }));
      expect(plan.jobs[0].draft.priceCents).toBeNull();
      expect(plan.attention).toEqual([expect.objectContaining({ row: 2, jobNumber: '50001' })]);
    });
  });

  describe('phone', () => {
    it.each([
      ['(908) 555-1234', '9085551234'],
      ['1 908 555 1234', '9085551234'],
      [9085551234, '9085551234'],
      [' 555-1234 ', '555-1234'],
      ['call wife', 'call wife'],
      ['(908) 555-010 ext 4', '(908) 555-010 ext 4'],
      [null, ''],
    ])('reads %j as %j', (typed, phone) => {
      expect(parse(row({ 'Phone Number': typed })).jobs[0].draft.phone).toBe(phone);
    });

    it('drops a phone that is just the job number', () => {
      expect(parse(row({ 'Phone Number': 50001 })).jobs[0].draft.phone).toBe('');
    });
  });

  it('blanks the old location placeholder', () => {
    expect(parse(row({ Location: 'Enter location here' })).jobs[0].draft.address).toBe('');
  });

  it('keeps notes as typed', () => {
    expect(parse(row({ Notes: 'DONE pagado, llamar antes' })).jobs[0].draft.notes).toBe('DONE pagado, llamar antes');
  });

  describe('dates', () => {
    it.each([
      [new Date(Date.UTC(2026, 8, 10)), '2026-09-10'],
      ['2026-09-10', '2026-09-10'],
      ['2026-09-10 00:00:00', '2026-09-10'],
      ['9/10/26', '2026-09-10'],
    ])('reads production date %j', (typed, iso) => {
      expect(parse(row({ 'Production Date': typed })).jobs[0].draft.productionDate).toBe(iso);
    });

    it.each(['soon', '2026-13-45', null])('skips and lists a row whose production date is %j', (typed) => {
      const plan = parse(row({ 'Production Date': typed }), row({ 'Job Number': 50002 }));
      expect(numbers(row({ 'Production Date': typed }), row({ 'Job Number': 50002 }))).toEqual(['50002']);
      expect(plan.skipped).toEqual([expect.objectContaining({ row: 2, jobNumber: '50001', name: 'Ann Lee' })]);
    });

    it('says a blank production date is missing, and quotes one it cannot read', () => {
      expect(parse(row({ 'Production Date': null })).skipped[0].reason).toBe('no production date');
      expect(parse(row({ 'Production Date': 'soon' })).skipped[0].reason).toBe('production date "soon" can\'t be read');
    });

    it('leaves a blank sign-off date blank, and lists one it cannot read', () => {
      const plan = parse(row({ 'Sign Off Date': null }), row({ 'Job Number': 50002, 'Sign Off Date': 'last week' }));
      expect(plan.jobs.map((j) => j.draft.signOffDate)).toEqual([null, null]);
      expect(plan.attention.map((n) => n.row)).toEqual([3]);
    });
  });

  it('imports a row with no name as "(no name)" and lists it', () => {
    const plan = parse(row({ Name: '  ' }));
    expect(plan.jobs[0].draft.name).toBe('(no name)');
    expect(plan.attention.map((n) => n.row)).toEqual([2]);
  });
});

describe('importPreview', () => {
  const file = (jobNumber: string, over: Partial<ImportJob['draft']> = {}, flags: Partial<ImportJob> = {}): ImportJob => ({
    draft: {
      jobNumber, name: 'Ann Lee', phone: '9085551234', address: '1 Elm St', signOffDate: null, productionDate: '2026-09-10',
      priceCents: 240000, notes: '', custom: {}, ...over,
    },
    done: false, standIn: false, row: 2, ...flags,
  });
  const here = (jobNumber: string, over: Partial<Job> = {}) =>
    makeJob({ jobNumber, name: 'Ann Lee', phone: '9085551234', address: '1 Elm St', signOffDate: null, productionDate: '2026-09-10', priceCents: 240000, ...over });

  it('adds only the jobs RailBoard does not have, matching job numbers whatever their case', () => {
    const preview = importPreview([file('50001'), file('A50'), file('50003')], [here('a50')]);
    expect(preview.toAdd.map((j) => j.draft.jobNumber)).toEqual(['50001', '50003']);
    expect(preview).toMatchObject({ alreadyHere: 1, differences: [] });
  });

  it('lists every field where the file and RailBoard disagree, as they read on screen', () => {
    const preview = importPreview(
      [file('50001', { name: 'Ann Lee-Smith', phone: '', signOffDate: '2026-09-01', priceCents: null, notes: 'gate' }, { done: true })],
      [here('50001')],
    );
    expect(preview.toAdd).toEqual([]);
    expect(preview.differences).toEqual([
      { jobNumber: '50001', name: 'Ann Lee', field: 'Name', file: 'Ann Lee-Smith', here: 'Ann Lee' },
      { jobNumber: '50001', name: 'Ann Lee', field: 'Phone', file: '(blank)', here: '(908) 555-1234' },
      { jobNumber: '50001', name: 'Ann Lee', field: 'Sign off date', file: '09/01/2026', here: '(blank)' },
      { jobNumber: '50001', name: 'Ann Lee', field: 'Price', file: '(blank)', here: '$2,400.00' },
      { jobNumber: '50001', name: 'Ann Lee', field: 'Notes', file: 'gate', here: '(blank)' },
      { jobNumber: '50001', name: 'Ann Lee', field: 'Status', file: 'Done', here: 'Not done' },
    ]);
  });

  it('does not compare made-up numbers: OLD-4 is only a row position, not the same job', () => {
    const preview = importPreview([file('OLD-4', { name: 'Someone Else' }, { standIn: true })], [here('OLD-4')]);
    expect(preview).toEqual({ toAdd: [], alreadyHere: 1, differences: [] });
  });

  it('does not add a made-up-number job again after its real number was typed in RailBoard', () => {
    const standIn = file('OLD-8', { name: ' ann lee ' }, { standIn: true });
    expect(importPreview([standIn], [here('51234')])).toEqual({ toAdd: [], alreadyHere: 1, differences: [] });
    expect(importPreview([standIn], [here('51234', { productionDate: '2026-09-11' })]).toAdd).toEqual([standIn]);
  });

  it('still adds a job with a real number when another job has the same name and date', () => {
    expect(importPreview([file('50002')], [here('50001')]).toAdd).toHaveLength(1);
  });
});

describe('readOldJobsFile', () => {
  /** What Excel stores for a date: days since 1899-12-30, the time of day as the fraction, and a date format. */
  const dateCell = (y: number, m: number, d: number, hours = 0): XLSX.CellObject => ({
    t: 'n',
    v: (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86_400_000 + hours / 24,
    z: 'm/d/yy h:mm',
  });
  async function read(hours: number) {
    const sheet = XLSX.utils.aoa_to_sheet([HEAD, row({ 'Sign Off Date': null, 'Production Date': null })]);
    sheet['A2'] = dateCell(2026, 1, 15, hours); // winter and summer: the clocks differ by an hour
    sheet['E2'] = dateCell(2026, 9, 10, hours);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, 'Jobs');
    return readOldJobsFile(new Uint8Array(XLSX.write(book, { type: 'array', bookType: 'xlsx' })));
  }

  it.each([
    [0, 'with no time'],
    [9.5, 'in the morning'],
    [20.5, 'in the evening'],
    [23.99, 'just before midnight'],
  ])('reads an Excel date cell as the day it shows, %s hours in: %s', async (hours) => {
    const plan = await read(hours);
    expect(plan.skipped).toEqual([]);
    expect(plan.jobs.map((j) => [j.draft.signOffDate, j.draft.productionDate])).toEqual([['2026-01-15', '2026-09-10']]);
  });
});
