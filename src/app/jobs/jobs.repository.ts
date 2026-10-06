import { Injectable, InjectionToken, inject } from '@angular/core';
import Database from '@tauri-apps/plugin-sql';
import { Desktop } from '../desktop';
import { ImportJob } from '../import/old-jobs';
import { Job, JobDraft } from './job';
import { DRAFT_COLUMNS, DuplicateJobNumberError, JobDbRow, JobGoneError, draftParams, fromDbRow, isUniqueJobNumberError } from './job-db';

export interface SqlDb {
  select<T>(query: string, bindValues?: unknown[]): Promise<T>;
  execute(query: string, bindValues?: unknown[]): Promise<{ rowsAffected: number }>;
}

export const DB_URL = 'sqlite:railboard.db';

/** Keeps a promise once it is made, but forgets it if it fails, so the next call tries again. */
function keepUnlessFailed<T>(make: () => Promise<T>): () => Promise<T> {
  let kept: Promise<T> | undefined;
  return () =>
    (kept ??= make().catch((e: unknown) => {
      kept = undefined;
      throw e;
    }));
}

/**
 * Keeps the first try, failed or not. The plugin takes the update steps (migrations) off its list before it
 * runs them, so a second Database.load after a failed first one would open the file with the steps skipped.
 */
export function openOnce<T>(make: () => Promise<T>): () => Promise<T> {
  let kept: Promise<T> | undefined;
  return () => (kept ??= make());
}

export const DB_LOADER = new InjectionToken<() => Promise<SqlDb>>('DB_LOADER', {
  providedIn: 'root',
  factory: () => openOnce(() => Database.load(DB_URL)),
});

const PLACEHOLDERS = DRAFT_COLUMNS.map((_, i) => `$${i + 1}`).join(', ');
const ASSIGNMENTS = DRAFT_COLUMNS.map((c, i) => `${c} = $${i + 1}`).join(', ');

const IMPORT_COLUMNS = [
  'job_number', 'name', 'phone', 'address', 'sign_off_date', 'production_date', 'price_cents', 'notes', 'status',
] as const;
/** Rows per INSERT: 2000 × 9 columns stays under SQLite's 32,766 bound values, and one statement is atomic. */
const IMPORT_CHUNK = 2000;

/** The only place that runs SQL. */
@Injectable({ providedIn: 'root' })
export class JobsRepository {
  private readonly db = keepUnlessFailed(inject(DB_LOADER));

  private readonly desktop = inject(Desktop);
  /** How many damaged jobs the log already knows about: every change reads the list again. */
  private damagedLogged = 0;

  async list(): Promise<Job[]> {
    const rows = await (await this.db()).select<JobDbRow[]>('SELECT * FROM jobs');
    let damaged = 0;
    const jobs = rows.map((r) => fromDbRow(r, () => damaged++));
    // A count only: the log never holds job data.
    if (damaged !== this.damagedLogged && damaged) this.desktop.log('error', `own-field values could not be read and show as empty; jobs affected: ${damaged}`);
    this.damagedLogged = damaged;
    return jobs;
  }

  async create(d: JobDraft): Promise<void> {
    await this.write(d,`INSERT INTO jobs (${DRAFT_COLUMNS.join(', ')}) VALUES (${PLACEHOLDERS})`, draftParams(d));
  }

  async update(id: number, d: JobDraft): Promise<void> {
    const changed = await this.write(
      d,
      `UPDATE jobs SET ${ASSIGNMENTS}, updated_at = datetime('now') WHERE id = $${DRAFT_COLUMNS.length + 1}`,
      [...draftParams(d), id],
    );
    if (changed === 0) throw new JobGoneError();
  }

  async setDone(id: number, done: boolean, completedAt: string | null): Promise<void> {
    const { rowsAffected } = await (await this.db()).execute(
      `UPDATE jobs SET status = $1, completed_at = $2, updated_at = datetime('now') WHERE id = $3`,
      [done ? 'done' : 'open', done ? completedAt : null, id],
    );
    if (rowsAffected === 0) throw new JobGoneError();
  }

  async remove(id: number): Promise<void> {
    await (await this.db()).execute('DELETE FROM jobs WHERE id = $1', [id]);
  }

  /**
   * Adds the file's jobs (spec §8). A job number already here is left exactly as it is,
   * so running the same import again changes nothing.
   */
  async importJobs(jobs: readonly ImportJob[]): Promise<void> {
    const db = await this.db();
    const width = IMPORT_COLUMNS.length;
    for (let start = 0; start < jobs.length; start += IMPORT_CHUNK) {
      const chunk = jobs.slice(start, start + IMPORT_CHUNK);
      const values = chunk.map((_, r) => `(${IMPORT_COLUMNS.map((_, c) => `$${r * width + c + 1}`).join(', ')})`).join(', ');
      const params = chunk.flatMap(({ draft: d, done }) => [
        d.jobNumber, d.name, d.phone, d.address, d.signOffDate, d.productionDate, d.priceCents, d.notes,
        done ? 'done' : 'open',
      ]);
      await db.execute(`INSERT INTO jobs (${IMPORT_COLUMNS.join(', ')}) VALUES ${values} ON CONFLICT DO NOTHING`, params);
    }
  }

  /** Resolves to the number of rows changed. */
  private async write(d: JobDraft, sql: string, params: unknown[]): Promise<number> {
    try {
      return (await (await this.db()).execute(sql, params)).rowsAffected;
    } catch (e) {
      if (isUniqueJobNumberError(e)) throw new DuplicateJobNumberError(d.jobNumber);
      throw e;
    }
  }
}
