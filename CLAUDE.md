# railboard

## What this is
RailBoard: a Windows desktop job tracker for Donovan's dad at F&C Professional (railings). It replaces FC_Helper_V2.0 (Tkinter).
Spec: docs/plans/2026-09-26-railboard-design.md. Current plan: docs/plans/2026-10-08-railboard-m5-shipping.md (Donovan approved it; Native execution). Steps only Donovan can do: docs/plans/2026-10-08-railboard-m5-install-day-checklist.md.

## Commands
- Build: npx ng build · installer: npm run release -- --no-upload (needs the signing key; plain "tauri build" fails without it)
- Test: npx ng test --no-watch · (cd src-tauri && cargo test)
- Run: npm run tauri dev

## Architecture notes
- Angular 22 single screen, signals, zoneless. Pure job rules in src/app/jobs/*. Repositories (*.repository.ts) are the only SQL. Desktop is the only Tauri window/OS wrapper.
- SQLite via tauri-plugin-sql, migrations in src-tauri/migrations.

## Project rules
- Node 24 (.node-version, via fnm). Shells must start in this folder to pick it up.
- Scaffold with `ng new` + `tauri init` as the plan's Task 1 says (both official generators; create-tauri-app's Angular template lags Angular releases). The repo is empty on purpose; scaffolding is Task 1.
- Dad's laptop is on Eastern time: "today" = local date, never toISOString().
- Public repo: never commit the boss's email, customer data, or updater signing keys.
- UI/UX is the top priority: visible labeled buttons, colour always paired with text.
- Spec §11 UI wishes are fixed (e.g. the big Days number); polish must not undo them.
- Visual checks: `npm run tauri dev` in the background, then `node scripts/visual-check.mjs` over CDP on :9222. Not Playwright MCP (it can't reach the Tauri window).
- docs/screenshots is gitignored (local review input only); never `git add` it.
- Branch review: choose at most 4 reviewers by what the diff touches and name them before starting. Run 2 at a time. If the usage limit hits, resume from docs/reviews/, do not restart.
- private/ holds Dad's real jobs export (customer names/phones), gitignored. Read it for import checks; never `git add -f` it, copy rows from it into tests/fixtures/docs, or send it to an external service.

## Stack
Type: tauri
