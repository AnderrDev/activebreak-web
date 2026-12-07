import { GlobalErrorHandler } from './global-error-handler';

describe('GlobalErrorHandler', () => {
  it('logs unexpected errors', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const error = new Error('boom');
    new GlobalErrorHandler().handleError(error);
    expect(spy).toHaveBeenCalledWith(error);
    spy.mockRestore();
  });
});
