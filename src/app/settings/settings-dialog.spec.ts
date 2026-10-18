import { TestBed } from '@angular/core/testing';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import * as XLSX from 'xlsx';
import { BackupResult, Desktop } from '../desktop';
import { ImportJob } from '../import/old-jobs';
import { ColumnChoice } from '../jobs/columns';
import { CustomField, FieldType } from '../jobs/custom-fields';
import { CustomFieldsRepository, FieldHalfRemovedError } from '../jobs/custom-fields.repository';
import { FieldsStore } from '../jobs/fields.store';
import { JobsRepository } from '../jobs/jobs.repository';
import { JobsStore } from '../jobs/jobs.store';
import { makeJob } from '../jobs/testing';
import { SettingsDialog } from './settings-dialog';
import { SettingsRepository } from './settings.repository';
import { SettingsStore } from './settings.store';

const HEAD = ['Sign Off Date', 'Name', 'Phone Number', 'Location', 'Production Date', 'Price', 'Notes', 'Job Number', 'Status'];
const GOOD = [
  HEAD,
  [null, 'Ann Lee', '9085551234', '1 Elm St', '2026-09-10', 2400, '', 50001, 'Not Done'],
  [null, 'Bo Diaz', '', '', '2026-09-11', 'cc 900', '', 'J1', 'Done'],
  [null, 'Cy Ek', '', '', '2026-09-12', null, '', null, 'Not Done'],
  [null, 'Di Fox', '', '', 'soon', null, '', 50004, 'Not Done'],
];

function xlsx(rows: unknown[][], name = 'jobs.xlsx'): File {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), 'Jobs');
  return new File([XLSX.write(book, { type: 'array', bookType: 'xlsx' })], name);
}

