import { Component, input, output } from '@angular/core';
import { TableModule } from '@openng/optimus-ui/table';
import { formatDate, formatPhone, formatPrice } from '../jobs/format';
import { Job, JobRow } from '../jobs/job';
import { DUE_SOON_WITHIN_DAYS, LATE_AFTER_DAYS, LEVEL_LABEL, VERY_LATE_AFTER_DAYS } from '../jobs/levels';

@Component({
  selector: 'app-job-table',
  imports: [TableModule],
  templateUrl: './job-table.html',
  styleUrl: './job-table.css',
})
export class JobTable {
  readonly rows = input.required<JobRow[]>();
  readonly selectedId = input<number | null>(null);
  readonly emptyText = input('No jobs in this list right now. Pick another list above.');
  readonly rowOpen = output<Job>();
  readonly doneChange = output<{ job: Job; done: boolean }>();

  protected readonly formatDate = formatDate;
  protected readonly formatPhone = formatPhone;
  protected readonly formatPrice = formatPrice;
  protected readonly lateWeeks = LATE_AFTER_DAYS / 7;
  protected readonly veryLateDays = VERY_LATE_AFTER_DAYS;
  protected readonly dueSoonDays = DUE_SOON_WITHIN_DAYS;

  /** The body template's row is untyped, so the Level lookup lives here. */
  protected levelText(row: JobRow): string {
    return row.level ? LEVEL_LABEL[row.level] : 'Done';
  }

  /** The checkbox only reflects saved state; it flips when the store reloads. */
  protected toggleDone(event: Event, job: JobRow): void {
    event.preventDefault();
    event.stopPropagation();
    this.doneChange.emit({ job, done: job.status !== 'done' });
  }
}
