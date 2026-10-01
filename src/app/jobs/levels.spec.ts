import { daysInShop, levelOf } from './levels';
import { makeJob } from './testing';

const TODAY = '2026-09-30';

describe('daysInShop', () => {
  it('counts from production date to today', () => {
    expect(daysInShop(makeJob({ productionDate: '2026-09-10' }), TODAY)).toBe(20);
  });

  it('freezes at the completion date for done jobs', () => {
    const job = makeJob({ productionDate: '2026-09-01', status: 'done', completedAt: '2026-09-11' });
    expect(daysInShop(job, '2026-12-01')).toBe(10);
  });

  // Jobs imported as done: the old Excel file has no finish date, so any number would be made up.
  it('has no number for a done job whose finish date is not known', () => {
    const job = makeJob({ productionDate: '2023-11-17', status: 'done', completedAt: null });
    expect(daysInShop(job, TODAY)).toBeNull();
  });

  it('is never negative for a production date in the future', () => {
    expect(daysInShop(makeJob({ productionDate: '2026-10-05' }), TODAY)).toBe(0);
  });

  it('is never negative for a job marked done before its production date', () => {
    const job = makeJob({ productionDate: '2026-10-05', status: 'done', completedAt: '2026-09-30' });
    expect(daysInShop(job, '2026-12-01')).toBe(0);
  });
});

describe('levelOf', () => {
  const at = (overrides: Parameters<typeof makeJob>[0]) => levelOf(makeJob(overrides), TODAY);

  it('is on track under 3 weeks', () => {
    expect(at({ productionDate: '2026-09-10' })).toBe('on-track'); // 20 days
  });

  it('is late at 21 days', () => {
    expect(at({ productionDate: '2026-09-09' })).toBe('late');
  });

  it('is very late at 90 days', () => {
    expect(at({ productionDate: '2026-07-02' })).toBe('very-late');
    expect(at({ productionDate: '2026-07-03' })).toBe('late'); // 89 days
  });

  it('has no level once done', () => {
    expect(at({ productionDate: '2026-01-01', status: 'done', completedAt: '2026-02-01' })).toBeNull();
  });

  it('is on track for a production date in the future', () => {
    expect(at({ productionDate: '2026-10-05' })).toBe('on-track');
  });
});
