import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiSuccess, LoginRequest, LoginResponse, RegisterRequest, User } from '@shared/models';
import { ownErrorState } from '@shared/utils/skip-error-toast';

/** HTTP only: `POST /login` and `POST /users` (public routes, no token is sent). */
@Injectable({ providedIn: 'root' })
export class AuthApi {
  readonly #http = inject(HttpClient);

  /** Resolves with the JWT. */
  login(credentials: LoginRequest): Observable<string> {
    return this.#http
      .post<ApiSuccess<LoginResponse>>('/login', credentials, { context: ownErrorState() })
      .pipe(map((response) => response.data.token));
  }

  /** Always creates a user with the `user` role; only the four fields below are accepted. */
  register(request: RegisterRequest): Observable<User> {
    return this.#http
      .post<ApiSuccess<User>>('/users', request, { context: ownErrorState() })
      .pipe(map((response) => response.data));
  }
}
