import { TestBed } from '@angular/core/testing';
import { Desktop } from '../desktop';
import { FieldsStore } from './fields.store';
import { Job, JobDraft } from './job';
import { JobGoneError } from './job-db';
import { JobsRepository } from './jobs.repository';
import { JobsStore } from './jobs.store';
import { makeJob } from './testing';

class FakeRepo {
  jobs: Job[] = [];
  list = vi.fn(async () => this.jobs.map((j) => ({ ...j })));
  create = vi.fn(async (d: JobDraft) => {
    this.jobs.push({ ...d, id: this.jobs.length + 1, status: 'open', completedAt: null });
  });
  update = vi.fn(async () => {});
  importJobs = vi.fn(async () => {});
  setDone = vi.fn(async (id: number, done: boolean, today: string) => {
    const j = this.jobs.find((x) => x.id === id)!;
    j.status = done ? 'done' : 'open';
    j.completedAt = done ? today : null;
  });
  remove = vi.fn(async (id: number) => {
    this.jobs = this.jobs.filter((j) => j.id !== id);
  });
}

describe('JobsStore', () => {
  let repo: FakeRepo;
  let store: JobsStore;
  let log: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 8, 30, 9, 0));
    repo = new FakeRepo();
    repo.jobs = [
      makeJob({ id: 1, name: 'Alice', productionDate: '2026-09-25' }),
      makeJob({ id: 2, name: 'Bob', productionDate: '2026-09-01' }),
    ];
    log = vi.fn();
    TestBed.configureTestingModule({ providers: [{ provide: JobsRepository, useValue: repo }, { provide: Desktop, useValue: { log } }] });
    store = TestBed.inject(JobsStore);
  });

  afterEach(() => vi.useRealTimers());

  it('loads jobs and shows open ones by default', async () => {
    await store.load();
    expect(store.visible().map((r) => r.id)).toEqual([1, 2]);
    expect(store.counts().late).toBe(1);
  });

  it('narrows by filter and search together', async () => {
    await store.load();
    store.filter.set('late');
    expect(store.visible().map((r) => r.name)).toEqual(['Bob']);
    store.search.set('alice');
    expect(store.visible()).toEqual([]);
  });

  it('counts search matches the chip is hiding', async () => {
    await store.load();
    store.filter.set('late');
    expect(store.searching()).toBe(false);
    expect(store.hiddenMatches()).toBe(0);
    store.search.set(' alice ');
    expect(store.searching()).toBe(true);
    expect(store.hiddenMatches()).toBe(1);
    store.filter.set('all');
    expect(store.hiddenMatches()).toBe(0);
  });

  it('marks done with today and reloads', async () => {
    await store.load();
    await store.setDone(store.jobs()[0], true);
    expect(repo.setDone).toHaveBeenCalledWith(1, true, '2026-09-30');
    expect(store.counts().done).toBe(1);
  });

  it('puts the old finish date back when an untick is undone, even an empty one', async () => {
    await store.setDone(makeJob({ id: 1, status: 'done', completedAt: '2026-09-12' }), true, true);
    expect(repo.setDone).toHaveBeenLastCalledWith(1, true, '2026-09-12');
    await store.setDone(makeJob({ id: 2, status: 'done', completedAt: null }), true, true);
    expect(repo.setDone).toHaveBeenLastCalledWith(2, true, null);
  });

  it('routes save to create or update', async () => {
    const draft = { ...makeJob(), id: undefined } as unknown as JobDraft;
    await store.save(draft, null);
    await store.save(draft, 2);
    expect(repo.create).toHaveBeenCalledTimes(1);
    expect(repo.update).toHaveBeenCalledWith(2, draft);
  });

  it('re-computes levels when the day changes', async () => {
    await store.load();
    expect(store.rows()[0].level).toBe('on-track'); // 5 days
    vi.setSystemTime(new Date(2026, 9, 16, 8, 0)); // 21 days after 09-25
    store.refreshToday();
    expect(store.rows()[0].level).toBe('late');
  });

  it('uses the local date at 23:58 Eastern for Days and the Done stamp, not the UTC date', async () => {
    vi.setSystemTime(new Date(2026, 8, 30, 23, 58)); // already 10-01 in UTC
    store.refreshToday();
    await store.load();
    expect(store.rows()[0].days).toBe(5);
    await store.setDone(store.jobs()[0], true);
    expect(repo.setDone).toHaveBeenCalledWith(1, true, '2026-09-30');
  });

  it('stamps Done with the real date even if the window never lost focus overnight', async () => {
    await store.load();
    vi.setSystemTime(new Date(2026, 9, 1, 7, 0)); // next morning, no focus event
    await store.setDone(store.jobs()[0], true);
    expect(repo.setDone).toHaveBeenCalledWith(1, true, '2026-10-01');
  });

  it('writes an import, then reloads', async () => {
    const file = [{ draft: makeJob({ jobNumber: '50001' }), done: true, standIn: false, row: 2 }];
    await store.importJobs(file);
    expect(repo.importJobs).toHaveBeenCalledWith(file);
    expect(repo.list.mock.invocationCallOrder.at(-1)).toBeGreaterThan(repo.importJobs.mock.invocationCallOrder[0]);
  });

  it('searches in the custom fields that exist', async () => {
    repo.jobs = [makeJob({ custom: { '1': 'Bronze' } })];
    TestBed.inject(FieldsStore).fields.set([{ id: 1, label: 'Colour', type: 'text' }]);
    await store.load();
    store.search.set('bronze');
    expect(store.visible().length).toBe(1);
    TestBed.inject(FieldsStore).fields.set([]);
    expect(store.visible().length).toBe(0);
  });

  it.each([
    ['a save', () => store.save({ ...makeJob({ jobNumber: 'J9' }), id: undefined } as unknown as JobDraft, null)],
    ['a tick on Done', () => store.setDone(store.jobs()[0], true)],
    ['a delete', () => store.remove(store.jobs()[0])],
    ['an import', () => store.importJobs([])],
  ])('does not report %s that worked as failed when the list cannot be read again', async (_name, write) => {
    await store.load();
    repo.list.mockRejectedValueOnce('database is locked');
    await expect(write()).resolves.toBeUndefined();
    expect(store.loadFailed()).toBe(true);
    expect(store.jobs().length).toBe(2); // the old list stays, marked as possibly out of date
    expect(log).toHaveBeenCalledWith('error', 'Could not read the jobs again after a change: database is locked');
  });

  it('still fails a save that did not work, and leaves the list alone', async () => {
    await store.load();
    repo.create.mockRejectedValueOnce(new Error('disk full'));
    await expect(store.save(makeJob() as unknown as JobDraft, null)).rejects.toThrow('disk full');
    expect(repo.list).toHaveBeenCalledTimes(1);
    expect(store.loadFailed()).toBe(false);
  });

  it('reads the list again when the job being saved is gone, so its row leaves the table', async () => {
    await store.load();
    const gone = store.jobs()[0];
    repo.jobs = repo.jobs.filter((j) => j.id !== gone.id);
    repo.update.mockRejectedValueOnce(new JobGoneError());
    await expect(store.save(gone as unknown as JobDraft, gone.id)).rejects.toBeInstanceOf(JobGoneError);
    expect(store.jobs().map((j) => j.id)).toEqual([2]);
  });
});
