/** Path of a request URL without origin, query string or hash. */
export function pathOf(url: string): string {
  const withoutOrigin = url.replace(/^[a-z][a-z\d+.-]*:\/\/[^/]+/i, '');
  return withoutOrigin.split(/[?#]/)[0] ?? '';
}

/**
 * Routes that never carry the token: `POST /login`, `POST /users` (register) and `GET /health`.
 * Matches by the final path segment so it works with any `API_URL` prefix.
 */
export function isPublicRoute(method: string, url: string): boolean {
  const path = pathOf(url).replace(/\/+$/, '');
  if (method === 'POST' && (path.endsWith('/login') || path.endsWith('/users'))) return true;
  return method === 'GET' && path.endsWith('/health');
}
