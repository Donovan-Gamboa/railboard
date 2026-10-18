# RailBoard M5: the steps only Donovan can do

Goes with `docs/plans/2026-10-08-railboard-m5-shipping.md`. Tick as you go. Write answers beside the lines in Part 2: they decide what Saturday looks like.

Three rules for the whole list:

- The file `railboard.key` never goes into the repo, a chat, an email, or the RIT OneDrive.
- Dad's `jobs.xlsx` holds customers. It goes into `private/` on your laptop and nowhere else.
- Nothing is published without you looking at the draft first.

## Part 1: this week, at home

### Before Milestone A

- [x] **Your git email, for every repo on this machine** (checked 2026-10-08)**:**
  `git config --global user.email drg4860@g.rit.edu`
- [ ] On github.com → Settings → Emails: `drg4860@g.rit.edu` is listed and verified. (Only look. If it is, the rewritten commits show your avatar.)
- [ ] When Task 2 asks: say yes or no to deleting the 8 merged branches, then to `git push --force-with-lease origin main`.

### Before Milestone B

- [x] **Make the signing key** (done 2026-10-08, key id `56B6FDD0105C8CEA`)**.** In the project folder:
  `npm run tauri signer generate -- -w C:\Users\donov\.tauri\railboard.key`
  When it asks for a password, press Enter twice (no password: plan decision 5).
  It writes `railboard.key` (secret) and `railboard.key.pub` (public).
