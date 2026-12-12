import { HttpBackend, HttpClient, HttpXhrBackend } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { SessionTokenStorage, TokenStorage } from '@core/auth/token-storage';
import { GlobalErrorHandler } from '@core/error/global-error-handler';
import { ConfirmDialog, NgbConfirmDialog } from '@core/feedback/confirm-dialog';
import { API_URL } from '@core/http/api-url';
import {
  BrowserReminderScheduler,
  ReminderScheduler,
} from '@core/notifications/reminder-scheduler';
import { Clock, SystemClock } from '@core/time/clock';
import { ApiError } from '@shared/models';
import { appConfig } from './app.config';

describe('appConfig (FE-01 CA3/CA4 wiring)', () => {
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [...appConfig.providers, provideHttpClientTesting()],
    });
  });

  afterEach(() => sessionStorage.clear());

  it('binds every port to its implementation', () => {
    expect(TestBed.inject(TokenStorage)).toBeInstanceOf(SessionTokenStorage);
    expect(TestBed.inject(Clock)).toBeInstanceOf(SystemClock);
    expect(TestBed.inject(ConfirmDialog)).toBeInstanceOf(NgbConfirmDialog);
    expect(TestBed.inject(ReminderScheduler)).toBeInstanceOf(BrowserReminderScheduler);
    expect(TestBed.inject(ErrorHandler)).toBeInstanceOf(GlobalErrorHandler);
    expect(TestBed.inject(API_URL)).toBe('/api');
  });

  it('runs apiUrl, auth and error interceptors on every request', async () => {
    TestBed.inject(TokenStorage).save('a.b.c');
    const http = TestBed.inject(HttpClient);
    const controller = TestBed.inject(HttpTestingController);

    const failing = firstValueFrom(http.get('/active-breaks')).catch((error: unknown) => error);
    const request = controller.expectOne('/api/active-breaks');
    expect(request.request.headers.get('Authorization')).toBe('Bearer a.b.c');
    request.flush(
      { success: false, message: 'Pausa no encontrada', errors: [] },
      { status: 404, statusText: 'Not Found' },
    );
    const error = (await failing) as ApiError;
    expect(error.status).toBe(404);
    expect(error.message).toBe('Pausa no encontrada');
  });

  it('does not send the token to POST /login', () => {
    TestBed.inject(TokenStorage).save('a.b.c');
    const http = TestBed.inject(HttpClient);
    const controller = TestBed.inject(HttpTestingController);

    http.post('/login', { email: 'a@b.co', password: 'x' }).subscribe({ error: () => undefined });
    const request = controller.expectOne('/api/login');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush(null, { status: 401, statusText: 'Unauthorized' });
  });
});

describe('appConfig HTTP backend', () => {
  it('uses XHR (not fetch) so uploads report progress', () => {
    // No provideHttpClientTesting() here: it would replace the real backend.
    TestBed.configureTestingModule({ providers: [...appConfig.providers] });
    expect(TestBed.inject(HttpBackend)).toBeInstanceOf(HttpXhrBackend);
  });
});
