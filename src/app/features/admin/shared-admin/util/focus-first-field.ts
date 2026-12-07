import { afterNextRender, ElementRef, inject, Injector } from '@angular/core';

/**
 * Returns a function that, after the next render, focuses the first enabled field of the form
 * dialog (`ab-bottom-sheet`) rendered inside the calling page. Call it in an injection context.
 */
export function injectFocusFirstField(): () => void {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const injector = inject(Injector);
  return () =>
    afterNextRender(
      () =>
        host
          .querySelector<HTMLElement>(
            '.ab-sheet-body :is(input, select, textarea):not([disabled]):not([type="hidden"]):not([role="switch"])',
          )
          ?.focus(),
      { injector },
    );
}
