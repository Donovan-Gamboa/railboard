import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { App } from './app';
import { Mock } from 'vitest';
import { sqliteDb } from '../testing/sqlite-db';
import { AppUpdate, BackupResult, DatabaseStatus, Desktop } from './desktop';
import { LoggingErrorHandler } from './error-logging';
import { errorToast } from './toasts';
import { AttachmentsRepository } from './job-panel/attachments.repository';
import { CustomField } from './jobs/custom-fields';
import { CustomFieldsRepository } from './jobs/custom-fields.repository';
import { DB_LOADER, JobsRepository, SqlDb } from './jobs/jobs.repository';
import { makeJob } from './jobs/testing';
import { ReportPdf } from './report/report-pdf';
import { SettingsRepository } from './settings/settings.repository';

describe('App', () => {
  async function render(
    jobs = [
      makeJob({ id: 1, jobNumber: 'J1', name: 'Alice', productionDate: '2026-09-25' }),
      makeJob({ id: 2, jobNumber: 'J2', name: 'Bob', productionDate: '2026-09-01' }),
    ],
    arrange: (mocks: { desktop: Mocks['desktop']; repo: Mocks['repo']; settingsRepo: Mocks['settingsRepo']; fieldsRepo: Mocks['fieldsRepo']; openDb: Mocks['openDb'] }) => void = () => {},
    /** Given, the repositories are the real ones on top of it and `jobs` is not used. */
    db?: SqlDb,
  ) {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 8, 30, 9, 0));
    const repo = {
      list: vi.fn(async () => jobs),
      setDone: vi.fn(async () => {}),
      remove: vi.fn(async () => {}),
      importJobs: vi.fn(async () => {}),
    };
    let canClose: () => Promise<boolean> = async () => true;
    const desktop = {
      onCloseRequested: vi.fn(async (guard: () => Promise<boolean>) => {
        canClose = guard;
      }),
      openUrl: vi.fn(),
      log: vi.fn(),
      backup: vi.fn(async (_fileName: string): Promise<BackupResult | null> => ({ path: 'C:\\backups\\x.db', csvFailed: false })),
      backupBeforeUpdate: vi.fn(async (_fileName: string): Promise<BackupResult | null> => null),
      databaseStatus: vi.fn(async (): Promise<DatabaseStatus> => ({ state: 'ok', latestBackup: null })),
      restoreLatestBackup: vi.fn(async (_stamp: string) => '2026-09-28'),
      pathsExist: vi.fn(async (_paths: string[]): Promise<boolean[]> => []),
      saveReport: vi.fn(async (fileName: string, _pdf: Uint8Array) => `C:\\Users\\Dad\\Documents\\RailBoard Reports\\${fileName}`),
      showInFolder: vi.fn(async (_path: string) => {}),
      openFile: vi.fn(async (_path: string) => {}),
      findUpdate: vi.fn(async (): Promise<AppUpdate | null> => null),
      appVersion: vi.fn(async () => '0.1.0'),
    };
    const settingsRepo = { all: vi.fn(async (): Promise<Record<string, string>> => ({})), set: vi.fn(async (_key: string, _value: string) => {}) };
    const fieldsRepo = { list: vi.fn(async (): Promise<CustomField[]> => []), countUsed: vi.fn(async (_id: number) => 0) };
    const pdf = { render: vi.fn(async (_doc: Record<string, unknown>) => new Uint8Array([0x25, 0x50, 0x44, 0x46])) };
    const openDb = vi.fn(async () => db ?? ({} as SqlDb));
    arrange({ desktop, repo, settingsRepo, fieldsRepo, openDb });
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        { provide: DB_LOADER, useValue: openDb },
        { provide: Desktop, useValue: desktop },
        { provide: ReportPdf, useValue: pdf },
        ...(db
          ? []
          : [
              { provide: JobsRepository, useValue: repo },
              { provide: SettingsRepository, useValue: settingsRepo },
              { provide: CustomFieldsRepository, useValue: fieldsRepo },
              { provide: AttachmentsRepository, useValue: { list: vi.fn(async () => []) } },
            ]),
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement, repo, desktop, settingsRepo, fieldsRepo, pdf, openDb, canClose: () => canClose() };
  }

  type Mocks = Awaited<ReturnType<typeof render>>;

  afterEach(() => {
    vi.useRealTimers();
    document.documentElement.style.removeProperty('font-size');
    localStorage.clear();
  });

  it('loads the saved text size at start-up', async () => {
    await render(undefined, ({ settingsRepo }) => settingsRepo.all.mockResolvedValue({ textSize: 'large' }));
    expect(document.documentElement.style.fontSize).toBe('18px');
  });

  it('floats the panel sooner when the text is larger', async () => {
    // 77.5rem: 1240px at Normal, 1550px at Extra large.
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('1550'), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    try {
      const { fixture, el } = await render(undefined, ({ settingsRepo }) => settingsRepo.all.mockResolvedValue({ textSize: 'extra-large' }));
      (el.querySelector('tr.job-row') as HTMLElement).click();
      await fixture.whenStable();
      expect(el.querySelector('app-job-table')!.hasAttribute('inert')).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('writes every error message to the app log', async () => {
    const { desktop } = await render(undefined, ({ repo }) => repo.list.mockRejectedValue(new Error('database is locked')));
    expect(desktop.log).toHaveBeenCalledWith('error', 'Could not load jobs: Error: database is locked');
  });

  it('keeps error text that can hold an address or a file name out of the log', async () => {
    const { fixture, desktop } = await render();
    // MessageService is provided by App itself, so ask App's injector.
    fixture.debugElement.injector.get(MessageService).add(errorToast('Could not open Maps', 'no handler for https://maps.example/?q=1+Elm+St', false));
    expect(desktop.log).toHaveBeenCalledWith('error', 'Could not open Maps');
    expect(desktop.log.mock.calls.flat().join(' ')).not.toContain('Elm');
  });

  it('shows one plain message when something fails that nobody caught, without the error text', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { fixture } = await render();
      const handler = TestBed.inject(LoggingErrorHandler);
      handler.handleError(new Error('Not a YYYY-MM-DD date: 202-09-20'));
      await fixture.whenStable();
      handler.handleError(new Error('again'));
      await fixture.whenStable();
      const toasts = [...document.querySelectorAll('.p-toast-message')];
      expect(toasts).toHaveLength(1);
      expect(toasts[0].textContent).toContain('RailBoard hit a problem');
      expect(toasts[0].textContent).toContain('Close RailBoard and open it again. The jobs you already saved are safe. If it keeps happening, call Donovan.');
      expect(toasts[0].textContent).not.toContain('202-09-20');
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("backs up the database before loading jobs, named by today's local date", async () => {
    const { desktop, repo } = await render();
    expect(desktop.backup).toHaveBeenCalledWith('railboard-2026-09-30.db');
    expect(desktop.backup.mock.invocationCallOrder[0]).toBeLessThan(repo.list.mock.invocationCallOrder[0]);
  });

  it('does not call the table empty when the jobs could not be loaded', async () => {
    const { el } = await render(undefined, ({ repo }) => repo.list.mockRejectedValue('database is locked'));
    expect(el.querySelector('.empty')!.textContent).toContain('Your jobs could not be loaded, so Email Report, Save PDF and Import are off. Close RailBoard and open it again. If it happens again, call Donovan.');
    expect(el.querySelector('.empty')!.textContent).not.toContain('No jobs yet');
    expect(el.querySelector('.stale')).toBeNull(); // the table already says it
  });

  it('says the change was saved and the list may be out of date when it cannot be read again afterwards', async () => {
    const { fixture, el, repo } = await render();
    repo.list.mockRejectedValueOnce('database is locked');
    (el.querySelector('input.done-box') as HTMLInputElement).click();
    await fixture.whenStable();
    const summaries = [...el.querySelectorAll('.p-toast-summary')].map((s) => s.textContent!.trim());
    expect(summaries).toEqual([expect.stringMatching(/^Job J\d marked done$/)]);
    expect(el.querySelector('.stale')!.textContent).toContain(
      'This list may be out of date: RailBoard could not read the jobs again after your last change. Close RailBoard and open it again. Email Report, Save PDF and Import are off until then.',
    );
    expect(el.querySelector('.stale')!.getAttribute('role')).toBe('alert');
  });

  it.each([
    ['at the start', () => {}],
    ['after a change', (el: HTMLElement) => (el.querySelector('input.done-box') as HTMLInputElement).click()],
  ])('turns Email Report and Save PDF off while the jobs failed to load %s', async (_when, act) => {
    const { fixture, el, repo, desktop } = await render(undefined, ({ repo }) => {
      if (_when === 'at the start') repo.list.mockRejectedValue('database is locked');
    });
    repo.list.mockRejectedValue('database is locked');
    act(el);
    await fixture.whenStable();
    for (const label of ['Email Report', 'Save PDF']) {
      const button = [...el.querySelectorAll<HTMLButtonElement>('.topbar button')].find((b) => b.textContent!.includes(label))!;
      expect(button.disabled).toBe(true);
      button.click();
    }
    await fixture.whenStable();
    expect(desktop.saveReport).not.toHaveBeenCalled();
  });

  describe('on a real database', () => {
    const type = (el: HTMLElement, id: string, value: string) => {
      const input = el.querySelector(`#${id}`) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    const save = (el: HTMLElement) => (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    const rowText = (el: HTMLElement, jobNumber: string) => el.querySelector(`tr.job-row[data-job="${jobNumber}"]`)?.textContent ?? '';
    const toasts = (el: HTMLElement) => [...el.querySelectorAll('.p-toast-summary')].map((s) => s.textContent!.trim());
    const saved = (db: SqlDb) => db.select('SELECT job_number, name, production_date, notes, status FROM jobs');

    it('saves a new job, then a change to it, from Add Job to the table and the database', async () => {
      const db = sqliteDb();
      const { fixture, el } = await render(undefined, undefined, db);
      expect(el.querySelector('.empty')!.textContent).toContain('No jobs yet. Click Add Job to add your first one.');

      (el.querySelector('.topbar button') as HTMLButtonElement).click();
      await fixture.whenStable();
      type(el, 'jobNumber', 'J0042');
      type(el, 'name', 'Ann Lee');
      type(el, 'productionDate', '9/20/26');
      save(el);
      await vi.waitFor(() => expect(rowText(el, 'J0042')).toContain('Ann Lee'));
      expect(toasts(el)).toEqual(['Saved job J0042']);
      expect(el.querySelector('app-job-panel')).toBeNull();
      expect(await saved(db)).toEqual([{ job_number: 'J0042', name: 'Ann Lee', production_date: '2026-09-20', notes: '', status: 'open' }]);

      (el.querySelector('tr.job-row[data-job="J0042"] .name-btn') as HTMLButtonElement).click();
      await fixture.whenStable();
      type(el, 'name', 'Ann Park');
      type(el, 'notes', 'Black rail');
      save(el);
      await vi.waitFor(() => expect(rowText(el, 'J0042')).toContain('Ann Park'));
      expect(await saved(db)).toEqual([{ job_number: 'J0042', name: 'Ann Park', production_date: '2026-09-20', notes: 'Black rail', status: 'open' }]);
    });

    it('still saves a new job after the jobs failed to load, then shows the list and turns Email Report back on', async () => {
      const db = sqliteDb();
      const read = db.select;
      let locked = true;
      db.select = ((sql: string, values?: unknown[]) =>
        locked && sql === 'SELECT * FROM jobs' ? Promise.reject('database is locked') : read(sql, values)) as SqlDb['select'];
      const { fixture, el } = await render(undefined, undefined, db);
      const emailReport = () => [...el.querySelectorAll<HTMLButtonElement>('.topbar button')].find((b) => b.textContent!.includes('Email Report'))!;
      expect(el.querySelector('.empty')!.textContent).toContain('Your jobs could not be loaded');
      expect(emailReport().disabled).toBe(true);

      locked = false;
      (el.querySelector('.topbar button') as HTMLButtonElement).click();
      await fixture.whenStable();
      type(el, 'jobNumber', 'J0042');
      type(el, 'name', 'Ann Lee');
      type(el, 'productionDate', '9/20/26');
      save(el);
      await vi.waitFor(() => expect(rowText(el, 'J0042')).toContain('Ann Lee'));
      expect(toasts(el)).toContain('Saved job J0042');
      expect(el.querySelector('.stale')).toBeNull(); // with rows showing, this is where "could not read the jobs" would be said
      expect(emailReport().disabled).toBe(false);
    });

    it('takes "Could not load jobs" away once a saved job reads the list, and leaves the two that did not recover', async () => {
      const db = sqliteDb();
      const read = db.select;
      const locked = new Set(['settings', 'custom_fields', 'jobs']);
      db.select = ((sql: string, values?: unknown[]) =>
        locked.has(/FROM (\w+)/.exec(sql)![1]) ? Promise.reject('database is locked') : read(sql, values)) as SqlDb['select'];
      const { fixture, el } = await render(undefined, undefined, db);
      await vi.waitFor(() => expect(toasts(el)).toEqual(['Could not load your settings', 'Could not load your fields', 'Could not load jobs']));

      locked.delete('jobs');
      (el.querySelector('.topbar button') as HTMLButtonElement).click();
      await fixture.whenStable();
      type(el, 'jobNumber', 'J0042');
      type(el, 'name', 'Ann Lee');
      type(el, 'productionDate', '9/20/26');
      save(el);
      await vi.waitFor(() => expect(rowText(el, 'J0042')).toContain('Ann Lee'));
      await vi.waitFor(() => expect(toasts(el)).toEqual(['Could not load your settings', 'Could not load your fields', 'Saved job J0042']));
    });
  });

  it('still shows the jobs when the backup fails, and says so', async () => {
    const { el } = await render(undefined, ({ desktop }) => desktop.backup.mockRejectedValue('disk full'));
    expect(el.querySelectorAll('tr.job-row')).toHaveLength(2);
    await vi.waitFor(() => expect(document.querySelector('.p-toast-summary')?.textContent).toContain('Could not back up the jobs'));
  });

  it('says so, and still shows the jobs, when the backup is saved but its copy for Excel is not', async () => {
    const { el } = await render(undefined, ({ desktop }) => desktop.backup.mockResolvedValue({ path: 'C:\\backups\\x.db', csvFailed: true }));
    expect(el.querySelectorAll('tr.job-row')).toHaveLength(2);
    await vi.waitFor(() => expect(document.querySelector('.p-toast-summary')?.textContent).toContain('Backup saved, but not the copy for Excel'));
    expect(document.querySelector('.p-toast-detail')!.textContent).toContain('If that copy is open in Excel, close it there, then press Back up now in Settings.');
    expect(document.querySelector('.p-toast-message-error')).toBeNull(); // the jobs are backed up: this is not a failure
  });

  it('backs up before anything opens the database', async () => {
    const { desktop, repo, settingsRepo } = await render();
    expect(desktop.backupBeforeUpdate).toHaveBeenCalledWith('railboard-2026-09-30-before-update.db');
    const firstRead = Math.min(settingsRepo.all.mock.invocationCallOrder[0], repo.list.mock.invocationCallOrder[0]);
    expect(desktop.backupBeforeUpdate.mock.invocationCallOrder[0]).toBeLessThan(desktop.backup.mock.invocationCallOrder[0]);
    expect(desktop.backup.mock.invocationCallOrder[0]).toBeLessThan(firstRead);
  });

  it('still shows the jobs when the copy before an update fails, and says so', async () => {
    const { el } = await render(undefined, ({ desktop }) => desktop.backupBeforeUpdate.mockRejectedValue('disk full'));
    expect(el.querySelectorAll('tr.job-row')).toHaveLength(2);
    await vi.waitFor(() => expect(document.querySelector('.p-toast-summary')?.textContent).toContain('Could not back up the jobs'));
  });

  it('still shows the jobs when the fields cannot be loaded, and says so', async () => {
    const { el } = await render(undefined, ({ fieldsRepo }) => fieldsRepo.list.mockRejectedValue('no such table'));
    expect(el.querySelectorAll('tr.job-row')).toHaveLength(2);
    await vi.waitFor(() => expect(document.querySelector('.p-toast-summary')?.textContent).toContain('Could not load your fields'));
  });

  it('says to close and reopen when a load at start fails: nothing on screen can try it again', async () => {
    await render(undefined, ({ repo, settingsRepo, fieldsRepo }) => {
      repo.list.mockRejectedValue('database is locked');
      settingsRepo.all.mockRejectedValue('database is locked');
      fieldsRepo.list.mockRejectedValue('database is locked');
    });
    const texts = (css: string) => [...document.querySelectorAll(css)].map((n) => n.textContent);
    await vi.waitFor(() => expect(texts('.p-toast-summary')).toEqual(['Could not load your settings', 'Could not load your fields', 'Could not load jobs']));
    expect(texts('.p-toast-detail')).toEqual(Array(3).fill('Close RailBoard and open it again. If it keeps happening, call Donovan.'));
  });

  describe('a load that failed at start and works on a later try', () => {
    const summaries = () => [...document.querySelectorAll('.p-toast-summary')].map((n) => n.textContent!.trim());
    const click = async (fixture: Mocks['fixture'], root: ParentNode, label: string) => {
      [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.includes(label))!.click();
      await fixture.whenStable();
    };
    const failOnce = ({ repo, settingsRepo, fieldsRepo }: Pick<Mocks, 'repo' | 'settingsRepo' | 'fieldsRepo'>) => {
      repo.list.mockRejectedValue('database is locked');
      settingsRepo.all.mockRejectedValueOnce('database is locked');
      fieldsRepo.list.mockRejectedValueOnce('database is locked');
    };

    it('takes "Could not load your settings" away once Settings has read them, and leaves the other two', async () => {
      const { fixture, el } = await render(undefined, failOnce);
      await vi.waitFor(() => expect(summaries()).toEqual(['Could not load your settings', 'Could not load your fields', 'Could not load jobs']));
      await click(fixture, el, 'Settings');
      await vi.waitFor(() => expect(summaries()).toEqual(['Could not load your fields', 'Could not load jobs']));
    });

    it('takes "Could not load your fields" away too once Columns and fields has read them, and leaves the jobs one', async () => {
      const { fixture, el } = await render(undefined, failOnce);
      await vi.waitFor(() => expect(summaries()).toHaveLength(3));
      await click(fixture, el, 'Settings');
      await click(fixture, document, 'Change columns');
      await vi.waitFor(() => expect(summaries()).toEqual(['Could not load jobs']));
    });
  });

  it('moves from the search box to the first job with Down arrow', async () => {
    const { el } = await render();
    const search = el.querySelector('input[type="search"]') as HTMLInputElement;
    search.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    expect(document.activeElement).toBe(el.querySelector('tr.job-row button.name-btn'));
  });

  it('returns focus to the job after closing its panel, or to Add Job', async () => {
    const { fixture, el } = await render();
    (el.querySelector('tr.job-row[data-job="J2"] .name-btn') as HTMLButtonElement).click();
    await fixture.whenStable();
    (el.querySelector('app-job-panel button[aria-label="Close"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(el.querySelector('tr.job-row[data-job="J2"] .name-btn'));

    (el.querySelector('.topbar button') as HTMLButtonElement).click();
    await fixture.whenStable();
    (el.querySelector('app-job-panel button[aria-label="Close"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(el.querySelector('.topbar button'));
  });

  it('puts focus on Add Job after a job is deleted, once the confirm dialog is gone', async () => {
    const { fixture, el } = await render();
    (el.querySelector('tr.job-row[data-job="J2"] .name-btn') as HTMLButtonElement).click();
    await fixture.whenStable();
    (el.querySelector('app-job-panel .delete button') as HTMLButtonElement).click();
    await fixture.whenStable();
    (document.querySelector('.p-confirmdialog-accept-button') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(el.querySelector('app-job-panel')).toBeNull());
    await vi.waitFor(() => expect(el.querySelector('.p-dialog-mask')).toBeNull(), { timeout: 2000 });
    await fixture.whenStable();
    expect(document.activeElement).toBe(el.querySelector('.topbar button'));
  });

  it('shows a question with its two labelled answers and no X', async () => {
    const { fixture, el } = await render();
    (el.querySelector('tr.job-row[data-job="J2"] .name-btn') as HTMLButtonElement).click();
    await fixture.whenStable();
    (el.querySelector('app-job-panel .delete button') as HTMLButtonElement).click();
    await fixture.whenStable();
    const shown = [...document.querySelectorAll<HTMLButtonElement>('.p-confirmdialog button')].filter((b) => getComputedStyle(b).display !== 'none');
    expect(shown.map((b) => b.textContent!.trim()).sort()).toEqual(['Delete', 'Keep']);
  });

  it('puts the cursor back where it was after Keep editing, by button or Escape', async () => {
    const { fixture, el } = await render();
    (el.querySelector('tr.job-row[data-job="J2"] .name-btn') as HTMLButtonElement).click();
    await fixture.whenStable();
    const phone = el.querySelector('#phone') as HTMLInputElement;
    phone.value = '555';
    phone.dispatchEvent(new Event('input'));
    const dialogGone = () => vi.waitFor(() => expect(document.querySelector('.p-dialog-mask')).toBeNull(), { timeout: 2000 });

    phone.focus();
    phone.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(document.querySelector('.p-confirmdialog-reject-button')).not.toBeNull());
    const keep = document.querySelector('.p-confirmdialog-reject-button') as HTMLButtonElement;
    keep.focus(); // as in a real window
    keep.click();
    await dialogGone();
    await vi.waitFor(() => expect(document.activeElement).toBe(phone));

    phone.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(document.querySelector('.p-dialog')).not.toBeNull());
    (document.activeElement as HTMLElement).blur(); // the dialog has focus in a real window
    document.querySelector('.p-dialog')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await dialogGone();
    await vi.waitFor(() => expect(document.activeElement).toBe(phone));
    expect(phone.value).toBe('555');
  });

  it('tells a first-time user how to add a job', async () => {
    const { el } = await render([]);
    expect(el.querySelector('.empty')!.textContent).toContain('No jobs yet. Click Add Job to add your first one.');
  });

  it('says the jobs are loading while they are read, never "No jobs yet"', async () => {
    let whileReading: string | null | undefined;
    const { el } = await render([], ({ repo }) =>
      repo.list.mockImplementation(async () => {
        whileReading = document.querySelector('.empty')?.textContent;
        return [];
      }),
    );
    expect(whileReading).toContain('Loading your jobs…');
    expect(whileReading).not.toContain('No jobs yet');
    expect(el.querySelector('.empty')!.textContent).toContain('No jobs yet. Click Add Job to add your first one.');
  });

  it('keeps room for the "more matches" line while a search is typed, so ticking Done does not push the table down', async () => {
    const { fixture, el } = await render();
    const line = el.querySelector<HTMLElement>('.search-more')!;
    expect(getComputedStyle(line).position).toBe('absolute'); // no search: out of the way
    const search = el.querySelector('input[type="search"]') as HTMLInputElement;
    search.value = 'alice';
    search.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(line.textContent!.trim()).toBe(''); // nothing to say yet
    expect(getComputedStyle(line).position).not.toBe('absolute');
    expect(getComputedStyle(line).minHeight).not.toBe('');
  });

  it('shows filter chips with counts', async () => {
    const { el } = await render();
    expect(el.querySelector('[data-filter="open"]')!.textContent).toContain('2');
    expect(el.querySelector('[data-filter="late"]')!.textContent).toContain('1');
  });

  it('filters the table when a chip is clicked', async () => {
    const { fixture, el } = await render();
    (el.querySelector('[data-filter="late"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    const names = [...el.querySelectorAll('tr.job-row')].map((r) => r.textContent);
    expect(names.length).toBe(1);
    expect(names[0]).toContain('Bob');
  });

  it('says when a search matches jobs in other lists, and shows them on request', async () => {
    const { fixture, el } = await render();
    (el.querySelector('[data-filter="late"]') as HTMLButtonElement).click();
    const search = el.querySelector('input[type="search"]') as HTMLInputElement;
    search.value = 'alice';
    search.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(el.querySelectorAll('tr.job-row').length).toBe(0);
    expect(el.querySelector('.search-more')!.textContent).toContain('1 more match in other lists');
    expect(el.querySelector('.empty')!.textContent).toContain('No jobs in this list match your search, but other lists do. Click Show all jobs above.');

    [...el.querySelectorAll('.search-more button')].find((b) => b.textContent!.includes('Show all jobs'))!
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await fixture.whenStable();
    expect([...el.querySelectorAll('tr.job-row')].map((r) => r.textContent)).toEqual([expect.stringContaining('Alice')]);
    expect(search.value).toBe('alice');
    expect(el.querySelector('[data-filter="all"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector('.search-more')!.textContent!.trim()).toBe('');
    // The button has gone, so focus goes back to the search it belongs to instead of dropping to the page.
    expect(document.activeElement).toBe(search);
  });

  it('keeps focus in the table when a ticked job leaves the list', async () => {
    const { fixture, el, repo } = await render();
    const box = el.querySelector('tr.job-row[data-job="J2"] input.done-box') as HTMLInputElement;
    repo.list.mockResolvedValue([makeJob({ id: 1, jobNumber: 'J1', name: 'Alice', productionDate: '2026-09-25' })]);
    box.focus();
    box.click();
    await fixture.whenStable();
    expect(el.querySelectorAll('tr.job-row').length).toBe(1);
    expect(document.activeElement).toBe(el.querySelector('tr.job-row input.done-box'));
  });

  it('puts focus in the search box when the last job in the list is ticked', async () => {
    const { fixture, el, repo } = await render([makeJob({ id: 1, jobNumber: 'J1', name: 'Alice', productionDate: '2026-09-25' })]);
    const box = el.querySelector('tr.job-row input.done-box') as HTMLInputElement;
    repo.list.mockResolvedValue([]);
    box.focus();
    box.click();
    await fixture.whenStable();
    expect(el.querySelectorAll('tr.job-row').length).toBe(0);
    expect(document.activeElement).toBe(el.querySelector('input[type="search"]'));
  });

  it('leaves focus alone when a job is ticked with the mouse somewhere else in focus', async () => {
    const { fixture, el } = await render();
    const search = el.querySelector('input[type="search"]') as HTMLInputElement;
    search.focus();
    (el.querySelector('tr.job-row td.done-col') as HTMLElement).click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(search);
  });

  it('shows a search icon in the search box', async () => {
    const { el } = await render();
    expect(el.querySelector('.search .pi-search')).not.toBeNull();
  });

  it('focuses search on Ctrl+F', async () => {
    const { el } = await render();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', ctrlKey: true }));
    expect(document.activeElement).toBe(el.querySelector('input[type="search"]'));
  });

  it('saves Done from the table', async () => {
    const { fixture, el, repo } = await render();
    (el.querySelector('input.done-box') as HTMLInputElement).click();
    await fixture.whenStable();
    expect(repo.setDone).toHaveBeenCalled();
  });

  it('gives a done job its old finish date back when unticking it is undone', async () => {
    const { fixture, el, repo } = await render([makeJob({ id: 3, jobNumber: 'J3', name: 'Cy', productionDate: '2026-09-01', status: 'done', completedAt: '2026-09-12' })]);
    const add = vi.spyOn(fixture.debugElement.injector.get(MessageService), 'add');
    (el.querySelector('[data-filter="done"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    (el.querySelector('tr.job-row input.done-box') as HTMLInputElement).click();
    await fixture.whenStable();
    await add.mock.calls.at(-1)![0].data.undo();
    expect(repo.setDone).toHaveBeenLastCalledWith(3, true, '2026-09-12');
  });

  it('says a job was marked done, and Undo puts it back', async () => {
    const { fixture, el, repo } = await render();
    const add = vi.spyOn(fixture.debugElement.injector.get(MessageService), 'add');
    const row = [...el.querySelectorAll('tr.job-row')].find((r) => r.textContent!.includes('Bob'))!;
    (row.querySelector('input.done-box') as HTMLInputElement).click();
    await fixture.whenStable();

    expect(repo.setDone).toHaveBeenCalledWith(2, true, '2026-09-30');
    const toast = add.mock.calls.at(-1)![0];
    // The message says how to get the job back once Undo has gone, and Undo stays long enough to read it and reach it.
    expect(toast).toMatchObject({ severity: 'success', summary: 'Job J2 marked done', detail: 'It is in the Done list now. To bring it back later, untick it there.', life: 20000 });
    expect(toast.sticky).toBeFalsy(); // unticking in the Done list still undoes it, so a timer takes nothing away

    await toast.data.undo();
    expect(repo.setDone).toHaveBeenLastCalledWith(2, false, '2026-09-30');
    const back = add.mock.calls.at(-1)![0];
    expect(back).toMatchObject({ summary: 'Job J2 is open again' });
    expect(back.sticky).toBeFalsy(); // times out like any other message
    expect(back.life).toBeUndefined(); // no Undo button on it, so the usual time
  });

  it('marks one job done when the second half of a double-click lands on the next Done box while the first is still being saved', async () => {
    const { fixture, el, repo } = await render();
    const add = vi.spyOn(fixture.debugElement.injector.get(MessageService), 'add');
    let saved!: () => void;
    repo.setDone.mockImplementation(() => new Promise<void>((resolve) => (saved = resolve)));
    const boxes = el.querySelectorAll<HTMLInputElement>('input.done-box');
    boxes[0].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    boxes[1].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 2 })); // the job that slides under the pointer
    saved();
    await fixture.whenStable();
    expect(repo.setDone).toHaveBeenCalledTimes(1);
    expect(add).toHaveBeenCalledTimes(1);
  });

  it('marks two jobs done, with a message each, when Space is pressed on one Done box and straight away on the next', async () => {
    const { fixture, el, repo } = await render();
    const add = vi.spyOn(fixture.debugElement.injector.get(MessageService), 'add');
    const boxes = el.querySelectorAll<HTMLInputElement>('input.done-box');
    boxes[0].click(); // Space on a checkbox is a click with no click count, as click() is
    boxes[1].click();
    await fixture.whenStable();
    expect(repo.setDone).toHaveBeenCalledTimes(2);
    expect(add.mock.calls.map(([m]) => m.summary).sort()).toEqual(['Job J1 marked done', 'Job J2 marked done']);
  });

  it('treats the floating panel as a drawer on a narrow window', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('1240'), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    const now = vi.spyOn(performance, 'now');
    try {
      const { fixture, el } = await render();
      now.mockReturnValue(1000);
      (el.querySelector('tr.job-row') as HTMLElement).click();
      await fixture.whenStable();
      expect(el.querySelector('app-job-table')!.hasAttribute('inert')).toBe(true);
      expect(el.querySelector('.topbar')!.hasAttribute('inert')).toBe(true);
      // The second half of a double-click on the row lands on the dimmed area: the job must stay open.
      now.mockReturnValue(1300);
      (el.querySelector('.scrim') as HTMLElement).click();
      await fixture.whenStable();
      expect(el.querySelector('app-job-panel')).not.toBeNull();
      now.mockReturnValue(2000);
      (el.querySelector('.scrim') as HTMLElement).click();
      await fixture.whenStable();
      expect(el.querySelector('app-job-panel')).toBeNull();
      expect(el.querySelector('app-job-table')!.hasAttribute('inert')).toBe(false);
    } finally {
      now.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('moves the cursor into the drawer, since the table behind it is blocked', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('1240'), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    try {
      const { fixture, el } = await render();
      const open = el.querySelector('tr.job-row[data-job="J2"] .name-btn') as HTMLButtonElement;
      open.focus();
      open.click();
      await fixture.whenStable();
      expect(document.activeElement).toBe(el.querySelector('app-job-panel h2'));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('puts the cursor in Job # when Add Job is clicked, beside the table and as a drawer', async () => {
    const { fixture, el } = await render();
    const addJob = el.querySelector('.topbar button') as HTMLButtonElement;
    addJob.focus();
    addJob.click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(el.querySelector('#jobNumber'));
    TestBed.resetTestingModule();

    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('1240'), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    try {
      const drawer = await render();
      (drawer.el.querySelector('.topbar button') as HTMLButtonElement).click();
      await drawer.fixture.whenStable();
      expect(document.activeElement).toBe(drawer.el.querySelector('#jobNumber'));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('replaces the "marked done" message when Undo is clicked', async () => {
    const { fixture, el } = await render();
    const row = [...el.querySelectorAll('tr.job-row')].find((r) => r.textContent!.includes('Bob'))!;
    (row.querySelector('input.done-box') as HTMLInputElement).click();
    await fixture.whenStable();
    const toasts = () => [...el.querySelectorAll('.p-toast-summary')].map((s) => s.textContent!.trim());
    await vi.waitFor(() => expect(toasts()).toEqual(['Job J2 marked done']));

    [...el.querySelectorAll('.p-toast button')].find((b) => b.textContent!.includes('Undo'))!
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await vi.waitFor(() => expect(toasts()).toEqual(['Job J2 is open again']), { timeout: 2000 });
    expect([...el.querySelectorAll('.p-toast button')].some((b) => b.textContent!.includes('Undo'))).toBe(false);
  });

  it('opens the panel for a clicked job', async () => {
    const { fixture, el } = await render();
    (el.querySelector('tr.job-row') as HTMLElement).click();
    await fixture.whenStable();
    expect(el.querySelector('app-job-panel h2')!.textContent).toContain('Job J');
  });

  it('keeps a half-typed new job when Add Job is clicked again', async () => {
    const { fixture, el } = await render();
    const addJob = el.querySelector('.topbar button') as HTMLButtonElement;
    addJob.click();
    await fixture.whenStable();
    const jobNumber = el.querySelector('#jobNumber') as HTMLInputElement;
    jobNumber.value = 'J0099';
    jobNumber.dispatchEvent(new Event('input'));
    jobNumber.blur();
    const confirm = vi.spyOn(fixture.debugElement.injector.get(ConfirmationService), 'confirm');

    addJob.click();
    await fixture.whenStable();

    expect(confirm).not.toHaveBeenCalled();
    expect((el.querySelector('#jobNumber') as HTMLInputElement).value).toBe('J0099');
    // The click still answers: the cursor lands on the first empty required field.
    expect(document.activeElement).toBe(el.querySelector('#name'));
  });

  it('refreshes Days when the window gets focus on a new day', async () => {
    const { fixture, el } = await render();
    const aliceDays = () => [...el.querySelectorAll('tr.job-row')].find((r) => r.textContent!.includes('Alice'))!.querySelector('.days-num')!.textContent!.trim();
    expect(aliceDays()).toBe('5');
    vi.setSystemTime(new Date(2026, 9, 1, 9, 0));
    window.dispatchEvent(new Event('focus'));
    await fixture.whenStable();
    expect(aliceDays()).toBe('6');
  });

  it('keeps unsaved edits when the window is closed or another row is clicked, if Keep editing', async () => {
    const { fixture, el, canClose } = await render();
    (el.querySelector('tr.job-row') as HTMLElement).click();
    await fixture.whenStable();
    const title = el.querySelector('app-job-panel h2')!.textContent;
    const name = el.querySelector('#name') as HTMLInputElement;
    name.value = 'Changed';
    name.dispatchEvent(new Event('input'));
    const confirm = vi.spyOn(fixture.debugElement.injector.get(ConfirmationService), 'confirm').mockImplementation((c) => {
      c.reject?.();
      return fixture.debugElement.injector.get(ConfirmationService);
    });

    await expect(canClose()).resolves.toBe(false);
    (el.querySelectorAll('tr.job-row')[1] as HTMLElement).click();
    await fixture.whenStable();

    expect(confirm).toHaveBeenCalledTimes(2);
    expect(el.querySelector('app-job-panel h2')!.textContent).toBe(title);
    expect((el.querySelector('#name') as HTMLInputElement).value).toBe('Changed');
  });

  it('opens Settings from the top bar and puts focus back on the button afterwards', async () => {
    const { fixture, el } = await render();
    const settings = [...el.querySelectorAll<HTMLButtonElement>('.topbar button')].find((b) => b.textContent!.includes('Settings'))!;
    settings.click();
    await fixture.whenStable();
    expect(document.querySelector('.p-dialog')!.textContent).toContain('Bring in jobs from the old app');
    (document.querySelector('.p-dialog-close-button') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(document.querySelector('.p-dialog-mask')).toBeNull(), { timeout: 2000 });
    await fixture.whenStable();
    expect(document.activeElement).toBe(settings);
  });

  it('opens Help from the top bar and puts focus back on the button afterwards', async () => {
    const { fixture, el } = await render();
    const help = [...el.querySelectorAll<HTMLButtonElement>('.topbar button')].find((b) => b.textContent!.includes('Help'))!;
    help.click();
    await fixture.whenStable();
    await vi.waitFor(() => expect(document.querySelector('.p-dialog')!.textContent).toContain('Report a problem'));
    (document.querySelector('.p-dialog-close-button') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(document.querySelector('.p-dialog-mask')).toBeNull(), { timeout: 2000 });
    await fixture.whenStable();
    expect(document.activeElement).toBe(help);
  });

  it("keeps Help in the top bar on the can't-open screen, where the other buttons are gone", async () => {
    const { el } = await render(undefined, ({ desktop }) => desktop.databaseStatus.mockResolvedValue({ state: 'damaged', latestBackup: '2026-09-28' }));
    expect(el.querySelector('#problem-title')).not.toBeNull();
    expect([...el.querySelectorAll('.topbar button')].map((b) => b.textContent!.trim())).toEqual(['Help']);
  });

  it('asks about unsaved changes before Settings replaces the job panel', async () => {
    const { fixture, el } = await render();
    (el.querySelector('tr.job-row') as HTMLElement).click();
    await fixture.whenStable();
    const name = el.querySelector('#name') as HTMLInputElement;
    name.value = 'Changed';
    name.dispatchEvent(new Event('input'));
    [...el.querySelectorAll<HTMLButtonElement>('.topbar button')].find((b) => b.textContent!.includes('Settings'))!.click();
    await fixture.whenStable();
    expect(document.querySelector('.p-confirmdialog')).not.toBeNull();
    expect(document.querySelector('.p-dialog')?.textContent ?? '').not.toContain('Bring in jobs');
  });

  describe('the cursor after a question, a message or a busy button', () => {
    const masksLeft = (count: number) => vi.waitFor(() => expect(document.querySelectorAll('.p-dialog-mask')).toHaveLength(count), { timeout: 2000 });
    const answer = (which: 'accept' | 'reject') => {
      const button = document.querySelector(`.p-confirmdialog-${which}-button`) as HTMLButtonElement;
      button.focus(); // as in a real window
      button.click();
    };
    const button = (root: ParentNode, label: string) => [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.includes(label))!;
    const press = async (fixture: Mocks['fixture'], b: HTMLButtonElement) => {
      b.focus();
      b.click();
      await fixture.whenStable();
    };

    it('goes back to Delete after Keep, after Escape, and after a delete that failed', async () => {
      const { fixture, el, repo } = await render();
      (el.querySelector('tr.job-row[data-job="J2"] .name-btn') as HTMLButtonElement).click();
      await fixture.whenStable();
      const del = el.querySelector('app-job-panel .delete button') as HTMLButtonElement;

      await press(fixture, del);
      answer('reject');
      await masksLeft(0);
      await vi.waitFor(() => expect(document.activeElement).toBe(del));

      await press(fixture, del);
      (document.activeElement as HTMLElement).blur(); // the dialog has focus in a real window
      document.querySelector('.p-dialog')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await masksLeft(0);
      await vi.waitFor(() => expect(document.activeElement).toBe(del));

      repo.remove.mockRejectedValue('database is locked');
      await press(fixture, del);
      answer('accept');
      await masksLeft(0);
      await vi.waitFor(() => expect(document.activeElement).toBe(del));
      expect(el.querySelector('app-job-panel')).not.toBeNull();
    });

    it('goes back to the button that asked in Settings, and to the heading after Reset', async () => {
      const { fixture, el } = await render(undefined, ({ fieldsRepo }) => fieldsRepo.list.mockResolvedValue([{ id: 1, label: 'Colour', type: 'text' }]));
      button(el, 'Settings').click();
      await fixture.whenStable();
      button(document, 'Change columns').click();
      await fixture.whenStable();

      const reset = button(document, 'Reset to the usual layout');
      await press(fixture, reset);
      answer('reject');
      await masksLeft(1);
      await vi.waitFor(() => expect(document.activeElement).toBe(reset));

      const remove = document.querySelector('li[data-column="custom:1"] .remove button') as HTMLButtonElement;
      await press(fixture, remove);
      await vi.waitFor(() => expect(document.querySelector('.p-confirmdialog-reject-button')).not.toBeNull());
      answer('reject');
      await masksLeft(1);
      await vi.waitFor(() => expect(document.activeElement).toBe(remove));

      await press(fixture, reset);
      answer('accept');
      await masksLeft(1);
      await vi.waitFor(() => expect(document.activeElement!.id).toBe('columns-title'));
    });

    it('goes to the job that Undo brought back', async () => {
      const { fixture, el, repo } = await render();
      const alice = makeJob({ id: 1, jobNumber: 'J1', name: 'Alice', productionDate: '2026-09-25' });
      const bob = makeJob({ id: 2, jobNumber: 'J2', name: 'Bob', productionDate: '2026-09-01' });
      repo.list.mockResolvedValue([alice]);
      (el.querySelector('tr.job-row[data-job="J2"] input.done-box') as HTMLInputElement).click();
      await fixture.whenStable();
      await vi.waitFor(() => expect(button(el.querySelector('.p-toast')!, 'Undo')).toBeTruthy());

      repo.list.mockResolvedValue([alice, bob]);
      await press(fixture, button(el.querySelector('.p-toast')!, 'Undo'));
      await vi.waitFor(() => expect(document.activeElement).toBe(el.querySelector('tr.job-row[data-job="J2"] input.done-box')), { timeout: 2000 });
    });

    it('goes to the search box after Dismiss on the restored line', async () => {
      const { fixture, el } = await render(undefined, ({ settingsRepo }) => settingsRepo.all.mockResolvedValue({ restoredFrom: '2026-09-28' }));
      await press(fixture, button(el.querySelector('.restored')!, 'Dismiss'));
      expect(el.querySelector('.restored')).toBeNull();
      expect(document.activeElement).toBe(el.querySelector('input[type="search"]'));
    });

    it("starts on the heading of the can't-open screen, and goes back to Restore when it fails", async () => {
      const { fixture, el, desktop } = await render(undefined, ({ desktop }) => desktop.databaseStatus.mockResolvedValue({ state: 'damaged', latestBackup: '2026-09-28' }));
      expect(document.activeElement).toBe(el.querySelector('#problem-title'));

      const restore = button(el, 'Restore the backup');
      desktop.restoreLatestBackup.mockImplementation(async () => {
        await vi.waitFor(() => expect(restore.disabled).toBe(true)); // a busy button is switched off,
        // and a real window then drops the cursor. jsdom ignores blur() on a button that is switched off, so drop it from the heading.
        const heading = el.querySelector<HTMLElement>('#problem-title')!;
        heading.focus();
        heading.blur();
        expect(document.activeElement).toBe(document.body);
        throw 'the backup is locked';
      });
      await press(fixture, restore);
      await vi.waitFor(() => expect(desktop.restoreLatestBackup.mock.settledResults[0]?.type).toBe('rejected'));
      expect(desktop.restoreLatestBackup.mock.settledResults[0].value).toBe('the backup is locked');
      await vi.waitFor(() => {
        expect(restore.disabled).toBe(false);
        expect(document.activeElement).toBe(restore);
      });
    });

    it('goes to the search box after a restore that worked, since the Restore button left with its screen', async () => {
      const { fixture, el } = await render(undefined, ({ desktop }) => desktop.databaseStatus.mockResolvedValue({ state: 'damaged', latestBackup: '2026-09-28' }));
      await press(fixture, button(el, 'Restore the backup'));
      await vi.waitFor(() => expect(el.querySelector('.restored')).not.toBeNull());
      await vi.waitFor(() => expect(document.activeElement).toBe(el.querySelector('input[type="search"]')));
    });
  });

  describe('Ctrl+F while the panel floats over the table', () => {
    const narrow = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('1240'), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    const ctrlF = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', code: 'KeyF', ctrlKey: true, cancelable: true }));
    afterEach(() => vi.unstubAllGlobals());

    it('closes the drawer and puts the cursor in search', async () => {
      narrow();
      const { fixture, el } = await render();
      (el.querySelector('tr.job-row') as HTMLElement).click();
      await fixture.whenStable();
      ctrlF();
      await vi.waitFor(() => expect(el.querySelector('app-job-panel')).toBeNull());
      await vi.waitFor(() => expect(document.activeElement).toBe(el.querySelector('input[type="search"]')));
    });

    it('asks first when the job has unsaved changes, and stays put on Keep editing', async () => {
      narrow();
      const { fixture, el } = await render();
      (el.querySelector('tr.job-row') as HTMLElement).click();
      await fixture.whenStable();
      const name = el.querySelector('#name') as HTMLInputElement;
      name.value = 'Changed';
      name.dispatchEvent(new Event('input'));
      ctrlF();
      await vi.waitFor(() => expect(document.querySelector('.p-confirmdialog-reject-button')).not.toBeNull());
      (document.querySelector('.p-confirmdialog-reject-button') as HTMLButtonElement).click();
      await fixture.whenStable();
      expect(el.querySelector('app-job-panel')).not.toBeNull();
    });
  });

  describe('Ctrl+F while a dialog is open', () => {
    const ctrlF = () => {
      const event = new KeyboardEvent('keydown', { key: 'f', code: 'KeyF', ctrlKey: true, cancelable: true });
      document.dispatchEvent(event);
      return event;
    };
    const dialogButton = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('.p-dialog button')].find((b) => b.textContent!.includes(label))!;

    it('leaves the cursor in Settings, and still keeps the webview\'s own Find shut', async () => {
      const { fixture, el } = await render();
      ([...el.querySelectorAll<HTMLButtonElement>('.topbar button')].find((b) => b.textContent!.includes('Settings'))!).click();
      await fixture.whenStable();
      const inside = dialogButton('Back up now');
      inside.focus();
      expect(ctrlF().defaultPrevented).toBe(true);
      await fixture.whenStable();
      expect(document.activeElement).toBe(inside);
    });

    it('leaves the cursor on a question', async () => {
      const { fixture, el } = await render();
      (el.querySelector('tr.job-row .name-btn') as HTMLButtonElement).click();
      await fixture.whenStable();
      (el.querySelector('app-job-panel .delete button') as HTMLButtonElement).click();
      await fixture.whenStable();
      const keep = document.querySelector('.p-confirmdialog-reject-button') as HTMLButtonElement;
      keep.focus();
      ctrlF();
      await fixture.whenStable();
      expect(document.activeElement).toBe(keep);
      expect(el.querySelector('app-job-panel')).not.toBeNull();
    });
  });

  describe("when the jobs file won't open", () => {
    const damaged =({ desktop }: { desktop: { databaseStatus: Mock } }) =>
      desktop.databaseStatus.mockResolvedValue({ state: 'damaged', latestBackup: '2026-09-28' });
    const restoreButton = (el: HTMLElement) => [...el.querySelectorAll<HTMLButtonElement>('main.problem button')].find((b) => b.textContent!.includes('Restore'));
    const text = (el: HTMLElement) => el.textContent!.replace(/\s+/g, ' ');

    it('offers the latest backup instead of opening anything', async () => {
      const { el, repo, desktop, settingsRepo } = await render(undefined, damaged);
      expect(text(el)).toContain("RailBoard can't open your jobs");
      expect(text(el)).toContain('The jobs file on this laptop is damaged.');
      expect(text(el)).toContain('Your latest backup is from 09/28/2026. Restoring it brings back everything up to that day. Anything entered after it needs to be entered again.');
      expect(restoreButton(el)!.textContent).toContain('Restore the backup from 09/28/2026');
      expect([...el.querySelectorAll('.topbar button')].map((b) => b.textContent!.trim())).toEqual(['Help']); // decision 19
      expect(el.querySelector('app-job-table')).toBeNull();
      // Nothing may open the database: that would create an empty one, or lock the damaged one.
      expect(repo.list).not.toHaveBeenCalled();
      expect(settingsRepo.all).not.toHaveBeenCalled();
      expect(desktop.backup).not.toHaveBeenCalled();
    });

    it('restores, shows the jobs, and says which backup they came from until dismissed', async () => {
      const { fixture, el, desktop, settingsRepo } = await render(undefined, damaged);
      restoreButton(el)!.click();
      await vi.waitFor(() => expect(el.querySelectorAll('tr.job-row')).toHaveLength(2));
      await fixture.whenStable();
      expect(desktop.restoreLatestBackup).toHaveBeenCalledWith('20260930-090000');
      expect(el.querySelector('main.problem')).toBeNull();
      const banner = el.querySelector('.restored')!;
      expect(banner.getAttribute('role')).toBe('status');
      expect(text(banner as HTMLElement)).toContain('Restored from the backup of 09/28/2026. Anything entered after that needs to be entered again.');
      expect(settingsRepo.set).toHaveBeenCalledWith('restoredFrom', '2026-09-28');

      [...banner.querySelectorAll('button')].find((b) => b.textContent!.includes('Dismiss'))!.click();
      await fixture.whenStable();
      expect(el.querySelector('.restored')).toBeNull();
      expect(settingsRepo.set).toHaveBeenLastCalledWith('restoredFrom', '');
    });

    it('still shows the banner the next time RailBoard opens', async () => {
      const { el } = await render(undefined, ({ settingsRepo }) => settingsRepo.all.mockResolvedValue({ restoredFrom: '2026-09-28' }));
      expect(text(el)).toContain('Restored from the backup of 09/28/2026.');
    });

    it('says to call Donovan when the file is missing and no backup opens', async () => {
      const { el } = await render(undefined, ({ desktop }) => desktop.databaseStatus.mockResolvedValue({ state: 'missing', latestBackup: null }));
      expect(text(el)).toContain('The jobs file on this laptop is missing.');
      expect(text(el)).toContain('There is no backup to restore. Call Donovan before doing anything else.');
      expect(restoreButton(el)).toBeUndefined();
    });

    it('offers no restore when the file is only busy, and opens nothing', async () => {
      const { el, repo, desktop } = await render(undefined, ({ desktop }) => desktop.databaseStatus.mockResolvedValue({ state: 'busy', latestBackup: null }));
      expect(text(el)).toContain("The jobs file is there, but RailBoard can't read it right now. Another program may be using it. Nothing in it was changed.");
      expect(text(el)).toContain("Close RailBoard, wait a minute, then open it again. If it still won't open, call Donovan.");
      expect(text(el)).not.toContain('backup');
      expect(restoreButton(el)).toBeUndefined();
      expect(repo.list).not.toHaveBeenCalled();
      expect(desktop.backup).not.toHaveBeenCalled();
    });

    it('stays on the restore screen when restoring fails', async () => {
      const { el } = await render(undefined, (mocks) => {
        damaged(mocks);
        mocks.desktop.restoreLatestBackup.mockRejectedValue('access denied');
      });
      restoreButton(el)!.click();
      await vi.waitFor(() => expect(document.querySelector('.p-toast-summary')?.textContent).toContain('Could not restore the backup'));
      expect(el.querySelector('main.problem')).not.toBeNull();
    });

    it.each(['ok', 'new'] as const)('opens normally when the file is %s', async (state) => {
      const { el } = await render(undefined, ({ desktop }) => desktop.databaseStatus.mockResolvedValue({ state, latestBackup: null }));
      expect(el.querySelectorAll('tr.job-row')).toHaveLength(2);
    });

    it('opens nothing when the check itself fails: a file that was not checked is not taken for a good one', async () => {
      const { el, repo, desktop } = await render(undefined, ({ desktop }) => desktop.databaseStatus.mockRejectedValue('no such command'));
      expect(text(el)).toContain("RailBoard can't open your jobs");
      expect(text(el)).toContain('RailBoard could not check the jobs file, so it did not open it. Nothing in it was changed.');
      expect(text(el)).toContain("Close RailBoard and open it again. If it still won't open, call Donovan.");
      expect(restoreButton(el)).toBeUndefined();
      expect(repo.list).not.toHaveBeenCalled();
      expect(desktop.backup).not.toHaveBeenCalled();
      expect(desktop.backupBeforeUpdate).not.toHaveBeenCalled();
      expect(desktop.log).toHaveBeenCalledWith('error', 'Could not check the jobs file: no such command');
    });

    it('shows one screen when the jobs file does not open, and reads nothing from it', async () => {
      const { el, repo, desktop, settingsRepo, fieldsRepo } = await render(undefined, ({ openDb }) => openDb.mockRejectedValue('while executing migration 2: disk full'));
      expect(text(el)).toContain("RailBoard can't open your jobs");
      expect(text(el)).toContain('The jobs file is there, but RailBoard could not open it.');
      expect(text(el)).toContain("Close RailBoard and open it again. If it still won't open, call Donovan.");
      expect(restoreButton(el)).toBeUndefined();
      expect(desktop.backup).toHaveBeenCalled(); // the copy comes before the file is opened
      expect(text(el)).toContain('RailBoard saved a backup of your jobs just before it tried to open the file. It is in Documents\\RailBoard Backups.');
      expect(settingsRepo.all).not.toHaveBeenCalled();
      expect(fieldsRepo.list).not.toHaveBeenCalled();
      expect(repo.list).not.toHaveBeenCalled();
      expect(document.querySelector('.p-toast-summary')).toBeNull();
      expect(desktop.log).toHaveBeenCalledWith('error', 'Could not open the jobs file: while executing migration 2: disk full');
    });

    it.each([
      ['failed', (desktop: Mocks['desktop']) => desktop.backup.mockRejectedValue('disk full')],
      ['found no file to copy', (desktop: Mocks['desktop']) => desktop.backup.mockResolvedValue(null)],
      ['was never reached', (desktop: Mocks['desktop']) => desktop.backupBeforeUpdate.mockRejectedValue('disk full')],
    ])('promises no backup on that screen when the backup at this launch %s', async (_what, arrange) => {
      const { el } = await render(undefined, ({ desktop, openDb }) => {
        arrange(desktop);
        openDb.mockRejectedValue('database is locked');
      });
      expect(text(el)).toContain('The jobs file is there, but RailBoard could not open it.');
      expect(text(el)).not.toContain('backup');
    });

    it('writes no restore note when the restored file does not open', async () => {
      const { el, settingsRepo } = await render(undefined, (mocks) => {
        damaged(mocks);
        mocks.openDb.mockRejectedValue('database is locked');
      });
      restoreButton(el)!.click();
      await vi.waitFor(() => expect(text(el)).toContain('The jobs file is there, but RailBoard could not open it.'));
      expect(settingsRepo.set).not.toHaveBeenCalled();
    });
  });

  describe('Email Report', () => {
    const clickReport = async (fixture: Mocks['fixture'], el: HTMLElement) => {
      [...el.querySelectorAll<HTMLButtonElement>('.topbar button')].find((b) => b.textContent!.includes('Email Report'))!.click();
      await fixture.whenStable();
    };
    const summaries = (el: HTMLElement) => [...el.querySelectorAll('.p-toast-summary')].map((s) => s.textContent!.trim());
    const SAVED_NOT_OPENED = 'The report was saved, but the email or its folder did not open';

    it('sits between Add Job and Save PDF', async () => {
      const { el } = await render();
      expect([...el.querySelectorAll('.topbar button')].map((b) => b.textContent!.trim())).toEqual(['Add Job', 'Email Report', 'Save PDF', 'Settings', 'Help']);
    });

    it('saves the PDF, opens an email to the boss, shows the file, and says what to do next', async () => {
      const { fixture, el, desktop, pdf } = await render(undefined, ({ settingsRepo }) => settingsRepo.all.mockResolvedValue({ bossEmail: 'boss@example.com' }));
      await clickReport(fixture, el);
      expect(pdf.render).toHaveBeenCalledWith(expect.objectContaining({ pageOrientation: 'landscape' }));
      expect(desktop.saveReport).toHaveBeenCalledWith('Job status 2026-09-30 0900.pdf', expect.any(Uint8Array));
      const url = desktop.openUrl.mock.calls[0][0] as string;
      expect(url.startsWith('mailto:boss@example.com?subject=Job%20status%20%E2%80%93%2009%2F30%2F2026&body=2%20open%20jobs')).toBe(true);
      expect(desktop.showInFolder).toHaveBeenCalledWith('C:\\Users\\Dad\\Documents\\RailBoard Reports\\Job status 2026-09-30 0900.pdf');
      await vi.waitFor(() => expect(summaries(el)).toEqual(['Report ready']));
      expect(el.querySelector('.p-toast-detail')!.textContent).toContain('Drag the selected PDF into the email, then press Send.');
      // Counts only in the log: no names.
      expect(desktop.log).toHaveBeenCalledWith('info', 'report: 2 open, 0 very late, 1 late, 0 date unread');
    });

    it('logs how many open jobs had a production date it could not read: a number, never which jobs', async () => {
      const { fixture, el, desktop } = await render([
        makeJob({ id: 1, jobNumber: 'J1', name: 'Alice', productionDate: '2026-09-25' }),
        makeJob({ id: 2, jobNumber: 'J2', name: 'Bob', productionDate: '2026-09-01' }),
        makeJob({ id: 3, jobNumber: 'J3', name: 'Cy', productionDate: '202-09-20' }),
      ]);
      await clickReport(fixture, el);
      expect(desktop.log).toHaveBeenCalledWith('info', 'report: 3 open, 0 very late, 1 late, 1 date unread');
    });

    it('keeps the next step on screen until Dad closes it: the email and the folder open on top of it', async () => {
      const { fixture, el } = await render();
      const add = vi.spyOn(fixture.debugElement.injector.get(MessageService), 'add');
      await clickReport(fixture, el);
      expect(add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Report ready', sticky: true }));
    });

    it("dates the report today when the app was left open overnight", async () => {
      const { fixture, el, desktop } = await render();
      vi.setSystemTime(new Date(2026, 9, 1, 8, 0));
      await clickReport(fixture, el);
      expect(desktop.openUrl.mock.calls[0][0]).toContain(encodeURIComponent('10/01/2026'));
    });

    it('still makes the report with no boss email saved, and says where to add it', async () => {
      const { fixture, el, desktop } = await render();
      await clickReport(fixture, el);
      expect((desktop.openUrl.mock.calls[0][0] as string).startsWith('mailto:?subject=')).toBe(true);
      await vi.waitFor(() => expect(el.querySelector('.p-toast-detail')!.textContent).toContain("Add the boss's email in Settings"));
    });

    it('opens no email when the PDF cannot be saved, and says so', async () => {
      const { fixture, el, desktop } = await render(undefined, ({ desktop }) => desktop.saveReport.mockRejectedValue('Access is denied.'));
      await clickReport(fixture, el);
      expect(desktop.openUrl).not.toHaveBeenCalled();
      expect(desktop.showInFolder).not.toHaveBeenCalled();
      await vi.waitFor(() => expect(summaries(el)).toEqual(['Could not make the report']));
    });

    it('keeps customer names out of the log when the email cannot be opened', async () => {
      const { fixture, el, desktop } = await render(undefined, ({ desktop }) =>
        desktop.openUrl.mockImplementation(async (url: string) => {
          throw new Error(`cannot open ${url}`);
        }),
      );
      await clickReport(fixture, el);
      await vi.waitFor(() => expect(summaries(el)).toEqual([SAVED_NOT_OPENED]));
      expect(desktop.log).toHaveBeenCalledWith('error', SAVED_NOT_OPENED);
      expect(desktop.log.mock.calls.flat().join(' ')).not.toContain('Bob');
    });

    it('says the PDF is saved, and where, when only the folder cannot be opened', async () => {
      const { fixture, el, desktop } = await render(undefined, ({ desktop }) => desktop.showInFolder.mockRejectedValue('explorer did not start'));
      await clickReport(fixture, el);
      await vi.waitFor(() => expect(summaries(el)).toEqual([SAVED_NOT_OPENED]));
      expect(el.querySelector('.p-toast-detail')!.textContent).toContain('The PDF is in Documents, in the RailBoard Reports folder.');
      expect(desktop.saveReport).toHaveBeenCalledTimes(1);
    });

    it('makes one report when the button is clicked twice', async () => {
      const { fixture, el, desktop } = await render();
      const button = [...el.querySelectorAll<HTMLButtonElement>('.topbar button')].find((b) => b.textContent!.includes('Email Report'))!;
      button.click();
      button.click();
      await fixture.whenStable();
      expect(desktop.saveReport).toHaveBeenCalledTimes(1);
    });

    it('is not offered while the jobs cannot be opened', async () => {
      const { el } = await render(undefined, ({ desktop }) => desktop.databaseStatus.mockResolvedValue({ state: 'damaged', latestBackup: null }));
      expect(el.querySelector('.topbar')!.textContent).not.toContain('Email Report');
    });
  });

  describe('Save PDF', () => {
    const clickSave = async (fixture: Mocks['fixture'], el: HTMLElement) => {
      [...el.querySelectorAll<HTMLButtonElement>('.topbar button')].find((b) => b.textContent!.includes('Save PDF'))!.click();
      await fixture.whenStable();
    };
    const summaries = (el: HTMLElement) => [...el.querySelectorAll('.p-toast-summary')].map((s) => s.textContent!.trim());
    const PATH = 'C:\\Users\\Dad\\Documents\\RailBoard Reports\\Job status 2026-09-30 0900.pdf';

    it('saves the same PDF as Email Report and opens it, with no email and no folder', async () => {
      const { fixture, el, desktop, pdf } = await render(undefined, ({ settingsRepo }) => settingsRepo.all.mockResolvedValue({ bossEmail: 'boss@example.com' }));
      await clickSave(fixture, el);
      expect(pdf.render).toHaveBeenCalledWith(expect.objectContaining({ pageOrientation: 'landscape' }));
      expect(desktop.saveReport).toHaveBeenCalledWith('Job status 2026-09-30 0900.pdf', expect.any(Uint8Array));
      expect(desktop.openFile).toHaveBeenCalledWith(PATH);
      expect(desktop.openUrl).not.toHaveBeenCalled();
      expect(desktop.showInFolder).not.toHaveBeenCalled();
      await vi.waitFor(() => expect(summaries(el)).toEqual(['PDF saved']));
      expect(el.querySelector('.p-toast-detail')!.textContent).toContain('It is also in Documents, in the RailBoard Reports folder.');
      expect(desktop.log).toHaveBeenCalledWith('info', 'pdf: 2 open, 0 very late, 1 late, 0 date unread');
    });

    it('opens nothing when the PDF cannot be saved, and says so', async () => {
      const { fixture, el, desktop } = await render(undefined, ({ desktop }) => desktop.saveReport.mockRejectedValue('Access is denied.'));
      await clickSave(fixture, el);
      expect(desktop.openFile).not.toHaveBeenCalled();
      await vi.waitFor(() => expect(summaries(el)).toEqual(['Could not make the PDF']));
    });

    it('says the PDF is saved, and where, when it cannot be opened', async () => {
      const { fixture, el, desktop } = await render(undefined, ({ desktop }) => desktop.openFile.mockRejectedValue('no program for .pdf'));
      await clickSave(fixture, el);
      await vi.waitFor(() => expect(summaries(el)).toEqual(['The PDF was saved, but it did not open']));
      expect(el.querySelector('.p-toast-detail')!.textContent).toContain('It is in Documents, in the RailBoard Reports folder.');
      expect(desktop.saveReport).toHaveBeenCalledTimes(1);
    });

    it('makes one PDF when it and Email Report are clicked together', async () => {
      const { fixture, el, desktop } = await render();
      const buttons = [...el.querySelectorAll<HTMLButtonElement>('.topbar button')];
      const save = buttons.find((b) => b.textContent!.includes('Save PDF'))!;
      save.click();
      save.click();
      buttons.find((b) => b.textContent!.includes('Email Report'))!.click();
      await fixture.whenStable();
      expect(desktop.saveReport).toHaveBeenCalledTimes(1);
    });

    it('is not offered while the jobs cannot be opened', async () => {
      const { el } = await render(undefined, ({ desktop }) => desktop.databaseStatus.mockResolvedValue({ state: 'damaged', latestBackup: null }));
      expect(el.querySelector('.topbar')!.textContent).not.toContain('Save PDF');
    });
  });

  describe('a newer version', () => {
    const never = () => new Promise<void>(() => {});
    const newer =
      (install: AppUpdate['install'] = never) =>
      ({ desktop }: { desktop: { findUpdate: Mock } }) =>
        desktop.findUpdate.mockResolvedValue({ version: '0.1.1', install });
    const button = (el: HTMLElement, label: string) => [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.trim() === label);
    const press = async (fixture: ComponentFixture<App>, el: HTMLElement, label: string) => {
      button(el, label)!.click();
      await fixture.whenStable();
    };

    it('offers it in a banner with Install now and Later', async () => {
      const { el } = await render(undefined, newer());
      const banner = el.querySelector('[data-update]')!;
      expect(banner.getAttribute('role')).toBe('status');
      expect(banner.textContent).toContain('A new version of RailBoard is ready.');
      expect(banner.textContent).toContain('Installing takes about a minute. RailBoard closes and opens again by itself. Your jobs stay as they are.');
      expect(button(el, 'Install now')).toBeTruthy();
      expect(button(el, 'Later')).toBeTruthy();
    });

    it('shows no banner when this is the newest version', async () => {
      const { el } = await render();
      expect(el.querySelector('[data-update]')).toBeNull();
    });

    it('shows nothing when it cannot ask, and the jobs still load', async () => {
      const { el } = await render([], ({ desktop }) => desktop.findUpdate.mockRejectedValue(new Error('no internet')));
      expect(el.querySelector('[data-update]')).toBeNull();
      expect(el.querySelector('.empty')!.textContent).toContain('No jobs yet');
    });

    it('Later takes the banner away', async () => {
      const { fixture, el } = await render(undefined, newer());
      await press(fixture, el, 'Later');
      expect(el.querySelector('[data-update]')).toBeNull();
    });

    it('puts the cursor in the search box after Later, since the button left with its line', async () => {
      const { fixture, el } = await render(undefined, newer());
      button(el, 'Later')!.focus(); // as in a real window
      await press(fixture, el, 'Later');
      await vi.waitFor(() => expect(document.activeElement).toBe(el.querySelector('input[type="search"]')));
    });

    it("puts the cursor on the heading after Later on the can't-open screen, which has no search box", async () => {
      const { fixture, el } = await render(undefined, (mocks) => {
        newer()(mocks);
        mocks.desktop.databaseStatus.mockResolvedValue({ state: 'damaged', latestBackup: null });
      });
      button(el, 'Later')!.focus();
      await press(fixture, el, 'Later');
      expect(el.querySelector('[data-update]')).toBeNull();
      await vi.waitFor(() => expect(document.activeElement).toBe(el.querySelector('#problem-title')));
    });

    it('still offers it when the jobs cannot be opened', async () => {
      const { el } = await render(undefined, (mocks) => {
        newer()(mocks);
        mocks.desktop.databaseStatus.mockResolvedValue({ state: 'damaged', latestBackup: null });
      });
      expect(el.querySelector('.problem')).not.toBeNull();
      expect(el.querySelector('[data-update]')).not.toBeNull();
    });

    it('covers the window while it downloads, and says how far it is', async () => {
      let bytes!: (chunk: number, total: number | null) => void;
      const { fixture, el } = await render(undefined, newer((onBytes) => ((bytes = onBytes), never())));
      await press(fixture, el, 'Install now');
      const wait = el.querySelector('[data-update-wait]')!;
      expect(wait.querySelector('h2')!.textContent).toBe('Getting the new version…');
      expect(wait.textContent).toContain('Downloading…');
      expect(wait.textContent).toContain('On a slow connection this can take a few minutes. It stops by itself if it takes too long.');
      expect(el.querySelector('[data-update]')).toBeNull();
      expect(el.querySelector('.topbar')!.hasAttribute('inert')).toBe(true);
      bytes(25, 100);
      await fixture.whenStable();
      expect(wait.textContent).toContain('25%');
      expect(wait.querySelector('progress')!.getAttribute('value')).toBe('25');
    });

    it('brings the window back and says so when the download fails', async () => {
      const { fixture, el, desktop } = await render(undefined, newer(() => Promise.reject(new Error('timed out'))));
      await press(fixture, el, 'Install now');
      const banner = el.querySelector('[data-update]')!;
      expect(banner.getAttribute('role')).toBe('alert');
      expect(banner.textContent).toContain('The new version could not be installed. Your jobs stay as they are. Check that the laptop is online, then press Install now. If it keeps happening, press Later and call Donovan.');
      expect(el.querySelector('[data-update-wait]')).toBeNull();
      expect(el.querySelector('.topbar')!.hasAttribute('inert')).toBe(false);
      expect(document.activeElement).toBe(button(el, 'Install now'));
      expect(desktop.log).toHaveBeenCalledWith('error', expect.stringContaining('Could not get the update'));
    });

    it('says once that RailBoard was updated', async () => {
      const { settingsRepo } = await render(undefined, ({ desktop, settingsRepo }) => {
        desktop.appVersion.mockResolvedValue('0.1.1');
        settingsRepo.all.mockResolvedValue({ lastVersion: '0.1.0' });
      });
      // Read the message the way this file's other message tests do.
      expect(document.body.textContent).toContain('RailBoard was updated to version 0.1.1.');
      expect(settingsRepo.set).toHaveBeenCalledWith('lastVersion', '0.1.1');
    });

    it('says nothing about an update on an ordinary start, or when the version cannot be read', async () => {
      const { el, desktop } = await render([], ({ desktop }) => desktop.appVersion.mockRejectedValue('no such command'));
      expect(document.body.textContent).not.toContain('was updated');
      expect(el.querySelector('.empty')!.textContent).toContain('No jobs yet');
      expect(desktop.log).toHaveBeenCalledWith('error', expect.stringContaining('version'));
    });

    it('does not call a restored backup an update, and still notes the version', async () => {
      const { fixture, el, settingsRepo } = await render(undefined, ({ desktop, settingsRepo }) => {
        desktop.databaseStatus.mockResolvedValue({ state: 'damaged', latestBackup: '2026-09-28' });
        desktop.appVersion.mockResolvedValue('0.1.1');
        // The backup was made before this version wrote its own number.
        settingsRepo.all.mockResolvedValue({ lastVersion: '0.1.0' });
      });
      [...el.querySelectorAll<HTMLButtonElement>('main.problem button')].find((b) => b.textContent!.includes('Restore'))!.click();
      await vi.waitFor(() => expect(el.querySelector('.restored')).not.toBeNull());
      await fixture.whenStable();
      expect(settingsRepo.set).toHaveBeenCalledWith('lastVersion', '0.1.1');
      expect(document.body.textContent).not.toContain('was updated');
    });

    it('asks about unsaved changes before installing', async () => {
      const install = vi.fn(never);
      const { fixture, el } = await render(undefined, newer(install));
      (el.querySelector('tr.job-row') as HTMLElement).click();
      await fixture.whenStable();
      const name = el.querySelector('#name') as HTMLInputElement;
      name.value = 'Changed';
      name.dispatchEvent(new Event('input'));
      button(el, 'Install now')!.click();
      await vi.waitFor(() => expect(document.querySelector('.p-confirmdialog-reject-button')).not.toBeNull());
      expect(document.querySelector('.p-confirmdialog')!.textContent).toContain('Unsaved changes');
      expect(install).not.toHaveBeenCalled();
      (document.querySelector('.p-confirmdialog-reject-button') as HTMLButtonElement).click();
      await fixture.whenStable();
      expect(install).not.toHaveBeenCalled();
      expect(el.querySelector('[data-update]')).not.toBeNull();
    });

    it('installs after Discard changes, and closes the panel with them', async () => {
      const install = vi.fn(never);
      const { fixture, el } = await render(undefined, newer(install));
      (el.querySelector('tr.job-row') as HTMLElement).click();
      await fixture.whenStable();
      const name = el.querySelector('#name') as HTMLInputElement;
      name.value = 'Changed';
      name.dispatchEvent(new Event('input'));
      button(el, 'Install now')!.click();
      await vi.waitFor(() => expect(document.querySelector('.p-confirmdialog-accept-button')).not.toBeNull());
      (document.querySelector('.p-confirmdialog-accept-button') as HTMLButtonElement).click();
      await vi.waitFor(() => expect(install).toHaveBeenCalledTimes(1));
      await fixture.whenStable();
      expect(el.querySelector('app-job-panel')).toBeNull();
      expect(el.querySelector('[data-update-wait]')).not.toBeNull();
    });
  });
});
