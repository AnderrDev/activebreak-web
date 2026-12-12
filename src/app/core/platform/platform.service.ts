import { Capacitor } from '@capacitor/core';
import { Injectable } from '@angular/core';

export type AppPlatform = 'web' | 'android' | 'ios';

/** True when the app runs inside the Capacitor shell (Android or iOS), false in a browser. */
export function isNativePlatform(): boolean {
  return Capacitor.isNativePlatform();
}

/**
 * Single entry point to know where the app runs. Capacitor is only imported under `core/`;
 * features and the rest of the app ask this service (or `isNativePlatform()` at startup).
 */
@Injectable({ providedIn: 'root' })
export class PlatformService {
  /** True inside the Android or iOS app. */
  isNative(): boolean {
    return isNativePlatform();
  }

  /** `web` in a browser, `android` or `ios` in the native app. */
  platform(): AppPlatform {
    const name = Capacitor.getPlatform();
    return name === 'android' || name === 'ios' ? name : 'web';
  }
}
