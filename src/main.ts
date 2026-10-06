import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

bootstrapApplication(App, appConfig).catch((err) => {
  console.error(err);
  // Nothing of the app is on screen, so say it in plain text.
  document.body.textContent = 'RailBoard could not start. Close it and open it again. If it keeps happening, call Donovan.';
});
