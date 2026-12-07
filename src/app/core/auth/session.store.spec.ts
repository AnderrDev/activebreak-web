import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ApiError, User } from '@shared/models';
import { API_URL } from '../http/api-url';
import { apiUrlInterceptor } from '../http/interceptors/api-url.interceptor';
import { Clock, FixedClock } from '../time/clock';
import { fakeJwt } from './fake-jwt';
import { SessionStore } from './session.store';
import { MemoryTokenStorage, TokenStorage } from './token-storage';

const NOW = new Date('2026-12-05T15:00:00Z');
const nowSeconds = NOW.getTime() / 1000;

const ana: User = {
  id: 3,
  name: 'Ana Torres',
  email: 'ana@example.com',
  roleId: 1,
  role: 'user',
  healthLevel: 'medium',
  active: true,
};

function setup(stored: string | null = null) {
  const storage = new MemoryTokenStorage(stored);
  const clock = new FixedClock(NOW);
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withInterceptors([apiUrlInterceptor])),
      provideHttpClientTesting(),
      { provide: API_URL, useValue: '/api' },
      { provide: TokenStorage, useValue: storage },
      { provide: Clock, useValue: clock },
    ],
  });
  const router = TestBed.inject(Router);
  const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  const http = TestBed.inject(HttpTestingController);
  const store = TestBed.inject(SessionStore);
  return { store, storage, clock, http, navigate, router };
}

