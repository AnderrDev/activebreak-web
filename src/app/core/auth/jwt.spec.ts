import { decodeJwt } from './jwt';

function encode(payload: object): string {
  const json = JSON.stringify(payload);
  const base64 = btoa(String.fromCharCode(...new TextEncoder().encode(json)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `header.${base64}.signature`;
}

describe('decodeJwt', () => {
  it('decodes a valid payload', () => {
    const payload = { id: 3, email: 'ana@example.com', role: 'admin', iat: 100, exp: 200 };
    expect(decodeJwt(encode(payload))).toEqual(payload);
  });

  it('handles non-ASCII characters', () => {
    const payload = { id: 1, email: 'añ@example.com', role: 'user', iat: 1, exp: 2 };
    expect(decodeJwt(encode(payload))?.email).toBe('añ@example.com');
  });

  it('returns null for malformed tokens or missing claims', () => {
    expect(decodeJwt('')).toBeNull();
    expect(decodeJwt('abc')).toBeNull();
    expect(decodeJwt('a.###.c')).toBeNull();
    expect(decodeJwt(encode({ id: 'x', email: 'a', role: 'user', exp: 1 }))).toBeNull();
    expect(decodeJwt(encode({ id: 1, email: 'a', role: 'user' }))).toBeNull();
  });
});
