import { Component, ElementRef, Injector, afterNextRender, effect, inject, model, output, signal, untracked, viewChild } from '@angular/core';
import { MessageService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { Desktop } from '../desktop';
import { ImportPlan, ImportPreview, NotOldJobsFileError, importPreview, readOldJobsFile } from '../import/old-jobs';
import { todayIso } from '../jobs/dates';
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

  protected onHide(): void {
    this.preview.set(null);
    this.closed.emit();
  }
}
