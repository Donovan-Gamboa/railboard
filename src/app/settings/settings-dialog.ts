import { Component, ElementRef, Injector, afterNextRender, effect, inject, model, output, signal, untracked, viewChild } from '@angular/core';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { Dialog, DialogModule } from '@openng/optimus-ui/dialog';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { BusyFocus } from '../busy-focus';
import { Desktop } from '../desktop';
import { focusAfterDialog } from '../dialog-focus';
import { ImportPlan, ImportPreview, NotOldJobsFileError, importPreview, readOldJobsFile } from '../import/old-jobs';
import { Column, customKey, moveColumn, toChoices } from '../jobs/columns';
import { CustomField, FIELD_TYPES, FieldType, labelProblem } from '../jobs/custom-fields';
import { FieldHalfRemovedError } from '../jobs/custom-fields.repository';
import { todayIso } from '../jobs/dates';
import { FieldsStore } from '../jobs/fields.store';
import { JobsStore } from '../jobs/jobs.store';
import { errorToast, excelCopyToast } from '../toasts';
import { SettingsStore, TEXT_SIZES, TextSize } from './settings.store';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Says what is already gone, what to press, and where the copy from just before is. No "try again": Remove is the retry. */
const HALF_REMOVED =
  'It is still listed, but what was typed in it has been removed from every job. Press Remove again to finish. A backup from just before is in Documents\\RailBoard Backups.';

interface Preview extends ImportPreview {
  fileName: string;
  plan: ImportPlan;
  /** The plan's rows to check, less the ones for jobs that are already here and so not imported. */
  attention: ImportPlan['attention'];
}

@Component({
  selector: 'app-settings-dialog',
  imports: [BusyFocus, ButtonModule, DialogModule, InputTextModule],
  templateUrl: './settings-dialog.html',
  styleUrl: './settings-dialog.css',
})
export class SettingsDialog {
  readonly visible = model(false);
  readonly closed = output<void>();

