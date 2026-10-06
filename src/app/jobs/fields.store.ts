import { Injectable, computed, inject, signal } from '@angular/core';
import { SettingsStore } from '../settings/settings.store';
import { resolveColumns } from './columns';
import { CustomField, FieldType } from './custom-fields';
import { CustomFieldsRepository } from './custom-fields.repository';

/** Dad's own fields. Does not know about jobs: JobsStore reads from here, never the other way round. */
@Injectable({ providedIn: 'root' })
export class FieldsStore {
  private readonly repo = inject(CustomFieldsRepository);

  private readonly settings = inject(SettingsStore);

  readonly fields = signal<CustomField[]>([]);
  /** False until the list was read once: an empty list then means "not known", not "no fields". */
  readonly loaded = signal(false);
  /** Every column there is, in Dad's order, ticked or not. */
  readonly columns = computed(() => resolveColumns(this.settings.columns(), this.fields()));

  async load(): Promise<void> {
    this.fields.set(await this.repo.list());
    this.loaded.set(true);
  }

  async add(label: string, type: FieldType): Promise<void> {
    await this.repo.add(label, type);
    await this.load();
  }

  async rename(id: number, label: string): Promise<void> {
    await this.repo.rename(id, label);
    await this.load();
  }

  countUsed(id: number): Promise<number> {
    return this.repo.countUsed(id);
  }

  async remove(id: number): Promise<void> {
    await this.repo.remove(id);
    // Not read again: a re-read that fails would report a removal that worked as failed.
    this.fields.update((fields) => fields.filter((f) => f.id !== id));
  }
}
