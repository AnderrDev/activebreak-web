import { HttpErrorResponse } from '@angular/common/http';
import { GENERIC_ERROR_MESSAGE } from '@shared/models';
import { OFFLINE_MESSAGE, SERVER_ERROR_MESSAGE, toApiError } from './api-error';

describe('toApiError', () => {
  it('reads message and errors from an API body', () => {
    const response = new HttpErrorResponse({
      status: 400,
      error: { success: false, message: 'Datos inválidos', errors: ['a', 'b'] },
    });
    expect(toApiError(response)).toEqual({
      status: 400,
      message: 'Datos inválidos',
      errors: ['a', 'b'],
    });
  });

  it('defaults errors to [] when the API body omits them', () => {
    const response = new HttpErrorResponse({
      status: 409,
      error: { success: false, message: 'Ya existe' },
    });
    expect(toApiError(response)).toEqual({ status: 409, message: 'Ya existe', errors: [] });
  });

  it('uses a generic message for a body that is not in the API format', () => {
    const response = new HttpErrorResponse({ status: 404, error: '<html></html>' });
    expect(toApiError(response)).toEqual({
      status: 404,
      message: GENERIC_ERROR_MESSAGE,
      errors: [],
    });
  });

  it('treats the service worker 504 (no API body) as offline, but keeps an API 504', () => {
    const offline = new HttpErrorResponse({ status: 504, statusText: 'Gateway Timeout' });
    expect(toApiError(offline)).toEqual({ status: 0, message: OFFLINE_MESSAGE, errors: [] });
    const api = new HttpErrorResponse({
      status: 504,
      error: { success: false, message: 'Tiempo agotado', errors: [] },
    });
    expect(toApiError(api).status).toBe(504);
  });

  it('uses the server message for a 5xx without API body', () => {
    const response = new HttpErrorResponse({ status: 502, error: null });
    expect(toApiError(response)).toEqual({
      status: 502,
      message: SERVER_ERROR_MESSAGE,
      errors: [],
    });
  });

  it('maps status 0 to the offline message', () => {
    const response = new HttpErrorResponse({ status: 0, error: new ProgressEvent('error') });
    expect(toApiError(response)).toEqual({ status: 0, message: OFFLINE_MESSAGE, errors: [] });
  });

  it('returns an ApiError untouched and wraps unknown values', () => {
    const apiError = { status: 429, message: 'Demasiados intentos', errors: [] };
    expect(toApiError(apiError)).toBe(apiError);
    expect(toApiError(new Error('boom'))).toEqual({
      status: 500,
      message: GENERIC_ERROR_MESSAGE,
      errors: [],
    });
  });
});
