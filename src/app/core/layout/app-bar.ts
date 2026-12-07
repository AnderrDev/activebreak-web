import { ActivatedRouteSnapshot } from '@angular/router';

/**
 * Child-screen mode of the phone app bar (G1), declared in route data:
 * `data: { appBar: { back: '/pausas', title: 'Detalle de pausa' } }`.
 * Routes without `appBar` keep the root bar (brand on the left, avatar on the right).
 */
export interface AppBarConfig {
  /** Where the «Volver» chevron goes (a parent screen, never `history.back`, so deep links work). */
  readonly back: string;
  /** Screen title shown instead of the brand. */
  readonly title: string;
}

/** `appBar` of the deepest active route that declares one, or null on root screens. */
export function appBarOf(snapshot: ActivatedRouteSnapshot | null): AppBarConfig | null {
  let found: AppBarConfig | null = null;
  for (let route = snapshot; route; route = route.firstChild) {
    const config = route.data['appBar'] as AppBarConfig | undefined;
    if (config) found = config;
  }
  return found;
}
