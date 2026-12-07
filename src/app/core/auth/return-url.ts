/** Routes that make no sense as a place to come back to after logging in. */
const AUTH_PATHS = /^\/(login|registro)(?:[/?#]|$)/;

/**
 * Returns `url` only when it is a same-app relative path (open-redirect protection):
 * it must start with a single `/`, carry no scheme, backslash or control character, and must not
 * point to the login/register screens. Otherwise returns null.
 */
export function safeReturnUrl(url: string | null | undefined): string | null {
  if (!url || !url.startsWith('/') || url.startsWith('//')) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f]/.test(url)) return null;
  if (AUTH_PATHS.test(url)) return null;
  return url;
}

/**
 * `/login`, with `?returnUrl=` when there is a safe route to come back to. Built as a string (and
 * used with `parseUrl` / `navigateByUrl`) so the initial bundle does not pull in `createUrlTree`.
 */
export function loginUrl(returnUrl: string | null): string {
  return returnUrl ? `/login?returnUrl=${encodeURIComponent(returnUrl)}` : '/login';
}
