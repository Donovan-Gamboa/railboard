import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideOptimus } from '@openng/optimus-ui/config';
import Aura from '@openng/optimus-ui-themes/aura';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideOptimus({
      // Light only: the dark selector is a class we never add.
      theme: { preset: Aura, options: { darkModeSelector: '.rb-dark' } },
    }),
  ],
};
