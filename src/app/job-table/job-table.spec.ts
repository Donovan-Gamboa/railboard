import { TestBed } from '@angular/core/testing';
import { Column, moveColumn, resolveColumns } from '../jobs/columns';
import { CustomField } from '../jobs/custom-fields';
import { toRows } from '../jobs/filters';
import { makeJob } from '../jobs/testing';
import { JobTable } from './job-table';

describe('JobTable', () => {
  async function render(jobs = [makeJob({ id: 2, jobNumber: 'J2', productionDate: '2026-09-01' })]) {
    const fixture = TestBed.createComponent(JobTable);
    fixture.componentRef.setInput('rows', toRows(jobs, '2026-09-30'));
    await fixture.whenStable();
    return fixture;
  }

  it('shows Done without a number when the finish date is not known', async () => {
    const el: HTMLElement = (await render([makeJob({ id: 3, jobNumber: 'J3', productionDate: '2023-11-17', status: 'done', completedAt: null })])).nativeElement;
    const pill = el.querySelector('tr.job-row .days-pill')!;
    expect(pill.querySelector('.days-num')).toBeNull();
    expect(pill.textContent!.trim()).toBe('Done');
  });

  it('asks to check the date of an open job whose date cannot be read, and does not call it Done', async () => {
    const el: HTMLElement = (await render([makeJob({ id: 4, jobNumber: 'J4', productionDate: '202-09-20' })])).nativeElement;
    expect(el.querySelector('tr.job-row .days-pill')!.textContent!.trim()).toBe('Check the date');
  });

  it('explains that label in the legend, with what to do, only while such a job is in the list', async () => {
    const legend = (el: HTMLElement) => el.querySelector('details.legend')!.textContent!.replace(/\s+/g, ' ');
    expect(legend((await render()).nativeElement)).not.toContain('Check the date');
    TestBed.resetTestingModule();
    const el: HTMLElement = (await render([makeJob({ id: 4, jobNumber: 'J4', productionDate: '202-09-20' })])).nativeElement;
    expect(legend(el)).toContain("Check the date RailBoard cannot read this job's production date, so it cannot count the days. Click the job and enter the date again.");
    // A done job with such a date reads Done, and needs no line.
    TestBed.resetTestingModule();
    expect(legend((await render([makeJob({ id: 5, jobNumber: 'J5', productionDate: '202-09-20', status: 'done' })])).nativeElement)).not.toContain('Check the date');
  });

  it('shows days as a big number with its level label', async () => {
    const el: HTMLElement = (await render()).nativeElement;
    const pill = el.querySelector('tr.job-row .days-pill')!;
    expect(pill.getAttribute('data-level')).toBe('late');
    expect(pill.querySelector('.days-num')!.textContent!.trim()).toBe('29');
    expect(pill.textContent).toContain('Late');
  });

  it('lists the jobs longest in the shop first', async () => {
    const fixture = TestBed.createComponent(JobTable);
    fixture.componentRef.setInput(
      'rows',
      toRows(
        [
          makeJob({ id: 1, jobNumber: 'NEW', productionDate: '2026-09-28' }),
          makeJob({ id: 2, jobNumber: 'OLDEST', productionDate: '2026-06-01' }),
          makeJob({ id: 3, jobNumber: 'MID', productionDate: '2026-09-01' }),
        ],
        '2026-09-30',
      ),
    );
    await fixture.whenStable();
    const order = [...fixture.nativeElement.querySelectorAll('tr.job-row')].map((r) => (r as HTMLElement).dataset['job']);
    expect(order).toEqual(['OLDEST', 'MID', 'NEW']);
  });

  it('shows phone and price formatted', async () => {
    const text = (await render()).nativeElement.textContent;
    expect(text).toContain('(908) 555-1234');
    expect(text).toContain('$1,250.00');
  });

  it('carries full name and address as tooltips', async () => {
    const fixture = TestBed.createComponent(JobTable);
    fixture.componentRef.setInput(
      'rows',
      toRows([makeJob({ id: 3, productionDate: '2026-09-01' })], '2026-09-30'),
    );
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[title="Alice Smith"]')).not.toBeNull();
    expect(el.querySelector('[title="1 Main St, Plainfield, NJ"]')).not.toBeNull();
  });

  it('repeats the address under the name for a narrow table, with the full text as a tooltip', async () => {
    const el: HTMLElement = (await render()).nativeElement;
    const sub = el.querySelector('tr.job-row .sub-address')!;
    expect(sub.textContent).toContain('1 Main St, Plainfield, NJ');
    expect(sub.getAttribute('title')).toBe('1 Main St, Plainfield, NJ');
  });

  it('asks to mark done without opening the row', async () => {
    const fixture = await render();
    const done = vi.fn();
    const open = vi.fn();
    fixture.componentInstance.doneChange.subscribe(done);
    fixture.componentInstance.rowOpen.subscribe(open);
    fixture.nativeElement.querySelector('input.done-box').click();
    expect(done).toHaveBeenCalledWith(expect.objectContaining({ done: true }));
    expect(open).not.toHaveBeenCalled();
  });

  it('toggles Done from anywhere in the Done cell, once, without opening the row', async () => {
    const now = vi.spyOn(performance, 'now');
    try {
      const fixture = await render();
      const done = vi.fn();
      const open = vi.fn();
      fixture.componentInstance.doneChange.subscribe(done);
      fixture.componentInstance.rowOpen.subscribe(open);
      now.mockReturnValue(1000);
      (fixture.nativeElement.querySelector('td.done-col') as HTMLElement).click();
      now.mockReturnValue(2000);
      (fixture.nativeElement.querySelector('input.done-box') as HTMLElement).click();
      expect(done).toHaveBeenCalledTimes(2);
      expect(open).not.toHaveBeenCalled();
    } finally {
      now.mockRestore();
    }
  });

  describe('a second click on a Done box', () => {
    const two = [makeJob({ id: 2, jobNumber: 'J2', productionDate: '2026-09-01' }), makeJob({ id: 3, jobNumber: 'J3', productionDate: '2026-09-02' })];
    // click() and Space carry no click count; a mouse click carries 1, and the second half of a double-click 2.
    const mouseClick = (box: HTMLElement, count: number) => box.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: count }));
    let now: ReturnType<typeof vi.spyOn>;
    beforeEach(() => {
      now = vi.spyOn(performance, 'now');
    });
    afterEach(() => now.mockRestore());

    async function boxes() {
      const fixture = await render(two);
      const done = vi.fn();
      fixture.componentInstance.doneChange.subscribe(done);
      return { done, boxes: fixture.nativeElement.querySelectorAll('input.done-box') as NodeListOf<HTMLElement> };
    }

    it('is ignored on the same job within half a second', async () => {
      const { done, boxes: [box] } = await boxes();
      now.mockReturnValue(1000);
      box.click();
      now.mockReturnValue(1400);
      box.click();
      expect(done).toHaveBeenCalledTimes(1);
      now.mockReturnValue(1900);
      box.click();
      expect(done).toHaveBeenCalledTimes(2);
    });

    it('ticks the next job too when it is Space on that job, however quick', async () => {
      const { done, boxes: [first, next] } = await boxes();
      now.mockReturnValue(1000);
      first.click();
      now.mockReturnValue(1100);
      next.click();
      expect(done.mock.calls.map(([e]) => e.job.jobNumber).sort()).toEqual(['J2', 'J3']);
    });

    it('ticks another job when it is a separate mouse click on that job, however quick', async () => {
      const { done, boxes: [first, next] } = await boxes();
      now.mockReturnValue(1000);
      mouseClick(first, 1);
      now.mockReturnValue(1100);
      mouseClick(next, 1);
      expect(done).toHaveBeenCalledTimes(2);
    });

    it('is ignored when it is the second half of a double-click, which would tick the job that slides under the pointer', async () => {
      const { done, boxes: [first, next] } = await boxes();
      now.mockReturnValue(1000);
      mouseClick(first, 1);
      now.mockReturnValue(1100);
      mouseClick(next, 2);
      expect(done).toHaveBeenCalledTimes(1);
      // The clock caps it: Windows set to a slow double-click still calls a click 700 ms later the second of two, and he meant it.
      now.mockReturnValue(1700);
      mouseClick(next, 2);
      expect(done.mock.calls.map(([e]) => e.job.jobNumber)).toEqual(['J2', 'J3']);
    });
  });

  it('names the Done box the same whether it is ticked or not', async () => {
    const box = (await render()).nativeElement.querySelector('input.done-box');
    expect(box.getAttribute('aria-label')).toBe('Job J2 done');
  });

  it('opens a row on click, and from the customer name button once', async () => {
    const fixture = await render();
    const open = vi.fn();
    fixture.componentInstance.rowOpen.subscribe(open);
    const row: HTMLElement = fixture.nativeElement.querySelector('tr.job-row');
    row.click();
    const name = row.querySelector('button.name-btn') as HTMLButtonElement;
    expect(name.textContent).toContain('Alice Smith');
    expect(row.getAttribute('data-job')).toBe('J2');
    expect(row.hasAttribute('tabindex')).toBe(false);
    name.click(); // Enter and Space on a button fire click natively
    expect(open).toHaveBeenCalledTimes(2);
  });

  it('shows the empty message it is given', async () => {
    const fixture = TestBed.createComponent(JobTable);
    fixture.componentRef.setInput('rows', []);
    fixture.componentRef.setInput('emptyText', 'No jobs yet. Click Add Job to add your first one.');
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.empty').textContent).toContain('No jobs yet. Click Add Job');
  });

  it('explains what the colours mean, with the real day limits', async () => {
    const el: HTMLElement = (await render()).nativeElement;
    expect(el.querySelector('.table-hint')!.textContent).toContain('Click a job to see or change it.');
    const legend = el.querySelector('details.legend')!;
    expect(legend.querySelector('summary')!.textContent).toContain('What do the colours mean?');
    // One unit, the one the big number counts in.
    expect(legend.textContent).toContain('under 21 days in the shop');
    expect(legend.textContent).toContain('21 days or more in the shop');
    expect(legend.textContent).toContain('90 days or more in the shop');
    expect(legend.textContent).not.toContain('week');
    expect(legend.textContent).toContain('Jobs brought in from the old app have no finish date, so they show no number.');
    expect(legend.textContent).not.toContain('Due soon');
  });

  const FIELDS: CustomField[] = [
    { id: 1, label: 'Colour', type: 'text' },
    { id: 2, label: 'Posts', type: 'number' },
    { id: 4, label: 'Gate', type: 'yesno' },
  ];
  const tick = (...ticked: string[]) => resolveColumns([], FIELDS).map((c) => ({ ...c, shown: c.shown || ticked.includes(c.key) }));

  async function renderWith(columns: Column[], jobs = [makeJob()]) {
    const fixture = TestBed.createComponent(JobTable);
    fixture.componentRef.setInput('rows', toRows(jobs, '2026-09-30'));
    fixture.componentRef.setInput('columns', columns);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const heads = () => [...el.querySelectorAll('thead th')].map((th) => th.textContent!.trim());
    const cells = (row = 0) => [...el.querySelectorAll('tr.job-row')[row].querySelectorAll('td')];
    return { fixture, el, heads, cells };
  }

  it('shows the usual eight columns when nothing is chosen', async () => {
    const el: HTMLElement = (await render()).nativeElement;
    expect([...el.querySelectorAll('thead th')].map((th) => th.textContent!.trim())).toEqual(['Done', 'Job #', 'Name', 'Phone', 'Address', 'Production date', 'Price', 'Days in shop']);
  });

  it('shows the ticked columns in the chosen order', async () => {
    const columns = moveColumn(tick('signOffDate', 'notes', 'custom:1', 'custom:4'), 'phone', -1);
    const job = makeJob({ signOffDate: '2026-09-01', notes: 'Call before delivery', custom: { '1': 'Bronze', '4': true } });
    const { heads, cells } = await renderWith(columns, [job]);
    expect(heads()).toEqual(['Done', 'Job #', 'Phone', 'Name', 'Address', 'Production date', 'Price', 'Sign off date', 'Notes', 'Colour', 'Gate', 'Days in shop']);
    const text = cells().map((td) => td.textContent!.trim());
    expect(text[7]).toBe('09/01/2026');
    expect(text[8]).toBe('Call before delivery');
    expect(text[9]).toBe('Bronze');
    expect(text[10]).toBe('Yes');
    expect(cells().length).toBe(12);
  });

  it('leaves out a column that is not ticked, and its small line under the name', async () => {
    const columns = tick().map((c) => (c.key === 'phone' ? { ...c, shown: false } : c));
    const { el, heads } = await renderWith(columns);
    expect(heads()).not.toContain('Phone');
    expect(el.querySelector('.sub-phone')).toBeNull();
    expect(el.querySelector('.sub-address')).not.toBeNull();
    expect(el.textContent).not.toContain('(908) 555-1234');
  });

  it('sorts a custom number column as numbers', async () => {
    const jobs = [
      makeJob({ id: 1, jobNumber: 'TEN', custom: { '2': 10 } }),
      makeJob({ id: 2, jobNumber: 'NINE', custom: { '2': 9 } }),
      makeJob({ id: 3, jobNumber: 'NONE' }),
    ];
    const { fixture, el } = await renderWith(tick('custom:2'), jobs);
    const head = [...el.querySelectorAll<HTMLElement>('thead th')].find((th) => th.textContent!.includes('Posts'))!;
    head.click();
    await fixture.whenStable();
    const order = () => [...el.querySelectorAll<HTMLElement>('tr.job-row')].map((r) => r.dataset['job']);
    expect(order()).toEqual(['NONE', 'NINE', 'TEN']);
    head.click();
    await fixture.whenStable();
    expect(order()).toEqual(['TEN', 'NINE', 'NONE']);
  });

  it('keeps Days in shop pinned to the right edge only while it is the last column', async () => {
    const last = await renderWith(tick('custom:1'));
    expect(last.el.querySelector('thead th:last-child')!.classList).toContain('pin-right');
    expect(last.cells().at(-1)!.classList).toContain('pin-right');
    expect(last.cells().at(-1)!.querySelector('.days-num')).not.toBeNull();
    TestBed.resetTestingModule();
    // Gate is the column next to Days, so one move puts a shown column after it.
    const moved = await renderWith(moveColumn(tick('custom:4'), 'days', -1));
    expect(moved.heads().at(-1)).toBe('Gate');
    expect(moved.el.querySelector('.pin-right')).toBeNull();
  });

  it('stretches the empty message across however many columns are shown', async () => {
    const { el } = await renderWith(tick('notes', 'custom:1'), []);
    expect(el.querySelector('td.empty')!.getAttribute('colspan')).toBe('10');
  });
});
