import { Injectable } from '@angular/core';
import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { error as logError, info as logInfo } from '@tauri-apps/plugin-log';
import { openUrl } from '@tauri-apps/plugin-opener';

/** The only place that talks to Tauri window/OS APIs, so components stay testable without Tauri. */
@Injectable({ providedIn: 'root' })
export class Desktop {
  /** Adds a line to the app log. Summaries, counts and error text only: never a customer's name or phone. */
  log(level: 'info' | 'error', message: string): void {
    // A broken log must never break the app, or loop back into the error handler.
    try {
      (level === 'error' ? logError(message) : logInfo(message)).catch(() => {});
    } catch {
      /* same */
    }
  }

  async onCloseRequested(canClose: () => Promise<boolean>): Promise<void> {
    await getCurrentWindow().onCloseRequested(async (event) => {
      if (!(await canClose())) event.preventDefault();
    });
  }

  openUrl(url: string): Promise<void> {
    return openUrl(url);
  }

  /** Copies the database to Documents\RailBoard Backups and keeps the newest 30. Null = no database yet. */
  backup(fileName: string): Promise<string | null> {
    return invoke<string | null>('backup_database', { fileName });
  }
}