describe('SettingsDialog', () => {
  async function render(arrange: (m: { desktop: Mocks['desktop']; repo: Mocks['repo']; settingsRepo: Mocks['settingsRepo']; fieldsRepo: Mocks['fieldsRepo'] }) => void = () => {}) {
    const settingsRepo = { all: vi.fn(async (): Promise<Record<string, string>> => ({})), set: vi.fn(async (_key: string, _value: string) => {}) };
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 8, 30, 21, 0)); // 9 pm local: still the 30th
    // Already in RailBoard: the file's J1, the same except that the file says Done.
    const j1 = makeJob({ id: 1, jobNumber: 'j1', name: 'Bo Diaz', phone: '', address: '', signOffDate: null, productionDate: '2026-09-11', priceCents: 90000 });
    const repo = { list: vi.fn(async () => [j1]), importJobs: vi.fn(async (_jobs: readonly ImportJob[]) => {}) };
    const desktop = { backup: vi.fn(async (_name: string): Promise<BackupResult | null> => ({ path: 'C:\\backups\\x.db', csvFailed: false })), log: vi.fn() };
    const fieldsRepo = {
      list: vi.fn(async (): Promise<CustomField[]> => [{ id: 1, label: 'Colour', type: 'text' }]),
      add: vi.fn(async (_label: string, _type: FieldType) => {}),
      rename: vi.fn(async (_id: number, _label: string) => {}),
      countUsed: vi.fn(async (_id: number) => 0),
      remove: vi.fn(async (_id: number) => {}),
    };
    arrange({ desktop, repo, settingsRepo, fieldsRepo });
    await TestBed.configureTestingModule({
      imports: [SettingsDialog],
      providers: [MessageService, ConfirmationService, { provide: CustomFieldsRepository, useValue: fieldsRepo }, { provide: JobsRepository, useValue: repo }, { provide: Desktop, useValue: desktop }, { provide: SettingsRepository, useValue: settingsRepo }],
    }).compileComponents();
    const fixture = TestBed.createComponent(SettingsDialog);
    fixture.componentRef.setInput('visible', true);
    await TestBed.inject(JobsStore).load();
    await TestBed.inject(SettingsStore).load();
    await TestBed.inject(FieldsStore).load();
    await fixture.whenStable();
    const add = vi.spyOn(TestBed.inject(MessageService), 'add');
    const body = () => document.querySelector('.p-dialog')!.textContent!.replace(/\s+/g, ' ');
    const click = async (label: string) => {
      const button = [...document.querySelectorAll<HTMLButtonElement>('.p-dialog button')].find((b) => b.textContent!.includes(label))!;
      button.click();
      await fixture.whenStable();
    };
    const choose = async (file: File) => {
      const input = document.querySelector<HTMLInputElement>('.p-dialog input[type="file"]')!;
      Object.defineProperty(input, 'files', { value: [file], configurable: true });
      input.dispatchEvent(new Event('change'));
      // Either the preview replaces the section, or a toast says why not.
      await vi.waitFor(() => {
        if (!add.mock.calls.length) expect(body()).not.toContain('Pick the jobs.xlsx file');
      });
      await fixture.whenStable();
    };
    return { fixture, repo, desktop, settingsRepo, fieldsRepo, add, body, click, choose };
  }

  type Mocks = Awaited<ReturnType<typeof render>>;

  afterEach(() => {
    vi.useRealTimers();
    document.querySelectorAll('.p-dialog-mask').forEach((n) => n.remove());
    document.documentElement.style.removeProperty('font-size');
    localStorage.clear();
  });

  it('offers three labelled text sizes and applies one the moment it is picked', async () => {
    const { settingsRepo } = await render();
    const radios = [...document.querySelectorAll<HTMLInputElement>('.p-dialog input[name="text-size"]')];
    expect(radios.map((r) => r.labels![0].textContent!.trim())).toEqual(['Normal', 'Large', 'Extra large']);
    expect(radios[0].checked).toBe(true);
    radios[2].click();
    await vi.waitFor(() => expect(settingsRepo.set).toHaveBeenCalledWith('textSize', 'extra-large'));
    expect(document.documentElement.style.fontSize).toBe('20px');
  });

  it('puts the dot back on the saved text size when the new one cannot be saved', async () => {
    const { settingsRepo, add, fixture } = await render();
    settingsRepo.set.mockRejectedValue('database is locked');
    const radios = () => [...document.querySelectorAll<HTMLInputElement>('.p-dialog input[name="text-size"]')];
    radios()[2].click();
    await vi.waitFor(() => expect(add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Could not save the text size' })));
    await fixture.whenStable();
    expect(document.documentElement.style.fontSize).toBe('16px');
    expect(radios().map((r) => r.checked)).toEqual([true, false, false]);
  });

  describe('opened after a launch where the settings could not be read', () => {
    const reopen = async ({ fixture }: Mocks) => {
      fixture.componentRef.setInput('visible', false);
      await fixture.whenStable();
      TestBed.inject(SettingsStore).loaded.set(false);
      TestBed.inject(SettingsStore).bossEmail.set('');
      fixture.componentRef.setInput('visible', true);
      await fixture.whenStable();
    };
    const email = () => document.querySelector<HTMLInputElement>('.p-dialog #boss-email')!;

    it('reads them again, so the saved email shows', async () => {
      const m = await render();
      m.settingsRepo.all.mockResolvedValue({ bossEmail: 'boss@example.com' });
      await reopen(m);
      await vi.waitFor(() => expect(email().value).toBe('boss@example.com'));
      expect(m.body()).not.toContain('could not be read');
      expect(m.add).not.toHaveBeenCalled();
    });

    it('says the page shows the usual settings when they still cannot be read, and an empty Save email removes nothing', async () => {
      const m = await render();
      m.settingsRepo.all.mockRejectedValue('database is locked');
      await reopen(m);
      await vi.waitFor(() => expect(m.desktop.log).toHaveBeenCalledWith('error', 'Could not load your settings: database is locked'));
      await m.fixture.whenStable();
      // The launch message and the line below already say it: opening Settings again adds nothing to dismiss.
      await reopen(m);
      await reopen(m);
      expect(m.settingsRepo.all).toHaveBeenCalledTimes(4);
      expect(m.add).not.toHaveBeenCalled();
      expect(m.body()).toContain('Your saved settings could not be read, so this page shows the usual ones. Close RailBoard and open it again.');
      await m.click('Save email');
      expect(m.settingsRepo.set).not.toHaveBeenCalled();
      expect(m.body()).not.toContain('Email removed.');
    });
  });

  it('shows what an import will do before writing anything', async () => {
    const { body, choose, repo, desktop } = await render();
    await choose(xlsx(GOOD));
    expect(body()).toContain('Import from jobs.xlsx');
    expect(document.activeElement?.id).toBe('import-preview-title');
    expect(body()).toContain('2 jobs to add. 1 already in RailBoard (they will not be changed).');
    expect(body()).toContain('Different in the file (1)');
    expect(body()).toContain('Job j1, Bo Diaz: Status is "Done" in the file and "Not done" in RailBoard');
    expect(body()).toContain('Check these after importing (1)');
    expect(body()).toContain('Row 4: Cy Ek, no job number; imported as OLD-4');
    expect(body()).toContain('Not imported (1)');
    expect(body()).toContain('Row 5: Di Fox, production date "soon" can\'t be read');
    expect(body()).not.toContain('cc');
    expect(repo.importJobs).not.toHaveBeenCalled();
    expect(desktop.backup).not.toHaveBeenCalled();
  });

  it('backs up, then imports only the jobs RailBoard does not have, then says what happened and closes', async () => {
    const { fixture, click, choose, repo, desktop, add } = await render();
    await choose(xlsx(GOOD));
    await click('Import 2 jobs');
    await vi.waitFor(() => expect(add).toHaveBeenCalled());
    expect(desktop.backup).toHaveBeenCalledWith('railboard-2026-09-30-before-import.db');
    expect(desktop.backup.mock.invocationCallOrder[0]).toBeLessThan(repo.importJobs.mock.invocationCallOrder[0]);
    expect(repo.importJobs.mock.calls[0][0].map((j: ImportJob) => j.draft.jobNumber)).toEqual(['50001', 'OLD-4']);
    expect(add).toHaveBeenLastCalledWith(expect.objectContaining({ severity: 'success', summary: 'Imported 2 jobs' }));
    expect(desktop.log).toHaveBeenCalledWith('info', 'import: 2 added, 1 already here (1 differences), 1 to check, 1 skipped, 0 merged');
    expect(fixture.componentInstance.visible()).toBe(false);
  });

  it('offers nothing to import when every job in the file is already in RailBoard', async () => {
    const { choose, body } = await render();
    await choose(xlsx([HEAD, GOOD[2]]));
    expect(body()).toContain('Every job in this file is already in RailBoard.');
    expect(body()).toContain('Different in the file (1)');
    expect([...document.querySelectorAll('.p-dialog button')].some((b) => b.textContent!.includes('Import 0'))).toBe(false);
  });

  it('imports nothing when the backup cannot be made', async () => {
    const { click, choose, repo, add, body } = await render(({ desktop }) => desktop.backup.mockRejectedValue('folder is read-only'));
    await choose(xlsx(GOOD));
    await click('Import 2 jobs');
    await vi.waitFor(() => expect(add).toHaveBeenCalled());
    expect(repo.importJobs).not.toHaveBeenCalled();
    expect(add).toHaveBeenLastCalledWith(expect.objectContaining({ severity: 'error', summary: 'Could not make the backup, so nothing was imported' }));
    expect(body()).toContain('Import from jobs.xlsx'); // still on the preview, ready to try again
  });

  it('says where the backup is when the import fails partway', async () => {
    const { click, choose, add } = await render(({ repo }) => repo.importJobs.mockRejectedValue(new Error('database is locked')));
    await choose(xlsx(GOOD));
    await click('Import 2 jobs');
    await vi.waitFor(() => expect(add).toHaveBeenCalled());
    const toast = add.mock.calls.at(-1)![0];
    expect(toast).toMatchObject({ severity: 'error', summary: 'The import did not finish', sticky: true });
    expect(toast.detail).toContain('Documents\\RailBoard Backups');
    expect(toast.data.details).toContain('database is locked');
  });

  it.each([
    ['another workbook', () => xlsx([['Name', 'Amount'], ['Ann', 5]], 'budget.xlsx')],
    ['a file that is not a workbook at all', () => new File(['hello'], 'letter.xlsx')],
    ['a picture renamed .xlsx', () => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], 'photo.xlsx')],
  ])('refuses %s in plain words and writes nothing', async (_what, file) => {
    const { choose, add, repo, desktop, body } = await render();
    await choose(file());
    expect(add).toHaveBeenLastCalledWith(expect.objectContaining({ severity: 'error', summary: 'This is not the old jobs file', detail: 'It does not hold the list of jobs, so nothing was imported. Pick the jobs.xlsx file from the old app.' }));
    expect(body()).toContain('Pick the jobs.xlsx file');
    expect(repo.importJobs).not.toHaveBeenCalled();
    expect(desktop.backup).not.toHaveBeenCalled();
  });

  it('says "1 job" when the file adds exactly one', async () => {
    const { click, choose, body, add } = await render();
    await choose(xlsx([HEAD, GOOD[1]]));
    expect(body()).toContain('1 job to add.');
    await click('Import 1 job');
    await vi.waitFor(() => expect(add).toHaveBeenLastCalledWith(expect.objectContaining({ summary: 'Imported 1 job' })));
  });

  it('says "1 repeated row was combined", not "1 repeated rows were"', async () => {
    const { choose, body } = await render();
    // The same job twice: the two rows are combined into one.
    await choose(xlsx([HEAD, GOOD[1], GOOD[1]]));
    expect(body()).toContain('1 repeated row was combined.');
    expect(body()).not.toContain('rows were');
  });

  it('shows what an email address looks like, and does not call the report weekly', async () => {
    const { body } = await render();
    expect(body()).toContain('Email Report is addressed to this email, for example name@example.com.');
    expect(body()).not.toContain('weekly');
  });

  it('turns Import off, and says why, while the jobs failed to load', async () => {
    const { fixture, body } = await render();
    const importButton = () => [...document.querySelectorAll<HTMLButtonElement>('.p-dialog button')].find((b) => b.textContent!.includes('Import from Excel'))!;
    expect(importButton().disabled).toBe(false);
    TestBed.inject(JobsStore).loadFailed.set(true);
    await fixture.whenStable();
    expect(importButton().disabled).toBe(true);
    expect(body()).toContain('Import is off because your jobs could not be loaded. Close RailBoard and open it again.');
  });

  it('has a Close button with the word on it, on every view', async () => {
    const { fixture, click } = await render();
    const close = () => [...document.querySelectorAll<HTMLButtonElement>('.p-dialog button')].find((b) => b.textContent!.trim() === 'Close');
    expect(close()).toBeDefined();
    await click('Change columns…');
    expect(close()).toBeDefined();
    close()!.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.visible()).toBe(false);
  });

  it('names the view in the title of the dialog, and does not show that name twice', async () => {
    const { click, choose } = await render();
    const title = () => document.querySelector('.p-dialog-title')!.textContent!.trim();
    expect(title()).toBe('Settings');
    await click('Change columns…');
    expect(title()).toBe('Columns and fields');
    expect(document.getElementById('columns-title')!.classList).toContain('sr-only');
    await click('Back to Settings');
    expect(title()).toBe('Settings');
    await choose(xlsx(GOOD));
    expect(title()).toBe('Import from Excel');
    await click('Cancel');
    expect(title()).toBe('Settings');
  });

  it('goes back to Settings on Cancel without importing', async () => {
    const { click, choose, repo, body } = await render();
    await choose(xlsx(GOOD));
    await click('Cancel');
    expect(body()).toContain('Pick the jobs.xlsx file');
    expect(repo.importJobs).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(document.activeElement?.closest('button')?.textContent).toContain('Import from Excel'));
  });

  describe('Back up now', () => {
    it("makes today's backup and says where it went", async () => {
      const { click, desktop, add, body } = await render();
      expect(body()).toContain('Each backup comes with a copy you can open in Excel.');
      await click('Back up now');
      await vi.waitFor(() => expect(add).toHaveBeenCalled());
      expect(desktop.backup).toHaveBeenCalledWith('railboard-2026-09-30.db');
      expect(add).toHaveBeenLastCalledWith({ severity: 'success', summary: 'Backup saved', detail: 'It is in Documents\\RailBoard Backups.' });
    });

    it('says the backup is saved and its copy for Excel is not, with what to do', async () => {
      const { click, add } = await render(({ desktop }) => desktop.backup.mockResolvedValue({ path: 'C:\\backups\\x.db', csvFailed: true }));
      await click('Back up now');
      await vi.waitFor(() => expect(add).toHaveBeenCalled());
      expect(add).toHaveBeenLastCalledWith({
        severity: 'warn',
        summary: 'Backup saved, but not the copy for Excel',
        detail: 'Your jobs are backed up in Documents\\RailBoard Backups. The copy you can open in Excel was not saved. If that copy is open in Excel, close it there, then press Back up now in Settings.',
        sticky: true,
      });
    });

    it('says so in plain words when the backup fails', async () => {
      const { click, add } = await render(({ desktop }) => desktop.backup.mockRejectedValue('disk full'));
      await click('Back up now');
      await vi.waitFor(() => expect(add).toHaveBeenCalled());
      expect(add).toHaveBeenLastCalledWith(expect.objectContaining({ severity: 'error', summary: 'Could not back up the jobs', sticky: true }));
    });

    it('gives the cursor back to the button when the backup is over', async () => {
      const { desktop } = await render();
      const buttons = [...document.querySelectorAll<HTMLButtonElement>('.p-dialog button')];
      const button = buttons.find((b) => b.textContent!.includes('Back up now'))!;
      desktop.backup.mockImplementation(async () => {
        await vi.waitFor(() => expect(button.disabled).toBe(true)); // a busy button is switched off,
        // and a real window then drops the cursor. jsdom ignores blur() on a button that is switched off, so drop it from another one.
        const other = buttons.find((b) => b !== button && !b.disabled)!;
        other.focus();
        other.blur();
        expect(document.activeElement).toBe(document.body);
        return { path: 'C:\\backups\\x.db', csvFailed: false };
      });
      button.focus();
      button.click();
      await vi.waitFor(() => expect(desktop.backup.mock.settledResults[0]?.type).toBe('fulfilled'));
      await vi.waitFor(() => {
        expect(button.disabled).toBe(false);
        expect(document.activeElement).toBe(button);
      });
    });

    it('does not claim a backup when there is no database yet', async () => {
      const { click, add } = await render(({ desktop }) => desktop.backup.mockResolvedValue(null));
      await click('Back up now');
      await vi.waitFor(() => expect(add).toHaveBeenCalled());
      expect(add).toHaveBeenLastCalledWith({ severity: 'info', summary: 'There is nothing to back up yet' });
    });
  });

  it('offers only Cancel when the file has no jobs', async () => {
    const { choose, body } = await render();
    await choose(xlsx([HEAD]));
    expect(body()).toContain('There are no jobs to import in this file.');
    expect([...document.querySelectorAll('.p-dialog button')].some((b) => b.textContent!.includes('Import 0'))).toBe(false);
  });

  describe("boss's email", () => {
    const field = () => document.querySelector<HTMLInputElement>('.p-dialog #boss-email')!;
    const type = (value: string) => {
      field().value = value;
      field().dispatchEvent(new Event('input'));
    };

    it('shows the saved address', async () => {
      await render(({ settingsRepo }) => settingsRepo.all.mockResolvedValue({ bossEmail: 'boss@example.com' }));
      expect(field().value).toBe('boss@example.com');
      expect(field().labels![0].textContent).toContain("Boss's email");
    });

    it('saves a trimmed address and says so', async () => {
      const { click, settingsRepo, body } = await render();
      type('  boss@example.com ');
      await click('Save email');
      expect(settingsRepo.set).toHaveBeenCalledWith('bossEmail', 'boss@example.com');
      expect(body()).toContain('Saved.');
    });

    it.each(['boss', 'boss@', 'boss@example', 'a b@example.com'])('explains what is wrong with "%s" beside the field and saves nothing', async (typed) => {
      const { click, settingsRepo } = await render();
      type(typed);
      await click('Save email');
      const error = document.getElementById(field().getAttribute('aria-describedby')!.split(' ').at(-1)!)!;
      expect(error.textContent).toContain('name@example.com');
      expect(error.getAttribute('role')).toBe('alert');
      expect(field().getAttribute('aria-invalid')).toBe('true');
      expect(settingsRepo.set).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(field()); // the cursor is where the fix is typed, not on the button
    });

    const answer = (yes: boolean) => {
      const confirm = vi.spyOn(TestBed.inject(ConfirmationService), 'confirm');
      confirm.mockImplementationOnce((c) => {
        // As in a real window: the question is a second dialog, still fading out when its button answers.
        const mask = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'p-dialog-mask' }));
        mask.appendChild(Object.assign(document.createElement('div'), { className: 'p-confirmdialog' }));
        setTimeout(() => mask.remove(), 50);
        (yes ? c.accept! : c.reject!)();
        return TestBed.inject(ConfirmationService);
      });
      return confirm;
    };

    it('asks before closing with an address that was typed and not saved, and Keep editing puts the cursor back in the box', async () => {
      const { fixture, click, settingsRepo } = await render();
      type('boss@example.com');
      const confirm = answer(false);
      await click('Close');
      expect(confirm.mock.calls[0][0]).toMatchObject({
        header: 'Unsaved email',
        message: "You changed the boss's email but did not save it. Discard your changes?",
        acceptButtonProps: { label: 'Discard changes' },
        rejectButtonProps: { label: 'Keep editing' },
      });
      expect(fixture.componentInstance.visible()).toBe(true);
      expect(field().value).toBe('boss@example.com');
      await vi.waitFor(() => expect(document.activeElement).toBe(field()));

      answer(true);
      await click('Close');
      expect(fixture.componentInstance.visible()).toBe(false);
      expect(settingsRepo.set).not.toHaveBeenCalled();
    });

    it('asks on Escape too, and Escape with nothing unsaved closes as before', async () => {
      const { fixture } = await render();
      const escape = async () => {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await fixture.whenStable();
      };
      type('boss@example.com');
      const confirm = answer(false);
      await escape();
      expect(confirm).toHaveBeenCalledTimes(1);
      expect(fixture.componentInstance.visible()).toBe(true);
      expect(field().value).toBe('boss@example.com');

      type('');
      await escape();
      expect(confirm).toHaveBeenCalledTimes(1);
      expect(fixture.componentInstance.visible()).toBe(false);
    });

    it('asks from the columns view too, and Keep editing goes back to the box on the Settings page', async () => {
      const { fixture, click } = await render();
      type('boss@example.com');
      await click('Change columns…');
      answer(false);
      await click('Close');
      await fixture.whenStable();
      expect(fixture.componentInstance.visible()).toBe(true);
      expect(field().value).toBe('boss@example.com');
      await vi.waitFor(() => expect(document.activeElement).toBe(field()));
    });

    it('asks when an import closes Settings with an address that was not saved', async () => {
      const { fixture, click, choose, repo } = await render();
      type('boss@example.com');
      await choose(xlsx(GOOD));
      const confirm = answer(false);
      await click('Import 2 jobs');
      await vi.waitFor(() => expect(repo.importJobs).toHaveBeenCalled());
      await fixture.whenStable();
      expect(confirm).toHaveBeenCalledTimes(1);
      expect(fixture.componentInstance.visible()).toBe(true);
      expect(field().value).toBe('boss@example.com');
    });

    it('closes without a question once the address is saved', async () => {
      const { fixture, click } = await render();
      const confirm = vi.spyOn(TestBed.inject(ConfirmationService), 'confirm');
      type(' boss@example.com ');
      await click('Save email');
      await click('Close');
      expect(confirm).not.toHaveBeenCalled();
      expect(fixture.componentInstance.visible()).toBe(false);
    });

    it('does nothing on Save email when the box is empty and no email is saved: a click by mistake removed nothing', async () => {
      const { click, settingsRepo, body } = await render();
      type('  ');
      await click('Save email');
      expect(settingsRepo.set).not.toHaveBeenCalled();
      expect(body()).not.toContain('Email removed.');
    });

    it('lets the address be removed', async () => {
      const { click, settingsRepo, body } = await render(({ settingsRepo }) => settingsRepo.all.mockResolvedValue({ bossEmail: 'boss@example.com' }));
      type('');
      await click('Save email');
      expect(settingsRepo.set).toHaveBeenCalledWith('bossEmail', '');
      expect(body()).toContain('Email removed.');
    });
  });

  const rowOf = (key: string) => document.querySelector<HTMLElement>(`.p-dialog li[data-column="${key}"]`)!;
  const rowButton = (key: string, label: string) => [...rowOf(key).querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.includes(label))!;
  const order = () => [...document.querySelectorAll<HTMLElement>('.p-dialog li[data-column]')].map((li) => li.dataset['column']);
  const savedColumns = (settingsRepo: Mocks['settingsRepo']) => JSON.parse(settingsRepo.set.mock.calls.filter((c) => c[0] === 'columns').at(-1)![1]) as ColumnChoice[];

  describe('Columns and fields', () => {
    it('opens from Settings with the cursor on its heading, and goes back to the button that opened it', async () => {
      const { click, body } = await render();
      await click('Change columns');
      expect(body()).toContain('Columns and fields');
      expect(body()).not.toContain('Text size');
      await vi.waitFor(() => expect(document.activeElement!.id).toBe('columns-title'));
      await click('Back to Settings');
      expect(body()).toContain('Text size');
      await vi.waitFor(() => expect(document.activeElement!.textContent).toContain('Change columns'));
    });

    it('lists every column in order, says which are always shown, and names the kind of a custom field', async () => {
      const { click } = await render();
      await click('Change columns');
      expect(order()).toEqual(['done', 'jobNumber', 'name', 'phone', 'address', 'productionDate', 'priceCents', 'signOffDate', 'notes', 'custom:1', 'days']);
      const name = rowOf('name');
      expect(name.querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked).toBe(true);
      expect(name.querySelector<HTMLInputElement>('input[type="checkbox"]')!.disabled).toBe(true);
      expect(name.textContent).toContain('Always shown');
      expect(rowOf('custom:1').textContent).toContain('Your field: Text');
      expect(rowOf('custom:1').querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked).toBe(false);
      expect(rowButton('done', 'Move up').disabled).toBe(true);
      expect(rowButton('days', 'Move down').disabled).toBe(true);
      expect(rowButton('phone', 'Move up').getAttribute('aria-label')).toBe('Move up, Phone');
    });

    it('saves a tick at once', async () => {
      const { click, fixture, settingsRepo } = await render();
      await click('Change columns');
      const box = rowOf('notes').querySelector<HTMLInputElement>('input[type="checkbox"]')!;
      box.checked = true;
      box.dispatchEvent(new Event('change'));
      await fixture.whenStable();
      expect(savedColumns(settingsRepo).find((c) => c.key === 'notes')).toEqual({ key: 'notes', shown: true });
    });

    it('tells a screen reader what a tick or an untick did to the table', async () => {
      const { click, fixture } = await render();
      await click('Change columns');
      const status = () => document.querySelector('.p-dialog [role="status"].sr-only')!.textContent;
      const box = rowOf('notes').querySelector<HTMLInputElement>('input[type="checkbox"]')!;
      for (const [checked, said] of [[true, 'Now showing Notes in the table.'], [false, 'No longer showing Notes in the table.']] as const) {
        box.checked = checked;
        box.dispatchEvent(new Event('change'));
        await fixture.whenStable();
        expect(status()).toContain(said);
      }
    });

    it('moves a column, keeps the cursor on the button, and says where the column is now', async () => {
      const { click, fixture, settingsRepo } = await render();
      await click('Change columns');
      rowButton('phone', 'Move up').click();
      await fixture.whenStable();
      expect(order().slice(2, 4)).toEqual(['phone', 'name']);
      expect(savedColumns(settingsRepo).map((c) => c.key).slice(2, 4)).toEqual(['phone', 'name']);
      expect(document.querySelector('.p-dialog [role="status"].sr-only')!.textContent).toContain('Phone moved up. 3 of 11.');
      await vi.waitFor(() => expect(document.activeElement).toBe(rowButton('phone', 'Move up')));
    });

    it('moves the cursor to the other button when a column reaches the top', async () => {
      const { click, fixture } = await render();
      await click('Change columns');
      rowButton('jobNumber', 'Move up').click();
      await fixture.whenStable();
      expect(rowButton('jobNumber', 'Move up').disabled).toBe(true);
      await vi.waitFor(() => expect(document.activeElement).toBe(rowButton('jobNumber', 'Move down')));
    });

    it('goes back to the usual layout only after a yes, and keeps the fields', async () => {
      const { click, fixture, settingsRepo, fieldsRepo, add } = await render(({ settingsRepo }) => {
        settingsRepo.all.mockResolvedValue({ columns: '[{"key":"days","shown":true},{"key":"phone","shown":false}]' });
      });
      const confirm = vi.spyOn(TestBed.inject(ConfirmationService), 'confirm');
      await click('Change columns');
      expect(order().slice(-2)).toEqual(['days', 'phone']);
      confirm.mockImplementationOnce(() => TestBed.inject(ConfirmationService));
      await click('Reset to the usual layout');
      expect(settingsRepo.set).not.toHaveBeenCalledWith('columns', expect.anything());
      expect(add).not.toHaveBeenCalled();
      expect(confirm.mock.calls[0][0].message).toContain('Your own fields and everything typed in them stay.');
      confirm.mockImplementationOnce((c) => { c.accept!(); return TestBed.inject(ConfirmationService); });
      await click('Reset to the usual layout');
      await fixture.whenStable();
      expect(settingsRepo.set).toHaveBeenCalledWith('columns', '[]');
      expect(add).toHaveBeenCalledWith({ severity: 'success', summary: 'The table is back to the usual layout', detail: 'Your own fields and what is typed in them are still here.' });
      expect(order().at(-1)).toBe('days');
      expect(order()).toContain('custom:1');
      expect(fieldsRepo.remove).not.toHaveBeenCalled();
    });

    it('loads the saved layout first when it could not be read at launch, and stays on Settings if it still cannot', async () => {
      const { click, body, add, settingsRepo } = await render();
      TestBed.inject(SettingsStore).loaded.set(false); // as after a launch where the settings could not be read
      settingsRepo.all.mockRejectedValueOnce('database is locked');
      await click('Change columns');
      await vi.waitFor(() => expect(add).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error', summary: 'Could not load your columns' })));
      expect(body()).toContain('Text size');
      settingsRepo.all.mockResolvedValue({ columns: '[{"key":"days","shown":true},{"key":"phone","shown":false}]' });
      await click('Change columns');
      await vi.waitFor(() => expect(order().slice(-2)).toEqual(['days', 'phone']));
    });

    it('loads your fields first when they could not be read at launch', async () => {
      const { click, fieldsRepo } = await render();
      const fields = TestBed.inject(FieldsStore);
      fields.fields.set([]);
      fields.loaded.set(false);
      await click('Change columns');
      await vi.waitFor(() => expect(order()).toContain('custom:1'));
      expect(fieldsRepo.list).toHaveBeenCalledTimes(2);
    });

    it('unticks the box again when the tick could not be saved', async () => {
      const { click, fixture, add } = await render(({ settingsRepo }) => {
        settingsRepo.set.mockRejectedValue('disk full');
      });
      await click('Change columns');
      const box = rowOf('notes').querySelector<HTMLInputElement>('input[type="checkbox"]')!;
      box.checked = true;
      box.dispatchEvent(new Event('change'));
      await vi.waitFor(() => expect(add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Could not save the columns' })));
      await fixture.whenStable();
      expect(rowOf('notes').querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked).toBe(false);
      expect(document.querySelector('.p-dialog [role="status"].sr-only')!.textContent).not.toContain('showing Notes');
    });

    it('says so, and leaves the list alone, when a change cannot be saved', async () => {
      const { click, fixture, add } = await render(({ settingsRepo }) => {
        settingsRepo.set.mockRejectedValue('disk full');
      });
      await click('Change columns');
      rowButton('phone', 'Move up').click();
      await fixture.whenStable();
      expect(order().slice(2, 4)).toEqual(['name', 'phone']);
      expect(add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Could not save the columns' }));
    });

    it('opens on the Settings page the next time, not on the columns', async () => {
      const { click, fixture, body } = await render();
      await click('Change columns');
      fixture.componentInstance['onHide']();
      await fixture.whenStable();
      expect(body()).toContain('Text size');
    });

    const typeInto = (selector: string, value: string) => {
      const input = document.querySelector<HTMLInputElement>(`.p-dialog ${selector}`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    const pickKind = (kind: string) => {
      const radio = document.querySelector<HTMLInputElement>(`.p-dialog input[name="field-kind"][value="${kind}"]`)!;
      radio.checked = true;
      radio.dispatchEvent(new Event('change'));
    };
    const logged = (desktop: Mocks['desktop']) => desktop.log.mock.calls.map((c) => String(c[1])).join('\n');

    it('adds a field of the chosen kind, and the log holds its kind but not its name', async () => {
      const { click, fixture, fieldsRepo, desktop, body, add } = await render();
      await click('Change columns');
      expect(body()).toContain('The kind cannot be changed later.');
      typeInto('#new-field-name', '  Gate code ');
      pickKind('number');
      await fixture.whenStable(); // a person's typing is drawn before they reach the button
      fieldsRepo.list.mockResolvedValue([{ id: 1, label: 'Colour', type: 'text' }, { id: 2, label: 'Gate code', type: 'number' }]);
      await click('Add field');
      await fixture.whenStable();
      expect(fieldsRepo.add).toHaveBeenCalledWith('Gate code', 'number');
      expect(order().slice(-2)).toEqual(['custom:2', 'days']);
      expect(document.querySelector<HTMLInputElement>('.p-dialog #new-field-name')!.value).toBe('');
      expect(document.querySelector('.p-dialog [role="status"].sr-only')!.textContent).toContain('Added Gate code.');
      // Said where the eye can see it too: the new row is far up the list from the button.
      expect(add).toHaveBeenCalledWith({ severity: 'success', summary: 'Added Gate code', detail: 'It is in the list above, not ticked yet.' });
      expect(logged(desktop)).toContain('custom field added: number');
      expect(logged(desktop)).not.toContain('Gate code');
    });

    it('adds the field once when Add field is clicked twice, with one message and no error', async () => {
      const { click, fixture, fieldsRepo, add } = await render();
      await click('Change columns');
      typeInto('#new-field-name', 'Gate code');
      await fixture.whenStable();
      const button = [...document.querySelectorAll<HTMLButtonElement>('.p-dialog button')].find((b) => b.textContent!.includes('Add field'))!;
      button.click();
      button.click(); // while the first is still being saved
      await fixture.whenStable();
      expect(fieldsRepo.add).toHaveBeenCalledTimes(1);
      expect(add).toHaveBeenCalledTimes(1);
      expect(add).toHaveBeenCalledWith(expect.objectContaining({ severity: 'success', summary: 'Added Gate code' }));

      typeInto('#new-field-name', 'Paid');
      await fixture.whenStable();
      await click('Add field'); // and the button works again afterwards
      expect(fieldsRepo.add).toHaveBeenLastCalledWith('Paid', 'text');
    });

    it('refuses a name that is empty, already used or built in, and says why', async () => {
      const { click, fieldsRepo } = await render();
      await click('Change columns');
      const error = () => document.querySelector('.p-dialog #new-field-error')?.textContent ?? '';
      await click('Add field');
      expect(error()).toContain('Type a name for the field.');
      typeInto('#new-field-name', 'colour');
      await click('Add field');
      expect(error()).toContain('You already have a field called Colour.');
      typeInto('#new-field-name', 'Phone');
      await click('Add field');
      expect(error()).toContain('RailBoard already has a field called Phone.');
      expect(fieldsRepo.add).not.toHaveBeenCalled();
      const input = document.querySelector<HTMLInputElement>('.p-dialog #new-field-name')!;
      expect(input.getAttribute('aria-invalid')).toBe('true');
      expect(input.getAttribute('aria-describedby')).toContain('new-field-error');
    });

    it('says so when a name is over 40 characters, and never cuts what was typed', async () => {
      const { fixture, click, fieldsRepo } = await render();
      await click('Change columns');
      const long = 'Colour of the top rail and the posts as agreed';
      const said = `That name is ${long.length} characters long. Use 40 or fewer.`;
      const input = document.querySelector<HTMLInputElement>('.p-dialog #new-field-name')!;
      expect(input.maxLength).toBe(-1); // no limit on the box: a limit cuts the name without a word
      typeInto('#new-field-name', long);
      await click('Add field');
      expect(document.querySelector('.p-dialog #new-field-error')!.textContent).toContain(said);
      expect(input.value).toBe(long);
      expect(fieldsRepo.add).not.toHaveBeenCalled();
      rowButton('custom:1', 'Rename').click();
      await fixture.whenStable();
      expect(document.querySelector<HTMLInputElement>('.p-dialog #rename-1')!.maxLength).toBe(-1);
      typeInto('#rename-1', long);
      rowButton('custom:1', 'Save name').click();
      await fixture.whenStable();
      expect(rowOf('custom:1').textContent).toContain(said);
      expect(fieldsRepo.rename).not.toHaveBeenCalled();
    });

    it('renames a field in place and puts the cursor back on Rename', async () => {
      const { fixture, click, fieldsRepo, add } = await render();
      await click('Change columns');
      rowButton('custom:1', 'Rename').click();
      await fixture.whenStable();
      await vi.waitFor(() => expect(document.activeElement!.id).toBe('rename-1'));
      typeInto('#rename-1', 'Days in shop');
      rowButton('custom:1', 'Save name').click();
      await fixture.whenStable();
      expect(rowOf('custom:1').textContent).toContain('RailBoard already has a field called Days in shop.');
      expect(fieldsRepo.rename).not.toHaveBeenCalled();
      expect(add).not.toHaveBeenCalled();
      typeInto('#rename-1', 'Color');
      fieldsRepo.list.mockResolvedValue([{ id: 1, label: 'Color', type: 'text' }]);
      rowButton('custom:1', 'Save name').click();
      await fixture.whenStable();
      expect(fieldsRepo.rename).toHaveBeenCalledWith(1, 'Color');
      expect(rowOf('custom:1').textContent).toContain('Color');
      expect(add).toHaveBeenCalledWith({ severity: 'success', summary: 'Renamed to Color', detail: 'The table and the job panel use the new name.' });
      await vi.waitFor(() => expect(document.activeElement).toBe(rowButton('custom:1', 'Rename')));
    });

    it('offers Rename and Remove only on your own fields', async () => {
      const { click } = await render();
      await click('Change columns');
      expect(rowButton('phone', 'Rename')).toBeUndefined();
      expect(rowButton('phone', 'Remove')).toBeUndefined();
      expect(rowButton('custom:1', 'Remove').getAttribute('aria-label')).toBe('Remove field, Colour');
    });

    it('asks first when a field is removed, says how many jobs use it, and backs up before deleting', async () => {
      const { click, fixture, fieldsRepo, desktop, repo } = await render(({ fieldsRepo }) => {
        fieldsRepo.countUsed.mockResolvedValue(3);
      });
      const confirm = vi.spyOn(TestBed.inject(ConfirmationService), 'confirm');
      await click('Change columns');
      confirm.mockImplementationOnce(() => TestBed.inject(ConfirmationService));
      rowButton('custom:1', 'Remove').click();
      await fixture.whenStable();
      expect(confirm.mock.calls[0][0].header).toBe('Remove Colour?');
      expect(confirm.mock.calls[0][0].message).toBe('3 jobs have something in this field. It will be deleted from all of them. A backup is saved first.');
      expect(fieldsRepo.remove).not.toHaveBeenCalled();

      confirm.mockImplementationOnce((c) => { c.accept!(); return TestBed.inject(ConfirmationService); });
      fieldsRepo.list.mockResolvedValue([]);
      rowButton('custom:1', 'Remove').click();
      await vi.waitFor(() => expect(fieldsRepo.remove).toHaveBeenCalledWith(1));
      await fixture.whenStable();
      expect(desktop.backup).toHaveBeenCalledWith('railboard-2026-09-30.db');
      expect(desktop.backup.mock.invocationCallOrder[0]).toBeLessThan(fieldsRepo.remove.mock.invocationCallOrder[0]);
      expect(repo.list).toHaveBeenCalledTimes(2); // the jobs are read again: their values are gone
      expect(order()).not.toContain('custom:1');
      expect(logged(desktop)).toContain('custom field removed: text, 3 jobs had a value');
      expect(logged(desktop)).not.toContain('Colour');
    });

    it('removes nothing when the backup fails', async () => {
      const { click, fixture, fieldsRepo, add } = await render(({ fieldsRepo, desktop }) => {
        fieldsRepo.countUsed.mockResolvedValue(1);
        desktop.backup.mockRejectedValue('disk full');
      });
      vi.spyOn(TestBed.inject(ConfirmationService), 'confirm').mockImplementation((c) => { c.accept!(); return TestBed.inject(ConfirmationService); });
      await click('Change columns');
      rowButton('custom:1', 'Remove').click();
      await vi.waitFor(() => expect(add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Could not make the backup, so nothing was removed' })));
      await fixture.whenStable();
      expect(fieldsRepo.remove).not.toHaveBeenCalled();
      expect(order()).toContain('custom:1');
    });

    const removeColour = async (m: Mocks) => {
      vi.spyOn(TestBed.inject(ConfirmationService), 'confirm').mockImplementation((c) => { c.accept!(); return TestBed.inject(ConfirmationService); });
      await m.click('Change columns');
      rowButton('custom:1', 'Remove').focus(); // a real click leaves the cursor on the button
      rowButton('custom:1', 'Remove').click();
      await vi.waitFor(() => expect(m.fieldsRepo.remove).toHaveBeenCalledWith(1));
      await m.fixture.whenStable();
    };

    it('says the values are already gone, and how to finish, when removing the field stops half-way', async () => {
      const m = await render(({ fieldsRepo }) => {
        fieldsRepo.countUsed.mockResolvedValue(3);
        fieldsRepo.remove.mockRejectedValue(new FieldHalfRemovedError('database is locked'));
      });
      await removeColour(m);
      expect(m.add).toHaveBeenCalledWith({
        severity: 'error',
        summary: 'Could not finish removing the field',
        detail: 'It is still listed, but what was typed in it has been removed from every job. Press Remove again to finish. A backup from just before is in Documents\\RailBoard Backups.',
        sticky: true,
        data: { details: 'database is locked', logDetails: false },
      });
      expect(m.repo.list).toHaveBeenCalledTimes(2); // the jobs are read again: their values are gone
      expect(order()).toContain('custom:1');
    });

    it('says only "could not remove" when it stops half-way on a field no job used: nothing was lost', async () => {
      const m = await render(({ fieldsRepo }) => fieldsRepo.remove.mockRejectedValue(new FieldHalfRemovedError('database is locked')));
      await removeColour(m);
      // Details holds the database's reason, not "its values are removed": this field had none.
      expect(m.add).toHaveBeenCalledWith(
        expect.objectContaining({ summary: 'Could not remove the field', detail: 'Try again. If it keeps happening, call Donovan.', data: { details: 'database is locked', logDetails: false } }),
      );
    });

    it('puts the cursor on the heading after a field with values is removed, when the question is gone before the work is done', async () => {
      const m = await render(({ fieldsRepo }) => fieldsRepo.countUsed.mockResolvedValue(3));
      await removeColour(m);
      expect(document.querySelector('.p-confirmdialog')).toBeNull(); // only Settings is open by now
      await vi.waitFor(() => expect(document.activeElement!.id).toBe('columns-title'));
    });

    it('waits for the question to leave before it moves the cursor there, since a fading question takes the cursor back', async () => {
      const m = await render(({ fieldsRepo }) => fieldsRepo.countUsed.mockResolvedValue(3));
      const question = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'p-dialog-mask' }));
      question.appendChild(Object.assign(document.createElement('div'), { className: 'p-confirmdialog' }));
      await removeColour(m);
      await new Promise((r) => setTimeout(r, 50));
      expect(document.activeElement!.id).not.toBe('columns-title');
      question.remove();
      await vi.waitFor(() => expect(document.activeElement!.id).toBe('columns-title'));
    });

    it('says the field was removed when it was, even if nothing can be read again afterwards', async () => {
      const m = await render(({ fieldsRepo }) => fieldsRepo.countUsed.mockResolvedValue(3));
      m.fieldsRepo.list.mockRejectedValue('database is locked');
      m.repo.list.mockRejectedValue('database is locked');
      await removeColour(m);
      expect(m.add).toHaveBeenCalledTimes(1);
      expect(m.add).toHaveBeenCalledWith({ severity: 'success', summary: 'Removed Colour', detail: 'It is gone from 3 jobs. A backup was saved first.' });
      expect(order()).not.toContain('custom:1');
      expect(document.querySelector('.p-dialog [role="status"]')!.textContent).toContain('Removed Colour.');
      expect(TestBed.inject(JobsStore).loadFailed()).toBe(true); // the main window says the list may be out of date
    });

    it('skips the backup when no job uses the field, and says so in the question', async () => {
      const { click, fixture, fieldsRepo, desktop, add } = await render();
      const confirm = vi.spyOn(TestBed.inject(ConfirmationService), 'confirm').mockImplementation((c) => { c.accept!(); return TestBed.inject(ConfirmationService); });
      await click('Change columns');
      rowButton('custom:1', 'Remove').click();
      await vi.waitFor(() => expect(fieldsRepo.remove).toHaveBeenCalledWith(1));
      await fixture.whenStable();
      expect(confirm.mock.calls[0][0].message).toBe('No job has anything in this field.');
      expect(desktop.backup).not.toHaveBeenCalled();
      expect(add).toHaveBeenCalledWith({ severity: 'success', summary: 'Removed Colour', detail: 'No job had anything in it.' });
    });
  });
});
