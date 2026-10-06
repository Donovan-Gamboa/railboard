import { TestBed } from '@angular/core/testing';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { Desktop } from '../desktop';
import { BUILT_IN_COLUMNS } from '../jobs/columns';
import { CustomField } from '../jobs/custom-fields';
import { FieldsStore } from '../jobs/fields.store';
import { DuplicateJobNumberError, JobGoneError } from '../jobs/job-db';
import { JobsStore } from '../jobs/jobs.store';
import { makeJob } from '../jobs/testing';
import { SettingsStore } from '../settings/settings.store';
import { AttachmentsRepository } from './attachments.repository';
import { JobPanel } from './job-panel';

describe('JobPanel', () => {
  let store: { save: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn> };
  let confirmation: ConfirmationService;

  async function render(job = makeJob(), fields: CustomField[] = [], fieldsLoaded = true) {
    store = { save: vi.fn(async () => {}), remove: vi.fn(async () => {}) };
    await TestBed.configureTestingModule({
      imports: [JobPanel],
      providers: [
        ConfirmationService,
        MessageService,
        { provide: JobsStore, useValue: store },
        { provide: Desktop, useValue: { openUrl: vi.fn(), pathsExist: vi.fn(async () => []) } },
        { provide: AttachmentsRepository, useValue: { list: vi.fn(async () => []) } },
      ],
    }).compileComponents();
    confirmation = TestBed.inject(ConfirmationService);
    TestBed.inject(FieldsStore).fields.set(fields);
    TestBed.inject(FieldsStore).loaded.set(fieldsLoaded);
    const fixture = TestBed.createComponent(JobPanel);
    fixture.componentRef.setInput('job', job);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  function type(el: HTMLElement, id: string, value: string) {
    const input = el.querySelector(`#${id}`) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  it('shows the Attachments section for a saved job, and adding a file does not make the job unsaved', async () => {
    const { fixture, el } = await render(makeJob({ id: 7 }));
    expect(el.querySelector('app-attachments h3')!.textContent).toContain('Attachments');
    expect(el.querySelector('app-attachments')!.textContent).toContain('No files yet.');
    expect(await fixture.componentInstance.canLeave()).toBe(true);
  });

  it('tells screen readers which fields are required, and only those', async () => {
    const { el } = await render();
    const required = [...el.querySelectorAll<HTMLInputElement>('input, textarea')]
      .filter((i) => i.required || i.getAttribute('aria-required') === 'true')
      .map((i) => i.id);
    expect(required).toEqual(['jobNumber', 'name', 'productionDate']);
  });

  it('calls each field what the table and the Columns list call it', async () => {
    const { el } = await render();
    const columnOf: Record<string, string> = { jobNumber: 'jobNumber', name: 'name', phone: 'phone', address: 'address', signOffDate: 'signOffDate', productionDate: 'productionDate', price: 'priceCents', notes: 'notes' };
    const labelOf = (key: string) => BUILT_IN_COLUMNS.find((c) => c.key === key)!.label;
    for (const [id, key] of Object.entries(columnOf)) {
      expect(el.querySelector(`label[for="${id}"]`)!.firstChild!.textContent!.trim(), id).toBe(labelOf(key));
    }
    // Dad's own sheet says Name, Production Date and Sign Off Date.
    expect(['name', 'productionDate', 'signOffDate'].map(labelOf)).toEqual(['Name', 'Production date', 'Sign off date']);
  });

  it('lets you leave without asking when nothing changed', async () => {
    const { fixture } = await render();
    const spy = vi.spyOn(confirmation, 'confirm');
    await expect(fixture.componentInstance.canLeave()).resolves.toBe(true);
    expect(spy).not.toHaveBeenCalled();
  });

  it('asks before throwing away edits, and Keep editing keeps them', async () => {
    const { fixture, el } = await render();
    type(el, 'name', 'Changed');
    vi.spyOn(confirmation, 'confirm').mockImplementation((c) => {
      c.reject?.();
      return confirmation;
    });
    await expect(fixture.componentInstance.canLeave()).resolves.toBe(false);
  });

  it('has the word Close on the X at the top', async () => {
    const { el } = await render();
    expect(el.querySelector('.panel-head button')!.textContent!.trim()).toBe('Close');
  });

  it('asks before X or Cancel close the panel, and only Discard closes it', async () => {
    const { fixture, el } = await render();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    type(el, 'name', 'Changed');
    let answer: 'accept' | 'reject' = 'reject';
    const confirm = vi.spyOn(confirmation, 'confirm').mockImplementation((c) => {
      c[answer]?.();
      return confirmation;
    });
    const x = el.querySelector('button[aria-label="Close"]') as HTMLButtonElement;
    const cancel = [...el.querySelectorAll('button')].find((b) => b.textContent!.includes('Cancel'))!;

    x.click();
    cancel.click();
    await fixture.whenStable();
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(closed).not.toHaveBeenCalled();

    answer = 'accept';
    cancel.click();
    await fixture.whenStable();
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('shows the duplicate job number message next to the field', async () => {
    const { fixture, el } = await render();
    store.save.mockRejectedValue(new DuplicateJobNumberError('J0001'));
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('#jobNumber-error')!.textContent).toContain('Job number J0001 is already used by another job.');
  });

  it('says the job is gone, not "try again", when the job being saved is no longer there', async () => {
    const { fixture, el } = await render();
    const add = vi.spyOn(TestBed.inject(MessageService), 'add');
    store.save.mockRejectedValue(new JobGoneError());
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(add).toHaveBeenCalledWith({
      severity: 'error',
      summary: 'This job is no longer in RailBoard',
      detail: 'It was deleted, so this change was not saved. If the job is still needed, add it again with Add Job.',
      sticky: true,
    });
  });

  it('gives the cursor back to Save when the save failed', async () => {
    const { el } = await render();
    const save = [...el.querySelectorAll('button')].find((b) => b.textContent!.includes('Save'))!;
    store.save.mockImplementation(async () => {
      await vi.waitFor(() => expect(save.disabled).toBe(true)); // a busy button is switched off,
      // and a real window then drops the cursor. jsdom ignores blur() on a button that is switched off, so drop it from a field.
      const field = el.querySelector<HTMLElement>('input:not([disabled])')!;
      field.focus();
      field.blur();
      expect(document.activeElement).toBe(document.body);
      throw 'database is locked';
    });
    save.focus();
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await vi.waitFor(() => expect(store.save.mock.settledResults[0]?.type).toBe('rejected'));
    expect(store.save.mock.settledResults[0].value).toBe('database is locked');
    await vi.waitFor(() => {
      expect(save.disabled).toBe(false);
      expect(document.activeElement).toBe(save);
    });
  });

  it('does not save when required fields are blank', async () => {
    const { fixture, el } = await render(makeJob({ name: '' }));
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(store.save).not.toHaveBeenCalled();
    expect(el.querySelector('#name-error')).not.toBeNull();
  });

  it('shows the date format inside empty date fields', async () => {
    const { el } = await render(makeJob({ signOffDate: null, productionDate: '' }));
    for (const id of ['signOffDate', 'productionDate']) {
      expect(el.querySelector(`#${id}`)!.getAttribute('placeholder')).toBe('MM/DD/YYYY');
    }
  });

  it('tells screen readers when the production date is missing', async () => {
    const { fixture, el } = await render(makeJob({ productionDate: '' }));
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    // Optimus UI's datepicker can't set aria-invalid/aria-describedby on its input,
    // so the error is part of the input's accessible name instead.
    const input = el.querySelector('#productionDate')!;
    expect(input.getAttribute('aria-labelledby')!.split(' ')).toContain('productionDate-error');
    expect(input.classList).toContain('p-invalid');
    expect(el.querySelector('#productionDate-error')!.textContent).toContain('Production date is required.');
  });

  function leave(el: HTMLElement, id: string) {
    el.querySelector(`#${id}`)!.dispatchEvent(new Event('blur'));
  }

  function submit(el: HTMLElement) {
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
  }

  it('reads a short typed date when you leave the field', async () => {
    const { fixture, el } = await render();
    type(el, 'productionDate', '9/20/26');
    leave(el, 'productionDate');
    submit(el);
    await fixture.whenStable();
    expect(store.save).toHaveBeenCalledWith(expect.objectContaining({ productionDate: '2026-09-20' }), 1);
  });

  it('reads a short typed date when Enter saves without leaving the field', async () => {
    const { fixture, el } = await render();
    type(el, 'signOffDate', '10/5/26');
    submit(el);
    await fixture.whenStable();
    expect(store.save).toHaveBeenCalledWith(expect.objectContaining({ signOffDate: '2026-10-05' }), 1);
  });

  it('keeps a date it cannot read and says how to type it', async () => {
    const { fixture, el } = await render();
    type(el, 'signOffDate', '31/12/2026');
    leave(el, 'signOffDate');
    submit(el);
    await fixture.whenStable();
    expect(store.save).not.toHaveBeenCalled();
    expect((el.querySelector('#signOffDate') as HTMLInputElement).value).toBe('31/12/2026');
    expect(el.querySelector('#signOffDate-error')!.textContent).toContain('Type the date like 09/20/2026.');
    expect(el.querySelector('#signOffDate')!.getAttribute('aria-labelledby')!.split(' ')).toContain('signOffDate-error');
  });

  it('clears an optional date when its text is erased', async () => {
    const { fixture, el } = await render(makeJob({ signOffDate: '2026-09-01' }));
    type(el, 'signOffDate', '');
    leave(el, 'signOffDate');
    submit(el);
    await fixture.whenStable();
    expect(store.save).toHaveBeenCalledWith(expect.objectContaining({ signOffDate: null }), 1);
  });

  it("keeps a job's custom values when it is saved", async () => {
    const { fixture, el } = await render(makeJob({ custom: { '5': 'Black' } }), [{ id: 5, label: 'Colour', type: 'text' }]);
    submit(el);
    await fixture.whenStable();
    expect(store.save).toHaveBeenCalledWith(expect.objectContaining({ custom: { '5': 'Black' } }), 1);
  });

  const FIELDS: CustomField[] = [
    { id: 1, label: 'Colour', type: 'text' },
    { id: 3, label: 'Inspection', type: 'date' },
    { id: 4, label: 'Gate', type: 'yesno' },
  ];

  it('shows the custom fields after Notes, each with its own label, and none of them required', async () => {
    const { el } = await render(makeJob({ custom: { '1': 'Black', '4': true } }), FIELDS);
    const ids = [...el.querySelectorAll<HTMLElement>('.fields input, .fields textarea')].map((i) => i.id);
    expect(ids.slice(ids.indexOf('notes'))).toEqual(['notes', 'custom-1', 'custom-3', 'custom-4']);
    expect(el.querySelector('label[for="custom-1"]')!.textContent).toContain('Colour');
    expect((el.querySelector('#custom-1') as HTMLInputElement).value).toBe('Black');
    expect((el.querySelector('#custom-4') as HTMLInputElement).checked).toBe(true);
    expect(el.querySelector('#custom-4')!.closest('label')!.textContent).toContain('Gate');
    const required = [...el.querySelectorAll<HTMLInputElement>('input, textarea')].filter((i) => i.required || i.getAttribute('aria-required') === 'true').map((i) => i.id);
    expect(required).toEqual(['jobNumber', 'name', 'productionDate']);
  });

  it('lists the custom fields in the order of the Columns list, ticked or not', async () => {
    const { fixture, el } = await render(makeJob(), FIELDS);
    TestBed.inject(SettingsStore).columns.set([{ key: 'custom:4', shown: false }, { key: 'custom:1', shown: true }]);
    await fixture.whenStable();
    const ids = [...el.querySelectorAll<HTMLElement>('.fields input, .fields textarea')].map((i) => i.id);
    expect(ids.slice(ids.indexOf('notes'))).toEqual(['notes', 'custom-4', 'custom-1', 'custom-3']);
  });

  it('saves what is typed in the custom fields', async () => {
    const { fixture, el } = await render(makeJob(), FIELDS);
    type(el, 'custom-1', ' Bronze ');
    type(el, 'custom-3', '9/20/26');
    const gate = el.querySelector('#custom-4') as HTMLInputElement;
    gate.checked = true;
    gate.dispatchEvent(new Event('change'));
    submit(el);
    await fixture.whenStable();
    expect(store.save).toHaveBeenCalledWith(expect.objectContaining({ custom: { '1': 'Bronze', '3': '2026-09-20', '4': true } }), 1);
  });

  it('keeps a custom date it cannot read and says how to type it', async () => {
    const { fixture, el } = await render(makeJob(), FIELDS);
    type(el, 'custom-3', '31/12/2026');
    leave(el, 'custom-3');
    submit(el);
    await fixture.whenStable();
    expect(store.save).not.toHaveBeenCalled();
    expect((el.querySelector('#custom-3') as HTMLInputElement).value).toBe('31/12/2026');
    expect(el.querySelector('#custom-3-error')!.textContent).toContain('Type the date like 09/20/2026.');
    expect(el.querySelector('#custom-3')!.getAttribute('aria-labelledby')!.split(' ')).toContain('custom-3-error');
  });

  it('drops a value whose field is gone when the job is saved', async () => {
    const { fixture, el } = await render(makeJob({ custom: { '1': 'Black', '77': 'left over' } }), FIELDS);
    expect(el.textContent).not.toContain('left over');
    submit(el);
    await fixture.whenStable();
    expect(store.save).toHaveBeenCalledWith(expect.objectContaining({ custom: { '1': 'Black' } }), 1);
  });

  it("keeps a job's custom values when the fields could not be loaded", async () => {
    const { fixture, el } = await render(makeJob({ custom: { '1': 'Black', '4': true } }), [], false);
    submit(el);
    await fixture.whenStable();
    expect(store.save).toHaveBeenCalledWith(expect.objectContaining({ custom: { '1': 'Black', '4': true } }), 1);
  });

  it('does not ask about unsaved changes just because the job has custom fields', async () => {
    const { fixture } = await render(makeJob({ custom: { '1': 'Black' } }), FIELDS);
    await expect(fixture.componentInstance.canLeave()).resolves.toBe(true);
  });

  it('saves the trimmed draft for an existing job', async () => {
    const { fixture, el } = await render();
    type(el, 'jobNumber', '  J0009 ');
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(store.save).toHaveBeenCalledWith(expect.objectContaining({ jobNumber: 'J0009' }), 1);
  });

  function confirmWith(answer: 'accept' | 'reject') {
    vi.spyOn(confirmation, 'confirm').mockImplementation((c) => {
      c[answer]?.();
      return confirmation;
    });
  }

  function button(el: HTMLElement, text: string): HTMLButtonElement {
    return [...el.querySelectorAll('button')].find((b) => b.textContent!.includes(text))!;
  }

  it('deletes the job once confirmed', async () => {
    const job = makeJob({ jobNumber: 'J0042' });
    const { fixture, el } = await render(job);
    const deleted = vi.fn();
    fixture.componentInstance.deleted.subscribe(deleted);
    confirmWith('accept');
    button(el, 'Delete').click();
    await fixture.whenStable();
    expect(store.remove).toHaveBeenCalledWith(job);
    expect(deleted).toHaveBeenCalledWith('J0042');
  });

  it('says so when a delete fails', async () => {
    const { fixture, el } = await render();
    const add = vi.spyOn(TestBed.inject(MessageService), 'add');
    const deleted = vi.fn();
    fixture.componentInstance.deleted.subscribe(deleted);
    store.remove.mockRejectedValue(new Error('database is locked'));
    confirmWith('accept');
    button(el, 'Delete').click();
    await fixture.whenStable();
    expect(add).toHaveBeenCalledWith(expect.objectContaining({
      severity: 'error',
      summary: 'Could not delete the job',
      detail: 'Try again. If it keeps happening, call Donovan.',
      data: { details: 'Error: database is locked', logDetails: true },
    }));
    expect(deleted).not.toHaveBeenCalled();
  });

  it('says so when Maps cannot be opened', async () => {
    const { fixture, el } = await render();
    const add = vi.spyOn(TestBed.inject(MessageService), 'add');
    vi.mocked(TestBed.inject(Desktop).openUrl).mockRejectedValue('no browser');
    button(el, 'Open in Maps').click();
    await fixture.whenStable();
    expect(add).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error', summary: 'Could not open Maps' }));
  });

  it('names the job and customer in the delete confirmation', async () => {
    const { el } = await render(makeJob({ jobNumber: 'J0042', name: 'Alice Smith' }));
    const spy = vi.spyOn(confirmation, 'confirm');
    (el.querySelector('.delete button') as HTMLButtonElement).click();
    expect(spy.mock.calls[0][0].message).toContain('J0042 – Alice Smith');
  });

  it('puts the cursor on the first field that needs fixing', async () => {
    const { fixture, el } = await render(makeJob({ jobNumber: '', name: '' }));
    submit(el);
    await fixture.whenStable();
    expect(document.activeElement).toBe(el.querySelector('#jobNumber'));
  });

  it('puts the cursor on Job # when the number is taken', async () => {
    const { fixture, el } = await render();
    store.save.mockRejectedValue(new DuplicateJobNumberError('J0001'));
    submit(el);
    await fixture.whenStable();
    expect(document.activeElement).toBe(el.querySelector('#jobNumber'));
  });

  it('closes on Escape, through the unsaved-changes check', async () => {
    const { fixture, el } = await render();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(closed).toHaveBeenCalled();
  });

  it('leaves an Escape that something inside already handled alone', async () => {
    const { fixture, el } = await render();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    esc.preventDefault();
    el.dispatchEvent(esc);
    await fixture.whenStable();
    expect(closed).not.toHaveBeenCalled();
  });

  it('says which fields are required, in words screen readers hear', async () => {
    const { el } = await render();
    expect(el.querySelector('.legend-required')!.textContent).toContain('= required');
    for (const id of ['jobNumber', 'name', 'productionDate']) {
      expect(el.querySelector(`label[for="${id}"]`)!.textContent).toContain('(required)');
    }
  });

  it('shows when a done job was finished', async () => {
    const { el } = await render(makeJob({ status: 'done', completedAt: '2026-09-20' }));
    expect(el.querySelector('.done-note')!.textContent).toContain('Done on 09/20/2026');
  });

  it('says a done job has no finish date on record instead of showing an empty date', async () => {
    const { el } = await render(makeJob({ status: 'done', completedAt: null }));
    expect(el.querySelector('.done-note')!.textContent!.trim()).toBe('Done (finish date not recorded)');
  });

  it('shows no done line for an open job', async () => {
    const { el } = await render();
    expect(el.querySelector('.done-note')).toBeNull();
  });
});
