# RailBoard: fixes before Dad's session

Source: the review of `main` at 87367f9 (`docs/reviews/2026-10-03-pre-dad-review.md`, kept local). Donovan's instruction on 2026-10-04: fix everything, decide from the spec, the old app and the current code, and only come back for what is truly his.

Branch: `fix/pre-dad-review`. Every task: a failing test first (or a probe in the window for what a unit test cannot see), then the fix, then `npx ng test --no-watch`, `npx ng build`, `cargo test`, then one commit. Stop and report after each milestone.

Done means: the gate in `.claude/verify.json` passes, each task's new test fails without its fix, and the UI tasks were looked at in the real window at Normal and Extra large.

## Decisions taken (and where they come from)

| # | Question | Decision | From |
|---|---|---|---|
| 1 | What does Save do with a phone that is not a plain ten-digit number? | Same rule as the import: only digits and phone punctuation with ten digits (a leading 1 dropped) is stored as digits; anything else is kept as typed, trimmed. No warning. | Spec §8 "Phone" |
| 2 | Which years may be typed in a date? | 1900 to 2100. Anything else answers "Type the date like 09/20/2026." | Review C1; the old data starts in the 2010s |
| 3 | Days in shop can be moved away from the last place and is then not pinned (review U20). | Not a defect, no change: the spec says the always-shown columns "can be moved, not hidden" and Days "stays in view at the right edge while it is the last column". The review was wrong to list it. | Spec §4 Columns |
| 4 | The newest backup is chosen by the date in its name, then by time written (review C12). | No change: it is deliberate and commented in `backup.rs`; a file's written time changes when OneDrive or a copy touches it. | `backup.rs` |
| 5 | Remember the filter and sort between launches (U16)? | No change: the spec gives the start view. Ask Dad. | Spec §4 Table |
| 6 | Virtual scrolling for 1,100 rows (C17)? | Not now: measure on Dad's laptop first. | Review C17 |
| 7 | Arrow-key row navigation (U19)? | Not now; the table gets an accessible name. Dad uses the mouse. | Review U19 |
| 8 | A double-click on Done, and on a row while the panel floats. | The second click within half a second is ignored. | Spec §4 "opens on a click or double-click" |
| 9 | What does Dad see for an error nobody caught (C4)? | One message that stays: "RailBoard hit a problem. Close RailBoard and open it again. The jobs you already saved are safe. If it keeps happening, call Donovan." The log line holds the error's name and stack, never its message. | articulate: what happened, why it matters, what to do; spec §9 (no job data in the log) |
| 10 | A change was saved but the list could not be read again (C10). | The change is reported as saved. A line that stays says the list may be out of date. | fortify: out-of-date content needs a sign that stays |
| 11 | A change to a job that is no longer there (C11). | "This job is no longer in RailBoard. It was deleted, so this change was not saved. If the job is still needed, add it again with Add Job." No "Try again". A tick on Done gets the same check. | articulate: only offer a next step that can work |
| 12 | Email Report and Import while the jobs did not load (C9). | Both are off, with the reason written beside them. | fortify: a control that is off says why |
| 13 | Remove field stops after the values are gone (C6). | "Could not finish removing the field. It is still listed, but what was typed in it has been removed from every job. Press Remove again to finish. A backup from just before is in Documents\RailBoard Backups." The field's name is not in the summary, because summaries are logged. An unused field keeps the plain message: nothing was lost and no backup was made. A removal that worked is announced even when the lists cannot be read again. | articulate; spec §9 |
| 14 | Settings that could not be read at launch (C13). | Opening Settings tries again; if it still fails, a line that stays says the page shows the usual settings and to reopen RailBoard. Save email with an empty box and no saved email does nothing, without a message. A text size that cannot be saved goes back on screen and in the choice. | fortify: no quiet failure, and nothing on screen that was not saved |
| 15 | A job's files that could not be loaded (C14). | The list is emptied and reads "This job's files could not be loaded. Close the job and open it again.", not "No files yet." | fortify: an error is not shown as empty |
| 16 | What goes in the log when saved values cannot be read (C15)? | One line with a count and no content, written again only when the count changes. Values of an own field that are not text, a number or yes/no are left out. | Spec §9 |
| 17 | The check of the jobs file itself fails, or Rust cannot start (C8). | The "can't open your jobs" screen with its own two sentences; nothing is opened, the error is logged, and there is no message with "Try again" because nothing can be tried. A start that fails before there is a window shows a Windows message box: "RailBoard could not start. Your jobs were not changed. …". It is also shown when Tauri panics, which is what it does when the window cannot be made. | fortify: no quiet failure; articulate |
| 18 | Is C7 real, and what then? | Real. Reproduced in the real app on a throwaway database with a second update step that cannot run: the first open failed, the second open in the same run worked, and that step never ran. A failed open is now kept for the whole run and shows the same screen: "The jobs file is there, but RailBoard could not open it. Close RailBoard and open it again." One screen replaces three messages over buttons that could not work. | Review C7 ("do not retry in the same run"); fortify |
| 19 | How long does the message with Undo stay, and what does it say (U6)? | 20 seconds, not until it is closed; other messages keep their 8. It reads "It is in the Done list now. To bring it back later, untick it there." The Undo's own message has no Undo and keeps the usual time. | include: enough time to read and act; nothing is lost when it leaves, because the Done list still undoes it |

