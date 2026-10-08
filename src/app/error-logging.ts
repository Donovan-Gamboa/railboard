import { ErrorHandler, Injectable, inject, signal } from '@angular/core';
import { Desktop } from './desktop';

/**
 * The kind of error and where it was thrown. Never its message: that can quote a stored value, which the log never holds (spec §9).
 * Tauri and the database reject with plain text and no stack, so that text is all there is to start from:
 * it is kept up to its first quote mark or slash, which leaves a quoted value or a path out.
 */
export function describeError(error: unknown): string {
  if (typeof error === 'string') return error.split(/['"`/\\]/)[0].slice(0, 120).trim() || 'string';
  if (!(error instanceof Error)) return typeof error;
  const frames = (error.stack ?? '').split('\n').filter((line) => /^\s+at /.test(line));
  return [error.name, ...frames].join('\n');
}

/** Errors nobody caught still reach the log file (spec §9), and the screen says so. */
@Injectable({ providedIn: 'root' })
export class LoggingErrorHandler extends ErrorHandler {
  private readonly desktop = inject(Desktop);
  /** Goes up with every error, so App can show its message. */
  readonly unexpected = signal(0);

  override handleError(error: unknown): void {
    super.handleError(error);
    this.desktop.log('error', `Unexpected error: ${describeError(error)}`);
    this.unexpected.update((n) => n + 1);
  }
}
