# RailBoard M1 UX Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apply all 21 findings from the 2026-09-28 Intent UX audit of M1, so Dad gets feedback for every action, can't lose typed dates, finds any customer from the search box, and can drive the app by keyboard and at larger sizes.

**Architecture:** No new layers. Pure rules stay in `src/app/jobs/*` (search scope, Late filter, the date parser). A single toast template in `app.html` renders every message, including Undo and a Details disclosure. Theme contrast fixes go through the existing `definePreset` in `app.config.ts`. Focus and overlay behaviour live in `App` and `JobPanel`, where the flows already are.

**Tech Stack:** Angular 22 (standalone, signals, zoneless), @openng/optimus-ui 2.x (PrimeNG fork) + optimus-ui-themes Aura preset, Tauri 2, Vitest via `npx ng test`, playwright-core over CDP for visual checks.

**Spec:** `docs/plans/2026-09-26-railboard-design.md` (§4 main screen, §11 Dad's UI wishes), plus the audit findings #1–#21 (in the session transcript; each task names the ones it closes).

## Decisions (settled 2026-09-28)

| # | Decision | Why |
|---|---|---|
| 3 | Search stays inside the chip. When it hides matches, a line says "N more matches in other lists" with a **Show all jobs** button. | Donovan's call. The note follows organize's zero-results rule: offer the broader scope, never a bare "No jobs". |
| 6 | The **Late** chip and count include Very late jobs. Very late stays as its own narrower chip. | Organize, destination recognition: a chip is a view, and "Late" in plain words includes very late. The Days pills stay mutually exclusive. |
| 18 | Toasts go **bottom-center**, a bit larger. Plain success toasts: 8 s, paused while the mouse is over them (built into the toast). Errors stay until closed. ~~Undo toasts stay until closed~~ (changed 2026-09-29: the Done toast times out too). | Include: older users notice less at the screen edges, and top-center would cover the chips and search (§11). Errors tell him to call Donovan, so they wait to be read. The Done toast's Undo is not the only way back (unticking in the Done list reopens the job), so a timer takes nothing away; sticky Done toasts stacked up, one X per job. |
| ⚑ | All look changes marked ⚑ are in: darker red Delete and green toast text, 28 px Done box, 15 px small text, hint line and colour legend, "* = required" note, bottom-center toasts, dimmed backdrop for the floating panel. The big Days number, pill colours, layout and Option A look stay. | Approved with the plan. |
| 21 | Sort headers unchanged; **Down arrow in the search box jumps to the first job**. | Approved with the plan. |

## Global Constraints

- "Today" is the local date (`todayIso()`); never `toISOString()`.
- Visible labelled buttons; colour always paired with text; text contrast ≥ 4.5:1 (WCAG 1.4.3).
- Spec §11 wishes are fixed: the big Days number (1.5rem `.days-num`) and the always-visible search must not shrink or move.
- Dates show and are typed as `MM/DD/YYYY`; stored as `YYYY-MM-DD`.
- Public repo: no customer data, boss's email or signing keys. `docs/screenshots/` is gitignored; never `git add` it.
- Verify command: `npx ng test --no-watch && npx ng build && cd src-tauri && cargo test` (`.claude/verify.json`). Never commit while it fails; never weaken or delete a test. Tests whose assertions encode behaviour this plan deliberately changes (search scope, Late count, row keyboard) are rewritten to the new behaviour in the same task, and the task says so.
- Visual checks: `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222 npm run tauri dev` in the background, then `node scripts/visual-check.mjs`. Not Playwright MCP. Afterwards kill orphans (`taskkill //PID <pid> //T //F` for ng serve on :4200 and msedgewebview2 on :9222).
- Conventional commits, one per task, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Commands run from the project root in Git Bash.

## Review Focus

1. **Typing a date then clicking Save without leaving the field.** Expect: the same parsing as leaving the field (the submit button click blurs the input first). Pinned in Task 5 (the test blurs, then submits; the visual walk clicks Save straight from the date field).
2. **Undo after the job list reloaded.** Expect: Undo flips the job back even though the row objects were replaced by `load()` (Undo uses the job id). Pinned in Task 4.
3. **Escape inside an open calendar or confirm dialog.** Expect: Escape closes only the calendar/dialog, not the panel under it. Pinned in Task 8 (the panel ignores already-handled Escapes; visual walk checks the calendar case).
4. **Searching for a customer whose job is in another list** (e.g. Done, while on Open). Expect: a line with the count and Show all jobs, never a bare "No jobs" that reads as "the job is gone". Pinned in Task 2.
5. **Focus return when the saved job isn't in the current list** (e.g. marked done while on Open, or a search that no longer matches). Expect: focus lands on Add Job, never on `<body>`. Pinned in Task 8.

---

## File map

```
src/app/app.config.ts               Task 1  preset: danger button + toast success tokens
src/app/jobs/filters.ts (+spec)     Task 2  Late includes Very late
src/app/jobs/jobs.store.ts (+spec)  Task 2  searching + hiddenMatches computeds
src/app/app.ts|html|css (+spec)     Tasks 2,3,4,6,8,9  chips, toast template, undo, empty text, focus, overlay
src/app/toasts.ts (+spec)           Task 3  errorToast()
src/app/job-panel/job-panel.*       Tasks 3,5,8,10  errors, dates, focus, Escape, required note, done line
src/app/jobs/dates.ts (+spec)       Task 5  parseUsDate()
src/app/job-panel/job-form.ts       Task 5  realDate validator
src/app/job-table/job-table.*       Tasks 4,6,7,10  done cell, empty text, hint/legend, name button, sizes
src/styles.css                      Tasks 6,10  .sr-only, .hint size
src-tauri/tauri.conf.json           Task 9  maximized, zoomHotkeysEnabled
scripts/visual-check.mjs            Task 4  one extra screenshot (done toast)
```

---

# Milestone A: Must fix + the toast foundation (Tasks 1–5)

### Task 1: Contrast of Delete buttons and success toasts (#4 ⚑)

**Files:**
- Modify: `src/app/app.config.ts:8-15`

**Interfaces:** Produces nothing other tasks use.

A colour token change has no unit-testable behaviour; its check is a measured contrast ratio in the running app (step 3).

- [ ] **Step 1: Measure the before state.** Start tauri dev (Global Constraints), seed with `node scripts/visual-check.mjs --seed`, then run the contrast probe below from the scratchpad (it opens DEMO-2, reads the panel Delete, opens the delete confirm, then saves to raise a success toast). Record: panel Delete ≈ 3.76:1, dialog Delete ≈ 3.76:1, toast summary ≈ 3.2:1.

```js
// contrast.mjs (scratchpad; not committed)
import { chromium } from 'file:///C:/VibeCoding/projects/railboard/node_modules/playwright-core/index.mjs';
const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
const page = browser.contexts()[0].pages()[0];
await page.reload(); await page.waitForSelector('tr.job-row');
await page.click('tr.job-row:has-text("DEMO-2") td:nth-child(3)');
const ratio = (sel) => page.evaluate((s) => {
  const el = document.querySelector(s); if (!el) return 'n/a';
  const rgb = (c) => c.match(/[\d.]+/g).map(Number);
  const lum = ([r, g, b]) => [r, g, b].map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
  let bg = 'rgb(255,255,255)'; for (let e = el; e; e = e.parentElement) { const v = rgb(getComputedStyle(e).backgroundColor); if (v.length < 4 || v[3] > 0) { bg = getComputedStyle(e).backgroundColor; break; } }
  const [x, y] = [lum(rgb(getComputedStyle(el).color)), lum(rgb(bg))].sort((p, q) => q - p);
  return ((x + 0.05) / (y + 0.05)).toFixed(2);
}, sel);
console.log('panel Delete', await ratio('app-job-panel .delete button .p-button-label'));
await page.click('app-job-panel .delete button'); await page.waitForTimeout(600);
console.log('dialog Delete', await ratio('.p-confirmdialog .p-button-danger .p-button-label'));
await page.click('.p-confirmdialog button:has-text("Keep")'); await page.waitForTimeout(800);
await page.fill('#notes', 'c'); await page.click('app-job-panel button[type=submit]');
await page.waitForSelector('.p-toast-message');
console.log('toast summary', await ratio('.p-toast-message .p-toast-summary'));
await browser.close();
```

- [ ] **Step 2: Add the component tokens** to the preset. Red 700 is `--rb-late` (#b91c1c), green 700 is `--rb-on-track` (#15803d), so no new colours enter the palette.

```ts
// One accent app-wide: blue, so green only ever means "On track".
// Shade 700 (= --rb-accent) keeps white button text above 4.5:1; Aura's default 500 doesn't.
// The same reason moves danger buttons and success toast text to shade 700.
const RailBoardPreset = definePreset(Aura, {
  semantic: {
    primary: Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((n) => [n, `{blue.${n}}`])),
    colorScheme: {
      light: { primary: { color: '{blue.700}', contrastColor: '#ffffff', hoverColor: '{blue.800}', activeColor: '{blue.900}' } },
    },
  },
  components: {
    button: {
      colorScheme: {
        light: {
          root: {
            danger: {
              background: '{red.700}', hoverBackground: '{red.800}', activeBackground: '{red.900}',
              borderColor: '{red.700}', hoverBorderColor: '{red.800}', activeBorderColor: '{red.900}',
            },
          },
          text: { danger: { color: '{red.700}' } },
        },
      },
    },
    toast: { colorScheme: { light: { success: { color: '{green.700}', detailColor: '{green.800}' } } } },
  },
});
```

- [ ] **Step 3: Re-measure** with the same probe (reload picks up the rebuilt app). Expected: panel Delete ≥ 4.5 (about 6.4), dialog Delete ≥ 4.5 (white on #b91c1c ≈ 6.5), toast summary ≥ 4.5. If a TypeScript error says a token path doesn't exist, check `node_modules/@openng/optimus-ui-themes/types/button/index.d.ts` / `toast/index.d.ts` for the exact name and fix the path; don't cast it away.
- [ ] **Step 4: Verify.** Run the verify command. Expected: all tests pass, build succeeds, cargo tests pass.
- [ ] **Step 5: Commit.**

```bash
git add src/app/app.config.ts
git commit -m "fix: raise Delete button and success toast contrast to WCAG AA"
```

---

### Task 2: Search says when matches are in other lists; Late includes Very late (#3, #6)

**Files:**
- Modify: `src/app/jobs/filters.ts:13-24`, `src/app/jobs/jobs.store.ts:16-18`, `src/app/app.html:8-19`, `src/app/app.css`
- Test: `src/app/jobs/filters.spec.ts`, `src/app/jobs/jobs.store.spec.ts`, `src/app/app.spec.ts`

**Interfaces:**
- Produces: `JobsStore.searching: Signal<boolean>` (the trimmed search isn't empty; Task 6 uses it) and `JobsStore.hiddenMatches: Signal<number>` (matches the chip hides). `visibleRows` is unchanged: search stays inside the chip (Donovan's call).

Why: searching from Open for a customer whose job is Done showed a bare "No jobs", which reads as "the job is gone". Organize's zero-results rule says to offer the broader scope, so a status line says "1 more match in other lists" with a **Show all jobs** button (keeps the search, picks All).

Tests rewritten here because they encode the old Late bucket: filters.spec "filters by chip" (`late` → `[2, 3]`) and "counts every chip" (`late: 2`). The "within the chip" search test stays as is.

- [ ] **Step 1: Write the failing tests.**

In `filters.spec.ts`, replace the two affected tests:

```ts
  it('filters by chip, with Late including Very late', () => {
    expect(ids('open')).toEqual([1, 2, 3, 4]);
    expect(ids('late')).toEqual([2, 3]);
    expect(ids('very-late')).toEqual([3]);
    expect(ids('due-soon')).toEqual([4]);
    expect(ids('done')).toEqual([5]);
    expect(ids('all')).toEqual([1, 2, 3, 4, 5]);
  });

  it('counts every chip over all jobs', () => {
    expect(countByFilter(rows)).toEqual({ open: 4, late: 2, 'very-late': 1, 'due-soon': 1, done: 1, all: 5 });
  });
```

In `jobs.store.spec.ts`, add after "narrows by filter and search together":

```ts
  it('counts search matches the chip is hiding', async () => {
    await store.load();
    store.filter.set('late');
    expect(store.searching()).toBe(false);
    expect(store.hiddenMatches()).toBe(0);
    store.search.set(' alice ');
    expect(store.searching()).toBe(true);
    expect(store.hiddenMatches()).toBe(1);
    store.filter.set('all');
    expect(store.hiddenMatches()).toBe(0);
  });
```

In `app.spec.ts`, add:

```ts
  it('says when a search matches jobs in other lists, and shows them on request', async () => {
    const { fixture, el } = await render();
    (el.querySelector('[data-filter="late"]') as HTMLButtonElement).click();
    const search = el.querySelector('input[type="search"]') as HTMLInputElement;
    search.value = 'alice';
    search.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(el.querySelectorAll('tr.job-row').length).toBe(0);
    expect(el.querySelector('.search-more')!.textContent).toContain('1 more match in other lists');

    [...el.querySelectorAll('.search-more button')].find((b) => b.textContent!.includes('Show all jobs'))!
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await fixture.whenStable();
    expect([...el.querySelectorAll('tr.job-row')].map((r) => r.textContent)).toEqual([expect.stringContaining('Alice')]);
    expect(search.value).toBe('alice');
    expect(el.querySelector('[data-filter="all"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector('.search-more')!.textContent!.trim()).toBe('');
  });
```

- [ ] **Step 2: Run to see them fail.** Run: `npx ng test --no-watch`. Expected: the four tests above FAIL (late ids `[2]`, `hiddenMatches` undefined, no `.search-more`).
- [ ] **Step 3: Implement.**

`filters.ts`:

```ts
export function matchesFilter(row: JobRow, filter: Filter): boolean {
  switch (filter) {
    case 'open':
      return row.status === 'open';
    case 'done':
      return row.status === 'done';
    case 'all':
      return true;
    case 'late':
      // A chip is a view, not a level: "Late" in plain words includes very late.
      return row.level === 'late' || row.level === 'very-late';
    default:
      return row.level === filter;
  }
}
```

`jobs.store.ts`, after `visible`:

```ts
  readonly searching = computed(() => this.search().trim() !== '');
  /** Search matches the chip hides, so an empty list never reads as "the job is gone". */
  readonly hiddenMatches = computed(() =>
    this.searching() ? visibleRows(this.rows(), 'all', this.search()).length - this.visible().length : 0,
  );
```

`app.html`, inside `nav.toolbar` after the search `p-iconfield` (the status span is always there so screen readers announce changes):

```html
  <div class="search-more">
    <span role="status">
      @if (store.hiddenMatches(); as n) {
        {{ n }} more {{ n === 1 ? 'match' : 'matches' }} in other lists.
      }
    </span>
    @if (store.hiddenMatches()) {
      <p-button label="Show all jobs" icon="pi pi-list" size="small" [outlined]="true" (onClick)="store.filter.set('all')" />
    }
  </div>
```

`app.css` (own line under the chips and search; collapsed, not `display: none`, when empty, because `display: none` would take the live region away from screen readers):

```css
.search-more { flex-basis: 100%; display: flex; align-items: center; gap: 0.75rem; font-weight: 600; }
.search-more:not(:has(button)) { height: 0; overflow: hidden; }
```

(`.toolbar` already has `flex-wrap: wrap`; the zero-height row still adds one `gap`, so check it in the Step 5 screenshot and move the gap to `row-gap: 0` on `.toolbar` if it shows.)

- [ ] **Step 4: Run the tests.** Run: `npx ng test --no-watch`. Expected: all PASS.
- [ ] **Step 5: Visual check.** Seeded app: pick Late → DEMO rows 90+ days old are listed too. Type a DEMO name that is On track while on Late → the line "1 more match in other lists." and the **Show all jobs** button appear under the chips; clicking it shows the row with the search kept. With the search empty, the toolbar is the same height as in `m1-open.png`.
- [ ] **Step 6: Verify and commit.** Run the verify command, then:

```bash
git add src/app/jobs/filters.ts src/app/jobs/filters.spec.ts src/app/jobs/jobs.store.ts src/app/jobs/jobs.store.spec.ts src/app/app.html src/app/app.css src/app/app.spec.ts
git commit -m "feat: point to search matches in other lists; count Very late under Late"
```

---

### Task 3: One toast template: friendly errors with Details, placement and lifetime (#12, #18 ⚑)

**Files:**
- Create: `src/app/toasts.ts`, `src/app/toasts.spec.ts`
- Modify: `src/app/app.ts:85-91`, `src/app/app.html:48`, `src/app/app.css`, `src/app/job-panel/job-panel.ts:99,127,138`
- Test: `src/app/job-panel/job-panel.spec.ts` ("says so when a delete fails")

**Interfaces:**
- Produces: `errorToast(summary: string, error: unknown): ToastMessageOptions` and `NEXT_STEP: string` in `src/app/toasts.ts`. Toast messages may carry `data.details: string` (shown in a Details disclosure) and `data.undo: () => void` (shows an Undo button, used in Task 4).

- [ ] **Step 1: Write the failing tests.**

`src/app/toasts.spec.ts`:

```ts
import { NEXT_STEP, errorToast } from './toasts';

describe('errorToast', () => {
  it('says what failed and what to do, keeping the raw error for Details', () => {
    expect(errorToast('Could not save the job', new Error('database is locked'))).toEqual({
      severity: 'error',
      summary: 'Could not save the job',
      detail: NEXT_STEP,
      sticky: true,
      data: { details: 'Error: database is locked' },
    });
  });
});
```

In `job-panel.spec.ts` "says so when a delete fails", change the assertion to:

```ts
    expect(add).toHaveBeenCalledWith(expect.objectContaining({
      severity: 'error',
      summary: 'Could not delete the job',
      detail: 'Try again. If it keeps happening, call Donovan.',
      data: { details: 'Error: database is locked' },
    }));
```

- [ ] **Step 2: Run to see them fail.** Run: `npx ng test --no-watch`. Expected: FAIL (module `./toasts` not found; delete toast detail is the raw error).
- [ ] **Step 3: Implement.**

`src/app/toasts.ts`:

```ts
import { ToastMessageOptions } from '@openng/optimus-ui/api';

export const NEXT_STEP = 'Try again. If it keeps happening, call Donovan.';

/** Plain words and a next step up front; the raw error stays behind Details for Donovan. */
export function errorToast(summary: string, error: unknown): ToastMessageOptions {
  return { severity: 'error', summary, detail: NEXT_STEP, sticky: true, data: { details: String(error) } };
}
```

`app.ts` `run()`:

```ts
    } catch (e) {
      this.messages.add(errorToast(summary, e));
    }
```

`job-panel.ts`: replace the three `this.messages.add({ severity: 'error', … String(e) … })` calls with `this.messages.add(errorToast('Could not save the job', e))`, `errorToast('Could not delete the job', e)` and `errorToast('Could not open Maps', e)`, importing `errorToast` from `../toasts`.

`app.ts`: add a severity icon map used by the template (a custom message template replaces the default icon):

```ts
  protected readonly toastIcon: Record<string, string> = {
    success: 'pi pi-check-circle', info: 'pi pi-info-circle', warn: 'pi pi-exclamation-triangle', error: 'pi pi-times-circle',
  };
```

`app.html`, replace `<p-toast position="bottom-right" />`:

```html
<p-toast position="bottom-center" [life]="8000">
  <ng-template #message let-m>
    <i [class]="toastIcon[m.severity ?? 'info']" aria-hidden="true"></i>
    <div class="toast-text">
      <div class="p-toast-summary">{{ m.summary }}</div>
      @if (m.detail) {
        <div class="p-toast-detail">{{ m.detail }}</div>
      }
      @if (m.data?.details) {
        <details class="toast-details">
          <summary>Details</summary>
          {{ m.data.details }}
        </details>
      }
    </div>
    @if (m.data?.undo) {
      <p-button label="Undo" icon="pi pi-undo" size="small" [outlined]="true" (onClick)="m.data.undo()" />
    }
  </ng-template>
</p-toast>
```

`app.css` (⚑ bigger, readable toasts; `::ng-deep` because the toast renders outside this component's view encapsulation):

```css
:host ::ng-deep .p-toast { width: min(30rem, calc(100vw - 2rem)); }
:host ::ng-deep .p-toast-message-content { align-items: flex-start; gap: 0.75rem; }
:host ::ng-deep .p-toast-message-content > i { font-size: 1.5rem; }
:host ::ng-deep .p-toast-summary { font-size: 1.05rem; }
.toast-text { flex: 1; display: flex; flex-direction: column; gap: 0.25rem; }
.toast-details summary { cursor: pointer; font-weight: 600; }
```

- [ ] **Step 4: Run the tests.** Run: `npx ng test --no-watch`. Expected: all PASS. If `ToastMessageOptions` isn't exported from `@openng/optimus-ui/api`, read `node_modules/@openng/optimus-ui/types/openng-optimus-ui-api.d.ts` (it declares it at line 759) for the export name.
- [ ] **Step 5: Visual check.** In the running app, save a DEMO job. The toast should appear bottom-center with its icon and a green summary, stay while the mouse is over it, and disappear about 8 s after the mouse leaves. To see an error toast without breaking the database, use Angular's dev-mode `ng` global over CDP (scratchpad script, `page.evaluate`):

```js
const app = ng.getComponent(document.querySelector('app-root'));
app.messages.add({ severity: 'error', summary: 'Could not save the job', detail: 'Try again. If it keeps happening, call Donovan.', sticky: true, data: { details: 'Error: test only' } });
ng.applyChanges(app);
```

Screenshot both toasts to the scratchpad. The error toast should stay until closed, and Details should expand to show the raw text. If `ng` is undefined (no dev build), say in the report that the error layout is unit-tested only.
- [ ] **Step 6: Verify and commit.**

```bash
git add src/app/toasts.ts src/app/toasts.spec.ts src/app/app.ts src/app/app.html src/app/app.css src/app/job-panel/job-panel.ts src/app/job-panel/job-panel.spec.ts
git commit -m "feat: plain-language error toasts with Details, larger bottom-center toasts"
```

---

### Task 4: Mark done tells you, offers Undo, and is easier to hit (#1, #9 ⚑, #16)

**Files:**
- Modify: `src/app/app.ts:67-69`, `src/app/job-table/job-table.html:13-21`, `src/app/job-table/job-table.css:19`, `scripts/visual-check.mjs`
- Test: `src/app/app.spec.ts`, `src/app/job-table/job-table.spec.ts`

**Interfaces:**
- Consumes: the toast template's `data.undo: () => void` (Task 3).
- Produces: `App.setDone(job: Job, done: boolean): Promise<void>` (same signature) now adds a success toast; the Done `<td class="done-col">` owns the click.

Known limit: Undo toasts stay until closed, so ticking several jobs stacks several toasts (each one still undoes its own job). Add "replace the previous Undo toast" only if Dad finds the stack cluttered.

- [ ] **Step 1: Write the failing tests.**

`app.spec.ts`, add `MessageService` to the `@openng/optimus-ui/api` import and:

```ts
  it('says a job was marked done, and Undo puts it back', async () => {
    const { fixture, el, repo } = await render();
    const add = vi.spyOn(fixture.debugElement.injector.get(MessageService), 'add');
    const row = [...el.querySelectorAll('tr.job-row')].find((r) => r.textContent!.includes('Bob'))!;
    (row.querySelector('input.done-box') as HTMLInputElement).click();
    await fixture.whenStable();

    expect(repo.setDone).toHaveBeenCalledWith(2, true, '2026-09-30');
    const toast = add.mock.calls.at(-1)![0];
    expect(toast).toMatchObject({ severity: 'success', summary: 'Job J2 marked done', detail: 'It is in the Done list now.', sticky: true });

    await toast.data.undo();
    expect(repo.setDone).toHaveBeenLastCalledWith(2, false, '2026-09-30');
    expect(add.mock.calls.at(-1)![0]).toMatchObject({ summary: 'Job J2 is open again' });
  });
```

`job-table.spec.ts`, add:

```ts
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
```

- [ ] **Step 2: Run to see them fail.** Run: `npx ng test --no-watch`. Expected: FAIL (no success toast; td click emits nothing; label is "Mark job J2 done").
- [ ] **Step 3: Implement.**

`app.ts`:

```ts
  protected setDone(job: Job, done: boolean): Promise<void> {
    return this.run('Could not update the job', async () => {
      await this.store.setDone(job, done);
      this.messages.add({
        severity: 'success',
        summary: done ? `Job ${job.jobNumber} marked done` : `Job ${job.jobNumber} is open again`,
        detail: done ? 'It is in the Done list now.' : undefined,
        sticky: true, // WCAG 2.2.1: a timer must not take the Undo button away
        data: { undo: () => this.setDone(job, !done) },
      });
    });
  }
```

`job-table.html` Done cell (the cell owns the click, so a near-miss still counts; the checkbox's own click bubbles to it):

```html
      <td class="done-col" (click)="toggleDone($event, row)">
        <input
          type="checkbox"
          class="done-box"
          [checked]="row.status === 'done'"
          [attr.aria-label]="'Job ' + row.jobNumber + ' done'"
        />
      </td>
```

`job-table.ts`: rename nothing; `toggleDone` already calls `preventDefault()` (keeps the box showing saved state until reload) and `stopPropagation()` (keeps the row closed).

`job-table.css` (⚑ 28 px box):

```css
.done-col { width: 4rem; text-align: center; cursor: pointer; }
.done-box { width: 1.75rem; height: 1.75rem; cursor: pointer; accent-color: var(--rb-accent); }
```

`scripts/visual-check.mjs`, after the `m1-late-filter` screenshot and the click back to Open:

```js
await page.click('tr.job-row:has-text("DEMO-1") td.done-col');
await page.waitForSelector('.p-toast-message');
await page.screenshot({ path: `${OUT}/ux-done-toast.png` });
await page.click('.p-toast-message button:has-text("Undo")');
await page.waitForTimeout(500);
```

- [ ] **Step 4: Run the tests.** Run: `npx ng test --no-watch`. Expected: all PASS, including the existing "saves Done from the table" and "asks to mark done without opening the row".
- [ ] **Step 5: Visual check.** Run `node scripts/visual-check.mjs`; open `docs/screenshots/ux-done-toast.png`: the toast reads "Job DEMO-1 marked done / It is in the Done list now." with an Undo button; after Undo, DEMO-1 is back in Open (check the script output didn't throw). Also confirm the 28 px box doesn't widen the Done column (`m1-open.png`).
- [ ] **Step 6: Verify and commit.**

```bash
git add src/app/app.ts src/app/app.spec.ts src/app/job-table/job-table.html src/app/job-table/job-table.css src/app/job-table/job-table.spec.ts scripts/visual-check.mjs
git commit -m "feat: confirm Mark done with an Undo toast; bigger Done target"
```

---

### Task 5: Dates typed the short way are read, never silently erased (#2, #17)

**Files:**
- Modify: `src/app/jobs/dates.ts`, `src/app/job-panel/job-form.ts`, `src/app/job-panel/job-panel.ts`, `src/app/job-panel/job-panel.html:36-55`
- Test: `src/app/jobs/dates.spec.ts`, `src/app/job-panel/job-form.spec.ts`, `src/app/job-panel/job-panel.spec.ts`

**Interfaces:**
- Produces: `parseUsDate(text: string): Date | null | 'invalid'` in `dates.ts`; `realDate: ValidatorFn` in `job-form.ts` (`{ date: true }` for any non-null non-Date value); `type DateField = 'signOffDate' | 'productionDate' | 'installBy'`, `JobPanel.readDate(name: DateField, event: Event)`, `JobPanel.dateError(name: DateField): string | null`.

How it works: the datepicker's own parser needs a 4-digit year and blanks anything else on blur. With `[keepInvalid]="true"` the text stays; our `(onBlur)` handler (the datepicker emits `onBlur` before it touches the text) parses it with `parseUsDate` and writes a real `Date` into the control, or marks the control `{ date: true }`. `realDate` also catches the raw string `keepInvalid` puts in the model while typing, so `toDraft` never sees a string. `[showOnFocus]="false"` stops the calendar popping open on Tab; the calendar button still opens it.

- [ ] **Step 1: Write the failing tests.**

`dates.spec.ts` (add `parseUsDate` to the import):

```ts
describe('parseUsDate', () => {
  it('reads the ways people type a date', () => {
    for (const t of ['9/20/26', '09/20/26', '9/20/2026', '09/20/2026', '9-20-2026', '9.20.26', '092026', '09202026', ' 9/20/26 ']) {
      expect(parseUsDate(t), t).toEqual(new Date(2026, 8, 20));
    }
  });

  it('treats blank as no date', () => {
    expect(parseUsDate('   ')).toBeNull();
  });

  it('refuses dates that do not exist or are not dates', () => {
    for (const t of ['2/30/2026', '13/1/2026', '20/9/2026', '9/20', 'abc', '9/20/202', '2026-09-20', '09/20/0026']) {
      expect(parseUsDate(t), t).toBe('invalid');
    }
  });
});
```

`job-form.spec.ts` (import `FormControl` from `@angular/forms` and `realDate` from `./job-form`):

```ts
  it('accepts only real dates or nothing', () => {
    expect(realDate(new FormControl(null))).toBeNull();
    expect(realDate(new FormControl(new Date(2026, 8, 20)))).toBeNull();
    expect(realDate(new FormControl('09/2'))).toEqual({ date: true });
  });
```

`job-panel.spec.ts`:

```ts
  function leave(el: HTMLElement, id: string) {
    el.querySelector(`#${id}`)!.dispatchEvent(new Event('blur'));
  }

  function submit(el: HTMLElement) {
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
  }

  it('reads a short typed date when you leave the field', async () => {
    const { fixture, el } = await render();
    type(el, 'productionDate', '9/20/26');
    leave(el, 'productionDate');
    submit(el);
    await fixture.whenStable();
    expect(store.save).toHaveBeenCalledWith(expect.objectContaining({ productionDate: '2026-09-20' }), 1);
  });

  it('keeps a date it cannot read and says how to type it', async () => {
    const { fixture, el } = await render();
    type(el, 'installBy', '31/12/2026');
    leave(el, 'installBy');
    submit(el);
    await fixture.whenStable();
    expect(store.save).not.toHaveBeenCalled();
    expect((el.querySelector('#installBy') as HTMLInputElement).value).toBe('31/12/2026');
    expect(el.querySelector('#installBy-error')!.textContent).toContain('Type the date like 09/20/2026.');
    expect(el.querySelector('#installBy')!.getAttribute('aria-labelledby')!.split(' ')).toContain('installBy-error');
  });

  it('clears an optional date when its text is erased', async () => {
    const { fixture, el } = await render(makeJob({ signOffDate: '2026-09-01' }));
    type(el, 'signOffDate', '');
    leave(el, 'signOffDate');
    submit(el);
    await fixture.whenStable();
    expect(store.save).toHaveBeenCalledWith(expect.objectContaining({ signOffDate: null }), 1);
  });
```

- [ ] **Step 2: Run to see them fail.** Run: `npx ng test --no-watch`. Expected: FAIL (`parseUsDate`/`realDate` not exported; panel tests save the old date or blank).
- [ ] **Step 3: Implement.**

`dates.ts`:

```ts
const US_DATE = /^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{2}|\d{4})$/;
const US_DIGITS = /^(\d{2})(\d{2})(\d{2}|\d{4})$/;

/** Reads a date the way people type it: 9/20/26, 09-20-2026, 9.20.26, 092026. Blank = null. Two-digit years are 20xx. */
export function parseUsDate(text: string): Date | null | 'invalid' {
  const t = text.trim();
  if (!t) return null;
  const m = US_DATE.exec(t) ?? US_DIGITS.exec(t);
  if (!m) return 'invalid';
  const month = Number(m[1]);
  const day = Number(m[2]);
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const d = new Date(year, month - 1, day);
  // new Date() rolls 2/30 over to 3/2 and maps years below 100 to 19xx; both come back different.
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day ? d : 'invalid';
}
```

`job-form.ts`:

```ts
/** The datepicker keeps unreadable text in the model (keepInvalid); only a Date or nothing may be saved. */
export const realDate: ValidatorFn = (c) => (c.value === null || c.value instanceof Date ? null : { date: true });
```

`job-panel.ts`: import `parseUsDate` from `../jobs/dates` and `realDate` from `./job-form`; above the class add `type DateField = 'signOffDate' | 'productionDate' | 'installBy';`. Controls:

```ts
    signOffDate: new FormControl<Date | null>(null, realDate),
    productionDate: new FormControl<Date | null>(null, [Validators.required, realDate]),
    installBy: new FormControl<Date | null>(null, realDate),
```

Methods (and narrow `invalid()` to `'jobNumber' | 'name'`):

```ts
  /** Runs before the datepicker would blank text it can't parse (it needs a 4-digit year). */
  protected readDate(name: DateField, event: Event): void {
    const control = this.form.controls[name];
    const parsed = parseUsDate((event.target as HTMLInputElement).value);
    if (parsed === 'invalid') control.setErrors({ date: true });
    else control.setValue(parsed);
  }

  protected dateError(name: DateField): string | null {
    const c = this.form.controls[name];
    if (!c.touched) return null; // not while typing: half a date is not an error yet
    if (c.hasError('date')) return 'Type the date like 09/20/2026.';
    if (c.hasError('required')) return 'Production date is required.';
    return null;
  }
```

`job-panel.html`, the two date rows (same attributes on all three pickers):

```html
      <div class="row">
        <div class="field">
          <label for="signOffDate" id="signOffDate-label">Sign off date</label>
          <p-datepicker inputId="signOffDate" formControlName="signOffDate" dateFormat="mm/dd/yy" [showIcon]="true" [showButtonBar]="true" appendTo="body"
            [keepInvalid]="true" [showOnFocus]="false" (onBlur)="readDate('signOffDate', $event)"
            [invalid]="!!dateError('signOffDate')" ariaLabelledBy="signOffDate-label signOffDate-error" />
          @if (dateError('signOffDate'); as msg) {
            <small class="error" id="signOffDate-error">{{ msg }}</small>
          }
        </div>
        <div class="field">
          <label for="productionDate" id="productionDate-label">Production date <span class="req" aria-hidden="true">*</span></label>
          <p-datepicker inputId="productionDate" formControlName="productionDate" dateFormat="mm/dd/yy" [showIcon]="true" [showButtonBar]="true" appendTo="body"
            [keepInvalid]="true" [showOnFocus]="false" (onBlur)="readDate('productionDate', $event)"
            [invalid]="!!dateError('productionDate')" ariaLabelledBy="productionDate-label productionDate-error" />
          @if (dateError('productionDate'); as msg) {
            <small class="error" id="productionDate-error">{{ msg }}</small>
          }
        </div>
      </div>

      <div class="row">
        <div class="field">
          <label for="installBy" id="installBy-label">Install by</label>
          <p-datepicker inputId="installBy" formControlName="installBy" dateFormat="mm/dd/yy" [showIcon]="true" [showButtonBar]="true" appendTo="body"
            [keepInvalid]="true" [showOnFocus]="false" (onBlur)="readDate('installBy', $event)"
            [invalid]="!!dateError('installBy')" ariaLabelledBy="installBy-label installBy-error installBy-hint" />
          @if (dateError('installBy'); as msg) {
            <small class="error" id="installBy-error">{{ msg }}</small>
          }
          <small class="hint" id="installBy-hint">Only if the customer needs a set date (inspections).</small>
        </div>
```

(the Price field that follows is unchanged).

- [ ] **Step 4: Run the tests.** Run: `npx ng test --no-watch`. Expected: all PASS, including "tells screen readers when the production date is missing" (its error text and `p-invalid` are unchanged).
- [ ] **Step 5: Visual walk (the jsdom test can't prove the real datepicker's event order).** In the running app, Add Job and type like a person, pressing Tab after each: `9/20/26`, `09/20/26`, `9-20-2026`, `09202026` → each shows `09/20/2026`; `31/12/2026` → text stays, red "Type the date like 09/20/2026."; Tab into a date field → no calendar popup; the calendar button still opens one. Also type `9/20/26` in Production date and click **Save directly** (Review Focus 1) → saves with 09/20/2026. If any typed value is blanked, the assumption "onBlur fires before the text reset" is wrong: stop and report (don't thrash).
- [ ] **Step 6: Verify and commit.**

```bash
git add src/app/jobs/dates.ts src/app/jobs/dates.spec.ts src/app/job-panel/job-form.ts src/app/job-panel/job-form.spec.ts src/app/job-panel/job-panel.ts src/app/job-panel/job-panel.html src/app/job-panel/job-panel.spec.ts
git commit -m "fix: read short typed dates and keep unreadable ones with a hint"
```

### Milestone A report (stop here)

Run `node scripts/visual-check.mjs`, review every screenshot plus the Task 3–5 walk notes, kill the dev server tree, and report to Donovan: what changed, test counts, contrast numbers before/after, screenshots reviewed, anything that only a unit test covers. Suggest `/compact` before Milestone B.

---

# Milestone B: Should fix + Nice to have (Tasks 6–10)

### Task 6: Empty states that say what to do, a hint, and a colour legend (#5, #20 ⚑)

**Files:**
- Modify: `src/app/job-table/job-table.ts`, `src/app/job-table/job-table.html`, `src/app/job-table/job-table.css`, `src/app/app.ts`, `src/app/app.html:28-33`
- Test: `src/app/job-table/job-table.spec.ts`, `src/app/app.spec.ts`

**Interfaces:**
- Produces: `JobTable.emptyText = input('No jobs in this list right now. Pick another list above.')`; `App.emptyText: Signal<string>`.

- [ ] **Step 1: Write the failing tests.**

`job-table.spec.ts`:

```ts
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
    expect(legend.textContent).toContain('7 days');
  });
```

`app.spec.ts`:

Give `render()` an optional job list (the existing calls keep Alice and Bob):

```ts
  async function render(
    jobs = [
      makeJob({ id: 1, jobNumber: 'J1', name: 'Alice', productionDate: '2026-09-25' }),
      makeJob({ id: 2, jobNumber: 'J2', name: 'Bob', productionDate: '2026-09-01' }),
    ],
  ) {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 8, 30, 9, 0));
    const repo = {
      list: vi.fn(async () => jobs),
      setDone: vi.fn(async () => {}),
    };
    // …rest unchanged
```

```ts
  it('tells a first-time user how to add a job', async () => {
    const { el } = await render([]);
    expect(el.querySelector('.empty')!.textContent).toContain('No jobs yet. Click Add Job to add your first one.');
  });
```

- [ ] **Step 2: Run to see them fail.** Run: `npx ng test --no-watch`. Expected: FAIL.
- [ ] **Step 3: Implement.**

`job-table.ts`, add inputs and legend constants:

```ts
import { DUE_SOON_WITHIN_DAYS, LATE_AFTER_DAYS, VERY_LATE_AFTER_DAYS } from '../jobs/levels';
…
  readonly emptyText = input('No jobs in this list right now. Pick another list above.');
  protected readonly lateWeeks = LATE_AFTER_DAYS / 7;
  protected readonly veryLateDays = VERY_LATE_AFTER_DAYS;
  protected readonly dueSoonDays = DUE_SOON_WITHIN_DAYS;
```

`job-table.html`, before `<p-table>`:

```html
<div class="table-hint">
  <span>Click a job to see or change it.</span>
  <details class="legend">
    <summary>What do the colours mean?</summary>
    <ul>
      <li><span class="days-pill" data-level="on-track"><span class="days-label">On track</span></span> under {{ lateWeeks }} weeks in the shop</li>
      <li><span class="days-pill" data-level="due-soon"><span class="days-label">Due soon</span></span> install-by date within {{ dueSoonDays }} days</li>
      <li><span class="days-pill" data-level="late"><span class="days-label">Late</span></span> {{ lateWeeks }} weeks or more (unless "No 3-week limit" is ticked), or past its install-by date</li>
      <li><span class="days-pill" data-level="very-late"><span class="days-label">Very late</span></span> {{ veryLateDays }} days or more, every job</li>
      <li><span class="days-pill" data-level="done"><span class="days-label">Done</span></span> finished; the number stops counting</li>
    </ul>
  </details>
</div>
```

and the empty row: `<td colspan="9" class="empty">{{ emptyText() }}</td>`.

`job-table.css`:

```css
.table-hint { display: flex; flex-wrap: wrap; gap: 0.25rem 1.5rem; align-items: baseline; padding-bottom: 0.5rem; color: var(--rb-muted); }
.legend summary { cursor: pointer; font-weight: 600; color: var(--rb-accent); }
.legend ul { list-style: none; margin: 0.5rem 0 0; padding: 0; display: grid; gap: 0.35rem; color: var(--rb-text); }
.legend .days-pill { min-width: 6.5rem; justify-content: center; margin-right: 0.5rem; }
```

`app.ts`:

```ts
  protected readonly emptyText = computed(() =>
    this.store.jobs().length === 0
      ? 'No jobs yet. Click Add Job to add your first one.'
      : this.store.searching()
        ? 'No jobs in this list match your search. Check the spelling, or clear the search box.'
        : 'No jobs in this list right now. Pick another list above.',
  );
```

`app.html`: add `[emptyText]="emptyText()"` to `<app-job-table>`.

- [ ] **Step 4: Run the tests.** Expected: all PASS.
- [ ] **Step 5: Visual check.** Screenshot with the legend open and closed at 1400×900; the hint line must not push the table's first row below the fold (it adds about one text line). Screenshot an empty DB state (delete DEMO rows, reload) → "No jobs yet…".
- [ ] **Step 6: Verify and commit.**

```bash
git add src/app/job-table src/app/app.ts src/app/app.html src/app/app.spec.ts
git commit -m "feat: helpful empty states, a click hint and a colour legend"
```

---

### Task 7: Each job's name is a real button; Down arrow from search (#8, #21)

**Files:**
- Modify: `src/app/job-table/job-table.html:5-11,23-28`, `src/app/job-table/job-table.css`, `src/app/app.html` (search input), `src/app/app.ts`
- Test: `src/app/job-table/job-table.spec.ts` ("opens a row on click and on Enter" is rewritten: Enter now comes from the name button), `src/app/app.spec.ts`

**Interfaces:**
- Produces: each row is `tr.job-row[data-job="<jobNumber>"]` containing `button.name-btn` (Task 8 focuses it). The row keeps its mouse click; it loses `tabindex` and its own Enter handler.

- [ ] **Step 1: Write the failing tests.** Replace "opens a row on click and on Enter" in `job-table.spec.ts`:

```ts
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
```

`app.spec.ts`:

```ts
  it('moves from the search box to the first job with Down arrow', async () => {
    const { el } = await render();
    const search = el.querySelector('input[type="search"]') as HTMLInputElement;
    search.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    expect(document.activeElement).toBe(el.querySelector('tr.job-row button.name-btn'));
  });
```

- [ ] **Step 2: Run to see them fail.** Expected: FAIL (no `button.name-btn`).
- [ ] **Step 3: Implement.**

`job-table.html` row opening tag:

```html
    <tr
      class="job-row"
      [attr.data-job]="row.jobNumber"
      [class.selected]="row.id === selectedId()"
      [class.done]="row.status === 'done'"
      (click)="rowOpen.emit(row)"
    >
```

name cell (the button click bubbles to the row, which emits once):

```html
      <td>
        <button type="button" class="name-btn"><span class="clamp strong" [title]="row.name">{{ row.name }}</span></button>
        @if (row.phone) {
          <span class="sub sub-phone">{{ formatPhone(row.phone) }}</span>
        }
      </td>
```

`job-table.css`: replace `.job-row:focus-visible { … }` with

```css
/* Looks like the plain name it replaced; it's a button so keyboards and screen readers know the row opens. */
.name-btn { font: inherit; color: inherit; background: none; border: 0; padding: 0; text-align: left; cursor: pointer; }
.name-btn:hover .clamp { text-decoration: underline; }
.name-btn:focus-visible { outline: 3px solid var(--rb-focus); outline-offset: 2px; border-radius: 2px; }
.job-row:has(.name-btn:focus-visible) td { background: #eff6ff; }
```

`app.html` search input: add `(keydown.arrowdown)="focusFirstJob($event)"`.

`app.ts` (add `ElementRef` host injection):

```ts
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected focusFirstJob(event: Event): void {
    const first = this.host.nativeElement.querySelector<HTMLElement>('tr.job-row .name-btn');
    if (!first) return;
    event.preventDefault();
    first.focus();
  }
```

- [ ] **Step 4: Run the tests.** Expected: all PASS (App tests that click `tr.job-row` still pass).
- [ ] **Step 5: Visual check.** At 1400×900 the table looks the same as `m1-open.png` except the hover underline; Tab from the search box: sort headers, then each row's Done box and name button, each with a visible focus ring. Space on a name opens the panel.
- [ ] **Step 6: Verify and commit.**

```bash
git add src/app/job-table src/app/app.ts src/app/app.html src/app/app.spec.ts
git commit -m "feat: open jobs from a real name button; Down arrow from search"
```

---

### Task 8: Focus goes somewhere sensible; Escape closes the panel (#7, #13)

**Files:**
- Modify: `src/app/app.ts:63-83`, `src/app/job-panel/job-panel.ts`
- Test: `src/app/app.spec.ts`, `src/app/job-panel/job-panel.spec.ts`

**Interfaces:**
- Consumes: `tr.job-row[data-job] .name-btn` (Task 7).
- Produces: `JobPanel.cancel(): Promise<void>` becomes public (Task 9 calls it). `App.close(focusJob?: string | null)` returns focus to that job's name button, else Add Job.

- [ ] **Step 1: Write the failing tests.**

`job-panel.spec.ts` (uses `submit` from Task 5):

```ts
  it('puts the cursor on the first field that needs fixing', async () => {
    const { fixture, el } = await render(makeJob({ jobNumber: '', name: '' }));
    submit(el);
    await fixture.whenStable();
    expect(document.activeElement).toBe(el.querySelector('#jobNumber'));
  });

  it('puts the cursor on Job # when the number is taken', async () => {
    const { fixture, el } = await render();
    store.save.mockRejectedValue(new DuplicateJobNumberError('J0001'));
    submit(el);
    await fixture.whenStable();
    expect(document.activeElement).toBe(el.querySelector('#jobNumber'));
  });

  it('closes on Escape, through the unsaved-changes check', async () => {
    const { fixture, el } = await render();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(closed).toHaveBeenCalled();
  });

  it('leaves an Escape that something inside already handled alone', async () => {
    const { fixture, el } = await render();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    esc.preventDefault();
    el.dispatchEvent(esc);
    await fixture.whenStable();
    expect(closed).not.toHaveBeenCalled();
  });
```

`app.spec.ts`:

```ts
  it('returns focus to the job after closing its panel, or to Add Job', async () => {
    const { fixture, el } = await render();
    (el.querySelector('tr.job-row[data-job="J2"] .name-btn') as HTMLButtonElement).click();
    await fixture.whenStable();
    (el.querySelector('app-job-panel button[aria-label="Close"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(el.querySelector('tr.job-row[data-job="J2"] .name-btn'));

    (el.querySelector('.topbar button') as HTMLButtonElement).click();
    await fixture.whenStable();
    (el.querySelector('app-job-panel button[aria-label="Close"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(el.querySelector('.topbar button'));
  });
```

- [ ] **Step 2: Run to see them fail.** Expected: FAIL (focus stays on Save/body; Escape does nothing).
- [ ] **Step 3: Implement.**

`job-panel.ts`: add to the `@Component` metadata `host: { '(keydown.escape)': 'onEscape($event)' }`, make `cancel()` public (drop `protected`), and:

```ts
  protected onEscape(event: Event): void {
    if (event.defaultPrevented) return; // a calendar or dialog inside already used this Escape
    event.preventDefault();
    this.cancel();
  }

  private focusField(id: string): void {
    this.host.nativeElement.querySelector<HTMLElement>(`#${id}`)?.focus();
  }
```

In `save()`:

```ts
    if (this.form.invalid) {
      const first = (['jobNumber', 'name', 'signOffDate', 'productionDate', 'installBy', 'price'] as const).find((n) => this.form.controls[n].invalid);
      if (first) this.focusField(first);
      return; // the submit event itself re-renders the error messages
    }
```

and in the catch: `if (e instanceof DuplicateJobNumberError) { this.form.controls.jobNumber.setErrors({ duplicate: e.message }); this.focusField('jobNumber'); }`. In `bringToFront()`, replace the `querySelector(...).focus()` line with `this.focusField(empty);`.

`app.ts` (import `Injector`, `afterNextRender`):

```ts
  private readonly injector = inject(Injector);

  /** Focus returns to the job's row, or to Add Job if that row isn't showing (new, deleted, filtered out). */
  protected close(focusJob: string | null = this.editing()?.job?.jobNumber ?? null): void {
    this.editing.set(null);
    afterNextRender(() => {
      const rows = [...this.host.nativeElement.querySelectorAll<HTMLElement>('tr.job-row')];
      const row = rows.find((r) => r.dataset['job'] === focusJob);
      (row?.querySelector<HTMLElement>('.name-btn') ?? this.host.nativeElement.querySelector<HTMLElement>('.topbar button'))?.focus();
    }, { injector: this.injector });
  }

  protected onSaved(jobNumber: string): void {
    this.close(jobNumber);
    this.messages.add({ severity: 'success', summary: `Saved job ${jobNumber}` });
  }

  protected onDeleted(jobNumber: string): void {
    this.close(null);
    this.messages.add({ severity: 'success', summary: `Deleted job ${jobNumber}` });
  }
```

`app.html`: `(closed)="close()"` stays.

- [ ] **Step 4: Run the tests.** Expected: all PASS.
- [ ] **Step 5: Visual walk.** Blank Save → cursor in Job #. X / Cancel / Escape → focus ring on that job's name. Save an edit → focus on its row. Delete → focus on Add Job. Open the calendar with its button, press Escape → only the calendar closes (Review Focus 3); if the panel closes too, add `if (document.querySelector('.p-datepicker-panel')) return;` at the top of `onEscape`, add a test for it, and re-check.
- [ ] **Step 6: Verify and commit.**

```bash
git add src/app/app.ts src/app/app.spec.ts src/app/job-panel/job-panel.ts src/app/job-panel/job-panel.spec.ts
git commit -m "fix: keep keyboard focus on track after save, close and errors; Escape closes the panel"
```

---

### Task 9: Small laptops and zoom (#10 ⚑, #11)

**Files:**
- Modify: `src-tauri/tauri.conf.json:14-22`, `src/app/app.ts`, `src/app/app.html`, `src/app/app.css:45-53`
- Test: `src/app/app.spec.ts`

**Interfaces:**
- Consumes: public `JobPanel.cancel()` (Task 8).
- Produces: `App.floating: Signal<boolean>` (true when the panel floats over the table: width ≤ 1240 px and a panel is open).

When the window is narrow the panel covers the table, so it behaves like a drawer: a dim backdrop, the page behind is `inert` (no Tab into hidden controls), and clicking the backdrop is Cancel (with the unsaved check).

- [ ] **Step 1: Write the failing test.** In `app.spec.ts`:

```ts
  it('treats the floating panel as a drawer on a narrow window', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('1240'), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    try {
      const { fixture, el } = await render();
      (el.querySelector('tr.job-row') as HTMLElement).click();
      await fixture.whenStable();
      expect(el.querySelector('app-job-table')!.hasAttribute('inert')).toBe(true);
      expect(el.querySelector('.topbar')!.hasAttribute('inert')).toBe(true);
      (el.querySelector('.scrim') as HTMLElement).click();
      await fixture.whenStable();
      expect(el.querySelector('app-job-panel')).toBeNull();
      expect(el.querySelector('app-job-table')!.hasAttribute('inert')).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
```

- [ ] **Step 2: Run to see it fail.** Expected: FAIL (no `inert`, no `.scrim`).
- [ ] **Step 3: Implement.**

`tauri.conf.json` window (Tauri 2 `WindowConfig` fields):

```json
      {
        "title": "RailBoard",
        "width": 1400,
        "height": 900,
        "minWidth": 900,
        "minHeight": 600,
        "resizable": true,
        "fullscreen": false,
        "maximized": true,
        "zoomHotkeysEnabled": true
      }
```

`app.ts` (import `computed`, `DestroyRef`):

```ts
  // Same breakpoint as app.css. jsdom has no matchMedia, hence the ?.
  private readonly narrowQuery = window.matchMedia?.('(max-width: 1240px)');
  private readonly narrow = signal(this.narrowQuery?.matches ?? false);
  protected readonly floating = computed(() => this.narrow() && this.editing() !== null);

  constructor() {
    const onChange = (e: MediaQueryListEvent) => this.narrow.set(e.matches);
    this.narrowQuery?.addEventListener('change', onChange);
    inject(DestroyRef).onDestroy(() => this.narrowQuery?.removeEventListener('change', onChange));
  }
```

`app.html`: add `[attr.inert]="floating() ? '' : null"` to `<header class="topbar">`, `<nav class="toolbar">` and `<app-job-table>`; inside `<main>`, before the panel:

```html
  @if (floating()) {
    <div class="scrim" (click)="panel()?.cancel()" aria-hidden="true"></div>
  }
```

(make `panel` `protected` instead of `private` so the template can read it).

`app.css`, inside the existing `@media (max-width: 1240px)` block:

```css
  .scrim { position: fixed; inset: 0; z-index: 9; background: rgb(17 24 39 / 0.35); }
```

- [ ] **Step 4: Run the tests.** Expected: all PASS.
- [ ] **Step 5: Visual check.** `npm run tauri dev` restart (config change): the window opens maximized. Ctrl+= / Ctrl+- / Ctrl+0 zoom the page (check `window.devicePixelRatio` over CDP before/after). At 1093×614: open a job → backdrop dims the table, Tab cycles only inside the panel and browser chrome, clicking the backdrop closes (or asks, if edited). Screenshot to the scratchpad.
- [ ] **Step 6: Verify and commit.**

```bash
git add src-tauri/tauri.conf.json src/app/app.ts src/app/app.html src/app/app.css src/app/app.spec.ts
git commit -m "feat: open maximized, allow Ctrl+/- zoom, make the floating panel a proper drawer"
```

---

### Task 10: Panel polish: required note, Done date, larger small text (#15 ⚑, #19, #14 ⚑)

**Files:**
- Modify: `src/app/job-panel/job-panel.html`, `src/app/job-panel/job-panel.ts`, `src/app/job-panel/job-panel.css`, `src/app/job-table/job-table.css:29,58`, `src/styles.css`
- Test: `src/app/job-panel/job-panel.spec.ts`

**Interfaces:** Produces nothing other tasks use.

- [ ] **Step 1: Write the failing tests.**

```ts
  it('says which fields are required, in words screen readers hear', async () => {
    const { el } = await render();
    expect(el.querySelector('.legend-required')!.textContent).toContain('= required');
    for (const id of ['jobNumber', 'name', 'productionDate']) {
      expect(el.querySelector(`label[for="${id}"]`)!.textContent).toContain('(required)');
    }
  });

  it('shows when a done job was finished', async () => {
    const { el } = await render(makeJob({ status: 'done', completedAt: '2026-09-20' }));
    expect(el.querySelector('.done-note')!.textContent).toContain('Done on 09/20/2026');
  });

  it('shows no done line for an open job', async () => {
    const { el } = await render();
    expect(el.querySelector('.done-note')).toBeNull();
  });
```

- [ ] **Step 2: Run to see them fail.** Expected: FAIL.
- [ ] **Step 3: Implement.**

`styles.css`:

```css
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
```

`job-panel.html`: each required label becomes, e.g.

```html
<label for="jobNumber">Job # <span class="req" aria-hidden="true">*</span><span class="sr-only"> (required)</span></label>
```

(same for `name` and `productionDate`; `productionDate` keeps `id="productionDate-label"` so the datepicker's `ariaLabelledBy` picks the words up). At the top of `.fields`:

```html
      <p class="legend-required"><span class="req" aria-hidden="true">*</span> = required</p>
```

Under `<header class="panel-head">…</header>`:

```html
  @if (job()?.status === 'done') {
    <p class="done-note"><i class="pi pi-check-circle" aria-hidden="true"></i> Done on {{ formatDate(job()!.completedAt) }}</p>
  }
```

`job-panel.ts`: `import { formatDate } from '../jobs/format';` and `protected readonly formatDate = formatDate;`.

`job-panel.css`:

```css
.legend-required { margin: 0; color: var(--rb-muted); }
.done-note { margin: 0; padding: 0.5rem 1.25rem; background: var(--rb-done); color: #374151; font-weight: 600; }
.hint { color: var(--rb-muted); font-weight: 400; font-size: 0.95rem; }
```

(replacing the existing `.hint` rule). `job-table.css` (⚑ 15 px; the Days number is untouched): `.sub { … font-size: 0.95rem; … }` and `.days-label { font-size: 0.95rem; font-weight: 600; }`.

- [ ] **Step 4: Run the tests.** Expected: all PASS (existing "tells screen readers when the production date is missing" still finds `productionDate-error` in `aria-labelledby`).
- [ ] **Step 5: Visual check.** Run `node scripts/visual-check.mjs`; compare `m1-open.png` with the Milestone A version: `.days-num` still 1.5rem, pills don't wrap ("Very late" fits in `min-width: 7.5rem`, widen to 8rem only if it wraps), sub-lines readable. Open a DEMO job marked done → grey "Done on …" line. Measure `.days-label` and `.hint` font sizes over CDP: ≥ 15px.
- [ ] **Step 6: Verify and commit.**

```bash
git add src/styles.css src/app/job-panel src/app/job-table/job-table.css
git commit -m "feat: required-field note, done date in the panel, larger small text"
```

### Milestone B report (stop here)

Full `node scripts/visual-check.mjs` run, a final walk of every flow from the audit (add, edit, mark done + Undo, delete, filters, search for a Done customer, unsaved prompts, narrow window, zoom), kill the dev server tree, and report: findings closed (#1–#21), screenshots reviewed, test counts, anything only unit-tested. Then a fresh-context review of the branch before Donovan decides on M2.