  protected readonly store = inject(JobsStore);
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
      this.requestClose();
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
      // The store went back to the saved size; the dot the click moved has to follow it.
      for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="text-size"]')) radio.checked = radio.value === this.settings.textSize();
      this.messages.add(errorToast('Could not save the text size', e));
    }
  }

  protected readonly email = signal('');
  protected readonly emailError = signal(false);
  protected readonly emailStatus = signal('');

  private readonly dialog = viewChild.required(Dialog);

  constructor() {
    // Untracked: saving changes bossEmail, and that must not wipe the "Saved." just shown.
    effect(() => {
      if (this.visible()) untracked(() => void this.opened());
    });
    // The dialog hides itself on its Close button and on Escape, and nothing it emits can stop that.
    // ponytail: its close() is replaced so both ask first. If an update of the library stops going through close(), the Close and Escape tests fail.
    afterNextRender(() => {
      this.dialog().close = (event) => {
        event.preventDefault();
        this.requestClose();
      };
    });
  }

  /** Opening the dialog starts from what is saved, not from an abandoned edit. */
  private async opened(): Promise<void> {
    this.emailError.set(false);
    this.emailStatus.set('');
    // A launch that could not read the settings gets a second try here: this page is where they are changed.
    if (!this.settings.loaded()) {
      try {
        await this.settings.load();
      } catch (e) {
        // No message: the launch showed one, and the line on this page says it each time it is opened.
        this.desktop.log('error', `Could not load your settings: ${e}`);
      }
    }
    this.email.set(this.settings.bossEmail());
  }

  protected async saveEmail(): Promise<void> {
    const email = this.email().trim();
    this.emailStatus.set('');
    this.emailError.set(email !== '' && !EMAIL.test(email));
    if (this.emailError()) {
      document.getElementById('boss-email')?.focus();
      return;
    }
    // Nothing typed and nothing saved: a click by mistake, not a removal.
    if (!email && !this.settings.bossEmail()) return;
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
      const saved = await this.desktop.backup(`railboard-${todayIso()}.db`);
      if (!saved) this.messages.add({ severity: 'info', summary: 'There is nothing to back up yet' });
      else if (saved.csvFailed) this.messages.add(excelCopyToast());
      else this.messages.add({ severity: 'success', summary: 'Backup saved', detail: 'It is in Documents\\RailBoard Backups.' });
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

  protected async openColumns(): Promise<void> {
    // The list is drawn from the saved layout and the fields. Drawn without them, the first tick would save the usual layout over Dad's.
    try {
      if (!this.settings.loaded()) await this.settings.load();
      if (!this.fields.loaded()) await this.fields.load();
    } catch (e) {
      this.messages.add(errorToast('Could not load your columns', e));
      return;
    }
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

  protected async setShown(key: string, box: HTMLInputElement): Promise<void> {
    const shown = box.checked;
    // Not saved: the box goes back, so it never shows a tick the table does not have.
    if (!(await this.saveColumns(this.fields.columns().map((c) => (c.key === key ? { ...c, shown } : c))))) {
      box.checked = !shown;
      return;
    }
    const label = this.fields.columns().find((c) => c.key === key)?.label;
    this.announce.set(shown ? `Now showing ${label} in the table.` : `No longer showing ${label} in the table.`);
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
        this.messages.add({ severity: 'success', summary: 'The table is back to the usual layout', detail: 'Your own fields and what is typed in them are still here.' });
        this.focusColumnsTitle();
      },
    });
  }

  protected readonly kinds = Object.entries(FIELD_TYPES) as [FieldType, string][];
  protected readonly newLabel = signal('');
  protected readonly newType = signal<FieldType>('text');
  protected readonly addError = signal('');
  protected readonly adding = signal(false);

  protected async addField(): Promise<void> {
    if (this.adding()) return; // a second click would add the same name again, and the database refuses it
    const label = this.newLabel().trim();
    this.addError.set(labelProblem(label, this.fields.fields()) ?? '');
    if (this.addError()) {
      document.getElementById('new-field-name')?.focus();
      return;
    }
    const type = this.newType();
    this.adding.set(true);
    try {
      await this.fields.add(label, type);
    } catch (e) {
      this.messages.add(errorToast('Could not add the field', e, false));
      return;
    } finally {
      this.adding.set(false);
    }
    // The kind only: a field's name can be a customer's.
    this.desktop.log('info', `custom field added: ${type}`);
    this.newLabel.set('');
    this.announce.set(`Added ${label}. It is in the list above, not ticked yet.`);
    // The new row is far above the button, so say it where the eye is too.
    this.messages.add({ severity: 'success', summary: `Added ${label}`, detail: 'It is in the list above, not ticked yet.' });
  }

  /** The field whose name is being changed, by id; null = none. */
  protected readonly renaming = signal<number | null>(null);
  protected readonly renameLabel = signal('');
  protected readonly renameError = signal('');

  protected startRename(field: CustomField): void {
    this.renameLabel.set(field.label);
    this.renameError.set('');
    this.renaming.set(field.id);
    afterNextRender(() => document.getElementById(`rename-${field.id}`)?.focus(), { injector: this.injector });
  }

  protected cancelRename(field: CustomField): void {
    this.renaming.set(null);
    this.focusRowButton(field, '.rename');
  }

  protected async saveRename(field: CustomField): Promise<void> {
    const label = this.renameLabel().trim();
    this.renameError.set(labelProblem(label, this.fields.fields(), field.id) ?? '');
    if (this.renameError()) return;
    try {
      await this.fields.rename(field.id, label);
    } catch (e) {
      this.messages.add(errorToast('Could not rename the field', e, false));
      return;
    }
    this.renaming.set(null);
    this.announce.set(`Renamed to ${label}.`);
    this.messages.add({ severity: 'success', summary: `Renamed to ${label}`, detail: 'The table and the job panel use the new name.' });
    this.focusRowButton(field, '.rename');
  }

  private focusRowButton(field: CustomField, selector: string): void {
    afterNextRender(() => document.querySelector<HTMLButtonElement>(`li[data-column="${customKey(field.id)}"] ${selector} button`)?.focus(), { injector: this.injector });
  }

  protected async askRemove(field: CustomField): Promise<void> {
    let used: number;
    try {
      used = await this.fields.countUsed(field.id);
    } catch (e) {
      this.messages.add(errorToast('Could not check the field', e, false));
      return;
    }
    this.confirmation.confirm({
      header: `Remove ${field.label}?`,
      message: used ? `${this.jobsWord(used)} ${used === 1 ? 'has' : 'have'} something in this field. It will be deleted from all of them. A backup is saved first.` : 'No job has anything in this field.',
      icon: 'pi pi-exclamation-triangle',
      acceptButtonProps: { label: 'Remove field', severity: 'danger' },
      rejectButtonProps: { label: 'Keep it', severity: 'secondary', outlined: true },
      accept: () => this.removeField(field, used),
    });
  }

  private async removeField(field: CustomField, used: number): Promise<void> {
    if (used) {
      try {
        await this.desktop.backup(`railboard-${todayIso()}.db`);
      } catch (e) {
        this.messages.add(errorToast('Could not make the backup, so nothing was removed', e));
        return;
      }
    }
    try {
      await this.fields.remove(field.id);
    } catch (e) {
      // Half-way on a field no job used lost nothing, and no backup was made: the plain message is the true one.
      if (e instanceof FieldHalfRemovedError && used) {
        await this.store.reload();
        this.messages.add({ ...errorToast('Could not finish removing the field', e.cause, false), detail: HALF_REMOVED });
      } else {
        this.messages.add(errorToast('Could not remove the field', e instanceof FieldHalfRemovedError ? e.cause : e, false));
      }
      return;
    }
    await this.store.reload();
    this.desktop.log('info', `custom field removed: ${field.type}, ${this.jobsWord(used)} had a value`);
    this.announce.set(`Removed ${field.label}.`);
    this.messages.add({ severity: 'success', summary: `Removed ${field.label}`, detail: used ? `It is gone from ${this.jobsWord(used)}. A backup was saved first.` : 'No job had anything in it.' });
    // Its row is gone: land on the heading rather than nowhere.
    this.focusColumnsTitle();
  }

  /** After a question was answered Yes: the question may still be fading out, and would take the cursor back. */
  private focusColumnsTitle(): void {
    afterNextRender(() => focusAfterDialog(() => document.getElementById('columns-title')?.focus()), { injector: this.injector });
  }

  /** Close, Escape and the end of an import come here: an address that was typed and not saved is never dropped without a word. */
  protected requestClose(): void {
    if (this.email().trim() === this.settings.bossEmail()) return this.visible.set(false);
    this.confirmation.confirm({
      header: 'Unsaved email',
      message: "You changed the boss's email but did not save it. Discard your changes?",
      icon: 'pi pi-exclamation-triangle',
      acceptButtonProps: { label: 'Discard changes', severity: 'danger' },
      rejectButtonProps: { label: 'Keep editing', severity: 'secondary', outlined: true },
      accept: () => this.visible.set(false),
      reject: () => {
        // The box is on the Settings page, whichever view the question was asked from.
        this.columnsView.set(false);
        this.preview.set(null);
        afterNextRender(() => focusAfterDialog(() => document.getElementById('boss-email')?.focus()), { injector: this.injector });
      },
    });
  }

  protected onHide(): void {
    this.renaming.set(null);
    this.columnsView.set(false);
    this.preview.set(null);
    this.closed.emit();
  }
}
