import { Injectable } from '@angular/core';
import { fromIso } from '../jobs/dates';
import { formatDate } from '../jobs/format';
import { JobRow, Level } from '../jobs/job';
import { LEVEL_LABEL } from '../jobs/levels';
import { Report, dateUnreadLine } from './report';

/** A pdfmake document definition. */
export type PdfDocument = Record<string, unknown>;

// The screen's level colours (styles.css). White text is too faint on amber, so Late uses dark text.
const FILL: Record<Level, string> = { 'very-late': '#b91c1c', late: '#f59e0b', 'on-track': '#15803d' };
const INK: Record<Level, string> = { 'very-late': '#ffffff', late: '#1f2937', 'on-track': '#ffffff' };
const RANGE: Record<Level, string> = { 'very-late': '90 days or more', late: '21 to 89 days', 'on-track': 'under 21 days' };
const MUTED = '#6b7280';
const HEAD = '#f3f4f6';
const GRID = { hLineWidth: () => 0.5, vLineWidth: () => 0.5, hLineColor: () => '#9ca3af', vLineColor: () => '#9ca3af', paddingTop: () => 4, paddingBottom: () => 4 };

function box(count: number, label: string, fill: string, color: string): object {
  return { fillColor: fill, color, alignment: 'center', margin: [0, 6, 0, 6], stack: [{ text: String(count), fontSize: 26, bold: true }, { text: label, fontSize: 11 }] };
}

/** A coloured band that names the level in words, then its jobs. All three lists have the same columns, so they line up down the page. */
function section(level: Level, jobs: JobRow[]): object[] {
  const band = {
    table: { widths: ['*'], body: [[{ text: `${LEVEL_LABEL[level].toUpperCase()} · ${RANGE[level]} · ${jobs.length} ${jobs.length === 1 ? 'job' : 'jobs'}`, bold: true, fontSize: 12, color: INK[level], fillColor: FILL[level], margin: [4, 3, 4, 3] }]] },
    layout: 'noBorders',
    margin: [0, 10, 0, 6],
  };
  if (!jobs.length) return [band, { text: 'None.', color: MUTED }];
  const titles = ['Job #', 'Name', 'Address', 'Production date', 'Days in shop', 'Notes'];
  const rows = jobs.map((j) => [
    j.jobNumber,
    j.name,
    j.address,
    formatDate(j.productionDate),
    // Only the days: the band above names the level, and the word on every row was repetition (Dad, 2026-10-21).
    { text: `${j.days} ${j.days === 1 ? 'day' : 'days'}`, bold: true, color: INK[level], fillColor: FILL[level], alignment: 'center' },
    j.notes,
  ]);
  return [
    band,
    {
      // The header row repeats on every page, and a job is never split across two pages. Job # fits three numbers on one line.
      table: { headerRows: 1, dontBreakRows: true, widths: [100, 120, '*', 75, 120, '*'], body: [titles.map((text) => ({ text, bold: true, fillColor: HEAD })), ...rows] },
      layout: GRID,
    },
  ];
}

/** The boss's page (spec §6): counts, then Very late, Late and On track. No price anywhere. */
export function reportDocument(r: Report): PdfDocument {
  return {
    pageSize: 'LETTER',
    pageOrientation: 'landscape',
    pageMargins: [36, 36, 36, 40],
    info: { title: `Job status ${r.date}` },
    defaultStyle: { fontSize: 10, color: '#1f2937' },
    footer: (page: number, pages: number) => ({
      columns: [{ text: `RailBoard · ${formatDate(r.date)}` }, { text: `Page ${page} of ${pages}`, alignment: 'right' }],
      margin: [36, 12, 36, 0],
      fontSize: 8,
      color: MUTED,
    }),
    content: [
      {
        columns: [
          { stack: [{ text: 'Job status', fontSize: 22, bold: true }, { text: 'F&C Professional', color: MUTED }] },
          { text: fromIso(r.date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }), alignment: 'right', fontSize: 12, margin: [0, 8, 0, 0] },
        ],
      },
      {
        table: {
          widths: ['*', 8, '*', 8, '*', 8, '*'],
          body: [
            [
              box(r.open, 'Open jobs', HEAD, '#1f2937'),
              '',
              box(r.veryLate.length, 'Very late', FILL['very-late'], INK['very-late']),
              '',
              box(r.late.length, 'Late', FILL.late, INK.late),
              '',
              box(r.onTrack.length, LEVEL_LABEL['on-track'], FILL['on-track'], INK['on-track']),
            ],
          ],
        },
        layout: 'noBorders',
        margin: [0, 12, 0, 4],
      },
      ...(r.dateUnread.length ? [{ text: dateUnreadLine(r), margin: [0, 4, 0, 0] }] : []),
      ...section('very-late', r.veryLate),
      ...section('late', r.late),
      ...section('on-track', r.onTrack),
    ],
  };
}

@Injectable({ providedIn: 'root' })
export class ReportPdf {
  /** pdfmake and its fonts are about 3 MB: loaded for the first report, not when the app starts. */
  async render(document: PdfDocument): Promise<Uint8Array> {
    const [{ default: pdfMake }, { default: fonts }] = await Promise.all([import('pdfmake/build/pdfmake'), import('pdfmake/build/vfs_fonts')]);
    pdfMake.addVirtualFileSystem(fonts);
    return pdfMake.createPdf(document).getBuffer();
  }
}
