import { Injectable } from '@angular/core';
import { getVersion } from '@tauri-apps/api/app';
import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { error as logError, info as logInfo } from '@tauri-apps/plugin-log';
import { open } from '@tauri-apps/plugin-dialog';
import { openPath, openUrl, revealItemInDir } from '@tauri-apps/plugin-opener';
import { check } from '@tauri-apps/plugin-updater';

/** The only place that talks to Tauri window/OS APIs, so components stay testable without Tauri. */
export interface DatabaseStatus {
  /**
   * new = first launch (no jobs file, no backups). missing/damaged = the jobs file can't be used. busy = it is there but can't be read right now.
   * unchecked = the check itself failed, unopened = the check passed but the file did not open; both set by the app, never sent by the Rust side.
   */
  state: 'ok' | 'new' | 'missing' | 'damaged' | 'busy' | 'unchecked' | 'unopened';
  /** Date (YYYY-MM-DD) of the newest backup that opens, when the jobs file doesn't. */
  latestBackup: string | null;
}

export interface BackupResult {
  path: string;
  /** The copy for Excel beside the backup could not be written (it is open in Excel). The backup itself is good. */
  csvFailed: boolean;
}

export interface AppUpdate {
  version: string;
  /** Downloads the installer and starts it. Windows closes RailBoard when it starts, so this only comes back when it failed. */
  install(onBytes: (chunk: number, total: number | null) => void): Promise<void>;
}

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
  backup(fileName: string): Promise<BackupResult | null> {
    return invoke<BackupResult | null>('backup_database', { fileName });
  }

  /** Copies the jobs before an update changes the database. null = no update is waiting. */
  backupBeforeUpdate(fileName: string): Promise<BackupResult | null> {
    return invoke<BackupResult | null>('backup_before_update', { fileName });
  }

  /** Must be asked before anything opens the database: opening a missing one creates an empty one. */
  databaseStatus(): Promise<DatabaseStatus> {
    return invoke<DatabaseStatus>('database_status');
  }

  /** Puts the newest backup that opens in the database's place; the old file is kept as railboard-damaged-<stamp>.db. */
  restoreLatestBackup(stamp: string): Promise<string> {
    return invoke<string>('restore_latest_backup', { stamp });
  }

  /** The Windows "Open" window. Gives the file's full path, or null when cancelled. */
  pickFile(): Promise<string | null> {
    return open({ multiple: false, directory: false });
  }

  /** Opens the file in whatever program Windows uses for it. */
  openFile(path: string): Promise<void> {
    return openPath(path);
  }

  /** Opens File Explorer with the file selected. */
  showInFolder(path: string): Promise<void> {
    return revealItemInDir(path);
  }

  /** Which of these files are still where the shortcut says, in the same order. */
  pathsExist(paths: string[]): Promise<boolean[]> {
    return invoke<boolean[]>('paths_exist', { paths });
  }

  /** Writes the report PDF to Documents\RailBoard Reports and gives its full path. */
  saveReport(fileName: string, pdf: Uint8Array): Promise<string> {
    return invoke<string>('save_report', { fileName, bytes: Array.from(pdf) });
  }

  /** Writes the header and the app's logs to one text file on the Desktop and gives its full path. */
  saveProblemReport(fileName: string, header: string): Promise<string> {
    return invoke<string>('save_problem_report', { fileName, header });
  }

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
}
