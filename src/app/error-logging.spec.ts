import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { appConfig } from './app.config';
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

  it('logs a plain-text error, which is what Tauri and the database reject with', () => {
    const { handler, log } = setup();
    handler.handleError('error returned from database: (code: 2067) UNIQUE constraint failed: jobs.job_number');
    expect(log).toHaveBeenCalledWith('error', 'Unexpected error: error returned from database: (code: 2067) UNIQUE constraint failed: jobs.job_number');
  });

  it.each([
    ['could not open "C:\\Users\\zz\\jobs.db"', 'could not open'],
    ["no value for 'ZZ typed text'", 'no value for'],
    ['failed to read C:\\Users\\zz\\notes.txt', 'failed to read C:'],
    ['no such file: /home/zz/notes.txt', 'no such file:'],
    ['x'.repeat(300), 'x'.repeat(120)],
  ])('cuts that text at its first quote mark or slash, and at 120 characters, so no path or quoted value is logged: %s', (thrown, logged) => {
    const { handler, log } = setup();
    handler.handleError(thrown);
    expect(log).toHaveBeenCalledWith('error', `Unexpected error: ${logged}`);
  });

  it.each([
    [42, 'number'],
    [{ name: 'ZZ' }, 'object'],
    ['"all of it is quoted"', 'string'],
  ])('logs only the type of anything else that was thrown: %s', (thrown, logged) => {
    const { handler, log } = setup();
    handler.handleError(thrown);
    expect(log).toHaveBeenCalledWith('error', `Unexpected error: ${logged}`);
  });

  it('is the very handler Angular reports to, so the screen counts what Angular caught and not a second copy', () => {
    TestBed.configureTestingModule({ providers: [...appConfig.providers, { provide: Desktop, useValue: { log: vi.fn() } }] });
    expect(TestBed.inject(ErrorHandler)).toBe(TestBed.inject(LoggingErrorHandler));
  });

  it('counts the errors, so the screen can say something went wrong', () => {
    const { handler } = setup();
    expect(handler.unexpected()).toBe(0);
    handler.handleError(new Error('boom'));
    expect(handler.unexpected()).toBe(1);
  });
});