describe('SessionStore', () => {
  beforeEach(() => vi.useFakeTimers());

  afterEach(() => {
    vi.useRealTimers();
    TestBed.inject(HttpTestingController).verify();
  });

  it('starts without session when there is no token', () => {
    const { store } = setup();
    expect(store.payload()).toBeNull();
    expect(store.isAuthenticated()).toBe(false);
    expect(store.isAdmin()).toBe(false);
    expect(store.userId()).toBeNull();
    expect(store.user()).toBeNull();
  });

  it('login saves the token, exposes the payload and loads GET /users/:id', async () => {
    const { store, storage, http } = setup();
    const token = fakeJwt({ id: 3, role: 'user', exp: nowSeconds + 3600 });

    const done = store.login({ email: 'ana@example.com', password: 'Secreta123' });
    const login = http.expectOne('/api/login');
    expect(login.request.body).toEqual({ email: 'ana@example.com', password: 'Secreta123' });
    login.flush({ success: true, message: 'ok', data: { token } });
    await vi.waitFor(() =>
      http.expectOne('/api/users/3').flush({ success: true, message: 'ok', data: ana }),
    );
    await done;

    expect(storage.read()).toBe(token);
    expect(store.isAuthenticated()).toBe(true);
    expect(store.userId()).toBe(3);
    expect(store.isAdmin()).toBe(false);
    expect(store.user()).toEqual(ana);
  });

  it('isAdmin is true only for the admin role', async () => {
    const { store, http } = setup();
    const done = store.login({ email: 'a@example.com', password: 'Secreta123' });
    http.expectOne('/api/login').flush({
      success: true,
      message: 'ok',
      data: { token: fakeJwt({ id: 1, role: 'admin', exp: nowSeconds + 60 }) },
    });
    await vi.waitFor(() =>
      http
        .expectOne('/api/users/1')
        .flush({ success: true, message: 'ok', data: { ...ana, id: 1, role: 'admin' } }),
    );
    await done;
    expect(store.isAdmin()).toBe(true);
  });

  it('login rejects with the ApiError and keeps no session', async () => {
    const { store, storage, http } = setup();
    const done = store.login({ email: 'a@example.com', password: 'x' });
    http
      .expectOne('/api/login')
      .flush(
        { success: false, message: 'Credenciales inválidas', errors: [] },
        { status: 401, statusText: 'Unauthorized' },
      );
    await expect(done).rejects.toMatchObject({ status: 401 } satisfies Partial<ApiError>);
    expect(store.isAuthenticated()).toBe(false);
    expect(storage.read()).toBeNull();
  });

  it('restores a live token from storage and loads the user', async () => {
    const token = fakeJwt({ id: 3, exp: nowSeconds + 600 });
    const { store, http } = setup(token);
    expect(store.isAuthenticated()).toBe(true);
    http.expectOne('/api/users/3').flush({ success: true, message: 'ok', data: ana });
    await vi.waitFor(() => expect(store.user()).toEqual(ana));
  });

  it('drops an expired token found in storage: payload is null', () => {
    const { store, storage, http } = setup(fakeJwt({ exp: nowSeconds - 1 }));
    expect(store.payload()).toBeNull();
    expect(store.isAuthenticated()).toBe(false);
    expect(storage.read()).toBeNull();
    http.expectNone('/api/users/3');
  });

  it('expires the session when exp is reached and goes to /login with the route to return to', () => {
    const { store, storage, http, navigate, router, clock } = setup(
      fakeJwt({ id: 3, exp: nowSeconds + 60 }),
    );
    http.expectOne('/api/users/3').flush({ success: true, message: 'ok', data: ana });
    vi.spyOn(router, 'url', 'get').mockReturnValue('/metas');

    clock.set(new Date(NOW.getTime() + 59_000));
    vi.advanceTimersByTime(59_000);
    expect(store.isAuthenticated()).toBe(true);
    clock.set(new Date(NOW.getTime() + 60_000));
    vi.advanceTimersByTime(1_000);

    expect(store.isAuthenticated()).toBe(false);
    expect(store.user()).toBeNull();
    expect(storage.read()).toBeNull();
    expect(navigate).toHaveBeenCalledWith('/login?returnUrl=%2Fmetas');
  });

  it('expire() without a return URL when the user is already on /login', () => {
    const { store, http, navigate, router } = setup(fakeJwt({ id: 3, exp: nowSeconds + 60 }));
    http.expectOne('/api/users/3').flush({ success: true, message: 'ok', data: ana });
    vi.spyOn(router, 'url', 'get').mockReturnValue('/login');
    store.expire();
    expect(navigate).toHaveBeenCalledWith('/login');
  });

  it('expire() does nothing without a session', () => {
    const { store, navigate } = setup();
    store.expire();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('logout clears the session and goes to /login', () => {
    const { store, storage, http, navigate } = setup(fakeJwt({ id: 3, exp: nowSeconds + 600 }));
    http.expectOne('/api/users/3').flush({ success: true, message: 'ok', data: ana });
    store.logout();
    expect(store.isAuthenticated()).toBe(false);
    expect(storage.read()).toBeNull();
    expect(navigate).toHaveBeenCalledWith('/login');
    // The timer is gone: nothing else happens at exp.
    navigate.mockClear();
    vi.advanceTimersByTime(700_000);
    expect(navigate).not.toHaveBeenCalled();
  });

  describe('resume() (native app back in the foreground)', () => {
    it('does nothing without a session', () => {
      const { store, http, navigate } = setup();
      store.resume();
      http.expectNone('/api/users/3');
      expect(navigate).not.toHaveBeenCalled();
    });

    it('reloads the user while the token is still valid', async () => {
      const { store, http } = setup(fakeJwt({ id: 3, exp: nowSeconds + 600 }));
      http.expectOne('/api/users/3').flush({ success: true, message: 'ok', data: ana });
      store.resume();
      http
        .expectOne('/api/users/3')
        .flush({ success: true, message: 'ok', data: { ...ana, name: 'Ana Mora' } });
      await vi.advanceTimersByTimeAsync(0);
      expect(store.user()?.name).toBe('Ana Mora');
      expect(store.isAuthenticated()).toBe(true);
    });

    it('ends the session when exp passed while the app slept', () => {
      const { store, storage, http, navigate, router, clock } = setup(
        fakeJwt({ id: 3, exp: nowSeconds + 60 }),
      );
      http.expectOne('/api/users/3').flush({ success: true, message: 'ok', data: ana });
      vi.spyOn(router, 'url', 'get').mockReturnValue('/metas');
      // Timers did not run in the background: only the clock moved.
      clock.set(new Date(NOW.getTime() + 120_000));

      store.resume();

      expect(store.isAuthenticated()).toBe(false);
      expect(storage.read()).toBeNull();
      expect(navigate).toHaveBeenCalledWith('/login?returnUrl=%2Fmetas');
      http.expectNone('/api/users/3');
    });
  });
});
