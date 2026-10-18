# RailBoard M5: Shipping Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Native, as in M4) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dad has RailBoard installed on his laptop on Saturday 2026-10-17 with his real jobs in it, and gets later versions by pressing one button, without Donovan in the room.

**Architecture:** The code repo stays private. A second, public repo (`Donovan-Gamboa/railboard-releases`) holds only installers and `latest.json`. A script on Donovan's machine builds, signs and uploads a release as a draft; nothing on GitHub ever holds the signing key. In the app, one small store asks at launch whether a newer version is out and drives a banner; `Desktop` stays the only file that talks to Tauri.

**Tech stack:** Tauri 2.12 (`tauri-plugin-updater` 2, NSIS, per-user install), Angular 22 zoneless with signals, Vitest, Rust tests, `gh` 2.101 (already logged in as Donovan-Gamboa), Node 24.

**Spec:** `docs/plans/2026-09-26-railboard-design.md` (amended 2026-10-08 in §2, §5, §9, §12 and the Verification paragraph). Steps that only Donovan can do are in `docs/plans/2026-10-08-railboard-m5-install-day-checklist.md`.

## Global constraints

- No push, no `--publish`, no change to a GitHub setting without Donovan saying yes at that moment. `docs/reviews/` stays untracked: every `git add` names its files, never `git add -A` or `git add .`.
- Commits: author and committer `drg4860@g.rit.edu`, conventional commits, no `Co-Authored-By` and no "Generated with" line.
- The signing key never enters the repo, the chat, a log, or a GitHub secret. Only its public half is committed.
- Never committed: the boss's email, customer data, anything from `private/`, `docs/screenshots/`.
- Every code task: a failing test first (or a probe in the real window for what a unit test cannot see), then the code, then the gate `npx ng test --no-watch && npx ng build && cd src-tauri && cargo test`, then one commit. The gate today: 478 Angular, 38 Rust.
- UI: visible labelled buttons, colour always paired with words, checked in the real window at Normal and Extra large with `npm run tauri dev` plus `node scripts/visual-check.mjs`. Design Option A and the spec §11 wishes stay as they are.
- Dad's laptop is on Eastern time: a date shown or put in a file name is the local date.
- Stop and report after each milestone. The same failure three times: stop and explain.
- Tauri facts come from the installed package (`node_modules/@tauri-apps/*/…d.ts`, `config.schema.json`), the `.claude/skills/tauri-*` skills and Context7. Where a step below says "read the `.d.ts` first", the code in this plan is from Context7 on 2026-10-08 and the installed file wins if they differ.

## Dates

