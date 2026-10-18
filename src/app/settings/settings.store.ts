import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Desktop } from '../desktop';
import { ColumnChoice, parseColumns } from '../jobs/columns';
import { SettingsRepository } from './settings.repository';

export type TextSize = 'normal' | 'large' | 'extra-large';

/** Root font size; everything is sized in rem, so the whole app follows. */
export const TEXT_SIZES: Record<TextSize, { label: string; px: number }> = {
  normal: { label: 'Normal', px: 16 },
  large: { label: 'Large', px: 18 },
  'extra-large': { label: 'Extra large', px: 20 },
};

const SHOWN_SIZE = 'textSize';

@Injectable({ providedIn: 'root' })
export class SettingsStore {
  private readonly repo = inject(SettingsRepository);
  private readonly root = inject(DOCUMENT).documentElement;
  private readonly desktop = inject(Desktop);

  readonly textSize = signal<TextSize>('normal');
  readonly textPx = computed(() => TEXT_SIZES[this.textSize()].px);
  readonly bossEmail = signal('');
  /** Date of the backup the jobs were restored from; '' once dismissed. */
  readonly restoredFrom = signal('');
  /** The saved column layout; empty = the usual one. */
  readonly columns = signal<ColumnChoice[]>([]);
  /** False until the settings were read once: the usual layout then means "not known", not "nothing saved". */
  readonly loaded = signal(false);

  /** The last size shown, kept outside the jobs file: when that file cannot open, load() never runs, and that screen still needs Dad's size. */
  constructor() {
    try {
      const shown = localStorage.getItem(SHOWN_SIZE);
      if (shown !== null && Object.hasOwn(TEXT_SIZES, shown)) this.apply(shown as TextSize);
    } catch (e) {
      this.desktop.log('error', `Could not read the last text size: ${e}`);
    }
  }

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
    // No part of the setting in the log: it can hold the ids of Dad's own fields, and nothing there helps.
    this.columns.set(parseColumns(saved['columns'], () => this.desktop.log('error', 'the saved column layout could not be read in full; the usual layout is used for the rest')));
    this.loaded.set(true);
  }

  /** Saved first, then shown: a failed save must not leave the table showing a layout that is gone on the next launch. */
  async setColumns(choices: ColumnChoice[]): Promise<void> {
    await this.repo.set('columns', JSON.stringify(choices));
    this.columns.set(choices);
  }

  /** Shows the new size first, so the click always does something, then saves it. Not saved: back to the size the next launch will show. */
  async setTextSize(size: TextSize): Promise<void> {
    const saved = this.textSize();
    this.apply(size);
    try {
      await this.repo.set('textSize', size);
    } catch (e) {
      this.apply(saved);
      throw e;
    }
  }

  async setBossEmail(email: string): Promise<void> {
    await this.repo.set('bossEmail', email);
    this.bossEmail.set(email);
  }

  private apply(size: TextSize): void {
    this.textSize.set(size);
    this.root.style.fontSize = `${TEXT_SIZES[size].px}px`;
    try {
      localStorage.setItem(SHOWN_SIZE, size);
    } catch (e) {
      this.desktop.log('error', `Could not keep the text size for the next start: ${e}`);
    }
  }
}
