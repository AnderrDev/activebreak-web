import { DATE_PIPE_DEFAULT_OPTIONS, registerLocaleData } from '@angular/common';
import { provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';
import localeEsCo from '@angular/common/locales/es-CO';
import {
  ApplicationConfig,
  ErrorHandler,
  inject,
  Injector,
  isDevMode,
  LOCALE_ID,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import {
  PreloadAllModules,
  provideRouter,
  withComponentInputBinding,
  withPreloading,
  withViewTransitions,
} from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { SessionStore } from '@core/auth/session.store';
import { SessionTokenStorage, TokenStorage } from '@core/auth/token-storage';
import { GlobalErrorHandler } from '@core/error/global-error-handler';
import { ConfirmDialog, NgbConfirmDialog } from '@core/feedback/confirm-dialog';
import { API_URL } from '@core/http/api-url';
import { apiUrlInterceptor } from '@core/http/interceptors/api-url.interceptor';
import { authInterceptor } from '@core/http/interceptors/auth.interceptor';
import { errorInterceptor } from '@core/http/interceptors/error.interceptor';
import { UNAUTHORIZED_HANDLER } from '@core/http/unauthorized-handler';
import { NativeReminderScheduler } from '@core/notifications/native-reminder-scheduler';
import {
  BrowserReminderScheduler,
  ReminderScheduler,
} from '@core/notifications/reminder-scheduler';
import { provideNativeApp } from '@core/platform/native-app';
import { isNativePlatform, PlatformService } from '@core/platform/platform.service';
import { InstallPromptService } from '@core/pwa/install-prompt.service';
import { Clock, SystemClock } from '@core/time/clock';
import { environment } from '@env/environment';
import { routes } from './app.routes';

registerLocaleData(localeEsCo);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withViewTransitions(),
      withPreloading(PreloadAllModules),
    ),
    // withXhr(): since Angular 22 the default backend is fetch, which does not report upload
    // progress (admin video upload). XHR does.
    provideHttpClient(
      withXhr(),
      withInterceptors([apiUrlInterceptor, authInterceptor, errorInterceptor]),
    ),
    provideServiceWorker('ngsw-worker.js', {
      // The native app ships its own assets: no service worker inside Capacitor.
      enabled: !isDevMode() && !isNativePlatform(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
    { provide: API_URL, useValue: environment.apiUrl },
    { provide: LOCALE_ID, useValue: 'es-CO' },
    // The API stores dates in Bogotá time (UTC-5, no daylight saving).
    { provide: DATE_PIPE_DEFAULT_OPTIONS, useValue: { timezone: '-0500' } },
    // Ports → implementations.
    { provide: TokenStorage, useClass: SessionTokenStorage },
    { provide: Clock, useClass: SystemClock },
    { provide: ConfirmDialog, useClass: NgbConfirmDialog },
    {
      provide: ReminderScheduler,
      useFactory: () =>
        inject(PlatformService).isNative()
          ? new NativeReminderScheduler()
          : new BrowserReminderScheduler(),
    },
    { provide: ErrorHandler, useClass: GlobalErrorHandler },
    // A 401 on a protected route ends the session. The store is looked up on use, not here, so the
    // interceptor can run while SessionStore itself is still loading the user.
    {
      provide: UNAUTHORIZED_HANDLER,
      useFactory: () => {
        const injector = inject(Injector);
        return () => injector.get(SessionStore).expire();
      },
    },
    // `beforeinstallprompt` can fire before any screen exists, so listen from startup.
    provideAppInitializer(() => {
      inject(InstallPromptService);
    }),
    // Reminder notifications must work on every screen, not only after opening /recordatorios:
    // the scheduler follows the session (schedules on login, cancels on logout).
    provideAppInitializer(() => {
      inject(ReminderScheduler);
    }),
    // Native app only (status bar, splash, back button, back to foreground); no-op in a browser.
    provideNativeApp(),
  ],
};
