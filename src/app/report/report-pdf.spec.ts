import { toRows } from '../jobs/filters';
import { makeJob } from '../jobs/testing';
import { buildReport } from './report';
import { reportDocument } from './report-pdf';

const TODAY = '2026-10-01';
const jobs = [
  makeJob({ id: 1, jobNumber: 'J1', name: 'Alice Smith', productionDate: '2026-09-26', notes: 'paint' }), // 5 days
  makeJob({ id: 2, jobNumber: 'J2', name: 'Bob Jones', productionDate: '2026-09-01', notes: 'waiting on glass' }), // 30
  makeJob({ id: 3, jobNumber: 'J3', name: 'Carol White', productionDate: '2026-06-01', address: '9 Oak Ave' }), // 122
];
const doc = (list = jobs) => reportDocument(buildReport(toRows(list, TODAY), TODAY));
/** Every piece of text in the document, in reading order. */
function texts(node: unknown): string[] {
  if (typeof node === 'string' || typeof node === 'number') return [String(node)]; // a price would arrive as a number
  if (Array.isArray(node)) return node.flatMap(texts);
  if (node && typeof node === 'object') return Object.entries(node).flatMap(([k, v]) => (['text', 'stack', 'columns', 'table', 'body', 'content'].includes(k) ? texts(v) : []));
  return [];
}

describe('reportDocument', () => {
  it('is a landscape Letter page with the title and the long date', () => {
    const d = doc();
    expect(d).toMatchObject({ pageSize: 'LETTER', pageOrientation: 'landscape' });
    expect(texts(d['content'])).toEqual(expect.arrayContaining(['Job status', 'F&C Professional', 'October 1, 2026']));
  });

  it('shows the four counts, then Very late, Late and On track in that order', () => {
    const all = texts(doc()['content']);
    expect(all.filter(Boolean).slice(0, 11)).toEqual(['Job status', 'F&C Professional', 'October 1, 2026', '3', 'Open jobs', '1', 'Very late', '1', 'Late', '1', 'On track']);
    const bands = all.filter((t) => / · \d+ jobs?$/.test(t));
    expect(bands).toEqual(['VERY LATE · 90 days or more · 1 job', 'LATE · 21 to 89 days · 1 job', 'ON TRACK · under 21 days · 1 job']);
  });

  it('spreads the four count boxes evenly across the page', () => {
    const boxes = (doc()['content'] as { table?: { widths: unknown[] } }[])[1];
    expect(boxes.table!.widths).toEqual(['*', 8, '*', 8, '*', 8, '*']);
  });

  it('shows only the days in each row, because the band above already names the level (Dad, 2026-10-21)', () => {
    const all = texts(doc()['content']);
    expect(all).toEqual(expect.arrayContaining(['122 days', '30 days', '5 days']));
    expect(all.filter((t) => / · (Very late|Late|On track)$/.test(t))).toEqual([]);
  });

  it('says "1 day" for a job one day in the shop', () => {
    const all = texts(doc([makeJob({ id: 4, jobNumber: 'J4', name: 'Dan Brown', productionDate: '2026-09-30' })])['content']);
    expect(all).toContain('1 day');
    expect(all).not.toContain('1 days');
  });

  it('gives every job its address and notes, and never a price', () => {
    const all = texts(doc()['content']);
    expect(all).toEqual(expect.arrayContaining(['9 Oak Ave', 'waiting on glass', '09/01/2026']));
    expect(all).toContain('paint'); // On track too: one table shape for all three lists
    expect(all.join(' ')).not.toMatch(/\$|1,?250|price/i); // makeJob's price is 125000 cents
  });

  it('has these columns and no others', () => {
    const tables = doc()['content'] as { table?: { headerRows?: number; body: { text: string }[][] } }[];
    const titles = tables.filter((n) => n.table?.headerRows).map((n) => n.table!.body[0].map((cell) => cell.text));
    const full = ['Job #', 'Name', 'Address', 'Production date', 'Days in shop', 'Notes'];
    expect(titles).toEqual([full, full, full]);
  });

  it('draws the three lists alike: the same column widths and type size', () => {
    const lists = (doc()['content'] as { table?: { headerRows?: number; widths: unknown[] }; fontSize?: number }[]).filter((n) => n.table?.headerRows);
    expect(lists).toHaveLength(3);
    expect(new Set(lists.map((n) => JSON.stringify([n.table!.widths, n.fontSize ?? 10]))).size).toBe(1);
  });

  it('counts an open job whose production date cannot be read, and names it under the counts by number only', () => {
    const line = 'Days not counted, because the production date cannot be read: J4.';
    expect(texts(doc()['content'])).not.toContain(line);
    const all = texts(doc([...jobs, makeJob({ id: 4, jobNumber: 'J4', name: 'Dee Unread', productionDate: '202-09-20' })])['content']);
    expect(all.slice(all.indexOf('Open jobs') - 1, all.indexOf('Open jobs') + 1)).toEqual(['4', 'Open jobs']);
    // Straight after the last box, before the first list.
    expect(all.slice(all.indexOf(line) - 1, all.indexOf(line) + 2)).toEqual(['On track', line, 'VERY LATE · 90 days or more · 1 job']);
    expect(all.join(' ')).not.toContain('Dee Unread');
  });

  it('says None. for a level with no jobs', () => {
    expect(texts(doc([jobs[0]])['content']).filter((t) => t === 'None.')).toHaveLength(2);
    expect(texts(doc([])['content']).filter((t) => t === 'None.')).toHaveLength(3);
  });
});
