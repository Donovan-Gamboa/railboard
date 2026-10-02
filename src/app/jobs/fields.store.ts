import { Injectable, inject, signal } from '@angular/core';
import { CustomField, FieldType } from './custom-fields';
import { CustomFieldsRepository } from './custom-fields.repository';

/** Dad's own fields. Does not know about jobs: JobsStore reads from here, never the other way round. */
@Injectable({ providedIn: 'root' })
export class FieldsStore {
  private readonly repo = inject(CustomFieldsRepository);

  readonly fields = signal<CustomField[]>([]);

  async load(): Promise<void> {
    this.fields.set(await this.repo.list());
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
    await this.load();
  }
}
