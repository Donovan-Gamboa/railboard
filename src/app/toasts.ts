import { ToastMessageOptions } from '@openng/optimus-ui/api';

export const NEXT_STEP = 'Try again. If it keeps happening, call Donovan.';

/** Plain words and a next step up front; the raw error stays behind Details for Donovan. */
export function errorToast(summary: string, error: unknown): ToastMessageOptions {
  return { severity: 'error', summary, detail: NEXT_STEP, sticky: true, data: { details: String(error) } };
}
