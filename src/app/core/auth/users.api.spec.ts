import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { User } from '@shared/models';
import { API_URL } from '../http/api-url';
import { apiUrlInterceptor } from '../http/interceptors/api-url.interceptor';
import { UsersApi } from './users.api';

const user: User = {
  id: 3,
  name: 'Ana Torres',
  email: 'ana@example.com',
  roleId: 1,
  role: 'user',
  healthLevel: 'low',
  active: true,
};

describe('UsersApi', () => {
  let api: UsersApi;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiUrlInterceptor])),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: '/api' },
      ],
    });
    api = TestBed.inject(UsersApi);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('GET /users/:id unwraps data', () => {
    let result: User | undefined;
    api.get(3).subscribe((value) => (result = value));
    const request = controller.expectOne('/api/users/3');
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, message: 'ok', data: user });
    expect(result).toEqual(user);
  });

  it('PUT /users/:id sends only the given changes', () => {
    let result: User | undefined;
    api.update(3, { name: 'Ana María' }).subscribe((value) => (result = value));
    const request = controller.expectOne('/api/users/3');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ name: 'Ana María' });
    request.flush({ success: true, message: 'ok', data: { ...user, name: 'Ana María' } });
    expect(result?.name).toBe('Ana María');
  });

  it('DELETE /users/:id resolves with no value', () => {
    let done = false;
    api.delete(3).subscribe(() => (done = true));
    const request = controller.expectOne('/api/users/3');
    expect(request.request.method).toBe('DELETE');
    request.flush({ success: true, message: 'ok', data: null });
    expect(done).toBe(true);
  });
});
