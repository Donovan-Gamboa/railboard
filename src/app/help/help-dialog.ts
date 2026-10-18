import { Component, effect, inject, model, output, signal } from '@angular/core';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { BusyFocus } from '../busy-focus';
import { Desktop } from '../desktop';
import { todayIso } from '../jobs/dates';
import { REPORT_ADDRESS, problemReportHeader, problemReportMailto, problemReportName, systemVersions } from './problem-report';

/** What the last press of Report a problem came to. */
type Outcome = 'worked' | 'not-saved' | 'no-email';

@Component({
  selector: 'app-help-dialog',
  imports: [BusyFocus, ButtonModule, DialogModule],
  templateUrl: './help-dialog.html',
  styleUrl: './help-dialog.css',
})
export class HelpDialog {
  readonly visible = model(false);
  readonly closed = output<void>();

  private readonly desktop = inject(Desktop);

  protected readonly version = signal('');
  protected readonly reporting = signal(false);
  protected readonly outcome = signal<Outcome | null>(null);

  constructor() {
    this.desktop.appVersion().then(
      (v) => this.version.set(v),
      () => this.version.set('unknown'),
    );
    // Each opening starts clean: an old "the email is open" would point at an email that is long gone.
    effect(() => {
      if (this.visible()) this.outcome.set(null);
    });
  }

  /** Spec §9: the file first (the email needs it), then the email, then the Desktop with the file selected. */
  protected async report(): Promise<void> {
    if (this.reporting()) return;
    // The same failure twice must still show that the second press did something.
    this.outcome.set(null);
    this.reporting.set(true);
    try {
      const now = new Date();
      const name = problemReportName(todayIso(now));
      let path: string;
      try {
        path = await this.desktop.saveProblemReport(name, problemReportHeader(this.version() || 'unknown', await systemVersions(), navigator.userAgent, now));
      } catch (e) {
        this.desktop.log('error', `Could not save the problem report: ${e}`);
        return this.outcome.set('not-saved');
      }
      let emailed = true;
      try {
        await this.desktop.openUrl(problemReportMailto(REPORT_ADDRESS, name));
      } catch (e) {
        emailed = false;
        this.desktop.log('error', `Could not open the problem report email: ${e}`);
      }
      try {
        await this.desktop.showInFolder(path);
      } catch (e) {
        // The words still hold: the file is on the Desktop.
        this.desktop.log('error', `Could not show the problem report in File Explorer: ${e}`);
      }
      this.outcome.set(emailed ? 'worked' : 'no-email');
    } finally {
      this.reporting.set(false);
    }
  }
}