| When | What |
|---|---|
| by Sat 2026-10-10 | Milestone A (history) |
| by Tue 2026-10-13 | Milestone B (updates work) |
| by Wed 2026-10-14 | Milestone C (rehearsal) |
| by Thu 2026-10-15 | Milestone D (Help, Report a problem), **if ready** |
| Fri 16 to Sun 18 | Milestone E (at Dad's) |
| after the visit | Milestone F (branding, Help text) |

A, B and C must be done before Friday. If D is not ready, Dad gets it as the Sunday update or later. Nothing in F blocks the install.

## Decisions taken (and where they come from)

| # | Question | Decision | From |
|---|---|---|---|
| 1 | Does Dad see the app before the Help page exists? | Yes. He first sees it on install day with Donovan beside him. The how-to part of Help is written after watching him use it and ships as an update. | Donovan, 2026-10-08 |
| 2 | Whose name is on the history? | All commits get author and committer email `drg4860@g.rit.edu`; the `Co-Authored-By: Claude…` lines (174 of 178 commits) are removed. Done first, while main = origin/main. Every hash changes, so the hashes quoted in older plans and in `docs/reviews/` no longer resolve; they are left as they are. The 8 merged local branches are deleted, not rewritten. The force push is asked for at that moment. | Donovan |
| 3 | Does the code repo go public? | No. It stays private. A public repo `Donovan-Gamboa/railboard-releases` holds only the installer and `latest.json`. The address the app asks is fixed for good: `https://github.com/Donovan-Gamboa/railboard-releases/releases/latest/download/latest.json`. | Donovan (option B) |
| 4 | Who builds a release? | A script on Donovan's machine: refuses a tree with changes, runs the tests, builds, signs, writes `latest.json`, uploads with `gh release create`. Not GitHub Actions: no server holds the key. | Donovan (option A) |
| 5 | Where does the signing key live? | `C:\Users\donov\.tauri\railboard.key`, no password, with a spare in `C:\Users\donov\OneDrive\RailBoard key\` (the personal OneDrive, not the RIT one). Donovan generates it himself. The public half is committed in `tauri.conf.json`. | Donovan |
| 6 | The app's identifier? | Stays `com.donovangamboa.railboard`. It names the folder the jobs live in, so it never changes. | Donovan |
| 7 | When? | Friday night 2026-10-16 look at the laptop, Saturday install and import, Sunday the first real update. The dev laptop and the key travel along. Releases are drafts until published; a draft can be published from a phone. | Donovan |
| 8 | Installer settings? | Tauri's defaults: installed for the current Windows user (no admin password, at install or at an update) and the small WebView2 downloader (Windows 11 already has WebView2). | Installed `config.schema.json`; Dad has Windows 11 (Donovan) |
| 9 | What does an update look like? | A banner at the top, never a pop-up: "**A new version of RailBoard is ready.** Installing takes about a minute. RailBoard closes and opens again by itself. Your jobs stay as they are." with **Install now** and **Later**. No internet, or nothing new: nothing on screen, one line in the log. Later hides it until the next start. | fortify: a background check must not interrupt. articulate: a button names what it does; say what will happen before it happens |
| 10 | What if he has unsaved changes and presses Install now? | The same "Unsaved changes" question the job panel already asks, first. | fortify: never lose work |
| 11 | What does he see while it downloads, and when it fails? | The whole window shows "Getting the new version…" with a bar and the percent in words. If it fails the window comes back and the banner reads "The new version could not be installed. Your jobs stay as they are. Check that the laptop is online, then press Install now. If it keeps happening, press Later and call Donovan." The words sit in the banner, beside the button they name, not in a separate message. A download that hangs gives up after 5 minutes. | fortify: a wait says it is working and never lasts forever. articulate: what happened, what it means, a next step that is on screen |
| 12 | And after it worked? | Once, at the first start of the new version: "RailBoard was updated to version 0.1.1." Not on a first install. | fortify: success says what happened |
| 13 | The jobs file cannot be opened. Is the update still offered? | Yes. The check starts before the jobs file is looked at and the banner is drawn on the "can't open your jobs" screen too: the update may be the fix. | fortify |
| 14 | Is there a "Check for updates" button? | No. The check runs at every start; "close RailBoard and open it again" is the instruction over the phone. Add one if Dad turns out to leave RailBoard open for days (asked on Saturday). | YAGNI |
| 15 | Version numbers? | One number, in `package.json`; `tauri.conf.json` points at it. Every release raises the last digit (`npm version patch --no-git-tag-version`). A number is never used twice. The rehearsal uses 0.1.0 and 0.1.1 for real, so Dad's first install is whatever is newest on Saturday. | Installed `config.schema.json` ("a path to a `package.json` file") |
| 16 | The gate and the spec disagree (`tauri build`). | The gate stays as it is: fast, and it must run without the key. The release script runs the tests and then builds. The spec's Verification paragraph is corrected. `npm run tauri build` alone now fails without the key; that is expected. | The signed build needs `TAURI_SIGNING_PRIVATE_KEY` (Tauri updater docs) |
| 17 | Which backlog items come along? | None. Nothing in after-m2-backlog touches installing or updating, and none gets fixed without Donovan's yes. The "Seen and left alone" notes of the pre-Dad plan stay left alone, except its last line (CLAUDE.md names the M4 plan), which Task 1 fixes. | Donovan's rule |
| 18 | Report a problem: zip? | One text file on the Desktop: version, Windows and WebView2 version, then the logs oldest first. No zip and no new library: one file is as easy to drag into an email, and Donovan can read it on a phone. | Ladder: no new dependency for what a few lines do. Spec §9 amended |
| 19 | Where do About and Report a problem live? | On the Help page only, not also in Settings. The Help button ships before the visit with these two; the how-to sections join the same page later. Help stays visible on the "can't open your jobs" screen. | One home for each thing; fortify: help must be reachable when things are broken. Spec §5 amended |
| 20 | Branding. | Nothing is designed until Donovan has the F&C material in hand (asked for on Saturday). Then a proposal with screenshots, his OK, then code. Until then RailBoard keeps its current icon. | Donovan: "ask me what exists before designing anything" |
| 21 | Going back to an older version. | Not supported after an update that changed the database. A bad release is fixed by the next release; the `-before-update` backup is the way back for the data. A copy of the installer stays in Dad's Documents for the case where the updater itself is broken. | Spec §7; fortify: one fallback that needs no code |
| 22 | The Help page's words (Task 14) | Button and title **Help**. Section "Report a problem": "If RailBoard does something wrong, send Donovan a report. It holds what RailBoard was doing, not your jobs or your customers." Button **Report a problem**. Then, on the page under the button until Help is closed: worked, "A report file is on your Desktop, and an email to Donovan is open. Drag the selected file into the email, write what happened, then press Send."; not saved, "The report could not be saved. Your jobs stay as they are. Call Donovan."; saved but no email, "A report file is on your Desktop, but the email could not be opened. Call Donovan to ask where to send it." If only File Explorer fails to open, the first message still shows (the file is on the Desktop, as it says) and the error goes to the log. The email: subject "RailBoard problem", body `Drag the file "<name>" from your Desktop into this email.`, a blank line, "What happened:". Section "About": "RailBoard version 0.1.2" ("version unknown" if it cannot be read). | articulate: say what happened, then the next step, beside the button it is about; the same words as Email Report for the same act ("Drag the selected …, then press Send"); where something failed, "Your jobs stay as they are", as the update banner says it |

## What I need from you

1. The three one-time steps in the checklist, Part 1: your global git email, the signing key, the public releases repo.
2. ~~The email address Report a problem writes to.~~ Answered 2026-10-08: `drg4860@g.rit.edu` (Task 14's `REPORT_ADDRESS`). It is readable inside the public installer.
3. A yes at each of these moments: deleting the 8 merged branches and the force push (Task 2), every upload to the releases repo, every publish.

## Review focus

What the spec implies and no ordinary test would meet. Each line names the task that pins it.

1. **Windows refuses the unsigned installer outright** (Smart App Control set to On, or a third-party antivirus). A reasonable person expects to find this out on Friday night, not on Saturday with Dad watching. Checklist Part 2; rehearsal Task 8 writes down every Windows prompt that appears.
2. **The download hangs on bad Wi-Fi.** He expects the window back, not a bar that never moves. Task 4 (5-minute limit) and Task 5 test "a failed download says so and can be tried again".
3. **The jobs file cannot be opened and an update is waiting.** He expects the update to still be offered. Task 6 test "still offers it when the jobs cannot be opened".
4. **Install now pressed twice, or Later pressed while it downloads.** He expects one download and no half state. Task 5 tests "a second press while it downloads starts nothing" and "Later does nothing while it downloads".
5. **Report a problem with an empty or missing log folder.** He expects a file anyway, so Donovan at least gets the versions. Task 13 Rust test "writes the header even when there are no logs".
6. **A release built from the wrong state** (uncommitted changes, a version already out, red tests). Donovan expects the script to refuse. Task 7 checks.

## File map

| File | Change | Responsibility |
|---|---|---|
| `CLAUDE.md` | modify | names this plan; build commands |
| `.gitignore` | modify | `*.key`, `*.key.pub` |
| `package.json` | modify | the one version number; `release` script; `@tauri-apps/plugin-updater` |
| `src-tauri/tauri.conf.json` | modify | version from `package.json`, updater artifacts, public key, endpoint |
| `src-tauri/Cargo.toml`, `src-tauri/src/lib.rs`, `src-tauri/capabilities/default.json` | modify | updater plugin; `save_problem_report` command |
| `src/app/desktop.ts` (+ spec) | modify | `findUpdate()`, `appVersion()`, `saveProblemReport()` |
| `src/app/update/update.store.ts` (+ spec) | create | is there an update, how far is the download, was the app just updated |
| `src/app/app.ts`, `app.html`, `app.css` (+ spec) | modify | banner, "Getting the new version…", Help button |
| `src/app/help/help-dialog.ts`, `.html`, `.css` (+ spec), `src/app/help/problem-report.ts` (+ spec) | create | the Help page; the report's header, file name and email |
| `scripts/release.mjs` | create | build, sign, `latest.json`, upload as a draft |
| `scripts/visual-check.mjs` | modify | banner, overlay and Help at both text sizes |

---

## Milestone A: the history is his (2 tasks)

### Task 1: This plan becomes the current plan

**Files:** Modify `CLAUDE.md:5`. Add `docs/plans/2026-10-08-railboard-m5-shipping.md`, `docs/plans/2026-10-08-railboard-m5-install-day-checklist.md`, the amended `docs/plans/2026-09-26-railboard-design.md`.

- [ ] **Step 1:** `git config --local user.email drg4860@g.rit.edu` (this repo only; the global setting is checklist Part 1).
- [ ] **Step 2:** In `CLAUDE.md` replace line 5 with:

```
Spec: docs/plans/2026-09-26-railboard-design.md. Current plan: docs/plans/2026-10-08-railboard-m5-shipping.md (Donovan approved it; Native execution). Steps only Donovan can do: docs/plans/2026-10-08-railboard-m5-install-day-checklist.md.
```

- [ ] **Step 3:** Commit:

```bash
git add CLAUDE.md docs/plans/2026-09-26-railboard-design.md docs/plans/2026-10-08-railboard-m5-shipping.md docs/plans/2026-10-08-railboard-m5-install-day-checklist.md
git commit -m "docs: M5 shipping plan, install-day checklist, spec changes"
```

**Check you can run:** `git log -1 --format="%ae | %s%n%b"` prints the RIT address, the subject, and no Co-Authored-By line. `git status --short` prints only `?? docs/reviews/`.

### Task 2: Rewrite the history

No files change; every commit does. Uses `git filter-branch` (ships with Git; `git filter-repo` is not installed and one run does not earn a new tool).

- [ ] **Step 1: Keep a way back.** `private/` is git-ignored.

```bash
git status --short                       # must print only: ?? docs/reviews/
git rev-list --count main > private/commit-count-before.txt
git bundle create private/railboard-before-rewrite.bundle --all
git bundle verify private/railboard-before-rewrite.bundle
```

- [ ] **Step 2: Delete the 8 merged branches** (`-d` refuses a branch that is not merged):

```bash
git branch -d docs/import-rules docs/m2-plan docs/m3-plan feat/no-limit-in-table fix/date-placeholders fix/done-toast-timeout fix/narrow-table-fold fix/pre-dad-review
```

- [ ] **Step 3: Rewrite.** `git stripspace` removes the blank line the trailer leaves at the end of each message.

```bash
FILTER_BRANCH_SQUELCH_WARNING=1 git filter-branch \
  --env-filter 'export GIT_AUTHOR_EMAIL=drg4860@g.rit.edu GIT_COMMITTER_EMAIL=drg4860@g.rit.edu' \
  --msg-filter 'sed "/^Co-Authored-By: /d" | git stripspace' \
  -- main
```

- [ ] **Step 4: Prove nothing but the names changed.**

```bash
git log main --format='%ae %ce' | sort -u            # one line: drg4860@g.rit.edu drg4860@g.rit.edu
git log main --format=%B | grep -ci 'co-authored-by' # 0
git rev-list --count main                            # same number as private/commit-count-before.txt
git diff refs/original/refs/heads/main main --stat   # prints nothing: every file is identical
git log main --format='%ad' --date=short | sort -u | head -3   # dates still start 2026-09-2x
```

Then the gate. If any line is wrong: `git reset --hard refs/original/refs/heads/main`, stop, report.

- [ ] **Step 5:** `git update-ref -d refs/original/refs/heads/main`.
- [ ] **Step 6: Stop and ask Donovan** for `git push --force-with-lease origin main`. After his yes and the push: `git status -sb` shows `## main...origin/main` with nothing ahead or behind.

**Check you can run:** the five commands of Step 4, and on github.com the commit list shows your avatar on every commit and no "Claude" co-author.

*Milestone A report: counts before and after, the five outputs, the push result. The bundle in `private/` can be deleted once you are happy (your call; it holds the old history, not customer data).*

---

## Milestone B: updates work (5 tasks)

Branch `feat/m5-updates` from main. Needs checklist Part 1 items 2 and 3 done first (the key exists; the releases repo exists).

### Task 3: The app trusts one key and one address

**Files:** `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `src-tauri/src/lib.rs`, `src-tauri/capabilities/default.json`, `.gitignore`.

**Produces:** the updater plugin registered; `plugin:updater|check` allowed; a signed build possible.

- [x] **Step 1:** Donovan pasted the content of `C:\Users\donov\.tauri\railboard.key.pub` on 2026-10-08 (the public half; safe to show; key id `56B6FDD0105C8CEA`). It is `PUBKEY` below:

```
dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IDU2QjZGREQwMTA1QzhDRUEKUldUcWpGd1EwUDIyVnVUTGN4VFdSSHdVa01oUnBDbVFMd2RlamNKLzJ2RXVMTEFBVHBwN3pJLzUK
```

Before using it, compare it with the file again (`cat "$USERPROFILE/.tauri/railboard.key.pub"`): the file wins.
- [ ] **Step 2: Failing test** in `src-tauri/src/lib.rs`, in the tests module:

```rust
  /// Dad's installed copy trusts exactly this key and asks exactly this address. Changing either strands it:
  /// the next version would have to be installed by hand.
  #[test]
  fn the_update_key_and_address_are_the_ones_installed_copies_trust() {
    let conf: serde_json::Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
    assert_eq!(conf["bundle"]["createUpdaterArtifacts"], true);
    assert_eq!(conf["version"], "../package.json");
    assert_eq!(conf["identifier"], "com.donovangamboa.railboard");
    assert_eq!(
      conf["plugins"]["updater"]["endpoints"],
      serde_json::json!(["https://github.com/Donovan-Gamboa/railboard-releases/releases/latest/download/latest.json"])
    );
    assert_eq!(conf["plugins"]["updater"]["pubkey"], "PUBKEY");
  }
```

Run `cd src-tauri && cargo test the_update_key` : FAIL (`createUpdaterArtifacts` is null).

- [ ] **Step 3:** `npm run tauri add updater` (the official command: adds the Cargo and npm packages, registers the plugin in `lib.rs`, adds `updater:default` to the capability). Read `git diff` and keep only those four changes. The plugin goes in the builder chain beside the others, in the file's own style.
- [ ] **Step 4:** In `src-tauri/tauri.conf.json`: `"version": "../package.json"`; inside `bundle` add `"createUpdaterArtifacts": true`; add at the top level:

```json
"plugins": {
  "updater": {
    "pubkey": "PUBKEY",
    "endpoints": ["https://github.com/Donovan-Gamboa/railboard-releases/releases/latest/download/latest.json"]
  }
}
```

`installMode` is left out on purpose: the default, `passive`, shows a small progress window and asks nothing. The CSP is not touched: the check and the download run in Rust, not in the page.
- [ ] **Step 5:** Append to `.gitignore`: `*.key` and `*.key.pub` on their own lines, under a comment `# updater signing keys never live here`.
- [ ] **Step 6:** Gate, then prove a signed build (Git Bash):

```bash
TAURI_SIGNING_PRIVATE_KEY="$USERPROFILE/.tauri/railboard.key" TAURI_SIGNING_PRIVATE_KEY_PASSWORD="" npx tauri build
ls src-tauri/target/release/bundle/nsis/
```

Expected: `RailBoard_0.1.0_x64-setup.exe` and `RailBoard_0.1.0_x64-setup.exe.sig`. If the build asks for a password, the key was made with one: stop and tell Donovan (decision 5 says none).
- [ ] **Step 7:** Commit `feat: the app knows where its updates come from and which key signs them` (name the six files).

**Check you can run:** the two commands of Step 6 list both files; `cd src-tauri && cargo test the_update_key` passes; `git ls-files | grep -c '\.key'` prints 0.

### Task 4: `Desktop` can ask for an update

**Files:** Modify `src/app/desktop.ts`, `src/app/desktop.spec.ts`.

**Produces:**

```ts
export interface AppUpdate {
  version: string;
  /** Downloads the installer and starts it. Windows closes RailBoard when it starts, so this only comes back when it failed. */
  install(onBytes: (chunk: number, total: number | null) => void): Promise<void>;
}
// on Desktop:
findUpdate(): Promise<AppUpdate | null>   // null = this is the newest. Rejects with no internet.
appVersion(): Promise<string>
```

- [ ] **Step 1:** Read `node_modules/@tauri-apps/plugin-updater/dist-js/index.d.ts`: confirm `check(options?: { timeout?: number })`, `Update.version`, `Update.downloadAndInstall(onEvent?, options?: { timeout?: number })`, and the event shape (`Started` with `data.contentLength`, `Progress` with `data.chunkLength`, `Finished`). Correct the code below if a name differs, and say so in the report.
- [ ] **Step 2: Failing tests** in `desktop.spec.ts`:

```ts
  it('says there is no update when this is the newest version', async () => {
    mockIPC((cmd) => (cmd === 'plugin:updater|check' ? null : undefined));
    await expect(new Desktop().findUpdate()).resolves.toBeNull();
  });

  it('gives the version of a newer RailBoard', async () => {
    mockIPC((cmd) => (cmd === 'plugin:updater|check' ? { rid: 1, currentVersion: '0.1.0', version: '0.1.1', rawJson: {} } : undefined));
    await expect(new Desktop().findUpdate()).resolves.toMatchObject({ version: '0.1.1' });
  });

  it('passes on a check that failed, so the caller decides what to say', async () => {
    mockIPC((cmd) => {
      if (cmd === 'plugin:updater|check') throw new Error('no internet');
    });
    await expect(new Desktop().findUpdate()).rejects.toThrow();
  });
```

Run `npx ng test --no-watch`: FAIL (`findUpdate` is not a function).
- [ ] **Step 3: Code** in `desktop.ts` (imports: `getVersion` from `@tauri-apps/api/app`, `check` from `@tauri-apps/plugin-updater`):

```ts
  /** Asks GitHub whether a newer RailBoard is out. null = this is the newest. Rejects when it could not ask. */
  async findUpdate(): Promise<AppUpdate | null> {
    const update = await check({ timeout: 30_000 });
    if (!update) return null;
    return {
      version: update.version,
      install: (onBytes) => {
        let total: number | null = null;
        // Five minutes: a download that hangs must give the window back.
        return update.downloadAndInstall(
          (event) => {
            if (event.event === 'Started') total = event.data.contentLength ?? null;
            else if (event.event === 'Progress') onBytes(event.data.chunkLength, total);
          },
          { timeout: 300_000 },
        );
      },
    };
  }

  appVersion(): Promise<string> {
    return getVersion();
  }
```

- [ ] **Step 4:** Tests pass, gate, commit `feat: Desktop asks GitHub for a newer version` (two files).

**Check you can run:** `npx ng test --no-watch` shows the three new tests passing.

### Task 5: The update store

**Files:** Create `src/app/update/update.store.ts`, `src/app/update/update.store.spec.ts`.

**Consumes:** `Desktop.findUpdate`, `Desktop.appVersion`, `Desktop.log`, `SettingsRepository.all()` / `.set(key, value)`.
**Produces:** `UpdateStore` with `state: Signal<'none' | 'ready' | 'getting' | 'failed'>`, `percent: Signal<number | null>`, `check()`, `later()`, `install()`, `newVersionSinceLastRun(): Promise<string | null>`.

- [ ] **Step 1: Failing tests** (`update.store.spec.ts`):

```ts
import { TestBed } from '@angular/core/testing';
import { AppUpdate, Desktop } from '../desktop';
import { SettingsRepository } from '../settings/settings.repository';
import { UpdateStore } from './update.store';

describe('UpdateStore', () => {
  let logs: string[];
  let saved: Record<string, string>;

  function make(desktop: Partial<Desktop>): UpdateStore {
    TestBed.configureTestingModule({
      providers: [
        { provide: Desktop, useValue: { log: (_level: string, message: string) => void logs.push(message), ...desktop } },
        { provide: SettingsRepository, useValue: { all: async () => saved, set: async (k: string, v: string) => void (saved[k] = v) } },
      ],
    });
    return TestBed.inject(UpdateStore);
  }
  const found = (install: AppUpdate['install']): Partial<Desktop> => ({ findUpdate: async () => ({ version: '0.1.1', install }) });
  const never = () => new Promise<void>(() => {});

  beforeEach(() => {
    logs = [];
    saved = {};
  });

  it('shows nothing and writes one log line when it cannot ask', async () => {
    const store = make({ findUpdate: () => Promise.reject(new Error('no internet')) });
    await store.check();
    expect(store.state()).toBe('none');
    expect(logs).toHaveLength(1);
  });

  it('shows nothing when this is the newest version', async () => {
    const store = make({ findUpdate: async () => null });
    await store.check();
    expect(store.state()).toBe('none');
    expect(logs).toHaveLength(1);
  });

  it('is ready when a newer version is out', async () => {
    const store = make(found(never));
    await store.check();
    expect(store.state()).toBe('ready');
  });

  it('Later hides it for this run', async () => {
    const store = make(found(never));
    await store.check();
    store.later();
    expect(store.state()).toBe('none');
  });

  it('counts the download in percent, and has none while the size is unknown', async () => {
    let bytes!: (chunk: number, total: number | null) => void;
    const store = make(found((onBytes) => ((bytes = onBytes), never())));
    await store.check();
    void store.install();
    expect(store.state()).toBe('getting');
    expect(store.percent()).toBeNull();
    bytes(25, 100);
    expect(store.percent()).toBe(25);
    bytes(75, 100);
    expect(store.percent()).toBe(100);
    bytes(10, null);
    expect(store.percent()).toBeNull();
  });

  it('a failed download says so and can be tried again', async () => {
    let tries = 0;
    const store = make(found(() => (++tries === 1 ? Promise.reject(new Error('timed out')) : never())));
    await store.check();
    await store.install();
    expect(store.state()).toBe('failed');
    void store.install();
    expect(store.state()).toBe('getting');
  });

  it('a second press while it downloads starts nothing', async () => {
    let starts = 0;
    const store = make(found(() => (starts++, never())));
    await store.check();
    void store.install();
    void store.install();
    expect(starts).toBe(1);
  });

  it('Later does nothing while it downloads', async () => {
    const store = make(found(never));
    await store.check();
    void store.install();
    store.later();
    expect(store.state()).toBe('getting');
  });

  it('names the new version once after an update, and never on a first install', async () => {
    const store = make({ appVersion: async () => '0.1.1' });
    expect(await store.newVersionSinceLastRun()).toBeNull(); // first install
    expect(saved['lastVersion']).toBe('0.1.1');
    saved['lastVersion'] = '0.1.0';
    expect(await store.newVersionSinceLastRun()).toBe('0.1.1');
    expect(await store.newVersionSinceLastRun()).toBeNull(); // the start after that
  });
});
```

Run: FAIL (no such file).
- [ ] **Step 2: Code** (`update.store.ts`):

```ts
import { Injectable, inject, signal } from '@angular/core';
import { AppUpdate, Desktop } from '../desktop';
import { SettingsRepository } from '../settings/settings.repository';

export type UpdateState = 'none' | 'ready' | 'getting' | 'failed';

/** Whether a newer RailBoard is waiting, and how far its download is. */
@Injectable({ providedIn: 'root' })
export class UpdateStore {
  private readonly desktop = inject(Desktop);
  private readonly settingsRepository = inject(SettingsRepository);
  private found: AppUpdate | null = null;
  readonly state = signal<UpdateState>('none');
  /** 0 to 100 while downloading; null while the size is not known. */
  readonly percent = signal<number | null>(null);

  /** Never throws and never puts anything on screen by itself: no internet is not Dad's problem. */
  async check(): Promise<void> {
    try {
      this.found = await this.desktop.findUpdate();
      this.desktop.log('info', this.found ? `Update found: ${this.found.version}` : 'No update: this is the newest version');
      if (this.found) this.state.set('ready');
    } catch (e) {
      this.desktop.log('info', `Could not check for an update: ${e}`);
    }
  }

  later(): void {
    if (this.state() !== 'getting') this.state.set('none');
  }

  /** Comes back only when the download failed: when it works, Windows closes RailBoard. */
  async install(): Promise<void> {
    if (!this.found || this.state() === 'getting') return;
    this.state.set('getting');
    this.percent.set(null);
    let got = 0;
    try {
      await this.found.install((chunk, total) => {
        got += chunk;
        this.percent.set(total ? Math.min(100, Math.round((got / total) * 100)) : null);
      });
    } catch (e) {
      this.desktop.log('error', `Could not get the update: ${e}`);
      this.state.set('failed');
    }
  }

  /** The running version when it is not the one that ran last time. null on a first install and on an ordinary start. */
  async newVersionSinceLastRun(): Promise<string | null> {
    const running = await this.desktop.appVersion();
    const before = (await this.settingsRepository.all())['lastVersion'];
    if (before !== running) await this.settingsRepository.set('lastVersion', running);
    return before && before !== running ? running : null;
  }
}
```

Before writing: open `settings.store.ts` and confirm an unknown key (`lastVersion`) in the settings table is ignored by it. If it is not, stop and report.
- [ ] **Step 3:** Tests pass, gate, commit `feat: a store that knows when a newer version is waiting` (two files).

**Check you can run:** `npx ng test --no-watch` shows 9 passing tests under "UpdateStore".

### Task 6: The banner, the wait, and the words

**Files:** Modify `src/app/app.ts`, `src/app/app.html`, `src/app/app.css`, `src/app/app.spec.ts`, `scripts/visual-check.mjs`.

**Consumes:** `UpdateStore` exactly as produced by Task 5; `App.canLeavePanel()`; `App.messages`.

- [ ] **Step 1: The fake `Desktop`** in `app.spec.ts` (the object at line 36) gets two more answers, so every existing test starts as "no update, version 0.1.0":

```ts
      findUpdate: vi.fn(async (): Promise<AppUpdate | null> => null),
      appVersion: vi.fn(async () => '0.1.0'),
```

Every start now also saves `lastVersion` once through `settingsRepo.set`. If an existing test fails because it counts the calls to `set`, stop and list those tests: the fix is to name the key the test is about, and that is Donovan's call, not a quiet edit.

- [ ] **Step 2: Failing tests**, a new `describe` in `app.spec.ts` on the file's own `render(jobs, arrange)`:

```ts
  describe('a newer version', () => {
    const never = () => new Promise<void>(() => {});
    const newer =
      (install: AppUpdate['install'] = never) =>
      ({ desktop }: { desktop: { findUpdate: Mock } }) =>
        desktop.findUpdate.mockResolvedValue({ version: '0.1.1', install });
    const button = (el: HTMLElement, label: string) => [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.trim() === label);
    const press = async (fixture: ComponentFixture<App>, el: HTMLElement, label: string) => {
      button(el, label)!.click();
      await fixture.whenStable();
    };

    it('offers it in a banner with Install now and Later', async () => {
      const { el } = await render(undefined, newer());
      const banner = el.querySelector('[data-update]')!;
      expect(banner.getAttribute('role')).toBe('status');
      expect(banner.textContent).toContain('A new version of RailBoard is ready.');
      expect(banner.textContent).toContain('Installing takes about a minute. RailBoard closes and opens again by itself. Your jobs stay as they are.');
      expect(button(el, 'Install now')).toBeTruthy();
      expect(button(el, 'Later')).toBeTruthy();
    });

    it('shows no banner when this is the newest version', async () => {
      const { el } = await render();
      expect(el.querySelector('[data-update]')).toBeNull();
    });

    it('shows nothing when it cannot ask, and the jobs still load', async () => {
      const { el } = await render(undefined, ({ desktop }) => desktop.findUpdate.mockRejectedValue(new Error('no internet')));
      expect(el.querySelector('[data-update]')).toBeNull();
      expect(el.querySelector('.empty')!.textContent).toContain('No jobs yet');
    });

    it('Later takes the banner away', async () => {
      const { fixture, el } = await render(undefined, newer());
      await press(fixture, el, 'Later');
      expect(el.querySelector('[data-update]')).toBeNull();
    });

    it('still offers it when the jobs cannot be opened', async () => {
      const { el } = await render(undefined, (mocks) => {
        newer()(mocks);
        mocks.desktop.databaseStatus.mockResolvedValue({ state: 'damaged', latestBackup: null });
      });
      expect(el.querySelector('.problem')).not.toBeNull();
      expect(el.querySelector('[data-update]')).not.toBeNull();
    });

    it('covers the window while it downloads, and says how far it is', async () => {
      let bytes!: (chunk: number, total: number | null) => void;
      const { fixture, el } = await render(undefined, newer((onBytes) => ((bytes = onBytes), never())));
      await press(fixture, el, 'Install now');
      const wait = el.querySelector('[data-update-wait]')!;
      expect(wait.querySelector('h2')!.textContent).toBe('Getting the new version…');
      expect(wait.textContent).toContain('Starting…');
      expect(el.querySelector('[data-update]')).toBeNull();
      expect(el.querySelector('.topbar')!.hasAttribute('inert')).toBe(true);
      bytes(25, 100);
      await fixture.whenStable();
      expect(wait.textContent).toContain('25%');
      expect(wait.querySelector('progress')!.getAttribute('value')).toBe('25');
    });

    it('brings the window back and says so when the download fails', async () => {
      const { fixture, el, desktop } = await render(undefined, newer(() => Promise.reject(new Error('timed out'))));
      await press(fixture, el, 'Install now');
      const banner = el.querySelector('[data-update]')!;
      expect(banner.getAttribute('role')).toBe('alert');
      expect(banner.textContent).toContain('The new version could not be installed. Your jobs stay as they are. Check that the laptop is online, then press Install now. If it keeps happening, press Later and call Donovan.');
      expect(el.querySelector('[data-update-wait]')).toBeNull();
      expect(el.querySelector('.topbar')!.hasAttribute('inert')).toBe(false);
      expect(document.activeElement).toBe(button(el, 'Install now'));
      expect(desktop.log).toHaveBeenCalledWith('error', expect.stringContaining('Could not get the update'));
    });

    it('says once that RailBoard was updated', async () => {
      const { settingsRepo } = await render(undefined, ({ desktop, settingsRepo }) => {
        desktop.appVersion.mockResolvedValue('0.1.1');
        settingsRepo.all.mockResolvedValue({ lastVersion: '0.1.0' });
      });
      // Read the message the way this file's other message tests do.
      expect(document.body.textContent).toContain('RailBoard was updated to version 0.1.1.');
      expect(settingsRepo.set).toHaveBeenCalledWith('lastVersion', '0.1.1');
    });

    it('says nothing about an update on an ordinary start, or when the version cannot be read', async () => {
      const { el, desktop } = await render(undefined, ({ desktop }) => desktop.appVersion.mockRejectedValue('no such command'));
      expect(document.body.textContent).not.toContain('was updated');
      expect(el.querySelector('.empty')!.textContent).toContain('No jobs yet');
      expect(desktop.log).toHaveBeenCalledWith('error', expect.stringContaining('version'));
    });
  });
```

One more, built on the arrangement of the existing test `asks first when the job has unsaved changes, and stays put on Keep editing` (app.spec.ts:866) plus `newer(install)` with `install = vi.fn(never)`: `asks about unsaved changes before installing`. Open a job, change a field, press Install now: the "Unsaved changes" question is on screen and `install` was not called. Press "Keep editing": `install` still not called, the banner still there.

Run `npx ng test --no-watch`: the ten new tests FAIL.
- [ ] **Step 3: `app.ts`.** `protected readonly update = inject(UpdateStore);`. In `ngOnInit`, as the first line inside `pendingTasks.run`, before the close guard and before `databaseStatus`: `void this.update.check();` (not awaited: the jobs must not wait for GitHub). Add:

```ts
  protected async installUpdate(): Promise<void> {
    if (!(await this.canLeavePanel())) return;
    await this.update.install();
  }
```

In `start()`, after the three start reads: `newVersionSinceLastRun()` in a try/catch that logs; a version back adds `{ severity: 'success', summary: 'RailBoard was updated to version ' + v + '.' }` through `this.messages`, with the life the file's other messages use.
- [ ] **Step 4: `app.html`.** Straight after `</header>`, outside the `@if (dbProblem())` so both screens get it:

```html
@if (update.state() === 'ready' || update.state() === 'failed') {
  <div class="restored update" data-update [attr.role]="update.state() === 'failed' ? 'alert' : 'status'" [attr.inert]="floating() ? '' : null">
    <i class="pi" [class.pi-download]="update.state() === 'ready'" [class.pi-exclamation-triangle]="update.state() === 'failed'" aria-hidden="true"></i>
    @if (update.state() === 'ready') {
      <span><strong>A new version of RailBoard is ready.</strong> Installing takes about a minute. RailBoard closes and opens again by itself. Your jobs stay as they are.</span>
    } @else {
      <span><strong>The new version could not be installed.</strong> Your jobs stay as they are. Check that the laptop is online, then press Install now. If it keeps happening, press Later and call Donovan.</span>
    }
    <p-button #installButton label="Install now" icon="pi pi-download" size="small" (onClick)="installUpdate()" />
    <p-button label="Later" icon="pi pi-clock" size="small" [outlined]="true" (onClick)="update.later()" />
  </div>
}
@if (update.state() === 'getting') {
  <div class="update-wait" data-update-wait role="status" aria-labelledby="update-wait-title">
    <h2 id="update-wait-title" tabindex="-1">Getting the new version…</h2>
    <progress max="100" [attr.value]="update.percent()"></progress>
    <p>{{ update.percent() === null ? 'Starting…' : update.percent() + '%' }}</p>
    <p>RailBoard will close and open again by itself. Your jobs stay as they are.</p>
  </div>
}
```

While `getting`, the header, toolbar and workspace get `inert` (the same way `floating()` sets it today). The native `<progress>` is used on purpose: no library, and without a value it shows "working" by itself.
- [ ] **Step 5: `app.css`.** The host grid is `grid-template-rows: auto auto 1fr` today (top bar, toolbar, workspace) and `.problem` is `grid-row: 2 / -1`. It becomes `auto auto auto 1fr` with every child placed by name: `.topbar` row 1, `.update` row 2, `.toolbar` row 3, the workspace row 4, `.problem` `3 / -1`. With no banner, row 2 is empty and has no height. If the host has a row gap, an empty row would show it twice: then leave the grid alone and give the banner its space with a margin instead. `.update-wait` covers the window (`position: fixed; inset: 0`), centred, the page's background, `h2` at the size of `.problem h2`, `progress` 20rem wide. Focus: an `effect` puts the cursor on `#update-wait-title` when the state becomes `getting`, and on Install now when it becomes `failed`.
- [ ] **Step 6: Real window.** Add to `scripts/visual-check.mjs`, with the faked-answer technique it already uses, at Normal and Extra large: banner over the table; banner over the can't-open screen; the wait at 40%; the failed banner. It prints PASS or FAIL for: both buttons inside the window with no sideways scroll; text against its background at 4.5 to 1 or more; the focus ring visible on Install now. Screenshots go to `docs/screenshots/` (git-ignored).
- [ ] **Step 7:** Gate, commit `feat: a banner offers the new version, and the window says what it is doing` (five files).

**Check you can run:** `npx ng test --no-watch` (the ten tests under "a newer version"); `npm run tauri dev` in one terminal and `node scripts/visual-check.mjs` in another prints PASS for the four new views; the screenshots are in `docs/screenshots/` for you to look at.

### Task 7: The release script

**Files:** Create `scripts/release.mjs`. Modify `package.json` (script `"release": "node scripts/release.mjs"`), `CLAUDE.md` (Commands).

- [ ] **Step 1:** Write `scripts/release.mjs`:

```js
// Builds the signed installer and puts it on GitHub.
//   npm run release -- "What changed"             a draft: nobody gets it until it is published
//   npm run release -- "What changed" --publish   live: Dad's RailBoard offers it at its next start
//   npm run release -- --no-upload                build and latest.json only, nothing leaves this machine
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const REPO = 'Donovan-Gamboa/railboard-releases';
const KEY = join(homedir(), '.tauri', 'railboard.key');
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const upload = !flag('--no-upload');
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const notes = args.find((a) => !a.startsWith('--')) ?? `RailBoard ${version}`;
const tag = `v${version}`;

const out = (command) => execSync(command, { encoding: 'utf8' }).trim();
const run = (command, env = {}) => execSync(command, { stdio: 'inherit', env: { ...process.env, ...env } });
const works = (command) => {
  try {
    execSync(command, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};
const stop = (why) => {
  console.error(`\nNot released: ${why}`);
  process.exit(1);
};

// docs/reviews is kept untracked on purpose; anything else that is not committed would be in the build but not in git.
const dirty = out('git status --porcelain').split('\n').filter((line) => line && !line.startsWith('?? docs/reviews/'));
if (dirty.length) stop(`these are not committed:\n${dirty.join('\n')}`);
if (!existsSync(KEY)) stop(`the signing key is not at ${KEY}. The spare is in OneDrive\\RailBoard key.`);
if (upload) {
  if (out('git rev-parse --abbrev-ref HEAD') !== 'main') stop('releases are built from main.');
  if (works(`gh release view ${tag} -R ${REPO}`)) stop(`${tag} is already on GitHub. Run: npm version patch --no-git-tag-version, commit, try again.`);
}

const started = Date.now();
run('npx ng test --no-watch');
process.chdir('src-tauri');
run('cargo test');
process.chdir('..');
// The key is passed as a path and has no password (plan decision 5). It is never printed.
run('npx tauri build', { TAURI_SIGNING_PRIVATE_KEY: KEY, TAURI_SIGNING_PRIVATE_KEY_PASSWORD: '' });

const dir = 'src-tauri/target/release/bundle/nsis';
const name = `RailBoard_${version}_x64-setup.exe`;
const installer = join(dir, name);
const signature = `${installer}.sig`;
for (const file of [installer, signature]) {
  if (!existsSync(file) || statSync(file).mtimeMs < started) stop(`${file} was not made by this build.`);
}

const latest = join(dir, 'latest.json');
writeFileSync(
  latest,
  JSON.stringify(
    {
      version,
      notes,
      // A moment in time for the updater, in UTC as it expects; not a date anyone reads.
      pub_date: new Date().toISOString(),
      platforms: { 'windows-x86_64': { signature: readFileSync(signature, 'utf8'), url: `https://github.com/${REPO}/releases/download/${tag}/${name}` } },
    },
    null,
    2,
  ),
);
console.log(`\nBuilt ${installer}\nWrote ${latest}`);
if (!upload) process.exit(0);

