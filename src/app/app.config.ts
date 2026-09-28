import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideOptimus } from '@openng/optimus-ui/config';
import { definePreset } from '@openng/optimus-ui-themes';
import Aura from '@openng/optimus-ui-themes/aura';

// One accent app-wide: blue, so green only ever means "On track".
// Shade 700 (= --rb-accent) keeps white button text above 4.5:1; Aura's default 500 doesn't.
const RailBoardPreset = definePreset(Aura, {
  semantic: {
    primary: Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((n) => [n, `{blue.${n}}`])),
    colorScheme: {
      light: { primary: { color: '{blue.700}', contrastColor: '#ffffff', hoverColor: '{blue.800}', activeColor: '{blue.900}' } },
    },
  },
});

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideOptimus({
      // Light only: the dark selector is a class we never add.
      theme: { preset: RailBoardPreset, options: { darkModeSelector: '.rb-dark' } },
    }),
  ],
};
