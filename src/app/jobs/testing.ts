import { Job } from './job';

export function makeJob(overrides: Partial<Job> = {}): Job {
  return {
    id: 1,
    jobNumber: 'J0001',
    name: 'Alice Smith',
    phone: '9085551234',
    address: '1 Main St, Plainfield, NJ',
    signOffDate: '2026-09-01',
    productionDate: '2026-09-10',
    priceCents: 125000,
    notes: '',
    status: 'open',
    completedAt: null,
    installBy: null,
    noLimit: false,
    ...overrides,
  };
}
