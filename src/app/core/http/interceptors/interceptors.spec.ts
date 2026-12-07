import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiError } from '@shared/models';
import { ownErrorState } from '@shared/utils/skip-error-toast';
import { MemoryTokenStorage, TokenStorage } from '../../auth/token-storage';
import { ToastService } from '../../feedback/toast.service';
import { API_URL } from '../api-url';
import { NetworkStatus } from '../network-status';
import { UNAUTHORIZED_HANDLER } from '../unauthorized-handler';
import { apiUrlInterceptor } from './api-url.interceptor';
import { authInterceptor } from './auth.interceptor';
import { errorInterceptor } from './error.interceptor';

function setup(token: string | null, onUnauthorized = vi.fn()) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withInterceptors([apiUrlInterceptor, authInterceptor, errorInterceptor])),
      provideHttpClientTesting(),
      { provide: API_URL, useValue: '/api' },
      { provide: TokenStorage, useValue: new MemoryTokenStorage(token) },
      { provide: UNAUTHORIZED_HANDLER, useValue: onUnauthorized },
    ],
  });
  return {
    http: TestBed.inject(HttpClient),
    controller: TestBed.inject(HttpTestingController),
    toasts: TestBed.inject(ToastService),
    network: TestBed.inject(NetworkStatus),
    onUnauthorized,
  };
}

function capture(request: Promise<unknown>): Promise<ApiError> {
  return request.then(
    () => {
      throw new Error('expected the request to fail');
    },
    (error: ApiError) => error,
  );
}

describe('apiUrlInterceptor', () => {
  it('prepends API_URL to relative routes', () => {
    const { http, controller } = setup(null);
    http.get('/goals/user/3').subscribe();
    controller.expectOne('/api/goals/user/3').flush({});
    controller.verify();
  });

  it('keeps absolute URLs and already prefixed routes', () => {
    const { http, controller } = setup(null);
    http.get('https://cdn.example.com/video.mp4').subscribe();
    http.get('/api/health').subscribe();
    controller.expectOne('https://cdn.example.com/video.mp4').flush({});
    controller.expectOne('/api/health').flush({});
    controller.verify();
  });
});

describe('authInterceptor', () => {
  it('adds the Bearer token to protected routes', () => {
    const { http, controller } = setup('abc');
    http.get('/goals').subscribe();
    const request = controller.expectOne('/api/goals');
    expect(request.request.headers.get('Authorization')).toBe('Bearer abc');
    request.flush({});
  });

  it('does not send the token to POST /login nor POST /users', () => {
    const { http, controller } = setup('abc');
    http.post('/login', {}).subscribe();
    http.post('/users', {}).subscribe();
    expect(controller.expectOne('/api/login').request.headers.has('Authorization')).toBe(false);
    expect(controller.expectOne('/api/users').request.headers.has('Authorization')).toBe(false);
  });

  it('still sends the token to GET /users, PUT /users/:id and /users/email', () => {
    const { http, controller } = setup('abc');
    http.get('/users').subscribe();
    http.put('/users/3', {}).subscribe();
    http.get('/users/email/a@b.co').subscribe();
    expect(controller.expectOne('/api/users').request.headers.get('Authorization')).toBe(
      'Bearer abc',
    );
    expect(controller.expectOne('/api/users/3').request.headers.get('Authorization')).toBe(
      'Bearer abc',
    );
    expect(
      controller.expectOne('/api/users/email/a@b.co').request.headers.get('Authorization'),
    ).toBe('Bearer abc');
  });

  it('does not send the token to GET /health', () => {
    const { http, controller } = setup('abc');
    http.get('/health').subscribe();
    expect(controller.expectOne('/api/health').request.headers.has('Authorization')).toBe(false);
  });

  it('sends no header when there is no token', () => {
    const { http, controller } = setup(null);
    http.get('/goals').subscribe();
    expect(controller.expectOne('/api/goals').request.headers.has('Authorization')).toBe(false);
  });
});

