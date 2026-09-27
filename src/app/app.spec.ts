import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { Desktop } from './desktop';
import { JobsRepository } from './jobs/jobs.repository';
import { makeJob } from './jobs/testing';

describe('App', () => {
  async function render() {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 8, 30, 9, 0));
    const repo = {
      list: vi.fn(async () => [
        makeJob({ id: 1, jobNumber: 'J1', name: 'Alice', productionDate: '2026-09-25' }),
        makeJob({ id: 2, jobNumber: 'J2', name: 'Bob', productionDate: '2026-09-01' }),
      ]),
      setDone: vi.fn(async () => {}),
    };
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        { provide: JobsRepository, useValue: repo },
        { provide: Desktop, useValue: { onCloseRequested: vi.fn(async () => {}), openUrl: vi.fn() } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement, repo };
  }

  afterEach(() => vi.useRealTimers());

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

  it('opens the panel for a clicked job', async () => {
    const { fixture, el } = await render();
    (el.querySelector('tr.job-row') as HTMLElement).click();
    await fixture.whenStable();
    expect(el.querySelector('app-job-panel h2')!.textContent).toContain('Job J');
  });
});
