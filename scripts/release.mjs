// Builds the signed installer and puts it on GitHub.
//   npm run release -- "What changed"             a draft: nobody gets it until it is published
//   npm run release -- "What changed" --publish   live: Dad's RailBoard offers it at its next start
//   npm run release -- --no-upload                build and latest.json only, nothing leaves this machine
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, utimesSync, writeFileSync } from 'node:fs';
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
// tauri-build writes the exe's version label only when tauri.conf.json changes; its version comes from package.json, so touch it.
utimesSync('src-tauri/tauri.conf.json', new Date(), new Date());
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
