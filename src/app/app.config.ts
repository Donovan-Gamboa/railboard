import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import Aura from '@primeuix/themes/aura';
import { providePrimeNG } from 'primeng/config';
import { PRIMEUI_LICENSE } from './primeui-license';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    providePrimeNG({
      // Light only: the dark selector is a class we never add.
      theme: { preset: Aura, options: { darkModeSelector: '.rb-dark' } },
      license: PRIMEUI_LICENSE,
    }),
  ],
};
