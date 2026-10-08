import { ApplicationConfig, ErrorHandler, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideOptimus } from '@openng/optimus-ui/config';
import { definePreset } from '@openng/optimus-ui-themes';
import Aura from '@openng/optimus-ui-themes/aura';
import { LoggingErrorHandler } from './error-logging';

// One accent app-wide: blue, so green only ever means "On track".
// Shade 700 (= --rb-accent) keeps white button text above 4.5:1; Aura's default 500 doesn't.
// The same reason moves danger buttons and success and warning toast text to shade 700.
const RailBoardPreset = definePreset(Aura, {
  semantic: {
    // Same ring as our own controls (.chip, .name-btn): 3px, --rb-focus. Aura's default is a 1px ring.
    focusRing: { width: '3px', style: 'solid', color: '#2563eb', offset: '2px', shadow: 'none' },
    primary: Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((n) => [n, `{blue.${n}}`])),
    colorScheme: {
      light: { primary: { color: '{blue.700}', contrastColor: '#ffffff', hoverColor: '{blue.800}', activeColor: '{blue.900}' } },
    },
  },
  components: {
    button: {
      colorScheme: {
        light: {
          root: {
            danger: {
              background: '{red.700}', hoverBackground: '{red.800}', activeBackground: '{red.900}',
              borderColor: '{red.700}', hoverBorderColor: '{red.800}', activeBorderColor: '{red.900}',
            },
          },
          text: { danger: { color: '{red.700}' } },
        },
      },
    },
    toast: { colorScheme: { light: { success: { color: '{green.700}', detailColor: '{green.800}' }, warn: { color: '{yellow.700}' }, error: { color: '{red.700}' } } } },
  },
});

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: ErrorHandler, useExisting: LoggingErrorHandler },
    provideOptimus({
      // Light only: the dark selector is a class we never add.
      theme: { preset: RailBoardPreset, options: { darkModeSelector: '.rb-dark' } },
    }),
  ],
};
