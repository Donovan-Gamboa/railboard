import { Component, ElementRef, Injector, afterNextRender, effect, inject, model, output, signal, untracked, viewChild } from '@angular/core';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { Desktop } from '../desktop';
import { ImportPlan, ImportPreview, NotOldJobsFileError, importPreview, readOldJobsFile } from '../import/old-jobs';
import { Column, moveColumn, toChoices } from '../jobs/columns';
import { FIELD_TYPES } from '../jobs/custom-fields';
import { todayIso } from '../jobs/dates';
import { FieldsStore } from '../jobs/fields.store';
import { JobsStore } from '../jobs/jobs.store';
import { errorToast } from '../toasts';
import { SettingsStore, TEXT_SIZES, TextSize } from './settings.store';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface Preview extends ImportPreview {
  fileName: string;
  plan: ImportPlan;
  /** The plan's rows to check, less the ones for jobs that are already here and so not imported. */
  attention: ImportPlan['attention'];
}

@Component({
  selector: 'app-settings-dialog',
  imports: [ButtonModule, DialogModule, InputTextModule],
  templateUrl: './settings-dialog.html',
  styleUrl: './settings-dialog.css',
})
export class SettingsDialog {
  readonly visible = model(false);
  readonly closed = output<void>();

  private readonly store = inject(JobsStore);
  private readonly desktop = inject(Desktop);
  private readonly messages = inject(MessageService);
  private readonly injector = inject(Injector);

  /** Set = showing what an import will do; nothing is written until Import is pressed. */
  protected readonly preview = signal<Preview | null>(null);
  protected readonly importing = signal(false);

  protected async fileChosen(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = ''; // so picking the same file again still fires change
    if (!file) return;
    try {
      const plan = await readOldJobsFile(new Uint8Array(await file.arrayBuffer()));
      const preview = importPreview(plan.jobs, this.store.jobs());
      const addedRows = new Set(preview.toAdd.map((j) => j.row));
      this.preview.set({ ...preview, fileName: file.name, plan, attention: plan.attention.filter((n) => addedRows.has(n.row)) });
      // The dialog's content was just replaced: land on its new heading instead of leaving focus on a button that is gone.
      afterNextRender(() => document.getElementById('import-preview-title')?.focus(), { injector: this.injector });
    } catch (e) {
      this.messages.add(
        e instanceof NotOldJobsFileError
          ? { severity: 'error', sticky: true, summary: 'This is not the old jobs file', detail: `${e.message} Pick the jobs.xlsx file from the old app.` }
          : errorToast('Could not read that file', e),
      );
    }
  }

  private readonly importButton = viewChild('importButton', { read: ElementRef<HTMLElement> });

  /** Back to Settings, with the keyboard on the button that opened the preview. */
  protected cancelPreview(): void {
    this.preview.set(null);
    afterNextRender(() => this.importButton()?.nativeElement.querySelector('button')?.focus(), { injector: this.injector });
  }

  /** "1 job", "2 jobs". */
  protected jobsWord(n: number): string {
    return n === 1 ? '1 job' : `${n} jobs`;
  }

  protected async runImport(): Promise<void> {
    const p = this.preview();
    if (!p || !p.toAdd.length || this.importing()) return;
    this.importing.set(true);
    try {
      try {
        await this.desktop.backup(`railboard-${todayIso()}-before-import.db`);
      } catch (e) {
        this.messages.add(errorToast('Could not make the backup, so nothing was imported', e));
        return;
      }
      try {
        await this.store.importJobs(p.toAdd);
      } catch (e) {
        this.messages.add({
          ...errorToast('The import did not finish', e),
          detail: 'Try Import again; it is safe to repeat. A backup from just before is in Documents\\RailBoard Backups. If it keeps happening, call Donovan.',
        });
        return;
      }
      // Counts only: the log never holds customer data.
      this.desktop.log('info', `import: ${p.toAdd.length} added, ${p.alreadyHere} already here (${p.differences.length} differences), ${p.attention.length} to check, ${p.plan.skipped.length} skipped, ${p.plan.merged} merged`);
      this.messages.add({ severity: 'success', summary: `Imported ${this.jobsWord(p.toAdd.length)}` });
      this.preview.set(null);
      this.visible.set(false);
    } finally {
      this.importing.set(false);
    }
  }

  protected readonly settings = inject(SettingsStore);
  protected readonly textSizes = Object.entries(TEXT_SIZES) as [TextSize, { label: string; px: number }][];

  protected async pickTextSize(size: TextSize): Promise<void> {
    try {
      await this.settings.setTextSize(size);
    } catch (e) {
      this.messages.add(errorToast('Could not save the text size', e));
    }
  }

