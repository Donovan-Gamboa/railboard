import { Component, computed, input, output } from '@angular/core';
import { TableModule } from '@openng/optimus-ui/table';
import { Column, resolveColumns } from '../jobs/columns';
import { customText } from '../jobs/custom-fields';
import { formatDate, formatPhone, formatPrice } from '../jobs/format';
import { Job, JobRow } from '../jobs/job';
import { LATE_AFTER_DAYS, LEVEL_LABEL, VERY_LATE_AFTER_DAYS } from '../jobs/levels';

/** Windows counts two clicks within half a second as a double-click. */
export const DOUBLE_CLICK_MS = 500;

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
  /** Every column in Dad's order; the table shows the ticked ones. Default: the usual layout. */
  readonly columns = input<Column[]>(resolveColumns([], []));
  protected readonly shown = computed(() => this.columns().filter((c) => c.shown));
  /** For the small phone and address lines under the name. */
  protected readonly shownKeys = computed(() => new Set(this.shown().map((c) => c.key)));
  protected readonly customText = customText;
  readonly rowOpen = output<Job>();
  readonly doneChange = output<{ job: Job; done: boolean }>();

  protected readonly formatDate = formatDate;
  protected readonly formatPhone = formatPhone;
  protected readonly formatPrice = formatPrice;
  protected readonly lateDays = LATE_AFTER_DAYS;
  protected readonly veryLateDays = VERY_LATE_AFTER_DAYS;

  /** An open job with no level has a production date that cannot be read (see toRows). */
  protected readonly checkDate = 'Check the date';
  /** The legend explains that label only while a job shows it. */
  protected readonly dateUnread = computed(() => this.rows().some((r) => r.status === 'open' && !r.level));

  /** The body template's row is untyped, so the Level lookup lives here. */
  protected levelText(row: JobRow): string {
    if (row.level) return LEVEL_LABEL[row.level];
    return row.status === 'done' ? 'Done' : this.checkDate;
  }

  /** When each job's Done box was last ticked, by job id. */
  private readonly lastDoneClick = new Map<number, number>();
  /** When a Done box, on any job, was last ticked. */
  private lastTick = -DOUBLE_CLICK_MS;

  /** The checkbox only reflects saved state; it flips when the store reloads. */
  protected toggleDone(event: Event, job: JobRow): void {
    event.preventDefault();
    event.stopPropagation();
    const now = performance.now();
    // The first tick takes the row out of the list and the next job slides under the pointer:
    // the second half of a double-click must not tick that one too. The browser counts the clicks (Space counts as none),
    // so Space on the next job and a separate click on another job still go through. The clock caps it at half a second:
    // Windows can be set to count a slower pair as a double-click, and a click that late is meant.
    if ((event as MouseEvent).detail > 1 && now - this.lastTick < DOUBLE_CLICK_MS) return;
    // A second click or Space on the same job within half a second is one tick, not a tick and an untick.
    if (now - (this.lastDoneClick.get(job.id) ?? -DOUBLE_CLICK_MS) < DOUBLE_CLICK_MS) return;
    this.lastDoneClick.set(job.id, now);
    this.lastTick = now;
    this.doneChange.emit({ job, done: job.status !== 'done' });
  }
}