describe('errorInterceptor', () => {
  it('turns an API failure body into ApiError with message and errors', async () => {
    const { http, controller } = setup('abc');
    const result = capture(
      new Promise((resolve, reject) =>
        http.post('/goals', {}).subscribe({ next: resolve, error: reject }),
      ),
    );
    controller
      .expectOne('/api/goals')
      .flush(
        { success: false, message: 'Datos inválidos', errors: ['targetBreaks es obligatorio'] },
        { status: 400, statusText: 'Bad Request' },
      );
    expect(await result).toEqual({
      status: 400,
      message: 'Datos inválidos',
      errors: ['targetBreaks es obligatorio'],
    });
  });

  it('uses a generic Spanish message when the body is not in the API format', async () => {
    const { http, controller } = setup('abc');
    const result = capture(
      new Promise((resolve, reject) =>
        http.get('/goals').subscribe({ next: resolve, error: reject }),
      ),
    );
    controller.expectOne('/api/goals').flush('<html>Bad gateway</html>', {
      status: 404,
      statusText: 'Not Found',
    });
    const error = await result;
    expect(error.status).toBe(404);
    expect(error.errors).toEqual([]);
    expect(error.message).toMatch(/error inesperado/i);
  });

  it('maps status 0 to an offline ApiError and marks the network offline', async () => {
    const { http, controller, network } = setup('abc');
    const result = capture(
      new Promise((resolve, reject) =>
        http.get('/goals').subscribe({ next: resolve, error: reject }),
      ),
    );
    controller.expectOne('/api/goals').error(new ProgressEvent('error'), { status: 0 });
    const error = await result;
    expect(error.status).toBe(0);
    expect(error.message).toMatch(/conectar/i);
    expect(network.offline()).toBe(true);
  });

  it('a service worker 504 while offline marks offline and shows no toast', async () => {
    const { http, controller, network } = setup('abc');
    const toasts = TestBed.inject(ToastService);
    const result = capture(
      new Promise((resolve, reject) =>
        http.post('/goals', {}).subscribe({ next: resolve, error: reject }),
      ),
    );
    controller.expectOne('/api/goals').flush(null, { status: 504, statusText: 'Gateway Timeout' });
    const error = await result;
    expect(error.status).toBe(0);
    expect(network.offline()).toBe(true);
    expect(toasts.toasts()).toEqual([]);
  });

  it('marks the network online again after a successful response', () => {
    const { http, controller, network } = setup('abc');
    network.markOffline();
    http.get('/goals').subscribe();
    controller.expectOne('/api/goals').flush({ success: true, message: 'ok', data: [] });
    expect(network.offline()).toBe(false);
  });

  it('calls the unauthorized handler on a 401 from a protected route', async () => {
    const { http, controller, onUnauthorized } = setup('abc');
    const result = capture(
      new Promise((resolve, reject) =>
        http.get('/goals').subscribe({ next: resolve, error: reject }),
      ),
    );
    controller
      .expectOne('/api/goals')
      .flush(
        { success: false, message: 'Token inválido', errors: [] },
        { status: 401, statusText: '' },
      );
    await result;
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(onUnauthorized.mock.calls[0][0].status).toBe(401);
  });

  it('does not call the unauthorized handler on a 401 from POST /login', async () => {
    const { http, controller, onUnauthorized } = setup(null);
    const result = capture(
      new Promise((resolve, reject) =>
        http.post('/login', {}).subscribe({ next: resolve, error: reject }),
      ),
    );
    controller
      .expectOne('/api/login')
      .flush(
        { success: false, message: 'Credenciales inválidas', errors: [] },
        { status: 401, statusText: '' },
      );
    const error = await result;
    expect(error.message).toBe('Credenciales inválidas');
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('does not close the session on a 403 and shows no toast', async () => {
    const { http, controller, onUnauthorized, toasts } = setup('abc');
    const result = capture(
      new Promise((resolve, reject) =>
        http.get('/users').subscribe({ next: resolve, error: reject }),
      ),
    );
    controller
      .expectOne('/api/users')
      .flush(
        { success: false, message: 'Sin permiso', errors: [] },
        { status: 403, statusText: '' },
      );
    await result;
    expect(onUnauthorized).not.toHaveBeenCalled();
    expect(toasts.toasts()).toEqual([]);
  });

  it('shows a generic toast on a 500 but not on a 503', async () => {
    const { http, controller, toasts } = setup('abc');
    const first = capture(
      new Promise((resolve, reject) =>
        http.get('/goals').subscribe({ next: resolve, error: reject }),
      ),
    );
    controller
      .expectOne('/api/goals')
      .flush(
        { success: false, message: 'Error interno', errors: [] },
        { status: 500, statusText: '' },
      );
    await first;
    expect(toasts.toasts()).toHaveLength(1);
    expect(toasts.toasts()[0].kind).toBe('error');

    toasts.clear();
    const second = capture(
      new Promise((resolve, reject) =>
        http.get('/active-breaks/1/video').subscribe({ next: resolve, error: reject }),
      ),
    );
    controller
      .expectOne('/api/active-breaks/1/video')
      .flush(
        { success: false, message: 'Sin almacenamiento', errors: [] },
        { status: 503, statusText: '' },
      );
    await second;
    expect(toasts.toasts()).toEqual([]);
  });

  it('shows no toast on a 500 when the request owns its error state, but still returns the ApiError', async () => {
    const { http, controller, toasts } = setup('abc');
    const failure = capture(
      new Promise((resolve, reject) =>
        http
          .get('/goals', { context: ownErrorState() })
          .subscribe({ next: resolve, error: reject }),
      ),
    );
    controller
      .expectOne('/api/goals')
      .flush(
        { success: false, message: 'Error interno', errors: [] },
        { status: 500, statusText: '' },
      );
    expect(((await failure) as ApiError).status).toBe(500);
    expect(toasts.toasts()).toEqual([]);
  });
});
