import { EnvironmentProviders, inject, Injector, provideAppInitializer } from '@angular/core';
import { PlatformService } from './platform.service';

/**
 * Starts everything that only exists in the Android / iOS app (FE-26): status bar and splash,
 * back button and the «back to foreground» refresh. In a browser it does nothing.
 * The native code (and the Capacitor plugins it uses) lives in `native-bootstrap`, loaded only
 * inside the app, so it stays out of the initial bundle of the web version.
 */
export function provideNativeApp(): EnvironmentProviders {
  return provideAppInitializer(() => {
    if (!inject(PlatformService).isNative()) return;
    const injector = inject(Injector);
    // Not awaited: the plugins must not delay the first render.
    void import('./native-bootstrap').then(({ startNativeApp }) => startNativeApp(injector));
  });
}
