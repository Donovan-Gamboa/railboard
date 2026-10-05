import { daysBetween, fromIso, parseUsDate, todayIso, toIso } from './dates';

describe('dates', () => {
  it('uses the local calendar date late in the evening, not UTC', () => {
    expect(todayIso(new Date(2026, 8, 26, 23, 30))).toBe('2026-09-26');
  });

  it('round-trips ISO strings through local dates', () => {
    expect(toIso(fromIso('2026-01-05'))).toBe('2026-01-05');
  });

  it('rejects malformed dates', () => {
    expect(() => fromIso('09/26/2026')).toThrow();
  });

  it('counts whole days across a DST change and a leap day', () => {
    expect(daysBetween('2026-10-31', '2026-11-02')).toBe(2);
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2);
    expect(daysBetween('2026-09-30', '2026-09-10')).toBe(-20);
  });
});

describe('parseUsDate', () => {
  it('reads the ways people type a date', () => {
    for (const t of ['9/20/26', '09/20/26', '9/20/2026', '09/20/2026', '9-20-2026', '9.20.26', '092026', '09202026', ' 9/20/26 ']) {
      expect(parseUsDate(t), t).toEqual(new Date(2026, 8, 20));
    }
  });

  it('treats blank as no date', () => {
    expect(parseUsDate('   ')).toBeNull();
  });

  it('refuses dates that do not exist or are not dates', () => {
    for (const t of ['2/30/2026', '13/1/2026', '20/9/2026', '9/20', 'abc', '9/20/202', '2026-09-20', '09/20/0026']) {
      expect(parseUsDate(t), t).toBe('invalid');
    }
  });

  it('refuses years nobody means, so a slip like 0202 for 2026 is never saved', () => {
    for (const t of ['9/20/0202', '09/20/0999', '1/1/1899', '1/1/2101']) expect(parseUsDate(t), t).toBe('invalid');
    for (const t of ['1/1/1900', '12/31/2100']) expect(fromIso(toIso(parseUsDate(t) as Date)), t).toBeInstanceOf(Date);
  });
});