const notesFile = join(dir, 'notes.txt');
writeFileSync(notesFile, notes);
run(`gh release create ${tag} "${installer}" "${latest}" -R ${REPO} --title "RailBoard ${version}" --notes-file "${notesFile}"${flag('--publish') ? '' : ' --draft'}`);
if (!works(`git rev-parse ${tag}`)) run(`git tag ${tag}`);
console.log(
  flag('--publish')
    ? `\n${tag} is live.`
    : `\n${tag} is a draft. Nobody gets it yet. Publish it on github.com/${REPO}/releases, or: gh release edit ${tag} -R ${REPO} --draft=false`,
);
```

If the build stops to ask for a password when the script runs it, Windows dropped the empty `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: stop and report (Task 3 Step 6 proved the same build from Git Bash, so the difference is the script's environment, not the key).
- [ ] **Step 2:** `CLAUDE.md` Commands, replace the Build line with: `- Build: npx ng build · installer: npm run release -- --no-upload (needs the signing key; plain "tauri build" fails without it)`.
- [ ] **Step 3:** Prove the refusals, then the build:

```bash
echo "" >> package.json
npm run release -- --no-upload      # Not released: these are not committed
git checkout -- package.json
git checkout -b tmp-not-main && npm run release -- "x"; git checkout - && git branch -D tmp-not-main   # Not released: releases are built from main
npm run release -- --no-upload      # tests, build, "Built …setup.exe", "Wrote …latest.json"
```

Open `src-tauri/target/release/bundle/nsis/latest.json`: version 0.1.0, a long signature, the url ending `/v0.1.0/RailBoard_0.1.0_x64-setup.exe`.
- [ ] **Step 4:** Gate, commit `build: a release script that signs the installer and uploads it as a draft` (three files).

**Check you can run:** the three commands of Step 3. Nothing was uploaded: `gh release list -R Donovan-Gamboa/railboard-releases` is empty.

*Milestone B ends with a branch review in a **new session**: three reviewers, two at a time, each saving to `docs/reviews/` before the next starts: `pr-review-toolkit:silent-failure-hunter` (the update paths fail quietly on purpose: are they the right ones?), `pr-review-toolkit:code-reviewer` (project rules, the script), `intent:vigil` (banner, wait screen, focus, words). You pick what gets fixed; each fix has a failing test first. Then the report, and with your yes `feat/m5-updates` is merged into main locally.*

---

## Milestone C: the rehearsal, on Donovan's machine (5 tasks)

Real releases in the real public repo, so the real address is what gets proven. Each upload and each publish waits for a yes. The installed RailBoard and `tauri dev` share one jobs file (same identifier): the rehearsal runs on the demo jobs already there, and the launch backup covers them. Close `tauri dev` first (only one RailBoard can run).

Results are written into this file under "Rehearsal results" as each task ends.

### Task 8: Install 0.1.0 the way Dad's laptop will

- [x] `npm run release -- "Rehearsal: first release" --publish` (after a yes).
- [x] In Edge, download the installer from `github.com/Donovan-Gamboa/railboard-releases/releases`. Write down every prompt, word for word: Edge's download warning, the "Windows protected your PC" box, antivirus.
- [x] Run it. Write down: did it ask for an admin password (expected: no); where it installed; whether it offered a desktop shortcut.
- [x] Start RailBoard. The demo jobs are there. Note how many (the count on the All chip).

**Check you can run:** RailBoard is in Start, opens, shows the jobs; `https://github.com/Donovan-Gamboa/railboard-releases/releases/latest/download/latest.json` opens in a browser and says `0.1.0`; the log (`%LOCALAPPDATA%\com.donovangamboa.railboard\logs`) has the line "No update: this is the newest version".

### Task 9: A draft is not an update; Later; no internet

- [x] `npm version patch --no-git-tag-version`, commit `chore: 0.1.1`, `npm run release -- "Rehearsal: second release"` (a draft).
- [x] **Unproven claim 2: a draft is not served.** Restart RailBoard: no banner. The `latest.json` address still says 0.1.0.
- [x] Publish the draft from your phone (this is the fallback of decision 7, so try it for real).
- [x] Restart: the banner is there. Press **Later**: it goes. Restart: it is back.
- [x] Wi-Fi off, restart: no banner, no message, the jobs load as fast as always, one log line "Could not check for an update". Wi-Fi on.

**Check you can run:** each bullet is something you see; the log holds the two lines.

### Task 10: A download that fails changes nothing

- [x] Banner showing, then Wi-Fi off, press **Install now**: the wait screen, then the window back with the "could not be installed" words, Install now focused. Jobs untouched. Wi-Fi on.
- [x] **A release that was tampered with is refused.** Download `latest.json` from the 0.1.1 release, change one character in the middle of `signature`, upload it over the real one (`gh release upload v0.1.1 latest.json -R Donovan-Gamboa/railboard-releases --clobber`, after a yes). Restart, Install now: the same failure words, and RailBoard is still 0.1.0 (Windows Settings → Apps → Installed apps shows 0.1.0). Then upload the good `latest.json` back the same way.

**Check you can run:** both failures end at the banner with RailBoard still 0.1.0 and the same job count; the log has "Could not get the update" twice.

### Task 11: The update itself, and a lost key

- [x] Open a job, change the name, do not save. Press **Install now**: the unsaved question. Keep editing: nothing started. Save.
- [x] Press **Install now**. Watch and write down: the percent moving; the small installer window; **unproven claim 1: does RailBoard open again by itself?**; any Windows prompt; the message "RailBoard was updated to version 0.1.1."; the job count; `Documents\RailBoard Backups` unchanged plus today's launch backup.
- [x] If RailBoard did **not** reopen by itself: stop. The fix is `plugin-process` and `relaunch()`, or the words become "then open it again"; that is a decision for you, with the articulate skill, before any code.
- [x] **Unproven claim 3: a lost key does not lose the jobs.** Make a throwaway key (`npm run tauri signer generate -- -w private/throwaway.key --ci`), build 0.1.2 by hand with it and with the public key swapped in a **scratch copy of the config** (`npx tauri build --config private/throwaway.conf.json`; nothing committed, nothing uploaded). Run that installer over the installed 0.1.1. RailBoard opens as 0.1.2 with every job. Then run the real 0.1.1 installer over it to put the machine back, and delete both throwaway files.

**Check you can run:** Settings → Apps shows 0.1.1 after the update; the job count is the one from Task 8.

### Task 12: Write down what was learned

- [x] Fill "Rehearsal results" below: each of the three claims as proven or not, every Windows prompt word for word, how long the update took.
- [x] Correct the spec where a result differs (§2 Libraries, the Updates row: the `plugin-process` part becomes "not needed" or "needed").
- [x] Copy the prompts into the checklist's Part 3 so Saturday holds no surprise.
- [x] Anything that failed: listed with a proposed fix; you pick; each fix has a failing test first.
- [x] Commit `docs: what the update rehearsal showed`.

**Check you can run:** the "Rehearsal results" section has no empty line; the gate passes.

*Milestone C report: the results table, what was fixed, and whether Friday is safe.*

---

## Milestone D: Help and Report a problem, if ready by Thursday (4 tasks)

Branch `feat/m5-help` from main.

### Task 13: The report file (Rust)

**Files:** Modify `src-tauri/src/lib.rs`.

**Produces:** command `save_problem_report(file_name: String, header: String) -> Result<String, String>` (the file's full path).

- [x] **Step 1:** Look in `%LOCALAPPDATA%\com.donovangamboa.railboard\logs` and confirm every log file, rotated ones too, ends in `.log`. If not, the filter below uses what is really there.
- [x] **Step 2: Failing tests** in the tests module (`tmp(name)` = a fresh folder under `std::env::temp_dir()`, made the way `reports_dir` is):

```rust
  #[test]
  fn a_problem_report_holds_the_header_and_every_log_oldest_first() {
    let (logs, out) = (tmp("pr-logs"), tmp("pr-out"));
    std::fs::write(logs.join("railboard_old.log"), "first").unwrap();
    std::thread::sleep(std::time::Duration::from_millis(20));
    std::fs::write(logs.join("railboard.log"), "second").unwrap();
    std::fs::write(logs.join("notes.txt"), "not a log").unwrap();
    let path = write_problem_report(&logs, &out, "RailBoard problem report 2026-10-17.txt", "RailBoard 0.1.2").unwrap();
    let text = std::fs::read_to_string(path).unwrap();
    assert!(text.starts_with("RailBoard 0.1.2"));
    assert!(text.find("first").unwrap() < text.find("second").unwrap());
    assert!(!text.contains("not a log"));
  }

  #[test]
  fn writes_the_header_even_when_there_are_no_logs() {
    let out = tmp("pr-out-empty");
    let path = write_problem_report(&out.join("no-such-folder"), &out, "RailBoard problem report 2026-10-17.txt", "RailBoard 0.1.2").unwrap();
    assert_eq!(std::fs::read_to_string(path).unwrap(), "RailBoard 0.1.2");
  }

  #[test]
  fn refuses_a_report_name_that_points_somewhere_else() {
    let out = tmp("pr-out-name");
    for name in ["..\\RailBoard problem report x.txt", "RailBoard problem report ..\\x.txt", "C:RailBoard problem report.txt", "evil.txt", "RailBoard problem report x.exe"] {
      assert!(write_problem_report(&out, &out, name, "h").is_err(), "{name}");
    }
  }
```

- [x] **Step 3: Code:**

```rust
fn is_problem_report_name(name: &str) -> bool {
  name.starts_with("RailBoard problem report ") && name.ends_with(".txt") && !name.contains(['/', '\\', ':'])
}

/// One text file: the header, then every log, oldest first. The logs never hold customer data (spec §9), and the jobs file is not touched.
fn write_problem_report(log_dir: &std::path::Path, out_dir: &std::path::Path, file_name: &str, header: &str) -> Result<std::path::PathBuf, String> {
  if !is_problem_report_name(file_name) {
    return Err("not a problem report name".into());
  }
  let mut logs: Vec<std::path::PathBuf> = std::fs::read_dir(log_dir)
    .map(|dir| dir.flatten().map(|entry| entry.path()).filter(|path| path.extension().is_some_and(|ext| ext == "log")).collect())
    .unwrap_or_default();
  logs.sort_by_key(|path| std::fs::metadata(path).and_then(|meta| meta.modified()).ok());
  let mut text = String::from(header);
  for log in logs {
    text.push_str(&format!("\n\n===== {} =====\n", log.file_name().unwrap_or_default().to_string_lossy()));
    text.push_str(&String::from_utf8_lossy(&std::fs::read(&log).unwrap_or_default()));
  }
  let path = out_dir.join(file_name);
  std::fs::write(&path, text).map_err(|e| e.to_string())?;
  Ok(path)
}

#[tauri::command]
async fn save_problem_report(app: tauri::AppHandle, file_name: String, header: String) -> Result<String, String> {
  let logs = app.path().app_log_dir().map_err(|e| e.to_string())?;
  let desktop = app.path().desktop_dir().map_err(|e| e.to_string())?;
  write_problem_report(&logs, &desktop, &file_name, &header).map(|path| path.to_string_lossy().into_owned())
}
```

Add `save_problem_report` to `generate_handler!`. Confirm `app_log_dir` and `desktop_dir` against the installed tauri 2.12 `path` module before writing.
- [x] **Step 4:** `cargo test`, gate, commit `feat: a problem report file with the versions and the logs`.

**Check you can run:** `cd src-tauri && cargo test problem` shows 3 passing.

### Task 14: The Help page with About and Report a problem

**Files:** Create `src/app/help/help-dialog.ts`, `.html`, `.css`, `.spec.ts`, `src/app/help/problem-report.ts`, `.spec.ts`. Modify `src/app/desktop.ts` (+ spec), `src/app/app.ts`, `app.html` (+ spec).

**Produces:** `Desktop.saveProblemReport(fileName: string, header: string): Promise<string>`; `problemReportName(today: string): string`; `problemReportHeader(version: string, userAgent: string, now: Date): string`; `problemReportMailto(address: string, fileName: string): string`; `<app-help-dialog [(visible)]>`.

- [x] **Step 1: The words go through the articulate skill first**, and its principle is added to the Decisions table before any code. The draft it starts from:
  - Button in the top bar, after Settings, outside the `@if (!dbProblem())`: **Help**, icon `pi pi-question-circle`.
  - Page title "Help"; the same labelled "✕ Close" as Settings.
  - Section "Report a problem": "If RailBoard does something wrong, send Donovan a report. It holds what RailBoard was doing, not your jobs or your customers." Button **Report a problem**.
  - After the press, a message that stays until closed: "A report file is on your Desktop. An email to Donovan is open. Drag the file into the email, write what happened, and send it."
  - When the file cannot be written: "The report could not be saved. Call Donovan." (nothing else on screen can help).
  - When the file is saved but no email program opens: "A report file is on your Desktop, but the email could not be opened. Call Donovan and he will tell you where to send it."
  - Section "About": "RailBoard version 0.1.2".
- [x] **Step 2: Failing tests.** `problem-report.spec.ts`: the name is `RailBoard problem report 2026-10-17.txt` for the **local** date (use `todayIso`, never `toISOString`); the header has the version, the user agent and a local date and time on three lines; the mailto holds the address, the subject "RailBoard problem" and the file's name in the body, encoded. `help-dialog.spec.ts`: shows the version from `Desktop.appVersion()`; Report a problem calls `saveProblemReport`, then `openUrl` with the mailto, then `showInFolder` with the path, in that order; each of the three messages above for its case; the button is busy while it works and a second press does nothing. `app.spec.ts`: Help is in the top bar; it is still there when `databaseStatus` answers `damaged`. `desktop.spec.ts`: `saveProblemReport` sends `{ fileName, header }` to `save_problem_report`.
- [x] **Step 3: Code.** `help-dialog.ts` is built like `settings/settings-dialog.ts` (same dialog component, same close and focus handling: read it first and reuse `dialog-focus.ts`). The address is one constant in `problem-report.ts`, named `REPORT_ADDRESS` (input 2 of "What I need from you").
- [x] **Step 4: Real window** at Normal and Extra large via `visual-check.mjs`: the Help button fits the top bar beside Settings on the narrowest window the app supports; the page; the page over the can't-open screen. Press Report a problem once for real: the file is on the Desktop, the mail program opens, Explorer shows the file selected. Open the file and confirm no job data is in it.
- [x] **Step 5:** Gate, commit `feat: a Help button with Report a problem and About`.

**Check you can run:** `npx ng test --no-watch`; in `npm run tauri dev` press Help → Report a problem and read the file that lands on your Desktop.

### Task 15: Review, merge

- [ ] Branch review in a new session, two reviewers, one after the other saving to `docs/reviews/`: `pr-review-toolkit:code-reviewer` (the Rust command is a trust boundary: the file name comes from the page) and `intent:vigil` (the page, the words, keyboard and focus). You pick the fixes.
- [ ] Report; with your yes, merge `feat/m5-help` into main locally.

**Check you can run:** the gate on main; `git log --oneline main -8`.

### Task 16: The version Dad gets

- [ ] `npm version patch --no-git-tag-version`, commit `chore: <version>`, then with your yes `npm run release -- "First version for Dad"` (a draft), you look at it, you publish.
- [ ] On your machine: the installed rehearsal copy offers it; Install now; Help → About shows the new number.
- [ ] Copy the installer to a USB stick (checklist Part 1, "Pack").
- [ ] With your yes: `git push origin main` and `git push origin --tags`.

**Check you can run:** the `latest.json` address shows the new version; your own RailBoard runs it.

*If D is not ready on Thursday: Task 16 runs on main as it stands after C, and D becomes Sunday's update.*

---

## Milestone E: at Dad's (4 tasks; the steps are in the checklist)

### Task 17: Friday night, look only
Checklist Part 2. **Check:** every line of Part 2 has an answer written beside it. If Smart App Control is On or an antivirus other than Defender is running, tell me that evening: it changes Saturday.

### Task 18: Saturday, install and import
Checklist Part 3. **Check:** the job count in RailBoard equals the count of the old sheet's rows that the import preview said it would add; five jobs Dad picks match the old sheet; `Documents\RailBoard Backups` holds a `.db` and a `.csv`; a copy of the installer is in `Documents\RailBoard installer`.

### Task 19: What Dad said
- [ ] Your notes go into `docs/plans/2026-10-17-dad-first-session.md`: where he hesitated, the words he used, what he asked for, the F&C material he has, whether he leaves the laptop open. **No customer names, phones or addresses.**
- [ ] I sort them: fix now (small, safe, he tripped on it), later (goes to the backlog with your yes), not a change.
- [ ] You pick. Each fix: failing test, fix, gate, commit.

**Check you can run:** the notes file exists and `git grep -n -i -E "[0-9]{3}[-. ][0-9]{3}[-. ][0-9]{4}" docs/plans/2026-10-17-dad-first-session.md` prints nothing.

### Task 20: Sunday, the first real update
Checklist Part 4. **Check:** on Dad's laptop Help → About shows the new version, the job count is Saturday's plus what he added, and you wrote down every prompt Windows showed. That list is the answer to "what will he see when I am not there".

*Milestone E report: the Friday answers, the import counts, Dad's notes sorted, the Sunday prompts.*

---

## Milestone F: after the visit (5 tasks)

Branch `feat/m5-branding-help`.

### Task 21: F&C branding
- [ ] **Step 1, yours:** the material from Saturday goes into `private/fc-brand/` (git-ignored): the logo file or the best photo of it, the colours if anyone knows them, and whether F&C is fine with the logo inside the app.
- [ ] **Step 2:** a proposal, not code: what changes (app and installer icon via `npx tauri icon`, a logo beside "RailBoard" in the top bar, the accent colour, the report PDF's heading), each shown as a before and after screenshot, decided with the Intent skill that owns it and its principle written into the Decisions table. The accent colour changes only if text on it still measures 4.5 to 1. Option A's layout and the big Days number do not move.
- [ ] **Step 3:** your OK, then tests, code, visual check at both sizes, one commit per piece.

**Check you can run:** the screenshots in `docs/screenshots/`; the gate; the installed app's icon in Start after the next update.

If there is no usable material: this task ends at Step 1 with a note, and RailBoard keeps its icon.

### Task 22: The Help text
- [ ] Drafted from Saturday's notes with the articulate skill, in Dad's own words for things: how to add a job, change one, find one, finish one and undo that; what the colours mean (in days, with the colour's name in words); where the backups are and how to get one back. Each section a short heading and numbered steps that name the buttons exactly as they are labelled on screen.
- [ ] Shown to you as plain text. Your OK before any code.

**Check you can run:** read it aloud; every button it names exists with that exact label (`git grep` for each label).

### Task 23: The Help page gets its sections
- [ ] Failing tests: each section heading is there in order; every button name quoted in the text matches a label constant in the app (so a renamed button breaks the test, not the Help page).
- [ ] Code, visual check at both sizes (the page scrolls inside the dialog; headings are real headings; Tab reaches Close and Report a problem).

**Check you can run:** `npx ng test --no-watch`; the screenshots.

### Task 24: Release it to Dad
- [ ] Review (one reviewer: `intent:vigil`), your picks, merge to main with your yes.
- [ ] Version up, release as a draft, you publish.
- [ ] Dad starts RailBoard, presses Install now, tells you the number in Help → About.

**Check you can run:** Dad reads you the version over the phone.

### Task 25: Close M5
- [ ] Spec §12 item 5 marked done with the dates; `CLAUDE.md` "Current plan" says M5 is finished and what is next.
- [ ] Memory: an M5 status note; the backlog note gets what Task 19 put aside.
- [ ] You delete `private/railboard-before-rewrite.bundle` if it is still there.

**Check you can run:** the gate; `git status --short` prints only `?? docs/reviews/`.

---

## Rehearsal results

Filled in during Milestone C.

| Claim | Result |
|---|---|
| 1. RailBoard opens again by itself after an update | Proven (Task 11): Install now on 0.1.0, the old RailBoard closed at 7.9 s and a new one started by itself at 10.1 s, as 0.1.1. The NSIS installer gets `/P /UPDATE /R` from the plugin, and `/R` reopens it. `plugin-process` and `relaunch()` are not needed. |
| 2. A draft release is not offered | Proven (Task 9): with 0.1.1 a draft, the installed 0.1.0 showed no banner and logged "No update: this is the newest version"; `latest.json` still said 0.1.0. |
| 3. An installer signed with a new key, run by hand, keeps the jobs | Proven (Task 11): 0.1.2 built by hand with a throwaway key and its public key, run over the installed 0.1.1, opened as 0.1.2 with all 1087 jobs. |
| No admin password at install or update | Install: none asked (Task 8). Update: none asked (Task 11). |
| Prompts Windows showed at the first install (word for word) | SmartScreen: "Windows protected your PC. Microsoft Defender SmartScreen prevented an unrecognized app from starting. Running this app might put your PC at risk. App: RailBoard_0.1.0_x64-setup.exe Publisher: Unknown publisher". Get past it with **More info**, then **Run anyway**. No antivirus prompt. No download warning in Edge or Chrome. |
| Prompts Windows showed at the update | None: no UAC box, no SmartScreen, no antivirus. Only the installer's own small window, by itself for about 2 s: "RailBoard Setup", "Installing", "Please wait while RailBoard is being installed.", a green bar with "Extract: app.exe... 99%", **Show details**, and **< Back**, **Next >** and **Cancel** greyed out (Task 11). |
| Time from Install now to RailBoard open again | About 11 s on this machine (Task 11): the new window at 10.1 s, the jobs at 10.7 s, the message at 10.8 s. |

Task 8 (2026-10-14): 0.1.0 published (506 / 39 inside the release run). The installer's pages, in order: "Welcome to RailBoard Setup" (Next), "Choose Install Location" with `C:\Users\<user>\AppData\Local\RailBoard` filled in (Next), "Installation Complete" (Next), "Completing RailBoard Setup" with **Run RailBoard** and **Create desktop shortcut** both ticked (Finish). Shortcuts: Start menu and the desktop (here the OneDrive desktop). RailBoard opened with all 1087 jobs on the All chip. `latest.json` serves 0.1.0; the installed app logged "No update: this is the newest version".

Task 9 (2026-10-17): 0.1.1 uploaded as a draft. Draft: see claim 2; the jobs table showed after 1.1 s with all 1087 jobs. No internet was simulated for RailBoard alone (a proxy that answers nothing), not with Wi-Fi off: no banner, no message, the jobs table after 0.7 s with all 1087 jobs. The log got two lines, not one: the plugin's own `[ERROR][tauri_plugin_updater::updater] failed to check for updates: error sending request for url (…latest.json)`, then ours, "Could not check for an update: error sending request for url (…)". Found on the way: the dev build and the installed app share the jobs file and its settings, so after a `tauri dev` run at 0.1.1 the installed 0.1.0 said "RailBoard was updated to version 0.1.0." Any change of version shows it, going back too. A rehearsal effect only (Dad has no dev build), but no `tauri dev` before Task 11, or its "updated to 0.1.1" check proves nothing. Donovan published 0.1.1 (Latest; `latest.json` then said 0.1.1) and uploaded 0.1.2 as a draft. Restart: the log said "Update found: 0.1.1" and the banner showed; **Later** hid it and focus went to the search box. Restart: the banner was back, 1.0 s after start (the jobs table at 0.75 s), so it arrives about a quarter second after the jobs (finding 9). No toast either time.

Task 10 (2026-10-17): Wi-Fi off was again simulated for RailBoard alone: its internet went through a small proxy run by the probe, which answered while the update was checked (the banner after 3.1 s) and was then switched off, its port closed and its open connections cut. Install now: the wait screen "Getting the new version… Downloading…" at once, then after 2.1 s the banner was back with "The new version could not be installed. Your jobs stay as they are. Check that the laptop is online, then press Install now. If it keeps happening, press Later and call Donovan.", Install now focused, all 1087 jobs, the jobs file not touched (same size and time), Settings → Apps still 0.1.0. One log line, ours: "Could not get the update: error sending request for url (…/v0.1.1/RailBoard_0.1.1_x64-setup.exe)"; here the plugin adds no line of its own, unlike at the check. Tampered: in the 0.1.1 release's `latest.json`, character 239 of the 440 in `signature` was changed (`x` to `w`). Decoded, that turns the timestamp in the signed "trusted comment" line from 1792031702 to 0792031702, so the file still reads as a signature and only checking it can fail. Donovan said yes; uploaded with `--clobber`, and the address served it. Install now: the percent went from 0% to 100% in about 2 s, then the same failure banner, Install now focused, 1087 jobs, the jobs file not touched, still 0.1.0. Log: "Could not get the update: The signature verification failed". The good `latest.json` went back the same way, and the address serves it again. So "Could not get the update" twice, as the check asks. The screen says "could not be installed" where this plan says "could not be downloaded": corrected in Task 12. For a refused signature, "Check that the laptop is online" is the wrong hint, but "If it keeps happening, … call Donovan" covers it, and it should never happen to Dad.

Task 11 (2026-10-17), steps 1 to 3, with a watcher noting every new process and window title and a screenshot a second (the screenshots stay in the scratchpad). The unsaved question: a job open with one letter added to its name, Install now gave "Unsaved changes. You changed this job but did not save. Discard your changes?", with **Keep editing** focused and **Discard changes**. Keep editing: no wait screen, the banner unchanged, the job still open with the letter, focus back on Install now (the button that asked). The letter was taken off again and the job saved, so it ends as it was. Install now: the old RailBoard closed at 7.9 s; the installer `RailBoard-0.1.1-installer` was the only new window ("RailBoard Setup", see the prompts row), for about 2 s; a new RailBoard started by itself at 10.1 s. In it: "RailBoard was updated to version 0.1.1.", all 1087 jobs (the Task 8 count), no banner, and the log line "No update: this is the newest version". Settings → Apps (its registry entry) says 0.1.1. `Documents\RailBoard Backups` still holds the same 28 files, with today's launch backup written again; no before-update copy, as none was due (0.1.1 adds no migration). The percent was not caught this time (the probe read the wrong element), but the same 0.1.1 download in Task 10 went from 0% to 100% in about 2 s. The banner says "Installing takes about a minute": on this machine it took 11 s. Step 3 was not needed.

Task 11, step 4 (2026-10-17). The permission check refused to let Claude make the throwaway key, so Donovan ran the key, the scratch config and the build himself. The build went to its own target folder, `private\throwaway-target`, so the real 0.1.2 files in `src-tauri\target\release\bundle\nsis` were not overwritten (8 min, a build from nothing). With RailBoard closed, its installer ran over 0.1.1 in passive mode (`/P`, no clicks; the same files as clicking through) and took 4 s. Settings → Apps: 0.1.2. Opened: all 1087 jobs, no banner (0.1.2 is newer than the 0.1.1 that `latest.json` offers), "No update: this is the newest version". The "updated to 0.1.2" message was not caught (the probe reads after its 35 s wait for a banner). The real 0.1.1 installer (byte for byte the published one) then ran over it the same way in 5 s: Settings → Apps 0.1.1, all 1087 jobs, no banner. The backups folder still holds 28 files. Donovan deleted the throwaway key, its .pub, the scratch config and `private\throwaway-target`.

Found on the way: the Windows version label inside `app.exe` (Properties → Details, FileVersion and ProductVersion) says 0.1.0 in the published 0.1.1 and in the 0.1.2 draft. The throwaway build, made from nothing, says 0.1.2. tauri-build 2.7.0 writes that label from the config version (`lib.rs` 827-830), but its build script runs again only when `tauri.conf.json` changes (`lib.rs` 680). Our version is in `package.json`, so a build that reuses `target` keeps the old label. What RailBoard itself reports is right (the "updated to version 0.1.1." message, the update check, and the version in Settings → Apps, which comes from the installer). Only the label in the file's Properties is wrong. Fixed in Task 12, see below.

Task 12 (2026-10-18): what failed, and what was done about it.

| What failed | Fix | Status |
|---|---|---|
| The version label inside `app.exe` stays at 0.1.0 (Task 11) | Donovan picked a: `scripts/release.mjs` touches `src-tauri/tauri.conf.json` just before `tauri build`, so tauri-build writes the label every time. The failing check was the built file itself, not a unit test: before the fix `app.exe` said 0.1.0 with `package.json` at 0.1.2. After it, `npm run release -- --no-upload` (513 / 39) built an `app.exe` that says FileVersion and ProductVersion 0.1.2. | Fixed (145b800). The published 0.1.1 keeps its 0.1.0 label (only Properties shows it). The 0.1.2 draft on GitHub still holds the old build, and the local 0.1.2 files are now the new one: the draft wants the new files uploaded, after a yes. |
| The plan's failure words ("could not be downloaded. Nothing was changed. …") are not the ones on screen | The plan now quotes the shipped words, "The new version could not be installed. Your jobs stay as they are. …" (decision 11, Task 5's test and template, Task 10). | Fixed in the plan; the app was right. |

Seen, and left as they are: the banner's "Installing takes about a minute" against 11 s here (a slower laptop takes longer; saying less would be the surprise); "Check that the laptop is online" is the wrong hint for a refused signature, but "call Donovan" covers it; the dev build and the installed app share one settings file (a rehearsal effect, Dad has no dev build).

## Not in M5

A "Check for updates" button (decision 14). Code signing (spec §10). Going back to an older version (decision 21). Any item of the after-M2 backlog (decision 17). GitHub Actions (decision 4). Making the code repo public (decision 3).
