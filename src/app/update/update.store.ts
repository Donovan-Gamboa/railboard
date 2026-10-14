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
