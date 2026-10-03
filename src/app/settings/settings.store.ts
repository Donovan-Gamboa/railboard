import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';
import { ColumnChoice, parseColumns } from '../jobs/columns';
import { SettingsRepository } from './settings.repository';

export type TextSize = 'normal' | 'large' | 'extra-large';

/** Root font size; everything is sized in rem, so the whole app follows. */
export const TEXT_SIZES: Record<TextSize, { label: string; px: number }> = {
  normal: { label: 'Normal', px: 16 },
  large: { label: 'Large', px: 18 },
  'extra-large': { label: 'Extra large', px: 20 },
};

@Injectable({ providedIn: 'root' })
export class SettingsStore {
  private readonly repo = inject(SettingsRepository);
  private readonly root = inject(DOCUMENT).documentElement;

  readonly textSize = signal<TextSize>('normal');
  readonly textPx = computed(() => TEXT_SIZES[this.textSize()].px);
  readonly bossEmail = signal('');
  /** Date of the backup the jobs were restored from; '' once dismissed. */
  readonly restoredFrom = signal('');
  /** The saved column layout; empty = the usual one. */
  readonly columns = signal<ColumnChoice[]>([]);
  /** False until the settings were read once: the usual layout then means "not known", not "nothing saved". */
  readonly loaded = signal(false);

  /** Shown first, then saved: the banner must appear (and go away) even if saving fails. */
  async setRestoredFrom(date: string): Promise<void> {
    this.restoredFrom.set(date);
    await this.repo.set('restoredFrom', date);
  }

  async load(): Promise<void> {
    const saved = await this.repo.all();
    const size = saved['textSize'];
    this.apply(size !== undefined && Object.hasOwn(TEXT_SIZES, size) ? (size as TextSize) : 'normal');
    this.bossEmail.set(saved['bossEmail'] ?? '');
    this.restoredFrom.set(saved['restoredFrom'] ?? '');
    this.columns.set(parseColumns(saved['columns']));
    this.loaded.set(true);
  }

  /** Saved first, then shown: a failed save must not leave the table showing a layout that is gone on the next launch. */
  async setColumns(choices: ColumnChoice[]): Promise<void> {
    await this.repo.set('columns', JSON.stringify(choices));
    this.columns.set(choices);
  }

  /** Shows the new size first, so the click always does something, then saves it. */
  async setTextSize(size: TextSize): Promise<void> {
    this.apply(size);
    await this.repo.set('textSize', size);
  }

  async setBossEmail(email: string): Promise<void> {
    await this.repo.set('bossEmail', email);
    this.bossEmail.set(email);
  }

  private apply(size: TextSize): void {
    this.textSize.set(size);
    this.root.style.fontSize = `${TEXT_SIZES[size].px}px`;
  }
}
