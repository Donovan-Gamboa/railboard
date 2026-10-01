# RailBoard — Design Spec

Status: draft, awaiting Donovan's approval · 2026-09-26
Replaces: [FC_Helper_V2.0](https://github.com/Donovan-Gamboa/FC_Helper_V2.0) (Tkinter + pandas + `jobs.xlsx`)

## 1. What and who

RailBoard is a Windows desktop job tracker for one user: Donovan's dad, on his laptop, at
[F&C Professional](https://fcprofessional.com/) (custom aluminum railings, fences, gates — Plainfield, NJ).
He logs each signed job, watches how long it has been in the shop, marks jobs done, and sends a status
report to his boss.

**Hard constraint:** Donovan is often away and troubleshoots remotely. So: no accounts, no internet
dependency, nothing that expires, automatic backups, one-click updates, one-click problem reports.
UI/UX quality is the top priority: big clear labels, visible buttons, nothing hidden behind right-click.

## 2. Decisions

| Area | Decision |
| --- | --- |
| Stack | Tauri 2 + Angular (latest stable, standalone, signals, strict TS) + Optimus UI (MIT fork of PrimeNG 21; PrimeNG 22+ needs an expiring license key) |
| Storage | Local SQLite via the Tauri SQL plugin, schema migrations built in |
| Phone sync | Out of scope. All SQL lives in one `JobsRepository` service so a later move to Supabase is contained |
| Platform | Windows only, NSIS installer, not code-signed (Donovan does the first install and clicks through SmartScreen) |
| Updates | Tauri updater plugin reading `latest.json` from a **public** GitHub repo's Releases. On launch: "Update available — Install now / Later" |
| Theme | Light only, F&C logo + accent colour, English only |
| Text size | Setting: Normal / Large / Extra large. Scales root font size; layout reflows |
| Name | RailBoard |

**Libraries.** Versions are pinned in the plan after checking context7:

| Job | Library |
| --- | --- |
| Desktop shell, installer | Tauri 2 (Rust core, WebView2 UI), NSIS bundle |
| UI framework | Angular, standalone components + signals |
| UI components | Optimus UI `@openng/optimus-ui` (table with sort, reorder and show/hide columns; date picker; dialogs; side drawer) |
| Database | `@tauri-apps/plugin-sql` (SQLite) |
| Updates | `@tauri-apps/plugin-updater` + `plugin-process` (relaunch) |
| Logs | `@tauri-apps/plugin-log` |
| File picker, folders, mailto | `plugin-dialog`, `plugin-fs`, `plugin-opener` |
| PDF | pdfmake (declarative tables, runs in the UI) |
| Excel import | SheetJS Community Edition, installed from cdn.sheetjs.com (its npm copy is outdated) |
| Problem-report zip | small Rust command using the `zip` crate |
| Tests | Vitest (logic), Playwright over CDP (visual) |

## 3. Data

**jobs**

| Column | Type | Notes |
| --- | --- | --- |
| id | integer PK | internal |
| job_number | text, unique, not null | typed by the user, from the layout paperwork |
| name | text | |
| phone | text | stored as digits, shown `(908) 555-1234` |
| address | text | "Open in Maps" link |
| sign_off_date | date | |
| production_date | date | drives Days in Shop |
| price_cents | integer | shown `$1,250.00` |
| notes | text | multi-line |
| status | text | `open` / `done` (dad confirmed; no stages) |
| completed_at | date, null | set when marked done, cleared when reopened |
| install_by | date, null | customer-required install date (city or insurance inspections); blank for most jobs |
| no_limit | boolean, default false | "No 3-week limit": ticked for builders and some custom jobs |
| custom | JSON text | `{ "<field id>": value }` for user-added fields |
| created_at, updated_at | timestamp | |

**custom_fields**: `id, label, type (text | number | date | yesno), position`.
**settings**: key/value (text size, column order and visibility, boss email).

**Days in Shop** = (`completed_at` or today) − `production_date`. It freezes when the job is done.

**Levels** apply to open jobs only and are identical on screen, in the email, and in the PDF. When more than one matches, the highest level wins:

| Level | When | Colour |
| --- | --- | --- |
| Very late | 90+ days in shop, any job (builders included) | dark red |
| Late | 21+ days in shop and not `no_limit`, **or** today is past `install_by` | red |
| Due soon | `install_by` is within the next 7 days | amber |
| On track | none of the above | green |

The label always appears with the colour (colour-blind users, bad screens). Days in Shop is shown as a
large, bold number in a pill of the level's colour, because dad asked for it bigger.

## 4. Main screen (the only screen)

```
┌──────────────────────────────────────────────────────────────────┐
│ [F&C logo] RailBoard           [+ Add Job] [✉ Email Report] [⚙] │
│ [Open 23] [Late 6] [Very late 3] [Due soon 2] [Done] [All]    🔍 │
├───────────────────────────────────────────────┬──────────────────┤
│ Job #  Name   Phone  Address  Prod.  Days  ✓  │  Job J0042       │
│ ...table, newest production date first...    │  (side panel,    │
│                                               │   Save / Cancel) │
└───────────────────────────────────────────────┴──────────────────┘
```

- **Quick filters** are chips with live counts. They're mutually exclusive, work together with search, and default to Open (Done jobs hidden).
- **Search** (Ctrl+F) is always visible and matches every text field, custom fields included. Finding a customer fast was dad's #1 complaint.
- **Table**: default sort is newest production date first, like the old app. Any column header re-sorts. Columns can be shown, hidden, and reordered, and that is remembered. The Days column shows the big number pill plus the level label.
- **Edits made in the table**: only the Done checkbox, which saves immediately.
- **Side panel** opens on a click or double-click of a row, or on "+ Add Job". It holds every field, custom fields included. Dates use a date picker, phone and price are auto-formatted, and the address has an "Open in Maps" link. **Save / Cancel** are explicit, and a warning appears when leaving with unsaved changes. Validation errors show next to each field.
- **Delete** sits in the side panel. It opens a confirm dialog naming the job number and customer.
- Below about 1100px width, the side panel overlays the table instead of sitting beside it.

## 5. Settings (gear)

- Text size.
- Columns: show/hide/reorder, plus add, rename, or remove custom fields. Built-in fields can be hidden but not deleted.
- Boss's email address.
- Import from Excel… (§8).
- Help: About (version), Report a problem (§9).

## 6. Report

The report shows the open jobs, with the late ones highlighted first. He sends it whenever he wants; there's no schedule.

**Email Report** does three things:
1. Builds the summary, e.g. "23 open jobs · 3 very late · 6 late · 2 due soon", then lists the Very late, Late, and Due soon jobs, each worst first.
2. Opens a new email in his Outlook app (`mailto:`), addressed to the boss, with subject `Job status – <date>` and the summary as the body.
3. Saves the PDF to `Documents\RailBoard Reports\` and opens that folder with the file selected, so he drags it into the email. `mailto:` can't attach files, and new Outlook doesn't accept attachments from another app.

The email body is capped (about 1,500 characters; mailto URLs have length limits). If the list is longer, it ends with "…see attached PDF for the full list."

**PDF**: landscape Letter. It contains:
- a header with the logo, title and date
- summary boxes (Open / Very late / Late / Due soon)
- **Very late**, **Late**, and **Due soon** sections, each worst first, showing Install by where it's set
- **On track**, as a compact table

Every table includes the price, and the levels are coloured and labelled.

## 7. Backups

On every launch, the app copies the database with SQLite `VACUUM INTO` to
`Documents\RailBoard Backups\railboard-YYYY-MM-DD.db` and keeps the newest 30. There is no UI for this. If Documents syncs to OneDrive, the backups go off-site for free.

## 8. Import from the old app

Settings → Import from Excel… → pick `jobs.xlsx` → read the old columns (Sign Off Date, Name, Phone Number,
Location → address, Production Date, Price, Notes, Job Number, Status).

- Rows are matched by job number: existing jobs update, new ones are added. That makes re-importing a newer file safe.
- Exact duplicate rows merge silently into one job.
- Every job has a job number (dad confirmed), so a row without a usable one gets a **stand-in number** instead of being dropped, and the import summary lists it so Dad can type the real one later:
  - blank, the old Add dialog's `Enter job number here`, or an Excel date → `OLD-<excel row>` (e.g. `OLD-8`);
  - a job number already used by a *different* row in the file → the later row gets `<number>-2` (e.g. `40050-2`).
  - Stand-in jobs are only ever added, never used to update an existing job, because row positions can shift between files.
- Rows that can't be imported safely are **skipped and listed** ("1 row needs attention: row 14, unreadable production date"). Dad fixes them in the Excel file and imports again:
  - an unreadable production date;
  - several prices that don't line up one-to-one with several job numbers.
- **Several jobs on one row** (`40001 40002 40003` with prices `2400 1490 2530`): split into one job per number when the counts match (dad agreed).
- **Several job numbers with one total price** (`40001 40002`, `40010/11`, `40020-40021`): import as **one** job, job number kept as typed, total price. That's how he logged multi-house builder jobs; search still finds each number. New jobs get one number each.
- **Price**: keep only the number. Strip any letters or symbols in front (`cc`, `ch`, `e`, `c`, `$`, `&`) and **never store them anywhere, not even in notes**. They recorded the payment method, and dad doesn't want it recorded. Commas are thousands (`17,090`). A dot followed by exactly three digits is also thousands (`22.200` = 22,200). Blank → no price. From now on price is a plain number.
- **Job number** text is kept as typed, after trimming and removing a leading `job #`. Stand-in numbers like `00000` or `111111 2222222` import as typed (dad uses them for open jobs that have no number yet; they are still unique)..
- **Phone** is optional. A clean 10-digit number (a leading `1` dropped) is stored as digits. A phone that is just the row's job number becomes blank. Anything else is kept as typed, trimmed.
- **Location**: the placeholder `Enter location here` becomes blank.
- Notes are kept as typed (they mix Spanish and English).
- For jobs already Done, `completed_at` is unknown and set to the import date (the Days in Shop number for old Done jobs is approximate).
- `install_by` starts blank and `no_limit` starts off. Donovan and his dad tick "No 3-week limit" on builder jobs after the import.
- Tests use made-up rows that copy each of these patterns. The real file is never committed (customer data).

## 9. Remote support

- An app log file, via the Tauri log plugin.
- **Report a problem** zips the logs plus version and OS info to the Desktop (never the database, so no customer data). It then opens an email to Donovan and opens the folder with the zip selected.

## 10. Out of scope (add when asked)

Phone sync, multiple users, logins, dark mode, Excel export, attachments and photos, reminders,
automatic crash reporting (Sentry), code signing, job stages (dad declined), and a shop-scheduled install date.

## 11. Dad's answers

From the [questionnaire](https://claude.ai/code/artifact/36f7e00e-c1aa-4f1e-94e7-db7fa771864f), answered 2026-09-26. Everything that affects the build is settled.

| Topic | Answer → spec |
| --- | --- |
| Required fields | Skipped. Default: job number, name, production date |
| Missing fields | Skipped. `install_by` added (§3); anything else he adds as a custom field |
| Sign Off Date | Skipped. Unchanged from the old app |
| Job number | From the layout paperwork, unique, typed by him |
| Stages | Done / Not done is good. No stages |
| Promised date | Only some customers (inspections). Optional `install_by` |
| Late | Homeowners after 3 weeks; builders and some custom jobs exempt. See Levels (§3) |
| Boss email | Entered in Settings on install day. Kept out of the repo because it's public |
| Pet peeve | Can't find a customer fast. Always-visible search (§4) |
| Wish | Bigger Days in Shop number. Big number pill (§3) |

## 12. Milestones

Each milestone ends with tests plus build passing, a visual check, and a report to Donovan.

1. **Core table**:
   - scaffold (`new-project.ps1 -Type tauri`)
   - SQLite schema and migrations, `JobsRepository`
   - main screen: table, quick filters, search, sort, side panel add/edit/save, delete confirm, Done checkbox, levels, Days pill
2. **Getting data in and keeping it safe**: import from Excel, launch backups, logging, settings (text size, boss email).
3. **Report**: summary builder, PDF, Email Report.
4. **Flexibility**: custom fields; column show/hide/reorder persisted.
5. **Shipping**:
   - F&C branding, About, Report a problem
   - updater signing keys (kept out of git) and the GitHub Releases pipeline
   - NSIS installer
   - first real install with dad

**Verification**: unit tests (Vitest) for Days in Shop and the level rules (every row of the Levels table, including `no_limit` and `install_by` edge days), the report summary, the import parser (including bad rows), and backup rotation. Visual checks run Playwright against the Tauri webview over CDP (WebView2 remote debugging port) at Normal and Extra-large text sizes. `.claude/verify.json` runs the Angular tests plus `tauri build`.
