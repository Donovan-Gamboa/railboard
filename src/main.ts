import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { Desktop } from './app/desktop';
import { describeError } from './app/error-logging';

bootstrapApplication(App, appConfig).catch((err) => {
  console.error(err);
  // The start can fail before there is an error handler to log it, so write the line here (spec §9).
  new Desktop().log('error', `RailBoard could not start: ${describeError(err)}`);
  // Nothing of the app is on screen, so say it in plain text.
  document.body.textContent = 'RailBoard could not start. Close it and open it again. If it keeps happening, call Donovan.';
});
