import { Component, ElementRef, Injector, OnInit, PendingTasks, afterNextRender, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ConfirmationService, MessageService, ToastMessageOptions } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ConfirmDialogModule } from '@openng/optimus-ui/confirmdialog';
import { IconFieldModule } from '@openng/optimus-ui/iconfield';
import { InputIconModule } from '@openng/optimus-ui/inputicon';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { Toast, ToastModule } from '@openng/optimus-ui/toast';
import { DatabaseStatus, Desktop } from './desktop';
import { BusyFocus } from './busy-focus';
import { focusAfterDialog, focusLost } from './dialog-focus';
import { LoggingErrorHandler } from './error-logging';
import { JobPanel } from './job-panel/job-panel';
import { DOUBLE_CLICK_MS, JobTable } from './job-table/job-table';
import { pad2, todayIso } from './jobs/dates';
import { FieldsStore } from './jobs/fields.store';
import { FILTER_LABEL, FILTERS } from './jobs/filters';
import { formatDate } from './jobs/format';
import { Job } from './jobs/job';
import { DB_LOADER } from './jobs/jobs.repository';
import { JobsStore } from './jobs/jobs.store';
import { Report, buildReport, reportFileName, reportMailto } from './report/report';
import { ReportPdf, reportDocument } from './report/report-pdf';
import { HelpDialog } from './help/help-dialog';
import { SettingsDialog } from './settings/settings-dialog';
import { SettingsStore } from './settings/settings.store';
import { NEXT_STEP, REOPEN, errorToast, excelCopyToast } from './toasts';
import { UpdateStore } from './update/update.store';

/** Local date and time for a file name: 20260930-214502. */
function fileStamp(d: Date): string {
  return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
}

/** A report for the log: counts only, never a name. */
function counts(r: Report): string {
  return `${r.open} open, ${r.veryLate.length} very late, ${r.late.length} late, ${r.dateUnread.length} date unread`;
}

