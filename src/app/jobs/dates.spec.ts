import { daysBetween, fromIso, todayIso, toIso } from './dates';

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