- [x] **Make the spare** (done 2026-10-08, both copies identical)**.** Copy both files to `C:\Users\donov\OneDrive\RailBoard key\` (the personal OneDrive, not "OneDrive - rit.edu").
- [ ] Open onedrive.live.com in a browser and see the two files there. A spare you have never opened is not a spare.
- [x] Paste the content of `railboard.key.pub` into the chat when Task 3 asks. That one is safe to show. The other one is not.
- [x] **Make the public repo for installers** (done 2026-10-08: public, has a README, no releases)**.** github.com/new → name `railboard-releases` → Public → tick "Add a README file" → Create. (A release needs one commit to hang on; the README is it.) Nothing else ever goes in this repo.
- [x] The email address Report a problem writes to: `drg4860@g.rit.edu` (answered 2026-10-08).

### During Milestone C (the rehearsal)

Your hands are needed for: running the installer, pressing the buttons, turning Wi-Fi off and on, publishing one draft from your phone. Each upload waits for your yes. Plan for one evening.

- [ ] Phone: you are logged in to github.com in the browser and can open `railboard-releases` → Releases.

### Pack, Thursday night

- [ ] Laptop and charger.
- [ ] `C:\Users\donov\.tauri\railboard.key` is on the laptop (it is, unless you moved it).
- [ ] A USB stick with the newest `RailBoard_x.y.z_x64-setup.exe` from `src-tauri\target\release\bundle\nsis\`, in case Dad's internet is slow.
- [ ] `npm run tauri dev` starts on the laptop without internet (so a fix on Saturday night does not depend on Dad's Wi-Fi more than it must).
- [ ] This file, open or printed.

## Part 2: Friday night at Dad's. Look, do not install

Write the answer after each line.

- [ ] **Windows version.** Settings → System → About. Expect Windows 11. Version (23H2, 24H2, …): ______
- [ ] **Smart App Control.** Windows Security → App & browser control → Smart App Control settings. Off / Evaluation / On: ______
  If it says **On**: RailBoard's installer is not signed, and Smart App Control blocks unsigned programs with no "Run anyway". Do not turn anything off yet. Tell me that evening and we decide before Saturday.
- [ ] **Antivirus.** Windows Security → Virus & threat protection. Who protects this laptop (Microsoft Defender, Norton, McAfee, …): ______
- [ ] **WebView2.** Settings → Apps → Installed apps → search "WebView2". "Microsoft Edge WebView2 Runtime" is listed: yes / no
- [ ] **Dad's Windows account.** Settings → Accounts → Your info. Administrator or Standard: ______ (RailBoard needs neither; it is good to know.)
- [ ] **Where Documents really is.** File Explorer → right-click Documents → Properties → Location: ______
  If the path has OneDrive in it, the backups will sync there. That is fine. Check the OneDrive icon shows no error and is not full.
- [ ] **Email.** Press Win+R, type `mailto:test@example.com`, Enter. Which program opens: ______ Is Dad signed in there: yes / no
  If nothing opens, Email Report and Report a problem cannot open an email. Fix: Settings → Apps → Default apps → pick his mail program for MAILTO. Close the test email without sending.
- [ ] **The old app's file.** Where is the live `jobs.xlsx`: ______ Is the old app closed: yes / no
- [ ] Copy `jobs.xlsx` to your laptop's `private/` folder as it is, untouched. This is the spare of Dad's real data.
- [ ] **Clock.** The date is right and the time zone is Eastern.
- [ ] **Screen.** Settings → System → Display. Resolution ______ Scale ______ % (tells us which text size to start him on).
- [ ] **Internet.** Open github.com in Edge. It loads: yes / no
- [ ] **Free space** on C: (File Explorer → This PC): ______ GB
- [ ] Ask Dad: does he shut the laptop down at night, or just close the lid with everything open? ______
  (RailBoard looks for updates when it starts. If he never closes it, we add a button.)

## Part 3: Saturday. Install, import, hand over

### Install

- [ ] On Dad's laptop, in Edge, open `github.com/Donovan-Gamboa/railboard-releases/releases` and download the installer. (This is the real road, and it shows you every warning he would ever see. The USB stick is the fallback.)
- [ ] Edge may say the file "isn't commonly downloaded": ⋯ → Keep → Keep anyway. (At the rehearsal neither Edge nor Chrome said anything.)
- [ ] Run it. A blue box: "Windows protected your PC. Microsoft Defender SmartScreen prevented an unrecognized app from starting. Running this app might put your PC at risk." Press **More info**: it adds "App: RailBoard_x.y.z_x64-setup.exe Publisher: Unknown publisher" and a **Run anyway** button. Press it. No antivirus prompt came at the rehearsal.
- [ ] The installer's pages, in order: "Welcome to RailBoard Setup" (Next), "Choose Install Location" with `C:\Users\<his user>\AppData\Local\RailBoard` filled in (Next), "Installation Complete" (Next), "Completing RailBoard Setup" (Finish).
- [ ] It must **not** ask for an admin password. If it does, stop and tell me.
- [ ] On the last page **Run RailBoard** and **Create desktop shortcut** are already ticked: leave them. Finish, let it start RailBoard.
- [ ] RailBoard opens with "No jobs yet. Click Add Job to add your first one."

### Dad's jobs

- [ ] Settings → Import from Excel → pick his `jobs.xlsx`.
- [ ] Read the preview with him: how many jobs it will add, how many rows it leaves out and why. Left-out rows: fix them in the sheet together, or note them. Do not guess.
- [ ] Import. The number on the "All" chip is the number the preview promised: ______
- [ ] Dad picks five jobs he knows by heart. Each one matches the old sheet: name, job number, dates, price, days in shop.
- [ ] Settings → the boss's email, typed in here and nowhere else.
- [ ] Settings → text size. Let Dad choose.
- [ ] Settings → Back up now. `Documents\RailBoard Backups` has a `.db` and a `.csv` from today.
- [ ] Press Email Report once. His mail program opens with the summary; Explorer shows the PDF. Send it only if Dad wants to.

### Retire the old app (with Dad's OK)

- [ ] Rename the old file to `jobs (old app, do not use).xlsx`. Do not delete it.
- [ ] Take the old app's shortcut off the Desktop and the taskbar.
- [ ] Right-click RailBoard in the taskbar → Pin to taskbar.

### Safety nets

- [ ] Copy the installer into `Documents\RailBoard installer\`. If an update ever goes wrong, "double-click the file in RailBoard installer" is something you can say over the phone. It keeps his jobs.
- [ ] **Quick Assist.** Start → Quick Assist on both laptops. Do one two-minute session so both of you have seen it work. (Built into Windows 11; nothing to install.)

### Then take your hands off

- [ ] Watch Dad add a job, find a customer, change something, tick Done, undo it. Do not help unless he is stuck for a while.
- [ ] Write down: where he stopped, what he looked for and where, the words he uses for things, what he asks for. **Not** names, phones or addresses.
- [ ] Ask him:
  - What does F&C have that carries the logo: a file, a business card, letterhead, the truck? Who made it? Is F&C fine with it inside this program?
  - Does F&C have "its colours"?
  - Is anything he did every week in the old app missing?
- [ ] Photograph or copy the F&C material into `private/fc-brand/` on your laptop.
- [ ] That evening: the notes go into `docs/plans/2026-10-17-dad-first-session.md`, and you pick what gets fixed for Sunday.

## Part 4: Sunday. The first real update

### On your laptop

- [ ] The fixes you picked are in, tests green.
- [ ] `npm version patch --no-git-tag-version`, commit.
- [ ] `npm run release -- "What changed, in a sentence"`. It makes a **draft**.
- [ ] Look at the draft on github.com: two files, `RailBoard_x.y.z_x64-setup.exe` and `latest.json`. Publish.

### On Dad's laptop, Dad's hands

- [ ] Note the number on the "All" chip: ______
- [ ] Close RailBoard, open it again. The banner: "A new version of RailBoard is ready."
- [ ] He presses **Later**. The banner goes. Close, open: it is back.
- [ ] He presses **Install now**. Write down everything that appears, word for word, and how long it takes: ______
  (At the rehearsal: "Getting the new version…" with the percent, then RailBoard closed, the small "RailBoard Setup" window ("Please wait while RailBoard is being installed.") for about 2 s, no Windows prompt at all, and RailBoard back by itself after about 11 s.)
- [ ] RailBoard is open again by itself: yes / no
- [ ] The message "RailBoard was updated to version x.y.z."
- [ ] The "All" number is the same.
- [ ] Help → About shows the new version.
- [ ] Help → Report a problem, once, for real: the file lands on his Desktop, the email opens, he drags the file in and sends it. You receive it. Delete the file from his Desktop.

### Before you leave

- [ ] Dad knows: the banner is from you; **Later** is always fine; **Install now** takes a minute and keeps his jobs.
- [ ] Dad knows: Help → Report a problem, and your phone number.
- [ ] Dad knows where Quick Assist is.
- [ ] With your yes, I push main and the tags.

## Part 5: once you are home

**Sending Dad a new version**

1. Tests green, everything committed, on main.
2. `npm version patch --no-git-tag-version`, commit.
3. `npm run release -- "What changed"` → a draft.
4. Look at it, publish it (website, phone, or `gh release edit vX.Y.Z -R Donovan-Gamboa/railboard-releases --draft=false`).
5. Dad gets the banner the next time he starts RailBoard.

**If a version turns out bad**

- Delete that release on GitHub so nobody else gets it. Fix, raise the version, release again. Never re-use a number.
- If his RailBoard no longer starts: he double-clicks the file in `Documents\RailBoard installer`. His jobs stay. Then Quick Assist.
- His data is in `Documents\RailBoard Backups`, one file per day, plus one named `-before-update` whenever an update changed the jobs file.

**Never**

- Tick "Delete the application data" when uninstalling RailBoard. That is his jobs.
- Change the identifier (`com.donovangamboa.railboard`), the update address, or the key. A test fails if one of them changes; believe it.
- Publish with red tests. The script refuses; do not go around it.

**If the key file is gone**

1. Copy it back from `OneDrive\RailBoard key\`.
2. If both copies are gone: make a new key, put the new public half in `tauri.conf.json` and in the test that pins it, build, and install that version **by hand** on Dad's laptop (Quick Assist, or the next visit). The rehearsal proved this keeps his jobs. After that, updates work again.
