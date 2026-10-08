import { BUILT_IN_COLUMNS, customKey, moveColumn, parseColumns, resolveColumns, toChoices } from './columns';
import { CustomField } from './custom-fields';

const colour: CustomField = { id: 1, label: 'Colour', type: 'text' };
const keys = (cols: { key: string }[]) => cols.map((c) => c.key);
const shown = (cols: { key: string; shown: boolean }[]) => cols.filter((c) => c.shown).map((c) => c.key);

describe('columns', () => {
  it('starts with the usual eight, Days in shop last, and the rest unticked', () => {
    const cols = resolveColumns([], [colour]);
    expect(shown(cols)).toEqual(['done', 'jobNumber', 'name', 'phone', 'address', 'productionDate', 'priceCents', 'days']);
    expect(keys(cols)).toEqual(['done', 'jobNumber', 'name', 'phone', 'address', 'productionDate', 'priceCents', 'signOffDate', 'notes', 'custom:1', 'days']);
    expect(cols.filter((c) => c.locked).map((c) => c.key)).toEqual(['done', 'jobNumber', 'name', 'days']);
    expect(cols.find((c) => c.key === 'custom:1')).toMatchObject({ label: 'Colour', shown: false, field: colour });
  });

  it('keeps the saved order and ticks', () => {
    const saved = [{ key: 'days', shown: true }, { key: 'custom:1', shown: true }, { key: 'phone', shown: false }];
    const cols = resolveColumns(saved, [colour]);
    expect(keys(cols).slice(-3)).toEqual(['days', 'custom:1', 'phone']);
    expect(cols.at(-2)!.shown).toBe(true);
    expect(cols.at(-1)!.shown).toBe(false);
    // Everything the saved layout does not mention goes just before Days.
    expect(keys(cols).slice(0, -3)).toEqual(['done', 'jobNumber', 'name', 'address', 'productionDate', 'priceCents', 'signOffDate', 'notes']);
    expect(keys(cols).length).toBe(BUILT_IN_COLUMNS.length + 1);
  });

  it('puts a column the saved layout does not know just before Days in shop', () => {
    const saved = toChoices(resolveColumns([], []));
    const cols = resolveColumns(saved, [colour]);
    expect(keys(cols).slice(-2)).toEqual(['custom:1', 'days']);
  });

  it('never hides a locked column, and ignores keys it does not know or sees twice', () => {
    const saved = [{ key: 'name', shown: false }, { key: 'custom:99', shown: true }, { key: 'name', shown: true }, { key: 'phone', shown: true }];
    const cols = resolveColumns(saved, []);
    expect(cols[0]).toMatchObject({ key: 'name', shown: true });
    expect(keys(cols)).not.toContain('custom:99');
    expect(keys(cols).filter((k) => k === 'name').length).toBe(1);
    expect(keys(cols).at(-1)).toBe('days');
  });

  it('moves a column one place, and not past either end', () => {
    const cols = resolveColumns([], []);
    expect(keys(moveColumn(cols, 'phone', -1)).slice(2, 4)).toEqual(['phone', 'name']);
    expect(keys(moveColumn(cols, 'phone', 1)).slice(3, 5)).toEqual(['address', 'phone']);
    expect(moveColumn(cols, 'done', -1)).toEqual(cols);
    expect(moveColumn(cols, 'days', 1)).toEqual(cols);
    expect(moveColumn(cols, 'nope', 1)).toEqual(cols);
  });

  it('falls back to the usual layout when the saved one cannot be read', () => {
    for (const bad of [undefined, '', 'not json', '{}', '[1, "a", null]', '[{"key":5,"shown":true}]']) {
      expect(parseColumns(bad)).toEqual([]);
    }
    expect(parseColumns('[{"key":"phone","shown":false,"extra":1},{"key":"days"}]')).toEqual([{ key: 'phone', shown: false }]);
    expect(customKey(7)).toBe('custom:7');
  });

  it('says when a saved layout was dropped, in part or whole, so the caller can log it; nothing saved is not damage', () => {
    const dropped = vi.fn();
    parseColumns(undefined, dropped);
    parseColumns('[]', dropped);
    parseColumns('[{"key":"phone","shown":false}]', dropped);
    expect(dropped).not.toHaveBeenCalled();
    for (const bad of ['', 'not json', '{}', '[{"key":"phone","shown":false},{"key":"days"}]']) parseColumns(bad, dropped);
    expect(dropped).toHaveBeenCalledTimes(4);
  });
});
