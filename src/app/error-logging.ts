import { ErrorHandler, Injectable, inject } from '@angular/core';
import { Desktop } from './desktop';

/** Errors nobody caught still reach the log file (spec §9). */
@Injectable()
export class LoggingErrorHandler extends ErrorHandler {
  private readonly desktop = inject(Desktop);

  override handleError(error: unknown): void {
    super.handleError(error);
    this.desktop.log('error', `Unexpected error: ${String(error)}`);
  }
}
