import { AuthPayload } from '@shared/models';

/**
 * Decodes the payload of a JWT without verifying the signature (the API does that).
 * Returns null when the token is malformed or does not have the expected claims.
 */
export function decodeJwt(token: string): AuthPayload | null {
  const part = token.split('.')[1];
  if (!part) return null;
  try {
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const bytes = Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
    const payload: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof payload !== 'object' || payload === null) return null;
    const { id, email, role, iat, exp } = payload as Record<string, unknown>;
    if (
      typeof id !== 'number' ||
      typeof email !== 'string' ||
      typeof role !== 'string' ||
      typeof exp !== 'number'
    ) {
      return null;
    }
    return { id, email, role, iat: typeof iat === 'number' ? iat : 0, exp };
  } catch {
    return null;
  }
}
