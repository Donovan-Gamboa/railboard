import { Injectable, computed, inject, signal } from '@angular/core';
import { todayIso } from './dates';
import { FieldsStore } from './fields.store';
import { countByFilter, toRows, visibleRows } from './filters';
import { ImportJob } from '../import/old-jobs';
import { Desktop } from '../desktop';
import { Filter, Job, JobDraft } from './job';
import { JobGoneError } from './job-db';
import { JobsRepository } from './jobs.repository';

@Injectable({ providedIn: 'root' })
export class JobsStore {
  private readonly repo = inject(JobsRepository);
  private readonly desktop = inject(Desktop);
  private readonly fields = inject(FieldsStore);

  readonly jobs = signal<Job[]>([]);
  readonly filter = signal<Filter>('open');
  readonly search = signal('');
  readonly today = signal(todayIso());

  readonly rows = computed(() => toRows(this.jobs(), this.today()));
  readonly visible = computed(() => visibleRows(this.rows(), this.filter(), this.search(), this.fields.fields()));
  readonly searching = computed(() => this.search().trim() !== '');
  /** Search matches the chip hides, so an empty list never reads as "the job is gone". */
  readonly hiddenMatches = computed(() =>
    this.searching() ? visibleRows(this.rows(), 'all', this.search(), this.fields.fields()).length - this.visible().length : 0,
  );
  readonly counts = computed(() => countByFilter(this.rows()));

  /** True when the last load failed: an empty table must not then read as "no jobs yet". */
  readonly loadFailed = signal(false);
  /** False until the jobs have been read once: an empty table must not read as "no jobs yet" before that. */
  readonly loaded = signal(false);

  async load(): Promise<void> {
    try {
      this.jobs.set(await this.repo.list());
      this.loaded.set(true);
      this.loadFailed.set(false);
    } catch (e) {
      this.loadFailed.set(true);
      throw e;
    }
  }

  /** Call when the window regains focus so an app left open overnight stays correct. */
  refreshToday(): void {
    this.today.set(todayIso());
  }

  /**
   * A write, then a fresh list. A list that cannot be read again does not make the write a failure:
   * the change is saved, and loadFailed says the list on screen may be out of date.
   */
  private async write(action: () => Promise<void>): Promise<void> {
    try {
      await action();
    } catch (e) {
      if (e instanceof JobGoneError) await this.reload(); // its row is still on screen
      throw e;
    }
    await this.reload();
  }

  /** Reads the jobs again after a change made elsewhere. Never fails: loadFailed says the list is out of date. */
  async reload(): Promise<void> {
    try {
      await this.load();
    } catch (e) {
      this.desktop.log('error', `Could not read the jobs again after a change: ${e}`);
    }
  }

  save(draft: JobDraft, id: number | null): Promise<void> {
    return this.write(() => (id === null ? this.repo.create(draft) : this.repo.update(id, draft)));
  }

  /** keepDate: undoing an untick puts the job's own finish date back (empty for an imported job), not today's. */
  setDone(job: Job, done: boolean, keepDate = false): Promise<void> {
    this.refreshToday(); // the window may have kept focus overnight; the stamp is saved for good
    return this.write(() => this.repo.setDone(job.id, done, done && keepDate ? job.completedAt : this.today()));
  }

  remove(job: Job): Promise<void> {
    return this.write(() => this.repo.remove(job.id));
  }

  /** Writes an import, then reloads so the table shows it. */
  importJobs(jobs: readonly ImportJob[]): Promise<void> {
    return this.write(() => this.repo.importJobs(jobs));
  }
}
