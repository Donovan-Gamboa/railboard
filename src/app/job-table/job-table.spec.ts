import { TestBed } from '@angular/core/testing';
import { toRows } from '../jobs/filters';
import { makeJob } from '../jobs/testing';
import { JobTable } from './job-table';

describe('JobTable', () => {
  async function render() {
    const fixture = TestBed.createComponent(JobTable);
    fixture.componentRef.setInput(
      'rows',
      toRows([makeJob({ id: 2, jobNumber: 'J2', productionDate: '2026-09-01' })], '2026-09-30'),
    );
    await fixture.whenStable();
    return fixture;
  }

  it('shows days as a big number with its level label', async () => {
    const el: HTMLElement = (await render()).nativeElement;
    const pill = el.querySelector('.days-pill')!;
    expect(pill.getAttribute('data-level')).toBe('late');
    expect(pill.querySelector('.days-num')!.textContent!.trim()).toBe('29');
    expect(pill.textContent).toContain('Late');
  });

  it('shows phone and price formatted', async () => {
    const text = (await render()).nativeElement.textContent;
    expect(text).toContain('(908) 555-1234');
    expect(text).toContain('$1,250.00');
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

  it('opens a row on click and on Enter', async () => {
    const fixture = await render();
    const open = vi.fn();
    fixture.componentInstance.rowOpen.subscribe(open);
    const row: HTMLElement = fixture.nativeElement.querySelector('tr.job-row');
    row.click();
    row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(open).toHaveBeenCalledTimes(2);
  });
});
