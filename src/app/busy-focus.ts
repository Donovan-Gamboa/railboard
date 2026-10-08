import { Directive, ElementRef, Injector, afterNextRender, effect, inject, input } from '@angular/core';
import { focusLost } from './dialog-focus';

/**
 * A busy button is switched off while it works, and the window then drops the cursor to the page.
 * When the work is over the cursor goes back to the button, unless something else took it meanwhile.
 */
@Directive({ selector: 'p-button[loading]' })
export class BusyFocus {
  readonly loading = input(false);

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const injector = inject(Injector);
    let was = false;
    effect(() => {
      const busy = this.loading();
      if (was && !busy) {
        afterNextRender(() => {
          if (focusLost()) host.querySelector('button')?.focus();
        }, { injector });
      }
      was = busy;
    });
  }
}
