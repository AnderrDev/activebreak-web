import { App } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar } from '@capacitor/status-bar';
import { InjectionToken } from '@angular/core';

/**
 * The Capacitor plugins as injection tokens. The services of `core/platform` ask for these, so
 * tests provide fakes instead of mocking modules. Outside the native app the plugins do nothing
 * useful, so the services only touch them after checking `PlatformService.isNative()`.
 */
export const APP_PLUGIN = new InjectionToken<Pick<typeof App, 'addListener' | 'exitApp'>>(
  'Capacitor App plugin',
  { providedIn: 'root', factory: () => App },
);

export const STATUS_BAR_PLUGIN = new InjectionToken<
  Pick<typeof StatusBar, 'setStyle' | 'setBackgroundColor' | 'hide' | 'show'>
>('Capacitor StatusBar plugin', { providedIn: 'root', factory: () => StatusBar });

export const SPLASH_SCREEN_PLUGIN = new InjectionToken<Pick<typeof SplashScreen, 'hide'>>(
  'Capacitor SplashScreen plugin',
  { providedIn: 'root', factory: () => SplashScreen },
);
