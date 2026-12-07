import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { API_URL } from '../api-url';

/** Prepends `API_URL` to relative routes: `/goals` → `/api/goals`. Absolute URLs pass through. */
export const apiUrlInterceptor: HttpInterceptorFn = (req, next) => {
  const base = inject(API_URL).replace(/\/+$/, '');
  const isRelative = req.url.startsWith('/') && !req.url.startsWith('//');
  const alreadyPrefixed = req.url === base || req.url.startsWith(`${base}/`);
  if (!isRelative || alreadyPrefixed) return next(req);
  return next(req.clone({ url: `${base}${req.url}` }));
};
