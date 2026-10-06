import { BUILT_IN_COLUMNS } from './columns';
import { CustomField, customText, labelProblem } from './custom-fields';

const colour: CustomField = { id: 1, label: 'Colour', type: 'text' };

describe('custom fields', () => {
  it('refuses a name that is empty, already used, or a built-in field', () => {
    expect(labelProblem('  ', [])).toBe('Type a name for the field.');
    expect(labelProblem(' colour ', [colour])).toBe('You already have a field called Colour.');
    expect(labelProblem('phone', [])).toBe('RailBoard already has a field called Phone.');
    expect(labelProblem('Gate code', [colour])).toBeNull();
    // Renaming a field to its own name (or only changing its capitals) is fine.
    expect(labelProblem('COLOUR', [colour], 1)).toBeNull();
  });

  it('says so when a name is over 40 characters, and takes one of exactly 40', () => {
    expect(labelProblem('x'.repeat(40), [])).toBeNull();
    expect(labelProblem(` ${'x'.repeat(40)} `, [])).toBeNull();
    expect(labelProblem('x'.repeat(47), [])).toBe('That name is 47 characters long. Use 40 or fewer.');
  });

  it('refuses the name of every built-in column', () => {
    for (const c of BUILT_IN_COLUMNS) {
      expect(labelProblem(c.label.toUpperCase(), []), c.label).toContain('RailBoard already has a field called');
    }
  });

  it('shows each kind of value in words', () => {
    expect(customText(colour, 'Black')).toBe('Black');
    expect(customText({ id: 2, label: 'Posts', type: 'number' }, 12.5)).toBe('12.5');
    expect(customText({ id: 3, label: 'Inspection', type: 'date' }, '2026-09-20')).toBe('09/20/2026');
    expect(customText({ id: 4, label: 'Gate', type: 'yesno' }, true)).toBe('Yes');
    expect(customText({ id: 4, label: 'Gate', type: 'yesno' }, undefined)).toBe('No');
    expect(customText(colour, undefined)).toBe('');
  });
});
