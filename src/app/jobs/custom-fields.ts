import { formatDate } from './format';

export type FieldType = 'text' | 'number' | 'date' | 'yesno';

export interface CustomField {
  id: number;
  label: string;
  type: FieldType;
}

/** What a job stores for one field: text, a number, a date as YYYY-MM-DD, or true. Empty and "No" are not stored. */
export type CustomValue = string | number | boolean;

export const FIELD_TYPES: Record<FieldType, string> = { text: 'Text', number: 'Number', date: 'Date', yesno: 'Yes or No' };

/** Names RailBoard already uses; a field of Dad's with the same name would show twice in the list. */
export const BUILT_IN_LABELS = [
  'Done', 'Job #', 'Name', 'Customer name', 'Phone', 'Address', 'Sign-off date', 'Sign off date',
  'Production', 'Production date', 'Price', 'Notes', 'Days in shop', 'Attachments',
];

/** Longer names push the table and the panel out of shape. */
const MAX_LABEL = 40;

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Why this name can't be used, in Dad's words; null when it can. exceptId = the field being renamed. */
export function labelProblem(label: string, fields: CustomField[], exceptId: number | null = null): string | null {
  const name = label.trim();
  if (!name) return 'Type a name for the field.';
  if (name.length > MAX_LABEL) return `That name is ${name.length} characters long. Use ${MAX_LABEL} or fewer.`;
  const builtIn = BUILT_IN_LABELS.find((b) => same(b, name));
  if (builtIn) return `RailBoard already has a field called ${builtIn}.`;
  const taken = fields.find((f) => f.id !== exceptId && same(f.label, name));
  if (taken) return `You already have a field called ${taken.label}.`;
  return null;
}

/** A value as the table, search and panel hints show it. */
export function customText(field: CustomField, value: CustomValue | undefined): string {
  if (field.type === 'yesno') return value === true ? 'Yes' : 'No';
  if (value === undefined || value === '') return '';
  return field.type === 'date' ? formatDate(String(value)) : String(value);
}
