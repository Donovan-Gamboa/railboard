import { TestBed } from '@angular/core/testing';
import { Desktop } from './desktop';
import { LoggingErrorHandler } from './error-logging';

describe('LoggingErrorHandler', () => {
  function setup() {
    const log = vi.fn();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    TestBed.configureTestingModule({ providers: [{ provide: Desktop, useValue: { log } }] });
    return { handler: TestBed.inject(LoggingErrorHandler), log };
  }

  afterEach(() => vi.restoreAllMocks());

  it('logs what kind of error it was and where, never its message: that can quote a stored value', () => {
    const { handler, log } = setup();
    handler.handleError(new RangeError('Not a YYYY-MM-DD date: 202-09-20'));
    const line: string = log.mock.calls[0][1];
    expect(log.mock.calls[0][0]).toBe('error');
    expect(line).toMatch(/^Unexpected error: RangeError\n\s+at /);
    expect(line).not.toContain('202-09-20');
  });

  it('logs only the type of a thrown value that is not an Error', () => {
    const { handler, log } = setup();
    handler.handleError('UNIQUE constraint failed: 555-0100');
    expect(log).toHaveBeenCalledWith('error', 'Unexpected error: string');
  });

  it('counts the errors, so the screen can say something went wrong', () => {
    const { handler } = setup();
    expect(handler.unexpected()).toBe(0);
    handler.handleError(new Error('boom'));
    expect(handler.unexpected()).toBe(1);
  });
});
