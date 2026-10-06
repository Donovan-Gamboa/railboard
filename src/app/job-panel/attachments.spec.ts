import { TestBed } from '@angular/core/testing';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { Desktop } from '../desktop';
import { Attachment, AttachmentsRepository } from './attachments.repository';
import { Attachments } from './attachments';

describe('Attachments', () => {
  const CONTRACT = 'C:\\Users\\Dad\\Documents\\Contracts\\contract.pdf';
  const PHOTO = 'D:\\Photos\\porch.jpg';
  const MOVED = 'C:\\Users\\Dad\\Desktop\\contract.pdf';

  async function render(jobId: number | null = 7, saved: Attachment[] = [{ id: 1, jobId: 7, path: CONTRACT }], missing: string[] = []) {
    const rows = [...saved];
    const gone = new Set(missing);
    const repo = {
      list: vi.fn(async (id: number) => rows.filter((r) => r.jobId === id)),
      add: vi.fn(async (id: number, path: string) => void rows.push({ id: rows.length + 1, jobId: id, path })),
      relink: vi.fn(async (id: number, path: string) => void (rows.find((r) => r.id === id)!.path = path)),
      remove: vi.fn(async (id: number) => void rows.splice(rows.findIndex((r) => r.id === id), 1)),
    };
    const desktop = {
      pickFile: vi.fn(async (): Promise<string | null> => PHOTO),
      openFile: vi.fn(async (_path: string) => {}),
      showInFolder: vi.fn(async (_path: string) => {}),
      pathsExist: vi.fn(async (paths: string[]) => paths.map((p) => !gone.has(p))),
    };
    await TestBed.configureTestingModule({
      imports: [Attachments],
      providers: [ConfirmationService, MessageService, { provide: AttachmentsRepository, useValue: repo }, { provide: Desktop, useValue: desktop }],
    }).compileComponents();
    const fixture = TestBed.createComponent(Attachments);
    fixture.componentRef.setInput('jobId', jobId);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const text = () => el.textContent!.replace(/\s+/g, ' ');
    const button = (label: string) => [...el.querySelectorAll('button')].find((b) => b.textContent!.includes(label));
    const click = async (label: string) => {
      button(label)!.click();
      await fixture.whenStable();
    };
    const toasts = vi.spyOn(TestBed.inject(MessageService), 'add');
    const confirmation = TestBed.inject(ConfirmationService);
    const confirmWith = (answer: 'accept' | 'reject') =>
      vi.spyOn(confirmation, 'confirm').mockImplementation((c) => {
        c[answer]?.();
        return confirmation;
      });
    return { fixture, el, text, button, click, repo, desktop, toasts, confirmWith, gone };
  }

  it('asks for the job to be saved before files can be added', async () => {
    const { text, button, repo } = await render(null);
    expect(text()).toContain('Save the job first, then you can add files.');
    expect(button('Add file')).toBeUndefined();
    expect(repo.list).not.toHaveBeenCalled();
  });

  it('says so when the job has no files yet', async () => {
    const { text, button } = await render(7, []);
    expect(text()).toContain('No files yet.');
    expect(button('Add file')).toBeDefined();
  });

  it('shows the file name with its folder, and opens the file or its folder', async () => {
    const { el, click, desktop } = await render();
    expect(el.querySelector('.name')!.textContent).toBe('contract.pdf');
    expect(el.querySelector('.folder')!.textContent).toBe('C:\\Users\\Dad\\Documents\\Contracts');
    await click('Open');
    expect(desktop.openFile).toHaveBeenCalledWith(CONTRACT);
    await click('Show in folder');
    expect(desktop.showInFolder).toHaveBeenCalledWith(CONTRACT);
  });

  it('names the file on each button for screen readers', async () => {
    const { el } = await render();
    expect([...el.querySelectorAll('li button')].map((b) => b.getAttribute('aria-label'))).toEqual([
      'Open contract.pdf', 'Show in folder: contract.pdf', 'Remove the shortcut to contract.pdf',
    ]);
  });

  it('names a missing file on its Find it again button', async () => {
    const { el } = await render(7, [{ id: 1, jobId: 7, path: CONTRACT }], [CONTRACT]);
    expect(el.querySelector('li button')!.getAttribute('aria-label')).toBe('Find it again… contract.pdf');
  });

  it('adds the picked file as a shortcut at once', async () => {
    const { el, click, repo } = await render();
    await click('Add file');
    expect(repo.add).toHaveBeenCalledWith(7, PHOTO);
    expect([...el.querySelectorAll('.name')].map((n) => n.textContent)).toEqual(['contract.pdf', 'porch.jpg']);
  });

  it('says that files are saved right away, in the section and after each add', async () => {
    const { text, click, toasts } = await render();
    expect(text()).toContain('Adding or removing a file is saved right away. It does not wait for Save.');
    await click('Add file');
    expect(toasts).toHaveBeenCalledWith({ severity: 'success', summary: 'File added', detail: 'porch.jpg is saved with this job.' });
  });

  it('adds nothing when the file window is cancelled', async () => {
    const { click, repo, desktop, toasts } = await render();
    desktop.pickFile.mockResolvedValue(null);
    await click('Add file');
    expect(repo.add).not.toHaveBeenCalled();
    expect(toasts).not.toHaveBeenCalled();
  });

  it('says in words when a file is not where the shortcut points, and does not offer Open', async () => {
    const { text, button, el } = await render(7, undefined, [CONTRACT]);
    expect(text()).toContain('File not found');
    expect(text()).toContain('It may have been moved, renamed or deleted.');
    expect(el.querySelector('.name')!.textContent).toBe('contract.pdf');
    expect(button('Open')).toBeUndefined();
    expect(button('Show in folder')).toBeUndefined();
    expect(button('Find it again')).toBeDefined();
    expect(button('Remove')).toBeDefined();
  });

  it('repairs a shortcut with Find it again', async () => {
    const { text, click, button, repo, desktop } = await render(7, undefined, [CONTRACT]);
    desktop.pickFile.mockResolvedValue(MOVED);
    await click('Find it again');
    expect(repo.relink).toHaveBeenCalledWith(1, MOVED);
    expect(text()).not.toContain('File not found');
    expect(text()).toContain('C:\\Users\\Dad\\Desktop');
    expect(button('Open')).toBeDefined();
  });

  // Windows answers a missing file with its own error window and keeps the app waiting behind it.
  it.each([['Open', 'openFile'], ['Show in folder', 'showInFolder']] as const)(
    'finds out on %s that the file has gone, and says so without asking Windows',
    async (label, call) => {
      const { text, click, button, desktop, toasts, gone } = await render();
      gone.add(CONTRACT);
      await click(label);
      expect(desktop[call]).not.toHaveBeenCalled();
      expect(toasts).toHaveBeenCalledWith({
        severity: 'warn',
        summary: 'File not found',
        detail: 'contract.pdf may have been moved, renamed or deleted. Use Find it again… to point to it.',
      });
      expect(text()).toContain('File not found');
      expect(button('Find it again')).toBeDefined();
    },
  );

  it('says so, without logging the file name, when Windows cannot open a file that is there', async () => {
    const { text, click, desktop, toasts } = await render();
    desktop.openFile.mockRejectedValue('No program is set up to open C:\\Users\\Dad\\Documents\\Contracts\\contract.pdf');
    await click('Open');
    expect(toasts).toHaveBeenCalledWith(expect.objectContaining({
      summary: 'Could not open the file',
      data: expect.objectContaining({ logDetails: false }),
    }));
    expect(text()).not.toContain('File not found');
  });

  it('adds nothing, and says so, when the picked file is already with the job', async () => {
    const { el, click, repo, desktop, toasts } = await render();
    desktop.pickFile.mockResolvedValue(CONTRACT.toUpperCase()); // Windows does not tell capitals apart in a path
    await click('Add file');
    expect(repo.add).not.toHaveBeenCalled();
    expect([...el.querySelectorAll('.name')].map((n) => n.textContent)).toEqual(['contract.pdf']);
    expect(toasts).toHaveBeenCalledWith({ severity: 'info', summary: 'Already added', detail: 'contract.pdf is already with this job. Nothing was added.' });
    expect(toasts).toHaveBeenCalledTimes(1);
  });

  it('says the shortcut was removed, and that the file is still there', async () => {
    const { click, toasts, confirmWith } = await render();
    confirmWith('accept');
    await click('Remove');
    expect(toasts).toHaveBeenCalledWith({ severity: 'success', summary: 'Shortcut removed', detail: 'contract.pdf itself is still where it was.' });
  });

  it('says only that it could not be removed when the shortcut could not be removed', async () => {
    const { click, repo, toasts, confirmWith } = await render();
    repo.remove.mockRejectedValue('database is locked');
    confirmWith('accept');
    await click('Remove');
    expect(toasts).toHaveBeenCalledTimes(1);
    expect(toasts).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error', summary: 'Could not remove the shortcut' }));
  });

  it('removes only the shortcut, after asking', async () => {
    const { text, click, repo, desktop, confirmWith } = await render();
    const confirm = confirmWith('accept');
    await click('Remove');
    expect(confirm.mock.calls[0][0]).toMatchObject({
      header: 'Remove this shortcut?',
      message: 'Remove the shortcut to contract.pdf? The file itself stays where it is.',
    });
    expect(repo.remove).toHaveBeenCalledWith(1);
    expect(text()).toContain('No files yet.');
    // Nothing touches the file itself.
    expect(desktop.openFile).not.toHaveBeenCalled();
  });

  it('moves the cursor to Add file when the shortcut it was on is removed', async () => {
    const { fixture, button, confirmWith } = await render();
    confirmWith('accept');
    button('Remove')!.focus();
    button('Remove')!.click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(button('Add file'));
  });

  it('keeps the shortcut when Dad answers Keep', async () => {
    const { click, repo, confirmWith } = await render();
    confirmWith('reject');
    await click('Remove');
    expect(repo.remove).not.toHaveBeenCalled();
  });

  it('says so, without logging the file name, when a shortcut cannot be saved', async () => {
    const { click, repo, toasts } = await render();
    repo.add.mockRejectedValue(new Error('database is locked'));
    await click('Add file');
    expect(toasts).toHaveBeenCalledWith(expect.objectContaining({
      summary: 'Could not add the file',
      data: expect.objectContaining({ logDetails: false }),
    }));
  });

  it("takes the last job's files off the screen, and does not say there are none, when a job's files cannot be loaded", async () => {
    const { fixture, el, text, repo, desktop, toasts, click } = await render(7, [{ id: 1, jobId: 7, path: CONTRACT }, { id: 2, jobId: 8, path: PHOTO }]);
    repo.list.mockRejectedValueOnce('database is locked');
    desktop.pickFile.mockResolvedValue(null); // Add file, then Cancel: nothing added, the list is read again
    fixture.componentRef.setInput('jobId', 8);
    await fixture.whenStable();
    expect(toasts).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Could not load the attachments' }));
    expect(el.querySelectorAll('.name')).toHaveLength(0);
    expect(text()).not.toContain('No files yet.');
    expect(text()).toContain("This job's files could not be loaded. Close the job and open it again.");
    // The next read that works shows the list again.
    await click('Add file');
    expect(text()).not.toContain('could not be loaded');
    expect([...el.querySelectorAll('.name')].map((n) => n.textContent)).toEqual(['porch.jpg']);
  });

  it("shows the other job's files when another job is opened", async () => {
    const { fixture, el } = await render(7, [{ id: 1, jobId: 7, path: CONTRACT }, { id: 2, jobId: 8, path: PHOTO }]);
    fixture.componentRef.setInput('jobId', 8);
    await fixture.whenStable();
    expect([...el.querySelectorAll('.name')].map((n) => n.textContent)).toEqual(['porch.jpg']);
  });
});
