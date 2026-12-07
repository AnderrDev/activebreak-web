import { isPublicRoute, pathOf } from './public-routes';

describe('public routes', () => {
  it('pathOf strips origin, query and hash', () => {
    expect(pathOf('https://x.test/api/goals?a=1#b')).toBe('/api/goals');
    expect(pathOf('/api/goals?a=1')).toBe('/api/goals');
  });

  it('flags only POST /login, POST /users and GET /health', () => {
    expect(isPublicRoute('POST', '/api/login')).toBe(true);
    expect(isPublicRoute('POST', '/api/users')).toBe(true);
    expect(isPublicRoute('GET', '/api/health')).toBe(true);
    expect(isPublicRoute('GET', '/api/users')).toBe(false);
    expect(isPublicRoute('POST', '/api/users/3')).toBe(false);
    expect(isPublicRoute('POST', '/api/goals')).toBe(false);
  });
});
