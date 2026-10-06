import { Component, ElementRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, FormRecord, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { CheckboxModule } from '@openng/optimus-ui/checkbox';
import { DatePickerModule } from '@openng/optimus-ui/datepicker';
import { InputNumberModule } from '@openng/optimus-ui/inputnumber';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { BusyFocus } from '../busy-focus';
import { Desktop } from '../desktop';
import { focusAfterDialog } from '../dialog-focus';
import { CustomField } from '../jobs/custom-fields';
import { parseUsDate } from '../jobs/dates';
import { FieldsStore } from '../jobs/fields.store';
import { formatDate } from '../jobs/format';
import { Job } from '../jobs/job';
import { DuplicateJobNumberError } from '../jobs/job-db';
import { JobsStore } from '../jobs/jobs.store';
import { errorToast } from '../toasts';
import { Attachments } from './attachments';
import { CustomFormValue, emptyFormValue, fromCustomForm, notBlank, realDate, toCustomForm, toDraft, toFormValue } from './job-form';

type DateField = 'signOffDate' | 'productionDate';

@Component({
  selector: 'app-job-panel',
  imports: [ReactiveFormsModule, BusyFocus, ButtonModule, CheckboxModule, DatePickerModule, InputNumberModule, InputTextModule, TextareaModule, Attachments],
  templateUrl: './job-panel.html',
  styleUrl: './job-panel.css',
  host: { '(keydown.escape)': 'onEscape($event)' },
})
export class JobPanel {
  private readonly store = inject(JobsStore);
  private readonly confirmation = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  private readonly desktop = inject(Desktop);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly job = input<Job | null>(null);
  readonly saved = output<string>();
  readonly deleted = output<string>();
  readonly closed = output<void>();

  protected readonly saving = signal(false);
  protected readonly formatDate = formatDate;
  private readonly fields = inject(FieldsStore);
  /** The fields the template shows; set only after their controls exist. */
  protected readonly customFields = signal<CustomField[]>([]);
  protected readonly custom = new FormRecord<FormControl<CustomFormValue>>({});
  protected readonly form = new FormGroup({
    jobNumber: new FormControl('', { nonNullable: true, validators: notBlank }),
    name: new FormControl('', { nonNullable: true, validators: notBlank }),
    phone: new FormControl('', { nonNullable: true }),
    address: new FormControl('', { nonNullable: true }),
    signOffDate: new FormControl<Date | null>(null, realDate),
    productionDate: new FormControl<Date | null>(null, [Validators.required, realDate]),
    price: new FormControl<number | null>(null, Validators.min(0)),
    notes: new FormControl('', { nonNullable: true }),
    custom: this.custom,
  });

  constructor() {
    // Fields first: the reset below needs a control for every field.
    effect(() => {
      // In the order of the Columns list, ticked or not (spec §4).
      const fields = this.fields.columns().flatMap((c) => (c.field ? [c.field] : []));
      const stored = untracked(this.job)?.custom ?? {};
      for (const key of Object.keys(this.custom.controls)) {
        if (!fields.some((f) => String(f.id) === key)) this.custom.removeControl(key, { emitEvent: false });
      }
      for (const f of fields) {
        const key = String(f.id);
        if (this.custom.contains(key)) continue;
        const control = new FormControl<CustomFormValue>(toCustomForm([f], stored)[key], f.type === 'date' ? realDate : null);
        this.custom.addControl(key, control, { emitEvent: false });
      }
      this.customFields.set(fields);
    });
    effect(() => {
      const job = this.job();
      this.form.reset({ ...(job ? toFormValue(job) : emptyFormValue()), custom: toCustomForm(untracked(this.fields.fields), job?.custom ?? {}) });
    });
  }

  /** Add Job (or the open row) clicked again: point at the form so the click visibly did something. */
  bringToFront(): void {
    const root = this.host.nativeElement;
    const empty = (['jobNumber', 'name'] as const).find((n) => !this.form.controls[n].value.trim()) ?? 'jobNumber';
    this.focusField(empty);
    const accent = getComputedStyle(root).getPropertyValue('--rb-accent');
    root.querySelector('.panel')?.animate?.( // jsdom has no animate()
      [{ boxShadow: `inset 0 0 0 4px ${accent}` }, { boxShadow: 'inset 0 0 0 4px transparent' }],
      { duration: 1200, easing: 'ease-out' },
    );
  }

  /** Resolves true when it's safe to close or switch jobs. */
  canLeave(): Promise<boolean> {
    if (!this.form.dirty) return Promise.resolve(true);
    const back = document.activeElement as HTMLElement | null;
    return new Promise((resolve) =>
      this.confirmation.confirm({
        header: 'Unsaved changes',
        message: 'You changed this job but did not save. Discard your changes?',
        icon: 'pi pi-exclamation-triangle',
        acceptButtonProps: { label: 'Discard changes', severity: 'danger' },
        rejectButtonProps: { label: 'Keep editing', severity: 'secondary', outlined: true },
        accept: () => resolve(true),
        reject: () => {
          resolve(false);
          focusAfterDialog(() => back?.focus()); // Keep editing: back to the field you were in
        },
      }),
    );
  }

  protected invalid(name: 'jobNumber' | 'name'): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || c.dirty);
  }

  /** Runs before the datepicker would blank text it can't parse (it needs a 4-digit year). */
  protected readDate(name: DateField, event: Event): void {
    this.applyDate(this.form.controls[name], (event.target as HTMLInputElement).value);
  }

  protected readCustomDate(id: number, event: Event): void {
    this.applyDate(this.custom.controls[id], (event.target as HTMLInputElement).value);
  }

  protected customDateError(id: number): string | null {
    const c = this.custom.controls[id];
    return c?.touched && c.hasError('date') ? 'Type the date like 09/20/2026.' : null;
  }

  private applyDate(control: AbstractControl, text: string): void {
    const parsed = parseUsDate(text);
    if (parsed === 'invalid') control.setErrors({ date: true });
    else control.setValue(parsed);
  }

  protected dateError(name: DateField): string | null {
    const c = this.form.controls[name];
    if (!c.touched) return null; // not while typing: half a date is not an error yet
    if (c.hasError('date')) return 'Type the date like 09/20/2026.';
    if (c.hasError('required')) return 'Production date is required.';
    return null;
  }

  protected async save(): Promise<void> {
    // Enter submits without a blur, so read what's typed in each date field here too.
    for (const name of ['signOffDate', 'productionDate'] as const) {
      const input = this.host.nativeElement.querySelector<HTMLInputElement>(`#${name}`);
      if (input) this.applyDate(this.form.controls[name], input.value);
    }
    for (const f of this.customFields().filter((f) => f.type === 'date')) {
      const input = this.host.nativeElement.querySelector<HTMLInputElement>(`#custom-${f.id}`);
      if (input) this.applyDate(this.custom.controls[f.id], input.value);
    }
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      const first = (['jobNumber', 'name', 'signOffDate', 'productionDate', 'price'] as const).find((n) => this.form.controls[n].invalid);
      const badCustom = this.customFields().find((f) => this.custom.controls[f.id]?.invalid);
      if (first) this.focusField(first);
      else if (badCustom) this.focusField(`custom-${badCustom.id}`);
      return; // the submit event itself re-renders the error messages
    }
    this.saving.set(true); // signal writes re-render after the await (zoneless)
    try {
      const { custom, ...value } = this.form.getRawValue();
      // Fields that could not be loaded are not on the form: the job keeps what it had instead of losing it.
      const draft = toDraft(value, this.fields.loaded() ? fromCustomForm(this.customFields(), custom) : (this.job()?.custom ?? {}));
      await this.store.save(draft, this.job()?.id ?? null);
      this.form.markAsPristine();
      this.saved.emit(draft.jobNumber);
    } catch (e) {
      if (e instanceof DuplicateJobNumberError) {
        this.form.controls.jobNumber.setErrors({ duplicate: e.message });
        this.focusField('jobNumber');
      } else this.messages.add(errorToast('Could not save the job', e));
    } finally {
      this.saving.set(false);
    }
  }

  protected onEscape(event: Event): void {
    if (event.defaultPrevented) return; // a calendar or dialog inside already used this Escape
    event.preventDefault();
    this.cancel();
  }

  private focusField(id: string): void {
    this.host.nativeElement.querySelector<HTMLElement>(`#${id}`)?.focus();
  }

  async cancel(): Promise<void> {
    if (await this.canLeave()) {
      this.form.markAsPristine();
      this.closed.emit();
    }
  }

  protected askDelete(): void {
    const job = this.job();
    if (!job) return;
    this.confirmation.confirm({
      header: 'Delete job?',
      message: `Delete job ${job.jobNumber} – ${job.name}? This can't be undone.`,
      icon: 'pi pi-trash',
      acceptButtonProps: { label: 'Delete', severity: 'danger' },
      rejectButtonProps: { label: 'Keep', severity: 'secondary', outlined: true },
      accept: async () => {
        try {
          await this.store.remove(job);
          this.form.markAsPristine();
          this.deleted.emit(job.jobNumber);
        } catch (e) {
          this.messages.add(errorToast('Could not delete the job', e));
        }
      },
    });
  }

  protected openMaps(): void {
    const address = this.form.controls.address.value.trim();
    if (!address) return;
    this.desktop
      .openUrl(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`)
      .catch((e) => this.messages.add(errorToast('Could not open Maps', e, false)));
  }
}
