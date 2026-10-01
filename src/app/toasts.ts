import { ToastMessageOptions } from '@openng/optimus-ui/api';

export const NEXT_STEP = 'Try again. If it keeps happening, call Donovan.';

/**
 * Plain words and a next step up front; the raw error stays behind Details for Donovan.
 * `logDetails` false keeps the raw error out of the log file (Maps and attachment errors can hold an address or a file name).
 */
export function errorToast(summary: string, error: unknown, logDetails = true): ToastMessageOptions {
  return { severity: 'error', summary, detail: NEXT_STEP, sticky: true, data: { details: String(error), logDetails } };
}
