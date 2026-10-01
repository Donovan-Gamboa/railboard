import { TestBed } from '@angular/core/testing';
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
    const fixture = await render();
    const done = vi.fn();
    const open = vi.fn();
    fixture.componentInstance.doneChange.subscribe(done);
    fixture.componentInstance.rowOpen.subscribe(open);
    (fixture.nativeElement.querySelector('td.done-col') as HTMLElement).click();
    (fixture.nativeElement.querySelector('input.done-box') as HTMLElement).click();
    expect(done).toHaveBeenCalledTimes(2);
    expect(open).not.toHaveBeenCalled();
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
    expect(legend.textContent).toContain('3 weeks');
    expect(legend.textContent).toContain('90 days');
    expect(legend.textContent).toContain('Jobs brought in from the old app have no finish date, so they show no number.');
    expect(legend.textContent).not.toContain('Due soon');
  });
});
