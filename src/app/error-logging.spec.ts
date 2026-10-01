import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Desktop } from './desktop';
import { LoggingErrorHandler } from './error-logging';

describe('LoggingErrorHandler', () => {
  it('writes unexpected errors to the app log', () => {
    const log = vi.fn();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    TestBed.configureTestingModule({
      providers: [{ provide: ErrorHandler, useClass: LoggingErrorHandler }, { provide: Desktop, useValue: { log } }],
    });
    TestBed.inject(ErrorHandler).handleError(new Error('boom'));
    expect(log).toHaveBeenCalledWith('error', 'Unexpected error: Error: boom');
  });
});
