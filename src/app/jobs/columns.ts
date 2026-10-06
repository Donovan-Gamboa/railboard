import { CustomField } from './custom-fields';

/** What is saved: the order of the list, and which rows are ticked. */
export interface ColumnChoice {
  key: string;
  shown: boolean;
}

export interface Column extends ColumnChoice {
  label: string;
  /** Always shown: the table makes no sense without it. It can still be moved. */
  locked: boolean;
  /** Set for one of Dad's own fields. */
  field: CustomField | null;
}

/** The usual layout (spec §4): this order, these ticks. Reset goes back to it. */
export const BUILT_IN_COLUMNS: readonly Omit<Column, 'field'>[] = [
  { key: 'done', label: 'Done', shown: true, locked: true },
  { key: 'jobNumber', label: 'Job #', shown: true, locked: true },
  { key: 'name', label: 'Name', shown: true, locked: true },
  { key: 'phone', label: 'Phone', shown: true, locked: false },
  { key: 'address', label: 'Address', shown: true, locked: false },
  { key: 'productionDate', label: 'Production date', shown: true, locked: false },
  { key: 'priceCents', label: 'Price', shown: true, locked: false },
  { key: 'signOffDate', label: 'Sign off date', shown: false, locked: false },
  { key: 'notes', label: 'Notes', shown: false, locked: false },
  { key: 'days', label: 'Days in shop', shown: true, locked: true },
];

export const customKey = (id: number): string => `custom:${id}`;

/** The saved layout laid over what exists today. Anything it does not mention goes just before Days in shop. */
export function resolveColumns(saved: ColumnChoice[], fields: CustomField[]): Column[] {
  const known = new Map<string, Column>([
    ...BUILT_IN_COLUMNS.map((c) => [c.key, { ...c, field: null }] as const),
    ...fields.map((f) => [customKey(f.id), { key: customKey(f.id), label: f.label, shown: false, locked: false, field: f }] as const),
  ]);
  const out: Column[] = [];
  for (const s of saved) {
    const c = known.get(s.key);
    if (!c) continue; // a removed field, or a key seen twice
    known.delete(s.key);
    out.push({ ...c, shown: c.locked || s.shown });
  }
  const rest = [...known.values()];
  const at = out.findIndex((c) => c.key === 'days');
  if (at >= 0) out.splice(at, 0, ...rest);
  else out.push(...rest.filter((c) => c.key !== 'days'), known.get('days')!);
  return out;
}

/** One place up (-1) or down (1). Past either end, or an unknown key: unchanged. */
export function moveColumn(columns: Column[], key: string, by: -1 | 1): Column[] {
  const from = columns.findIndex((c) => c.key === key);
  const to = from + by;
  if (from < 0 || to < 0 || to >= columns.length) return columns;
  const out = [...columns];
  [out[from], out[to]] = [out[to], out[from]];
  return out;
}

export function toChoices(columns: Column[]): ColumnChoice[] {
  return columns.map(({ key, shown }) => ({ key, shown }));
}

/**
 * The saved setting. Anything unreadable is dropped, so a damaged setting means the usual layout, not a broken table.
 * `dropped` is called once when something saved was left out, so the caller can log it.
 */
export function parseColumns(text: string | undefined, dropped: () => void = () => {}): ColumnChoice[] {
  if (text === undefined) return [];
  try {
    const value: unknown = JSON.parse(text);
    if (!Array.isArray(value)) throw new Error('not a list');
    const readable = value
      .filter((c): c is ColumnChoice => c !== null && typeof c === 'object' && typeof c.key === 'string' && typeof c.shown === 'boolean')
      .map(({ key, shown }) => ({ key, shown }));
    if (readable.length < value.length) dropped();
    return readable;
  } catch {
    dropped();
    return [];
  }
}