UX wording and accessibility choices in milestones C and D go through the Intent skill that owns them (articulate for copy, include for focus and labels, fortify for error and empty states); each decision and its principle is added to this table as it is made.

Only Donovan can do these, so they are not in the plan: the company author address on the commits (rewriting history), the old backup of 10/03 that holds four DEMO jobs (outside the project), anything about the updater (M5).

## Milestone A: the five that lose or change data

**Done 2026-10-04** (65a2b79, 2f8af6c, bb25fe4, 527eb09, 9b33952). Gate: 369 Angular tests, build, 29 Rust tests. Both double-click fixes were checked in the real window at Normal and Extra large with DEMO jobs: a second click within half a second does nothing, a later one still works. The backup fix asks for the jobs table, not just any table.

1. **C1** `parseUsDate` refuses years outside 1900 to 2100; a job with an unreadable stored date still shows in the table and opens with an empty date box.
2. **U1** a second click on a Done box within half a second does nothing.
3. **C2** phone rule of decision 1, in one shared function used by the panel and the import; searching by digits finds numbers stored with punctuation.
4. **U2** a click on the dimmed area within half a second of the panel opening does nothing.
5. **C3** a backup with no jobs table is not a good backup: it is skipped by the problem screen and by Restore.

## Milestone B: failures that are hidden or worded wrongly

**Done 2026-10-05** (5fba993, 4e8e1a2, 9cb5945, b1a3bbd, 980afb5, fe34147). Gate: 400 Angular tests, build, 30 Rust tests. Every fix has a test that was seen failing first. Two things a unit test cannot see were probed in the real program: the message box for a failed start (the debug build started with no WebView2 to find: the box showed the text and the reason, and the program ended when it was closed), and C7 (decision 18). The dialog half of the text size fix is in b1a3bbd and the store half in 980afb5. `JobsRepository` still wraps the loader in its own "forget a failure" cache (the backlog item); it now gets the same kept failure back, so it cannot cause a second open.

1. **C4** an uncaught error shows one plain message, and the log line holds the error's name and stack, not its message.
2. **C6** a failed second step of Remove field says the values are already removed and what to do; **C5.4** tests for both failure points.
3. **C9** Import and Email Report are off while the jobs failed to load; **C10** a save that worked is not reported as failed when the reload fails; **C11** an update that changed no row is an error.
4. **C13** settings load is retried when Settings opens; an empty Save email with nothing saved does nothing; a failed text size save goes back to the old size. **C14** a failed attachment load clears the list and hides "No files yet." **C15** a log line when saved values are unreadable.
5. **C8** a failed status check does not start the app as if the file were fine; a failed Rust start shows a message box. **C7** reproduce first; fix only if real.

## Milestone C: focus and keyboard

**Done 2026-10-06** (57c55e5, bb6612c, 89e6939, 466bb43, 7a8f4d7). Gate: 413 Angular tests, build, 30 Rust tests. Checked in the real window with DEMO jobs: the cursor in all ten U4 places; Ctrl+F with Settings or a question open leaves the cursor where it was; the Done box and the Yes/No box show the same 3px ring as the name button; the Undo message was still there at 10 seconds and gone at about 20; a double-click on Add field, and Enter pressed twice, add the field once with one message (the same check on the code before the fix showed the red "Could not add the field" as well). The second click on Done was already stopped by U1; its new test fails when that guard is taken out. Seen and left alone: Escape within about half a second of Delete closes the panel as well as the question (nothing is deleted); three jobs ticked in a row stack three Undo messages, about a third of the window's height, over the bottom rows.

1. **U3** Add Job puts the cursor in Job #.
2. **U4** focus returns to where it was after every question, message and busy button (the ten places in the review).
3. **U13** Ctrl+F does nothing while a dialog is open. **U15** the themed focus ring on the Done box and the Yes/No box.
4. **U6** Undo: the message says how to bring the job back later; it stays longer.
5. **U7** Add field cannot run twice; **C5.8** tests for a second click on Done and Add field.

## Milestone D: labels and messages

1. **U5** a labelled Close in Settings; no bare X on questions; the panel's X.
2. **U9** the dialog title follows the view. **U10** an unreadable file gets its own message.
3. **U8** an unsaved email is asked about; the cursor goes to the box after an error. **U12** nothing reads "No jobs yet" before the first load ends. **U14** the table does not jump when Done is ticked during a search.
4. **U11** one name per field. **U18** legend units, "File added" twice, a message on remove, the window title. **U17** a name over 40 characters says so; ticking a column is announced; rename, remove and Reset show a message.
5. **C16** Excel date cells read as local dates, with a test on a real date cell (**C5.3**). **C20** "1 day". **C24** skip reason.

## Milestone E: backups, tests and tidy-up

1. **C12** one temporary name per writer; pruning goes on past a file it cannot delete; a failed CSV is told to Dad. **C5.6** restore failing half-way and a failed backup keeping the earlier copy.
2. **C5.1, C5.2, C5.5** the job and own-field SQL run against real SQLite, with every field written and read back. **C5.7** a job saved through the whole App; actions after a failed load.
3. **C19** placeholders, versions, unused dependencies. **C21** one pad helper, unneeded exports. **C22** the dev scripts.
4. What the simplifier review finds, each item checked first.
5. Final pass in the window at Normal and Extra large with `scripts/visual-check.mjs`, then a fresh-context review of the branch.
