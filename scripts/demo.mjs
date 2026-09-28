// `npm run demo`: fresh Angular cache, app with the DevTools port on, demo jobs seeded.
// Ctrl+C stops everything.
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';

try {
  rmSync('.angular/cache', { recursive: true, force: true });
} catch (e) {
  console.error(`Could not clear .angular/cache (${e.code}): another process has it open.`);
  console.error('Seen before: the Red Hat Dependency Analytics VS Code extension. Disable it or reload VS Code, then retry.');
  console.error('Resource Monitor > CPU > Associated Handles, search "vite\\deps", shows the culprit.');
  process.exit(1);
}

const env = { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9222' };
const app = spawn('npm run tauri dev', { env, stdio: 'inherit', shell: true });
app.on('exit', (code) => process.exit(code ?? 0));

// First run after a clean can compile Rust for a while; give it 10 minutes.
for (let i = 0; i < 600; i++) {
  if (await fetch('http://127.0.0.1:9222/json/version').then(() => true, () => false)) {
    spawn(process.execPath, ['scripts/visual-check.mjs', '--seed'], { stdio: 'inherit' });
    break;
  }
  await new Promise((r) => setTimeout(r, 1000));
}
