import { ToastMessageOptions } from '@openng/optimus-ui/api';
import { JobGoneError } from './jobs/job-db';

export const NEXT_STEP = 'Try again. If it keeps happening, call Donovan.';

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
