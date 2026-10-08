import { CustomField } from './custom-fields';
import { countByFilter, matchesSearch, toRows, visibleRows } from './filters';
import { makeJob } from './testing';

const TODAY = '2026-09-30';
const rows = toRows(
  [
    makeJob({ id: 1, jobNumber: 'J1', name: 'Alice Smith', productionDate: '2026-09-25' }), // on track
    makeJob({ id: 2, jobNumber: 'J2', name: 'Bob Jones', productionDate: '2026-09-01', phone: '7325550000' }), // late
    makeJob({ id: 3, jobNumber: 'J3', name: 'Carol White', productionDate: '2026-06-01' }), // very late
    makeJob({ id: 4, jobNumber: 'J4', name: 'Dan Brown', productionDate: '2026-09-20' }), // on track
    makeJob({ id: 5, jobNumber: 'J5', name: 'Eve Black', status: 'done', completedAt: '2026-09-20' }),
  ],
  TODAY,
);
const ids = (f: Parameters<typeof visibleRows>[1], q = '') => visibleRows(rows, f, q).map((r) => r.id);

describe('filters', () => {
  it('adds days and level to each row', () => {
    expect(rows[1]).toMatchObject({ days: 29, level: 'late' });
    expect(rows[4].level).toBeNull();
  });

  it('keeps a job whose stored date cannot be read, with no number, instead of emptying the list', () => {
    const jobs = [makeJob({ id: 9, productionDate: '202-09-20' }), makeJob({ id: 2, productionDate: '2026-09-01' })];
    expect(toRows(jobs, TODAY).map((r) => r.days)).toEqual([null, 29]);
  });

  it('filters by chip, with Late including Very late', () => {
    expect(ids('open')).toEqual([1, 2, 3, 4]);
    expect(ids('late')).toEqual([2, 3]);
    expect(ids('very-late')).toEqual([3]);
    expect(ids('done')).toEqual([5]);
    expect(ids('all')).toEqual([1, 2, 3, 4, 5]);
  });

  it('counts every chip over all jobs', () => {
    expect(countByFilter(rows)).toEqual({ open: 4, late: 2, 'very-late': 1, done: 1, all: 5 });
  });

  it('searches name and job number case-insensitively, within the chip', () => {
    expect(ids('all', 'carol')).toEqual([3]);
    expect(ids('all', 'j5')).toEqual([5]);
    expect(ids('open', 'eve')).toEqual([]);
  });

  it('finds phones however they are typed', () => {
    expect(matchesSearch(rows[1], '732-555')).toBe(true);
    expect(matchesSearch(rows[1], '(732) 555-0000')).toBe(true);
    expect(matchesSearch(rows[1], '7325550')).toBe(true);
  });

  it('finds a phone kept as typed by its digits', () => {
    const [short] = toRows([makeJob({ phone: '555-0199 ext 4' })], TODAY);
    expect(matchesSearch(short, '5550199')).toBe(true);
    expect(matchesSearch(short, '555 0199')).toBe(true);
  });

  it('does not match phones on one or two stray digits', () => {
    expect(matchesSearch(rows[0], '73')).toBe(false);
  });

  it('ignores surrounding spaces and empty searches', () => {
    expect(ids('all', '  bob ')).toEqual([2]);
    expect(ids('all', '   ')).toEqual([1, 2, 3, 4, 5]);
  });

  describe('custom fields', () => {
    const fields: CustomField[] = [
      { id: 1, label: 'Colour', type: 'text' },
      { id: 2, label: 'Posts', type: 'number' },
      { id: 3, label: 'Inspection', type: 'date' },
      { id: 4, label: 'Gate', type: 'yesno' },
    ];
    const row = toRows([makeJob({ custom: { '1': 'Bronze', '2': 14, '3': '2026-09-20', '4': true, '77': 'orphan' } })], '2026-09-30')[0];

    it('finds a job by its custom text, number or date', () => {
      expect(matchesSearch(row, 'bronze', fields)).toBe(true);
      expect(matchesSearch(row, '14', fields)).toBe(true);
      expect(matchesSearch(row, '09/20/2026', fields)).toBe(true);
      expect(matchesSearch(row, 'silver', fields)).toBe(false);
    });

    it('does not look in Yes or No fields, or in values whose field is gone', () => {
      expect(matchesSearch(row, 'yes', fields)).toBe(false);
      expect(matchesSearch(row, 'orphan', fields)).toBe(false);
      expect(matchesSearch(row, 'bronze')).toBe(false);
    });
  });
});
