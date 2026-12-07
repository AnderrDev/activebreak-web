import { inject, Injector, runInInjectionContext } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SessionStore } from '../auth/session.store';
import { AppLifecycle } from './app-lifecycle.service';
import { BackButtonService } from './back-button.service';
import { NativeChrome } from './native-chrome.service';

/**
 * Wires the native services (loaded lazily by `provideNativeApp`): the session is refreshed every
 * time the app returns to the foreground.
 */
export function startNativeApp(injector: Injector): void {
  runInInjectionContext(injector, () => {
    const lifecycle = inject(AppLifecycle);
    const session = inject(SessionStore);
    lifecycle.resumed.pipe(takeUntilDestroyed()).subscribe(() => session.resume());
    void lifecycle.start();
    void inject(BackButtonService).start();
    void inject(NativeChrome).start();
  });
}
