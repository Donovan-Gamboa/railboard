import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { SqlDb } from '../app/jobs/jobs.repository';

/** The app's migrations in an in-memory SQLite, behind the plugin's interface. For specs only: it needs Node. */
export function sqliteDb(): SqlDb {
  const db = new DatabaseSync(':memory:');
  for (const file of readdirSync('src-tauri/migrations').sort()) db.exec(readFileSync(`src-tauri/migrations/${file}`, 'utf8'));
  type Value = string | number | null;
  // Bound by name ($1 → values[0]): numbered positional binding differs between Node versions.
  const named = (sql: string, values: unknown[]) =>
    Object.fromEntries([...new Set(sql.match(/\$\d+/g) ?? [])].map((p) => [p, values[Number(p.slice(1)) - 1] as Value]));
  return {
    select: async <T>(sql: string, values: unknown[] = []) => db.prepare(sql).all(named(sql, values)) as T,
    execute: async (sql: string, values: unknown[] = []) => ({ rowsAffected: Number(db.prepare(sql).run(named(sql, values)).changes) }),
  };
}
