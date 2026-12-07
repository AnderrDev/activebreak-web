import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { TokenStorage } from '../../auth/token-storage';
import { isPublicRoute } from '../public-routes';

/** Adds `Authorization: Bearer <token>` except on `POST /login`, `POST /users` and `/health`. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = inject(TokenStorage).read();
  if (!token || isPublicRoute(req.method, req.url)) return next(req);
  return next(req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }));
};
