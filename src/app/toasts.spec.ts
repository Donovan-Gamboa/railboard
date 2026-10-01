import { NEXT_STEP, errorToast } from './toasts';

describe('errorToast', () => {
  it('says what failed and what to do, keeping the raw error for Details', () => {
    expect(errorToast('Could not save the job', new Error('database is locked'))).toEqual({
      severity: 'error',
      summary: 'Could not save the job',
      detail: NEXT_STEP,
      sticky: true,
      data: { details: 'Error: database is locked', logDetails: true },
    });
  });
});
