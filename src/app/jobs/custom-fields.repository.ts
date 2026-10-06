import { Injectable, inject } from '@angular/core';
import { CustomField, FieldType } from './custom-fields';
import { DB_LOADER } from './jobs.repository';

/** The JSON path of one field's value: $."<id>". The id is bound, never pasted into the SQL. */
const PATH = `'$."' || $1 || '"'`;

/** remove() took the values out of every job, then could not delete the field itself. */
export class FieldHalfRemovedError extends Error {
  constructor(cause: unknown) {
    super('The field is still listed, but its values are removed', { cause });
  }
}

@Injectable({ providedIn: 'root' })
export class CustomFieldsRepository {
  private readonly db = inject(DB_LOADER);

  async list(): Promise<CustomField[]> {
    return (await this.db()).select<CustomField[]>('SELECT id, label, type FROM custom_fields ORDER BY id');
  }

  async add(label: string, type: FieldType): Promise<void> {
    await (await this.db()).execute('INSERT INTO custom_fields (label, type) VALUES ($1, $2)', [label, type]);
  }

  async rename(id: number, label: string): Promise<void> {
    await (await this.db()).execute('UPDATE custom_fields SET label = $1 WHERE id = $2', [label, id]);
  }

  /** How many jobs have something in this field. A job whose custom values cannot be read counts as not using it. */
  async countUsed(id: number): Promise<number> {
    const rows = await (await this.db()).select<{ n: number }[]>(
      `SELECT COUNT(*) AS n FROM jobs WHERE CASE WHEN json_valid(custom) THEN json_extract(custom, ${PATH}) END IS NOT NULL`,
      [String(id)],
    );
    return rows[0]?.n ?? 0;
  }

  /** Values first: if the second step fails the field is still listed and Remove can be pressed again. */
  async remove(id: number): Promise<void> {
    const db = await this.db();
    await db.execute(`UPDATE jobs SET custom = json_remove(custom, ${PATH}) WHERE json_valid(custom)`, [String(id)]);
    try {
      await db.execute('DELETE FROM custom_fields WHERE id = $1', [id]);
    } catch (e) {
      throw new FieldHalfRemovedError(e);
    }
  }
}
