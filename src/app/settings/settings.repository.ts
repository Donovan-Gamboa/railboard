import { Injectable, inject } from '@angular/core';
import { DB_LOADER } from '../jobs/jobs.repository';

/** Key-value settings in the same database as the jobs, so they are in every backup. */
@Injectable({ providedIn: 'root' })
export class SettingsRepository {
  private readonly db = inject(DB_LOADER);

  async all(): Promise<Record<string, string>> {
    const rows = await (await this.db()).select<{ key: string; value: string }[]>('SELECT key, value FROM settings');
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  }

  async set(key: string, value: string): Promise<void> {
    await (await this.db()).execute(
      'INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [key, value],
    );
  }
}
