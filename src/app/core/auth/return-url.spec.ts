import { safeReturnUrl } from './return-url';

describe('safeReturnUrl', () => {
  it('accepts same-app relative paths with query string', () => {
    expect(safeReturnUrl('/metas')).toBe('/metas');
    expect(safeReturnUrl('/pausas/3/en-curso?x=1')).toBe('/pausas/3/en-curso?x=1');
  });

  it('rejects empty values, absolute URLs and protocol-relative URLs', () => {
    expect(safeReturnUrl(null)).toBeNull();
    expect(safeReturnUrl(undefined)).toBeNull();
    expect(safeReturnUrl('')).toBeNull();
    expect(safeReturnUrl('metas')).toBeNull();
    expect(safeReturnUrl('https://evil.example')).toBeNull();
    expect(safeReturnUrl('//evil.example')).toBeNull();
    expect(safeReturnUrl('/\\evil.example')).toBeNull();
    expect(safeReturnUrl('javascript:alert(1)')).toBeNull();
  });

  it('rejects the login and register screens', () => {
    expect(safeReturnUrl('/login')).toBeNull();
    expect(safeReturnUrl('/login?returnUrl=%2Fmetas')).toBeNull();
    expect(safeReturnUrl('/registro')).toBeNull();
    expect(safeReturnUrl('/loginx')).toBe('/loginx');
  });
});
