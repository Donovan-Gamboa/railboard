import { ToastMessageOptions } from '@openng/optimus-ui/api';
import { JobGoneError } from './jobs/job-db';

export const NEXT_STEP = 'Try again. If it keeps happening, call Donovan.';
/** For a load at start: nothing on screen can try that again. */
export const REOPEN = 'Close RailBoard and open it again. If it keeps happening, call Donovan.';

/** The backup is good and its copy for Excel is not: a warning that names both halves, never an error. */
export function excelCopyToast(): ToastMessageOptions {
  return {
    severity: 'warn',
    summary: 'Backup saved, but not the copy for Excel',
    detail: 'Your jobs are backed up in Documents\\RailBoard Backups. The copy you can open in Excel was not saved. If that copy is open in Excel, close it there, then press Back up now in Settings.',
    sticky: true,
  };
}

/**
 * Plain words and a next step up front; the raw error stays behind Details for Donovan.
 * `logDetails` false keeps the raw error out of the log file (Maps and attachment errors can hold an address or a file name).
 */
export function errorToast(summary: string, error: unknown, logDetails = true): ToastMessageOptions {
  // Trying again would fail the same way, so this one says what happened and what to do instead.
  if (error instanceof JobGoneError) {
    return {
      severity: 'error',
      summary: error.message,
      detail: 'It was deleted, so this change was not saved. If the job is still needed, add it again with Add Job.',
      sticky: true,
    };
  }
  return { severity: 'error', summary, detail: NEXT_STEP, sticky: true, data: { details: String(error), logDetails } };
}
