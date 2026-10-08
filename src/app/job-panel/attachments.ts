import { Component, ElementRef, Injector, PendingTasks, afterNextRender, effect, inject, input, signal, untracked } from '@angular/core';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { Desktop } from '../desktop';
import { focusAfterDialog, focusLost } from '../dialog-focus';
import { errorToast } from '../toasts';
import { Attachment, AttachmentsRepository } from './attachments.repository';

interface AttachmentRow extends Attachment {
  name: string;
  folder: string;
  /** False when the file is no longer where the shortcut points. */
  found: boolean;
}

/** Splits a Windows (or /) path into the file's name and the folder it is in. */
function nameAndFolder(path: string): { name: string; folder: string } {
  const cut = Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/'));
  return { name: path.slice(cut + 1), folder: path.slice(0, Math.max(cut, 0)) };
}

/** Shortcuts to a job's files. Changes here apply at once; they are not part of the panel's Save / Cancel. */
@Component({
  selector: 'app-attachments',
  imports: [ButtonModule],
  templateUrl: './attachments.html',
  styleUrl: './attachments.css',
})
export class Attachments {
  /** null = a job that has not been saved yet. */
  readonly jobId = input<number | null>(null);

  private readonly repo = inject(AttachmentsRepository);
  private readonly desktop = inject(Desktop);
  private readonly confirmation = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  private readonly pendingTasks = inject(PendingTasks);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly files = signal<AttachmentRow[]>([]);
  /** True while the list on screen is empty because it could not be read, not because the job has no files. */
  protected readonly loadFailed = signal(false);

  constructor() {
    effect(() => {
      this.jobId();
      // Zoneless: the section isn't stable until its list has loaded.
      untracked(() => void this.pendingTasks.run(() => this.refresh()));
    });
  }

  protected add(): Promise<void> {
    return this.act('Could not add the file', async (jobId) => {
      const path = await this.desktop.pickFile();
      if (!path) return;
      // Windows does not tell capitals apart in a path.
      const already = this.files().find((f) => f.path.toLowerCase() === path.toLowerCase());
      if (already) {
        this.messages.add({ severity: 'info', summary: 'Already added', detail: `${already.name} is already with this job. Nothing was added.` });
        return;
      }
      await this.repo.add(jobId, path);
      // Cancel on the panel does not undo this, so say it is already saved.
      this.messages.add({ severity: 'success', summary: 'File added', detail: `${nameAndFolder(path).name} is saved with this job.` });
    });
  }

  protected open(file: AttachmentRow): Promise<void> {
    return this.act('Could not open the file', () => this.ifStillThere(file, () => this.desktop.openFile(file.path)));
  }

  protected showInFolder(file: AttachmentRow): Promise<void> {
    return this.act('Could not show the folder', () => this.ifStillThere(file, () => this.desktop.showInFolder(file.path)));
  }

  /**
   * Checks the file first: for a missing one Windows shows its own error window and keeps the app waiting behind it.
   * A file that has gone since the list loaded gets a plain message; act() then re-reads the list, which marks the row.
   */
  private async ifStillThere(file: AttachmentRow, action: () => Promise<void>): Promise<void> {
    const [found] = await this.desktop.pathsExist([file.path]);
    if (found) return action();
    this.messages.add({
      severity: 'warn',
      summary: 'File not found',
      detail: `${file.name} may have been moved, renamed or deleted. Use Find it again… to point to it.`,
    });
  }

  protected findAgain(file: AttachmentRow): Promise<void> {
    return this.act('Could not find the file again', async () => {
      const path = await this.desktop.pickFile();
      if (path) await this.repo.relink(file.id, path);
    });
  }

  protected askRemove(file: AttachmentRow): void {
    this.confirmation.confirm({
      header: 'Remove this shortcut?',
      message: `Remove the shortcut to ${file.name}? The file itself stays where it is.`,
      icon: 'pi pi-times',
      acceptButtonProps: { label: 'Remove', severity: 'danger' },
      rejectButtonProps: { label: 'Keep', severity: 'secondary', outlined: true },
      accept: async () => {
        await this.act('Could not remove the shortcut', async () => {
          await this.repo.remove(file.id);
          this.messages.add({ severity: 'success', summary: 'Shortcut removed', detail: `${file.name} itself is still where it was.` });
        });
        // The Remove button left with its row. Once the question has faded out, go on to Add file.
        afterNextRender(
          () =>
            focusAfterDialog(() => {
              if (focusLost()) this.host.nativeElement.querySelector<HTMLElement>('.add-file button')?.focus();
            }),
          { injector: this.injector },
        );
      },
    });
  }

  /** Runs one action, then re-reads the list: a failed Open is often a file that has just gone missing. */
  private async act(summary: string, action: (jobId: number) => Promise<void>): Promise<void> {
    const jobId = this.jobId();
    if (jobId === null) return;
    try {
      await action(jobId);
    } catch (e) {
      // false: the error text can hold a file name, which never goes to the log.
      this.messages.add(errorToast(summary, e, false));
    }
    await this.refresh();
  }

  private async refresh(): Promise<void> {
    const jobId = this.jobId();
    if (jobId === null) {
      this.show([], false);
      return;
    }
    try {
      const list = await this.repo.list(jobId);
      const found = await this.desktop.pathsExist(list.map((a) => a.path));
      // Another job may have been opened while this one was loading.
      if (jobId === this.jobId()) this.show(list.map((a, i) => ({ ...a, ...nameAndFolder(a.path), found: found[i] ?? false })), false);
    } catch (e) {
      // Emptied: the list still on screen belongs to the job that was open before, or to before the last change.
      if (jobId === this.jobId()) this.show([], true);
      this.messages.add(errorToast('Could not load the attachments', e, false));
    }
  }

  private show(files: AttachmentRow[], loadFailed: boolean): void {
    this.files.set(files);
    this.loadFailed.set(loadFailed);
  }
}