@Component({
  selector: 'app-root',
  imports: [BusyFocus, ButtonModule, ConfirmDialogModule, IconFieldModule, InputIconModule, InputTextModule, ToastModule, JobTable, JobPanel, SettingsDialog, HelpDialog],
  providers: [ConfirmationService, MessageService],
  templateUrl: './app.html',
  styleUrl: './app.css',
  host: {
    '(document:keydown.control.f)': 'focusSearch($event)',
    '(window:focus)': 'store.refreshToday()',
    '[class.narrow]': 'narrow()',
  },
})
export class App implements OnInit {
  protected readonly store = inject(JobsStore);
  private readonly messages = inject(MessageService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly desktop = inject(Desktop);
  private readonly openDb = inject(DB_LOADER);
  protected readonly settings = inject(SettingsStore);
  protected readonly fields = inject(FieldsStore);
  protected readonly update = inject(UpdateStore);
  private readonly pendingTasks = inject(PendingTasks);
  private readonly reportPdf = inject(ReportPdf);
  /** What is read at start, in order, with the message a failed read leaves up. */
  private readonly startReads = [
    { summary: 'Could not load your settings', from: this.settings },
    { summary: 'Could not load your fields', from: this.fields },
    { summary: 'Could not load jobs', from: this.store },
  ];

  protected readonly filters = FILTERS;
  protected readonly filterLabel = FILTER_LABEL;
  protected readonly emptyText = computed(() => {
    if (this.store.jobs().length === 0) {
      if (this.store.loadFailed()) return 'Your jobs could not be loaded, so Email Report, Save PDF and Import are off. Close RailBoard and open it again. If it happens again, call Donovan.';
      return this.store.loaded() ? 'No jobs yet. Click Add Job to add your first one.' : 'Loading your jobs…';
    }
    if (this.store.hiddenMatches()) return 'No jobs in this list match your search, but other lists do. Click Show all jobs above.';
    return this.store.searching()
      ? 'No jobs in this list match your search. Check the spelling, or clear the search box.'
      : 'No jobs in this list right now. Pick another list above.';
  });
  /** The custom toast template replaces the default icon, so it picks its own. */
  protected readonly toastIcon: Record<string, string> = {
    success: 'pi pi-check-circle', info: 'pi pi-info-circle', warn: 'pi pi-exclamation-triangle', error: 'pi pi-times-circle',
  };
  /** null = panel closed; { job: null } = adding a new job. */
  protected readonly editing = signal<{ job: Job | null } | null>(null);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly searchBox = viewChild.required<ElementRef<HTMLInputElement>>('searchBox');
  protected readonly panel = viewChild(JobPanel);
  private openedAt = 0;
  private readonly toast = viewChild.required(Toast);
  protected readonly narrow = signal(false);
  /** The panel covers the table (narrow window), so it acts as a drawer. */
  protected readonly floating = computed(() => this.narrow() && this.editing() !== null);

  constructor() {
    // Every error message Dad sees is also in the log file, whoever raised it (spec §9).
    this.messages.messageObserver.pipe(takeUntilDestroyed()).subscribe((shown) => {
      for (const m of [shown].flat()) {
        if (m.severity !== 'error') continue;
        // logDetails false: the error text can hold an address or a file name, which the log never does.
        const details = m.data?.logDetails === false ? '' : (m.data?.details ?? m.detail ?? '');
        this.desktop.log('error', details ? `${m.summary}: ${details}` : `${m.summary}`);
      }
    });
    // An error nobody caught: one message, however many errors follow while it is showing.
    effect(() => {
      if (!this.unexpected()) return;
      untracked(() => {
        if (!this.toast().messages?.includes(this.unexpectedMessage)) this.messages.add(this.unexpectedMessage);
      });
    });
    // A read that failed at start and works on a later try (Settings, Columns and fields, a saved job) takes its own
    // "close and open it again" away. The ones that did not recover stay.
    effect(() => {
      const read = this.startReads.filter(({ from }) => from.loaded()).map(({ summary }) => summary);
      if (!read.length) return;
      untracked(() => {
        const toast = this.toast();
        for (const m of [...(toast.messages ?? [])]) {
          if (m.detail === REOPEN && read.includes(`${m.summary}`)) toast.onMessageClose({ index: toast.messages!.indexOf(m), message: m });
        }
      });
    });
    this.confirmation.requireConfirmation$.pipe(takeUntilDestroyed()).subscribe((asked) => {
      if (asked) this.asker = document.activeElement as HTMLElement | null;
    });
    // The screen replaces everything the cursor could be on: start at its heading.
    effect(() => {
      if (this.dbProblem()) afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('#problem-title')?.focus(), { injector: this.injector });
    });
    // The wait covers everything, and the failed banner takes its place: the cursor goes to what is on screen now.
    effect(() => {
      const state = this.update.state();
      if (state !== 'getting' && state !== 'failed') return;
      const target = state === 'getting' ? '#update-wait-title' : '[data-update] button';
      afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(target)?.focus(), { injector: this.injector });
    });
    // The panel floats below 77.5rem: 1240px at Normal, wider as the text grows. jsdom has no matchMedia.
    effect((onCleanup) => {
      const query = window.matchMedia?.(`(max-width: ${77.5 * this.settings.textPx()}px)`);
      if (!query) return;
      const onChange = (e: MediaQueryListEvent) => this.narrow.set(e.matches);
      this.narrow.set(query.matches);
      query.addEventListener('change', onChange);
      onCleanup(() => query.removeEventListener('change', onChange));
    });
  }

  private readonly unexpected = inject(LoggingErrorHandler).unexpected;
  private readonly unexpectedMessage: ToastMessageOptions = {
    severity: 'error',
    summary: 'RailBoard hit a problem',
    detail: 'Close RailBoard and open it again. The jobs you already saved are safe. If it keeps happening, call Donovan.',
    sticky: true,
  };

  /** Set when the jobs file can't be opened at launch: the restore screen shows instead of the table. */
  protected readonly dbProblem = signal<DatabaseStatus | null>(null);
  protected readonly restoring = signal(false);
  protected readonly formatDate = formatDate;

  ngOnInit(): void {
    // Zoneless: tell Angular the app isn't stable until the first load has rendered.
    this.pendingTasks.run(async () => {
      // Not awaited: the jobs must not wait for GitHub.
      void this.update.check();
      await this.run('Could not start the close guard', () => this.desktop.onCloseRequested(() => this.canLeavePanel()));
      // Before anything opens the database: opening a missing one would quietly create an empty one.
      try {
        const status = await this.desktop.databaseStatus();
        if (status.state !== 'ok' && status.state !== 'new') {
          this.dbProblem.set(status);
          return;
        }
      } catch (e) {
        // Not checked is not "fine": opening a file that is missing would quietly start an empty one.
        this.desktop.log('error', `Could not check the jobs file: ${e}`);
        this.dbProblem.set({ state: 'unchecked', latestBackup: null });
        return;
      }
      await this.start();
    });
  }

  /**
   * The backups first: the first thing that opens the database also updates it. Then settings and jobs.
   * announce false = after a restore: a backup holds the version that made it, which says nothing about an update.
   */
  private async start(announce = true): Promise<void> {
    const today = todayIso();
    let backedUp = false;
    await this.run('Could not back up the jobs', async () => {
      await this.desktop.backupBeforeUpdate(`railboard-${today}-before-update.db`);
      const saved = await this.desktop.backup(`railboard-${today}.db`);
      backedUp = !!saved;
      if (saved?.csvFailed) this.messages.add(excelCopyToast());
    });
    try {
      await this.openDb();
    } catch (e) {
      // One screen, not three messages over buttons that cannot work: the file is not tried again in this run.
      this.desktop.log('error', `Could not open the jobs file: ${e}`);
      // The screen may only promise the copy made a moment ago when that copy was written.
      this.dbProblem.set({ state: 'unopened', latestBackup: backedUp ? today : null });
      return;
    }
    for (const { summary, from } of this.startReads) await this.run(summary, () => from.load(), REOPEN);
    try {
      const version = await this.update.newVersionSinceLastRun();
      if (version && announce) this.messages.add({ severity: 'success', summary: `RailBoard was updated to version ${version}.` });
    } catch (e) {
      // Not worth a message: the worst case is that the update is not announced.
      this.desktop.log('error', `Could not tell whether this version is new: ${e}`);
    }
  }

  protected async installUpdate(): Promise<void> {
    if (!(await this.canLeavePanel())) return;
    this.editing.set(null);
    await this.update.install();
  }

  protected updateLater(): void {
    this.update.later();
    // The button leaves with its line. The can't-open screen has no search box.
    afterNextRender(() => {
      if (!focusLost()) return;
      if (this.dbProblem()) this.host.nativeElement.querySelector<HTMLElement>('#problem-title')?.focus();
      else this.searchBox().nativeElement.focus();
    }, { injector: this.injector });
  }

  protected async restore(): Promise<void> {
    if (this.restoring()) return;
    this.restoring.set(true);
    try {
      const date = await this.desktop.restoreLatestBackup(fileStamp(new Date()));
      this.dbProblem.set(null);
      await this.start(false);
      if (this.dbProblem()) return;
      await this.run('Could not save the restore note', () => this.settings.setRestoredFrom(date));
      // The Restore button left with its screen.
      afterNextRender(() => {
        if (focusLost()) this.searchBox().nativeElement.focus();
      }, { injector: this.injector });
    } catch (e) {
      this.messages.add(errorToast('Could not restore the backup', e));
    } finally {
      this.restoring.set(false);
    }
  }

  protected async dismissRestored(): Promise<void> {
    await this.run('Could not save that', () => this.settings.setRestoredFrom(''));
    // The button leaves with its line.
    afterNextRender(() => {
      if (focusLost()) this.searchBox().nativeElement.focus();
    }, { injector: this.injector });
  }

  /** Where the cursor was when the last question was asked. */
  private asker: HTMLElement | null = null;

  /** Every question, however it was answered: unless the answer put the cursor somewhere itself, it goes back to where it was. */
  protected questionClosed(): void {
    const asker = this.asker;
    focusAfterDialog(() => {
      if (focusLost() && asker?.isConnected) asker.focus();
    });
  }

  protected async focusSearch(event: Event): Promise<void> {
    event.preventDefault(); // before any await, or the webview's own Find opens
    if (this.dbProblem()) return;
    if (document.querySelector('.p-dialog-mask')) return; // Settings or a question is open: the search box is behind it
    if (this.floating()) {
      // The drawer makes the toolbar inert, so leave the drawer first (asking about unsaved changes).
      if (!(await this.canLeavePanel())) return;
      this.editing.set(null);
      afterNextRender(() => focusAfterDialog(() => this.searchBox().nativeElement.focus()), { injector: this.injector });
      return;
    }
    this.searchBox().nativeElement.focus();
  }

  protected focusFirstJob(event: Event): void {
    const first = this.host.nativeElement.querySelector<HTMLElement>('tr.job-row .name-btn');
    if (!first) return;
    event.preventDefault();
    first.focus();
  }

  protected async open(job: Job | null): Promise<void> {
    // Already showing it (the same row, or Add Job while adding): keep what's typed, point at the form.
    const current = this.editing();
    if (current && current.job?.id === job?.id) {
      this.panel()?.bringToFront();
      return;
    }
    if (!(await this.canLeavePanel())) return;
    this.editing.set({ job });
    this.openedAt = performance.now();
    // A new job starts with the cursor in Job #. An existing one opened as a drawer makes the table inert,
    // which would drop focus to the page: start at the panel's title.
    const first = job === null ? '#jobNumber' : this.floating() ? '#panel-title' : null;
    // After Discard changes the question is still fading out.
    if (first) afterNextRender(() => focusAfterDialog(() => this.host.nativeElement.querySelector<HTMLElement>(first)?.focus()), { injector: this.injector });
  }

  /** A click beside the drawer means Cancel, but not the second half of the double-click that opened it (spec §4). */
  protected scrimClick(): void {
    if (performance.now() - this.openedAt >= DOUBLE_CLICK_MS) this.panel()?.cancel();
  }

  /** Focus returns to the job's row, or to Add Job if that row isn't showing (new, deleted, filtered out). */
  protected close(focusJob: string | null = this.editing()?.job?.jobNumber ?? null): void {
    this.editing.set(null);
    const focus = () => {
      const rows = [...this.host.nativeElement.querySelectorAll<HTMLElement>('tr.job-row')];
      const row = rows.find((r) => r.dataset['job'] === focusJob);
      (row?.querySelector<HTMLElement>('.name-btn') ?? this.host.nativeElement.querySelector<HTMLElement>('.topbar button'))?.focus();
    };
    afterNextRender(() => focusAfterDialog(focus), { injector: this.injector }); // Delete, Discard changes
  }

  /** An undo's own message just confirms it: no Undo of the undo. */
  protected setDone(job: Job, done: boolean, undoing = false): Promise<void> {
    return this.run('Could not update the job', async () => {
      const rows = () => [...this.host.nativeElement.querySelectorAll<HTMLElement>('tr.job-row')];
      const at = rows().findIndex((r) => r.dataset['job'] === job.jobNumber && r.contains(document.activeElement));
      await this.store.setDone(job, done, undoing);
      // Ticked from the keyboard, the row often leaves the list and takes focus with it: move on to the row now in its place.
      if (at >= 0) {
        afterNextRender(() => {
          if (document.activeElement !== document.body) return;
          (rows()[Math.min(at, rows().length - 1)]?.querySelector<HTMLElement>('.done-box') ?? this.searchBox().nativeElement).focus();
        }, { injector: this.injector });
      }
      this.messages.add({
        severity: 'success',
        summary: done ? `Job ${job.jobNumber} marked done` : `Job ${job.jobNumber} is open again`,
        detail: done ? 'It is in the Done list now. To bring it back later, untick it there.' : undefined,
        data: undoing ? undefined : { undo: () => this.setDone(job, !done, true), job: job.jobNumber },
        life: undoing ? undefined : 20000, // a message with Undo on it stays long enough to read it and reach the button
      });
    });
  }

  /** The new message replaces this one, so the old "marked done" never sits beside "open again". */
  protected async undo(m: ToastMessageOptions): Promise<void> {
    const toast = this.toast();
    const index = toast.messages?.indexOf(m) ?? -1;
    if (index >= 0) toast.onMessageClose({ index, message: m });
    await m.data.undo();
    // The Undo button leaves with its message: go to the job it brought back, or to search when this list does not show it.
    afterNextRender(() => {
      if (!focusLost() && !document.activeElement?.closest('.p-toast')) return;
      const el = this.host.nativeElement;
      const row = [...el.querySelectorAll<HTMLElement>('tr.job-row')].find((r) => r.dataset['job'] === m.data.job);
      (this.floating() ? el.querySelector<HTMLElement>('#panel-title') : (row?.querySelector<HTMLElement>('.done-box') ?? this.searchBox().nativeElement))?.focus();
    }, { injector: this.injector });
  }

  protected readonly settingsOpen = signal(false);

  /** An import would change jobs under a half-edited form, so the panel closes first. */
  protected async openSettings(): Promise<void> {
    if (!(await this.canLeavePanel())) return;
    this.editing.set(null);
    this.settingsOpen.set(true);
  }

  protected onSettingsClosed(): void {
    this.focusTopbarButton('Settings');
  }

  protected readonly helpOpen = signal(false);

  /** Help changes no jobs, so a half-edited form can stay open under it. */
  protected openHelp(): void {
    this.helpOpen.set(true);
  }

  protected onHelpClosed(): void {
    this.focusTopbarButton('Help');
  }

  private focusTopbarButton(label: string): void {
    const button = [...this.host.nativeElement.querySelectorAll<HTMLElement>('.topbar button')].find((b) => b.textContent?.includes(label));
    // The dialog itself is the one leaving, with any question that was over it.
    afterNextRender(() => focusAfterDialog(() => button?.focus(), '.p-dialog-mask'), { injector: this.injector });
  }

  /** Which report is being made; one at a time. */
  protected readonly reporting = signal<'email' | 'pdf' | null>(null);

  /** Builds today's report and saves its PDF to Documents\RailBoard Reports. Gives the report and the file's full path. */
  private async saveReport(): Promise<{ report: Report; path: string }> {
    this.store.refreshToday(); // the window may have kept focus overnight
    const report = buildReport(this.store.rows(), this.store.today());
    return { report, path: await this.desktop.saveReport(reportFileName(new Date()), await this.reportPdf.render(reportDocument(report))) };
  }

  /** Spec §6: the PDF first (no email without its attachment), then the email, then the folder with the PDF selected. */
  protected async emailReport(): Promise<void> {
    if (this.reporting() || this.store.loadFailed()) return; // a report from a list that did not load would be wrong
    this.reporting.set('email');
    try {
      const { report, path } = await this.saveReport();
      try {
        await this.desktop.openUrl(reportMailto(this.settings.bossEmail(), report));
        await this.desktop.showInFolder(path);
      } catch (e) {
        // The PDF is on disk: "Could not make the report" would send Dad back to make it again. false: as below.
        this.messages.add({
          ...errorToast('The report was saved, but the email or its folder did not open', e, false),
          detail: `The PDF is in Documents, in the RailBoard Reports folder. ${NEXT_STEP}`,
        });
        return;
      }
      this.desktop.log('info', `report: ${counts(report)}`);
      this.messages.add({
        severity: 'success',
        summary: 'Report ready',
        detail: `Drag the selected PDF into the email, then press Send.${this.settings.bossEmail() ? '' : " Add the boss's email in Settings to fill in the address next time."}`,
        sticky: true, // the email and the folder open on top of the app: the next step must still be here when Dad comes back
      });
    } catch (e) {
      // false: the error can carry the email link, which holds customer names.
      this.messages.add(errorToast('Could not make the report', e, false));
    } finally {
      this.reporting.set(null);
    }
  }

  /** The same PDF as Email Report, opened in Dad's PDF program, with no email. */
  protected async savePdf(): Promise<void> {
    if (this.reporting() || this.store.loadFailed()) return; // as above
    this.reporting.set('pdf');
    try {
      const { report, path } = await this.saveReport();
      try {
        await this.desktop.openFile(path);
      } catch (e) {
        this.messages.add({ ...errorToast('The PDF was saved, but it did not open', e), detail: `It is in Documents, in the RailBoard Reports folder. ${NEXT_STEP}` });
        return;
      }
      this.desktop.log('info', `pdf: ${counts(report)}`);
      this.messages.add({ severity: 'success', summary: 'PDF saved', detail: 'It is also in Documents, in the RailBoard Reports folder.' });
    } catch (e) {
      this.messages.add(errorToast('Could not make the PDF', e, false)); // false: as Email Report's
    } finally {
      this.reporting.set(null);
    }
  }

  protected canLeavePanel(): Promise<boolean> {
    return this.panel()?.canLeave() ?? Promise.resolve(true);
  }

  protected onSaved(jobNumber: string): void {
    this.close(jobNumber);
    this.messages.add({ severity: 'success', summary: `Saved job ${jobNumber}` });
  }

  protected onDeleted(jobNumber: string): void {
    this.close(null);
    this.messages.add({ severity: 'success', summary: `Deleted job ${jobNumber}` });
  }

  protected async run(summary: string, action: () => Promise<void>, detail?: string): Promise<void> {
    try {
      await action();
    } catch (e) {
      const toast = errorToast(summary, e);
      this.messages.add(detail ? { ...toast, detail } : toast);
    }
  }
}