  protected readonly email = signal('');
  protected readonly emailError = signal(false);
  protected readonly emailStatus = signal('');

  constructor() {
    // Opening the dialog starts from what is saved, not from an abandoned edit.
    effect(() => {
      if (this.visible()) {
        // Untracked: saving changes bossEmail, and that must not wipe the "Saved." just shown.
        this.email.set(untracked(this.settings.bossEmail));
        this.emailError.set(false);
        this.emailStatus.set('');
      }
    });
  }

  protected async saveEmail(): Promise<void> {
    const email = this.email().trim();
    this.emailStatus.set('');
    this.emailError.set(email !== '' && !EMAIL.test(email));
    if (this.emailError()) return;
    try {
      await this.settings.setBossEmail(email);
      this.email.set(email);
      this.emailStatus.set(email ? 'Saved.' : 'Email removed.');
    } catch (e) {
      this.messages.add(errorToast('Could not save the email', e));
    }
  }

  protected readonly backingUp = signal(false);

  protected async backUpNow(): Promise<void> {
    if (this.backingUp()) return;
    this.backingUp.set(true);
    try {
      const path = await this.desktop.backup(`railboard-${todayIso()}.db`);
      this.messages.add(
        path
          ? { severity: 'success', summary: 'Backup saved', detail: 'It is in Documents\\RailBoard Backups.' }
          : { severity: 'info', summary: 'There is nothing to back up yet' },
      );
    } catch (e) {
      this.messages.add(errorToast('Could not back up the jobs', e));
    } finally {
      this.backingUp.set(false);
    }
  }

  protected readonly fields = inject(FieldsStore);
  private readonly confirmation = inject(ConfirmationService);
  protected readonly fieldTypes = FIELD_TYPES;

  /** True = the dialog shows Columns and fields instead of the Settings page. */
  protected readonly columnsView = signal(false);
  /** Read out politely after a change that the eye can see but a screen reader cannot. */
  protected readonly announce = signal('');
  private readonly columnsButton = viewChild('columnsButton', { read: ElementRef<HTMLElement> });

  protected openColumns(): void {
    this.announce.set('');
    this.columnsView.set(true);
    afterNextRender(() => document.getElementById('columns-title')?.focus(), { injector: this.injector });
  }

  /** Back to Settings, with the keyboard on the button that opened the screen. */
  protected backToSettings(): void {
    this.columnsView.set(false);
    afterNextRender(() => this.columnsButton()?.nativeElement.querySelector('button')?.focus(), { injector: this.injector });
  }

  /** Changes are saved as they are made; false = it could not be saved and nothing changed. */
  private async saveColumns(columns: Column[]): Promise<boolean> {
    try {
      await this.settings.setColumns(toChoices(columns));
      return true;
    } catch (e) {
      this.messages.add(errorToast('Could not save the columns', e));
      return false;
    }
  }

  protected async setShown(key: string, shown: boolean): Promise<void> {
    await this.saveColumns(this.fields.columns().map((c) => (c.key === key ? { ...c, shown } : c)));
  }

  protected async move(column: Column, by: -1 | 1): Promise<void> {
    const moved = moveColumn(this.fields.columns(), column.key, by);
    if (!(await this.saveColumns(moved))) return;
    const at = moved.findIndex((c) => c.key === column.key);
    this.announce.set(`${column.label} moved ${by < 0 ? 'up' : 'down'}. ${at + 1} of ${moved.length}.`);
    // The cursor stays on the button that was pressed; at either end that button is off, so it goes to the other one.
    afterNextRender(
      () => {
        const row = document.querySelector(`li[data-column="${column.key}"]`);
        const pressed = row?.querySelector<HTMLButtonElement>(by < 0 ? '.move-up button' : '.move-down button');
        const other = row?.querySelector<HTMLButtonElement>(by < 0 ? '.move-down button' : '.move-up button');
        (pressed && !pressed.disabled ? pressed : other)?.focus();
      },
      { injector: this.injector },
    );
  }

  protected askReset(): void {
    this.confirmation.confirm({
      header: 'Reset to the usual layout?',
      message: 'The table goes back to the usual columns in the usual order. Your own fields and everything typed in them stay.',
      icon: 'pi pi-refresh',
      acceptButtonProps: { label: 'Reset the layout' },
      rejectButtonProps: { label: 'Keep my layout', severity: 'secondary', outlined: true },
      accept: async () => {
        if (!(await this.saveColumns([]))) return;
        this.announce.set('The table is back to the usual layout.');
        afterNextRender(() => document.getElementById('columns-title')?.focus(), { injector: this.injector });
      },
    });
  }

  protected onHide(): void {
    this.columnsView.set(false);
    this.preview.set(null);
    this.closed.emit();
  }
}
