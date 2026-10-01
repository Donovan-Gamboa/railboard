import { Injectable, inject } from '@angular/core';
import { DB_LOADER } from '../jobs/jobs.repository';

/** A shortcut to a file where it already is. RailBoard never copies, moves or deletes the file. */
export interface Attachment {
  id: number;
  jobId: number;
  path: string;
}

@Injectable({ providedIn: 'root' })
export class AttachmentsRepository {
  private readonly db = inject(DB_LOADER);

  async list(jobId: number): Promise<Attachment[]> {
    return (await this.db()).select<Attachment[]>('SELECT id, job_id AS jobId, path FROM attachments WHERE job_id = $1 ORDER BY id', [jobId]);
  }

  /** The same file twice on one job is kept once. */
  async add(jobId: number, path: string): Promise<void> {
    await (await this.db()).execute('INSERT INTO attachments (job_id, path) VALUES ($1, $2) ON CONFLICT DO NOTHING', [jobId, path]);
  }

  /** OR REPLACE: if another shortcut on this job already points there, the two become one. */
  async relink(id: number, path: string): Promise<void> {
    await (await this.db()).execute('UPDATE OR REPLACE attachments SET path = $2 WHERE id = $1', [id, path]);
  }

  /** Removes the shortcut. The file stays where it is. */
  async remove(id: number): Promise<void> {
    await (await this.db()).execute('DELETE FROM attachments WHERE id = $1', [id]);
  }
}
