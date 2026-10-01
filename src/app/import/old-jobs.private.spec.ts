import { existsSync, readFileSync } from 'node:fs';
import { readOldJobsFile } from './old-jobs';

const FILE = 'private/jobs.xlsx';

// Dad's real export is gitignored and only on Donovan's machine, so this skips everywhere else.
// Counts only: no customer data may appear in a test.
describe.skipIf(!existsSync(FILE))('the real old jobs file (2026-09-30 export)', () => {
  it('imports every row', async () => {
    const plan = await readOldJobsFile(new Uint8Array(readFileSync(FILE)));
    expect(plan.skipped).toHaveLength(0);
    expect(plan.jobs).toHaveLength(1087);
    expect(plan.jobs.filter((j) => !j.done)).toHaveLength(39);
    expect(plan.jobs.filter((j) => j.standIn)).toHaveLength(10);
    expect(plan.merged).toBe(8);
  });
});
