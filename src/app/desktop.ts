import { Injectable } from '@angular/core';
import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { openUrl } from '@tauri-apps/plugin-opener';

/** The only place that talks to Tauri window/OS APIs, so components stay testable without Tauri. */
@Injectable({ providedIn: 'root' })
export class Desktop {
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
