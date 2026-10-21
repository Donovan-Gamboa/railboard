# RailBoard — Design Spec

> **Amended 2026-10-01 (Donovan):** `install_by` and `no_limit` were removed everywhere, and with them the Due soon level and chip. Jobs are tracked by days in shop only, as in the old app: Late at 21 days, Very late at 90. Mentions of install-by, "No 3-week limit" or Due soon further down are superseded by this note.

> **Amended 2026-10-02 (Donovan, M4 brainstorm):** custom fields and columns are settled in §3, §4, §5 and §7: four kinds of field, one "Columns and fields" list in Settings with Move up / Move down buttons, four columns that are always shown, a reset to the usual layout, and a copy of the database before a new version changes its tables. Plan: `2026-10-02-railboard-m4-flexibility.md`.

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
| Storage | Local SQLite via the Tauri SQL plugin, schema migrations built in. The database is the only place the app reads and writes; the old Excel file is imported once (§8) and a CSV is only ever a readable copy (§7) |
| Phone sync | Out of scope. All SQL lives in repository services (`*.repository.ts`) so a later move to Supabase (for a phone app) is contained. That would be its own milestone after 5 |
| Platform | Windows only (Dad's laptop runs Windows 11), NSIS installer, installed for his Windows user only so neither the install nor an update asks for an admin password. Not code-signed (Donovan does the first install and clicks through SmartScreen) |
| Updates | Tauri updater plugin reading `latest.json` from the Releases of a **public** repo that holds only installers (`Donovan-Gamboa/railboard-releases`); the code repo stays private (changed 2026-10-08). Checked at launch only. A line at the top of the window, not a pop-up: "A new version of RailBoard is ready." with Install now / Later. No internet shows nothing |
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
| Updates | `@tauri-apps/plugin-updater`. `plugin-process` (relaunch) not needed: the M5 rehearsal showed the installer reopens RailBoard by itself |
| Logs | `@tauri-apps/plugin-log` |
| File picker, folders, mailto | `plugin-dialog`, `plugin-fs`, `plugin-opener` |
| PDF | pdfmake (declarative tables, runs in the UI) |
| Excel import | SheetJS Community Edition, installed from cdn.sheetjs.com (its npm copy is outdated) |
| Problem report | small Rust command that writes one text file (changed 2026-10-08 from a zip: one file is as easy to attach and needs no extra library) |
| One window only | `tauri-plugin-single-instance` |
| Tests | Vitest (logic), Playwright over CDP (visual) |

## 3. Data

**jobs**

| Column | Type | Notes |
| --- | --- | --- |
| id | integer PK | internal |
| job_number | text, unique, not null | typed by the user, from the layout paperwork |
| name | text | |
| phone | text | a plain ten-digit number is stored as digits and shown `(908) 555-1234`; anything else is kept as typed (§8, amended 2026-10-04) |
| address | text | "Open in Maps" link |
| sign_off_date | date | |
| production_date | date | drives Days in Shop |
| price_cents | integer | shown `$1,250.00` |
| notes | text | multi-line |
| status | text | `open` / `done` (dad confirmed; no stages) |
| completed_at | date, null | set when marked done, cleared when reopened |
| custom | JSON text, default `{}` | `{ "<field id>": value }` for user-added fields. An empty field has no entry. Text and dates (`YYYY-MM-DD`) are strings, numbers are numbers, Yes is `true` (No has no entry) |
| created_at, updated_at | timestamp | |

**custom_fields**: `id, label, type (text | number | date | yesno)`. An id is never reused. Labels are unique ignoring case and cannot repeat a built-in field's name. The kind is fixed once the field exists; the label can be renamed. No custom field is required. (No `position`: the order lives in the `columns` setting.)
**settings**: key/value (text size, boss email, which backup the database was restored from, and `columns`: the ordered list of `{ key, shown }` for every column, where a custom field's key is `custom:<id>`). A list that is missing, unreadable or out of date falls back to the usual layout for whatever it does not cover.
**attachments**: `id, job_id (deleted with its job), path, added_at`.
An attachment is a **shortcut**: RailBoard remembers where the file is and never copies, moves or deletes it. The file stays wherever Dad keeps it (Documents, Desktop, a USB scan folder).

**Days in Shop** = (`completed_at` or today) − `production_date`. It freezes when the job is done. A done job with no `completed_at` (imported as Done) shows "Done" with no number.

**Levels** apply to open jobs only and are identical on screen, in the email, and in the PDF. When more than one matches, the highest level wins:

| Level | When | Colour |
| --- | --- | --- |
| Very late | 90+ days in shop, any job (builders included) | dark red |
| Late | 21+ days in shop | red |
| On track | none of the above | green |

The label always appears with the colour (colour-blind users, bad screens). Days in Shop is shown as a
large, bold number in a pill of the level's colour, because dad asked for it bigger.

## 4. Main screen (the only screen)

```
┌──────────────────────────────────────────────────────────────────┐
│ [F&C logo] RailBoard [+ Add Job] [✉ Email Report] [Save PDF] [⚙]│
│ [Open 23] [Late 6] [Very late 3] [Done] [All]                  🔍 │
├───────────────────────────────────────────────┬──────────────────┤
│ Job #  Name   Phone  Address  Prod.  Days  ✓  │  Job J0042       │
│ ...table, newest production date first...    │  (side panel,    │
│                                               │   Save / Cancel) │
└───────────────────────────────────────────────┴──────────────────┘
```

- **Quick filters** are chips with live counts. They're mutually exclusive, work together with search, and default to Open (Done jobs hidden).
- **Search** (Ctrl+F) is always visible and matches every text field, custom fields included (their text, numbers and dates; not Yes/No). Finding a customer fast was dad's #1 complaint.
- **Table**: default sort is newest production date first, like the old app. Any column header re-sorts. The Days column shows the big number pill plus the level label.
- **Columns** (amended 2026-10-02): every field can be a column, and Dad decides which and in what order (§5); it is remembered.
  - The usual layout is Done, Job #, Name, Phone, Address, Production, Price, Days in shop. Sign-off date, Notes (one line) and each custom field are columns too, hidden until ticked. A newly ticked column appears just before Days in shop.
  - Done, Job #, Name and Days in shop are always shown (they can be moved, not hidden): without them a row can't be recognised, opened or finished.
  - Phone, Address and Price still fold away when the window is narrow, as before. Any other ticked column never hides on its own: the table scrolls sideways instead, and Days in shop stays in view at the right edge while it is the last column.
  - A custom Yes/No column reads "Yes" or "No" in words.
- **Edits made in the table**: only the Done checkbox, which saves immediately.
- **Side panel** opens on a click or double-click of a row, or on "+ Add Job". It holds every field, custom fields included (after Notes, in the order of the Columns list, whether or not they are shown in the table; a new field appears there at once). Dates use a date picker, phone and price are auto-formatted, and the address has an "Open in Maps" link. **Save / Cancel** are explicit, and a warning appears when leaving with unsaved changes. Validation errors show next to each field.
- **Attachments** are a section of the side panel, for the contract, drawings, photos or anything else that belongs to the job:
  - a list of the job's files (file name, with the folder shown smaller under it) and a labelled **Add file…** button; any file type;
  - each file has **Open** (its normal Windows app) and **Show in folder**;
  - if the file was moved, renamed or deleted, the row says "File not found" in words and offers **Find it again…** and **Remove**; Open never fails silently;
  - **Remove** only removes the shortcut and says so ("The file itself stays where it is");
  - a new job must be saved before files can be added (the section says so).
- **Delete** sits in the side panel. It opens a confirm dialog naming the job number and customer. Deleting a job never deletes its attached files.
- **Restored banner**: after a restore (§7) a banner across the top says which backup the app is running on, until Dad dismisses it.
- Below about 1100px width, the side panel overlays the table instead of sitting beside it.

## 5. Settings (gear)

- Text size.
- **Columns and fields** (amended 2026-10-02): a short section with a **Change columns…** button. It swaps the dialog to one list of every field, with **Back to Settings** (the same pattern as the import preview, so Settings stays short at Extra large text).
  - Each row: a tick box with the field's name (ticked = shown in the table) and labelled **Move up** / **Move down** buttons. No dragging. Up means further left in the table.
  - The four always-shown columns have a ticked, greyed box and the words "Always shown".
  - Dad's own fields say their kind in words (Text, Number, Date, Yes or No) and also have **Rename** and **Remove**. Built-in fields can be hidden but not removed or renamed.
  - **Add a field of your own**: a name and a kind. The form says the kind cannot be changed later.
  - **Remove** asks first, naming the field and how many jobs have something in it. If any do, a backup is saved first (if it fails, nothing is removed), then the values are deleted from those jobs.
  - **Reset to the usual layout** asks first, then puts back the usual eight columns in the usual order. It never changes a job or removes a field.
  - Every change is saved as it is made; there is no Save button. After a move the keyboard stays on the button that was pressed, and screen readers hear the new place ("Phone moved up. 3 of 11.").
- Boss's email address.
- Import from Excel… (§8).
- Back up now (§7).
- About (version) and Report a problem (§9) are on the Help page (§12), not in Settings (changed 2026-10-08: one home for each).

## 6. Report

The report shows the open jobs, with the late ones highlighted first. He sends it whenever he wants; there's no schedule.

**Email Report** does three things:
1. Builds the summary, e.g. "23 open jobs · 3 very late · 6 late", then lists the Very late and Late jobs, each worst first.
2. Opens a new email in his Outlook app (`mailto:`), addressed to the boss, with subject `Job status – <date>` and the summary as the body.
3. Saves the PDF to `Documents\RailBoard Reports\` and opens that folder with the file selected, so he drags it into the email. `mailto:` can't attach files, and new Outlook doesn't accept attachments from another app.

**Save PDF** (Donovan, 2026-10-17) saves the same PDF to the same folder and opens it in his PDF program. No email opens: for when he only wants the PDF.

The email body is capped (about 1,500 characters; mailto URLs have length limits). If the list is longer, it ends with "…see attached PDF for the full list."

**PDF**: landscape Letter. It contains:
- a header with the logo, title and date
- summary boxes (Open / Very late / Late / On track), spread evenly across the page
- **Very late** and **Late** sections, each worst first
- **On track**, in the same table as the other two: the same columns (Notes too), widths and type size, so the lists line up (Donovan, 2026-10-17: the PDF must look uniform; this replaces the compact On track table)
- each row's Days in shop cell holds only the days, in the level's colour; the band above each list names the level in words (Dad, 2026-10-21: the level word on every row repeated the band and the summary boxes)

Custom fields are not in the report or the email (2026-10-02): they are Dad's own notes, and the boss's report keeps its fixed columns.

No table shows the price (Donovan, 2026-10-01: the boss doesn't need it on the PDF). Tables have grid lines, and the levels are coloured and labelled: green under 21 days, amber from 21, red from 90. The layout should look polished for the boss; the design is settled in the M3 plan. Settled in the M3 plan (2026-10-01): counts are by level (Late = 21 to 89 days); the 1,500 cap is measured on the encoded body; the file is `Job status <date> <time>.pdf` and reports are kept; the logo comes with M5 branding.

## 7. Backups

Everything goes to `Documents\RailBoard Backups\`. If Documents syncs to OneDrive, the backups go off-site for free.

**What a backup is**
- An exact copy of the database, made with SQLite `VACUUM INTO`: `railboard-YYYY-MM-DD.db`. One per day (a later backup the same day replaces it); the newest 30 are kept.
- A readable copy of the jobs beside it, `railboard-YYYY-MM-DD.csv`, kept and rotated with its database copy. Dad can open it in Excel and see his jobs without RailBoard. It has every job column and nothing else. Each custom field is its own column, headed by the field's name (Yes/No fields read "Yes" or "No").
- Attachments are shortcuts (§3), so a backup holds where each file is, not the file. Keeping the files safe is whatever already protects Dad's Documents (OneDrive).

**When**
- On every launch, with no UI, **before anything opens the database** (opening it is what lets a new version change the tables). If it fails, the jobs still load and a message says the backup did not happen.
- When the database is older than the app (a new version is about to change its tables), a second copy is kept as `railboard-YYYY-MM-DD-before-update.db`. The daily copy is replaced by the next launch that day; this one is not.
- Right before a custom field that has values is removed (§5), under the daily name.
- **Back up now** in Settings does the same on demand and says where the backup went.
- Right before an import writes anything (§8), as `railboard-YYYY-MM-DD-before-import.db`.

**If the database can't be opened** (damaged, or missing while backups exist)
- The app says so in plain words instead of showing an empty table, and offers **Restore the latest backup**, naming its date.
- Restore uses the database copy, never the CSV: the copy holds everything exactly (settings, attachment shortcuts). The app never runs from the CSV.
- The damaged file is set aside (`railboard-damaged-<date and time>.db`), not deleted, so Donovan can still look at it.
- If the newest backup can't be opened either, the next newest is tried.
- Afterwards a banner stays at the top until dismissed: "Restored from the backup of <date>. Anything entered after that needs to be entered again."
- A first launch with no database and no backups is a normal empty start, not a failure.

## 8. Import from the old app

Settings → Import from Excel… → pick `jobs.xlsx` → read the old columns (Sign Off Date, Name, Phone Number,
Location → address, Production Date, Price, Notes, Job Number, Status).

- **The import is a one-time move.** After it, the database is the only source of truth and the Excel file is no longer used.
- **Preview first.** Picking the file shows what will happen (how many jobs will be added, which rows need a look, which are skipped) and nothing is written until Dad presses **Import N jobs**. A backup is made first (§7); if that backup fails, nothing is imported.
- A file without the old columns is refused in plain words ("This is not the old jobs file"), naming the missing columns. Nothing is written.
- **Importing again only adds.** Rows are matched by job number (ignoring case). A job already in RailBoard is never changed by an import. The preview lists each one where the file differs, with the file's value beside RailBoard's, so Dad can edit it himself in RailBoard if the file is right.
- Exact duplicate rows merge silently into one job.
- Every job has a job number (dad confirmed), so a row without a usable one gets a **stand-in number** instead of being dropped, and the import summary lists it so Dad can type the real one later:
  - blank, the old Add dialog's `Enter job number here`, or an Excel date → `OLD-<excel row>` (e.g. `OLD-8`); On a later import, a made-up number counts as already in RailBoard when a job there has the same name and production date (its real number was typed in since);
  - a job number already used by a *different* row in the file → the later row gets `<number>-2` (e.g. `40050-2`).
- Rows that can't be imported safely are **skipped and listed** ("1 row needs attention: row 14, unreadable production date"). Dad fixes them in the Excel file and imports again (the rows already imported are left alone):
  - an unreadable production date;
  - several prices that don't line up one-to-one with several job numbers.
- Rows with a smaller problem are **imported and listed** so nothing is lost:
  - a price with no readable number in it (`call him`, `TBD`) → the job is imported without a price. The list never repeats the price cell's text;
  - a blank name → imported as `(no name)`;
  - an unreadable sign-off date → imported without one.
- **Status**: `Done` is done; anything else is open.
- **Several jobs on one row** (`40001 40002 40003` with prices `2400 1490 2530`): split into one job per number when the counts match (dad agreed).
- **Several job numbers with one total price** (`40001 40002`, `40010/11`, `40020-40021`): import as **one** job, job number kept as typed, total price. That's how he logged multi-house builder jobs; search still finds each number. New jobs get one number each.
- **Price**: keep only the number. Strip any letters or symbols in front (`cc`, `ch`, `e`, `c`, `$`, `&`) and **never store them anywhere, not even in notes**. They recorded the payment method, and dad doesn't want it recorded. Commas are thousands (`17,090`). A dot followed by exactly three digits is also thousands (`22.200` = 22,200). Blank → no price. From now on price is a plain number.
- **Job number** text is kept as typed, after trimming and removing a leading `job #`. Stand-in numbers like `00000` or `111111 2222222` import as typed (dad uses them for open jobs that have no number yet; they are still unique).
- **Phone** is optional. A clean 10-digit number (a leading `1` dropped) is stored as digits. A phone that is just the row's job number becomes blank. Anything else is kept as typed, trimmed.
- **Location**: the placeholder `Enter location here` becomes blank.
- Notes are kept as typed (they mix Spanish and English).
- For jobs already Done, `completed_at` is unknown and stays empty: the table shows "Done" with no Days in Shop number, and the panel says the finish date was not recorded. (Changed 2026-10-01: stamping the import date showed made-up numbers like 1049.)
- Tests use made-up rows that copy each of these patterns. The real file is never committed (customer data).

## 9. Remote support

- An app log file, via the Tauri log plugin: start-up, backups, restores, import counts, and every error Dad is shown. It never holds customer data (no names, phones, addresses or file names), so it is safe to send.
- **Report a problem** (on the Help page) writes one text file to the Desktop: the RailBoard version, the Windows and WebView2 version, and the logs (never the database, so no customer data). It then opens an email to Donovan and opens the Desktop with the file selected. The Help button stays on screen when the jobs can't be opened, because that is when it is needed most.

## 10. Out of scope (add when asked)

Phone sync and a cloud database (Supabase), multiple users, logins, dark mode, reminders,
automatic crash reporting (Sentry), code signing, job stages (dad declined), and a shop-scheduled install date.
Also: running the app from the CSV, updating existing jobs from an Excel file, choosing which backup to restore,
previewing attachments inside the app (they open in their own Windows app), and copying attachment files into RailBoard or its backups.

Added on request (2026-09-30): attachments (§4), the Back up now button, CSV copy and restore (§7).

## 11. Dad's answers

From the [questionnaire](https://claude.ai/code/artifact/36f7e00e-c1aa-4f1e-94e7-db7fa771864f), answered 2026-09-26. Everything that affects the build is settled.

| Topic | Answer → spec |
| --- | --- |
| Required fields | Skipped. Default: job number, name, production date |
| Missing fields | Skipped. Not built: `install_by` was dropped (migration 0002). Anything else he adds as a custom field |
| Sign Off Date | Skipped. Unchanged from the old app |
| Job number | From the layout paperwork, unique, typed by him |
| Stages | Done / Not done is good. No stages |
| Promised date | Only some customers (inspections). Not built: `install_by` was dropped (migration 0002) |
| Late | 21+ days in shop | red |
| Boss email | Entered in Settings on install day. Kept out of the repo because it's public |
| Pet peeve | Can't find a customer fast. Always-visible search (§4) |
| Wish | Bigger Days in Shop number. Big number pill (§3) |

## 12. Milestones

Each milestone ends with tests plus build passing, a visual check, and a report to Donovan.

1. **Core table**:
   - scaffold (`new-project.ps1 -Type tauri`)
   - SQLite schema and migrations, `JobsRepository`
   - main screen: table, quick filters, search, sort, side panel add/edit/save, delete confirm, Done checkbox, levels, Days pill
2. **Getting data in and keeping it safe**, in three parts, each reported separately:
   - 2a: launch backups, logging, the one-time import from Excel with its preview, the Settings dialog
   - 2b: Back up now with the CSV copy, restore when the database can't be opened, text size, boss email
   - 2c: attachments
3. **Report**: summary builder, PDF, Email Report.
4. **Flexibility**, in two parts, each reported separately (plan `2026-10-02-railboard-m4-flexibility.md`):
   - 4a: the launch backup before the tables change, custom fields in the database, the side panel and search
   - 4b: every field as a column, the Columns and fields list in Settings (show, hide, move, reset; add, rename, remove fields), custom fields in the CSV copy
5. **Shipping** (plan `2026-10-08-railboard-m5-shipping.md`), in this order (reordered 2026-10-08):
   - the commit history under Donovan's GitHub email
   - updates: the updater, its signing key (kept out of git), and a release script on Donovan's machine that publishes to GitHub Releases (changed from "the GitHub Releases pipeline": no build server holds the key)
   - a rehearsal of the first update on Donovan's machine
   - a Help button next to Settings, opening one page (added 2026-10-01). First: Report a problem and About. After dad has used the app: how to add, change, find and finish a job and undo; what the colours mean; where the backups are and how to get one back
   - NSIS installer and the first real install with dad (2026-10-17), then the first real update on his laptop (2026-10-18)
   - F&C branding, once Donovan has the F&C material

**Verification**: unit tests (Vitest) for Days in Shop and the level rules (every row of the Levels table), the report summary, the import parser (including bad rows), importing twice (nothing changes), backup rotation, restore (damaged database set aside, newest good backup used), the CSV copy, attachments (add, open, remove, and a file that is no longer where it was), custom fields (each kind saved and read back, a removed field's leftovers ignored, unreadable saved values), and the column list (saved order, always-shown columns, a stale or unreadable saved list). Visual checks run Playwright against the Tauri webview over CDP (WebView2 remote debugging port) at Normal and Extra-large text sizes. `.claude/verify.json` runs the Angular tests, the Angular build and the Rust tests. The installer is built by the release script, which runs the same tests first (changed 2026-10-08: a signed installer needs the key, and the gate must run without it).
