import { AuthPayload } from '@shared/models';

/** Test helper: an unsigned JWT with the given claims (the app never verifies the signature). */
export function fakeJwt(claims: Partial<AuthPayload> & { exp: number }): string {
  const payload: AuthPayload = { id: 3, email: 'ana@example.com', role: 'user', iat: 0, ...claims };
  const base64 = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(payload))))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `header.${base64}.signature`;
}
