import { DestroyRef, DOCUMENT, inject, Signal, signal } from '@angular/core';

/** Phones: below the Bootstrap `sm` breakpoint. Keep in step with `d-sm-*` in the templates. */
export const PHONE_QUERY = '(max-width: 575.98px)';

/**
 * True while the viewport is a phone (< 576 px). Admin pages use it to pick ONE presentation of
 * their form (bottom sheet on phones, inline card from 576 px up), so the form fields are never
 * rendered twice. Call it in an injection context. Without `matchMedia` (tests) it is false.
 */
export function injectIsPhone(): Signal<boolean> {
  const view = inject(DOCUMENT).defaultView;
  const query = view?.matchMedia?.(PHONE_QUERY);
  const isPhone = signal(query?.matches ?? false);
  if (query) {
    const onChange = (event: MediaQueryListEvent): void => isPhone.set(event.matches);
    query.addEventListener('change', onChange);
    inject(DestroyRef).onDestroy(() => query.removeEventListener('change', onChange));
  }
  return isPhone.asReadonly();
}
