import { Injectable, computed, inject, signal } from '@angular/core';
import { todayIso } from './dates';
import { FieldsStore } from './fields.store';
import { countByFilter, toRows, visibleRows } from './filters';
import { ImportJob } from '../import/old-jobs';
import { Filter, Job, JobDraft } from './job';
import { JobsRepository } from './jobs.repository';

@Injectable({ providedIn: 'root' })
export class JobsStore {
  private readonly repo = inject(JobsRepository);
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

  async load(): Promise<void> {
    try {
      this.jobs.set(await this.repo.list());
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

  async save(draft: JobDraft, id: number | null): Promise<void> {
    if (id === null) await this.repo.create(draft);
    else await this.repo.update(id, draft);
    await this.load();
  }

  /** keepDate: undoing an untick puts the job's own finish date back (empty for an imported job), not today's. */
  async setDone(job: Job, done: boolean, keepDate = false): Promise<void> {
    this.refreshToday(); // the window may have kept focus overnight; the stamp is saved for good
    await this.repo.setDone(job.id, done, done && keepDate ? job.completedAt : this.today());
    await this.load();
  }

  async remove(job: Job): Promise<void> {
    await this.repo.remove(job.id);
    await this.load();
  }

  /** Writes an import, then reloads so the table shows it. */
  async importJobs(jobs: readonly ImportJob[]): Promise<void> {
    await this.repo.importJobs(jobs);
    await this.load();
  }
}
