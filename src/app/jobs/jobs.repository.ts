import { Injectable, InjectionToken, inject } from '@angular/core';
import Database from '@tauri-apps/plugin-sql';
import { Job, JobDraft } from './job';
import { DRAFT_COLUMNS, DuplicateJobNumberError, JobDbRow, draftParams, fromDbRow, isUniqueJobNumberError } from './job-db';

export interface SqlDb {
  select<T>(query: string, bindValues?: unknown[]): Promise<T>;
  execute(query: string, bindValues?: unknown[]): Promise<unknown>;
}

export const DB_URL = 'sqlite:railboard.db';

export const DB_LOADER = new InjectionToken<() => Promise<SqlDb>>('DB_LOADER', {
  providedIn: 'root',
  factory: () => () => Database.load(DB_URL),
});

const PLACEHOLDERS = DRAFT_COLUMNS.map((_, i) => `$${i + 1}`).join(', ');
const ASSIGNMENTS = DRAFT_COLUMNS.map((c, i) => `${c} = $${i + 1}`).join(', ');

/** The only place that runs SQL. */
@Injectable({ providedIn: 'root' })
export class JobsRepository {
  private readonly load = inject(DB_LOADER);
  private conn?: Promise<SqlDb>;

  async list(): Promise<Job[]> {
    const rows = await (await this.db()).select<JobDbRow[]>('SELECT * FROM jobs');
    return rows.map(fromDbRow);
  }

  create(d: JobDraft): Promise<void> {
    return this.write(d, `INSERT INTO jobs (${DRAFT_COLUMNS.join(', ')}) VALUES (${PLACEHOLDERS})`, draftParams(d));
  }

  update(id: number, d: JobDraft): Promise<void> {
    return this.write(
      d,
      `UPDATE jobs SET ${ASSIGNMENTS}, updated_at = datetime('now') WHERE id = $${DRAFT_COLUMNS.length + 1}`,
      [...draftParams(d), id],
    );
  }

  async setDone(id: number, done: boolean, today: string): Promise<void> {
    await (await this.db()).execute(
      `UPDATE jobs SET status = $1, completed_at = $2, updated_at = datetime('now') WHERE id = $3`,
      [done ? 'done' : 'open', done ? today : null, id],
    );
  }

  async remove(id: number): Promise<void> {
    await (await this.db()).execute('DELETE FROM jobs WHERE id = $1', [id]);
  }

  private db(): Promise<SqlDb> {
    return (this.conn ??= this.load());
  }

  private async write(d: JobDraft, sql: string, params: unknown[]): Promise<void> {
    try {
      await (await this.db()).execute(sql, params);
    } catch (e) {
      if (isUniqueJobNumberError(e)) throw new DuplicateJobNumberError(d.jobNumber);
      throw e;
    }
  }
}
