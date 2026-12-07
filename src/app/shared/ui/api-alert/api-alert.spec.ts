import { TestBed } from '@angular/core/testing';
import { ApiError } from '../../models';
import { AlertVariant, ApiAlert } from './api-alert';

function render(error: ApiError | null, variant?: AlertVariant): HTMLElement {
  const fixture = TestBed.createComponent(ApiAlert);
  fixture.componentRef.setInput('error', error);
  if (variant) fixture.componentRef.setInput('variant', variant);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('ApiAlert', () => {
  it('renders nothing but keeps a polite live region when there is no error', () => {
    const element = render(null);
    expect(element.querySelector('.alert')).toBeNull();
    expect(element.querySelector('[aria-live=polite]')).not.toBeNull();
  });

  it('lists errors[] when there are any', () => {
    const element = render({
      status: 400,
      message: 'Datos inválidos',
      errors: ['La duración debe estar entre 1 y 30 minutos', 'La intensidad no es válida'],
    });
    const items = Array.from(element.querySelectorAll('li')).map((li) => li.textContent);
    expect(items).toEqual([
      'La duración debe estar entre 1 y 30 minutos',
      'La intensidad no es válida',
    ]);
    expect(element.textContent).not.toContain('Datos inválidos');
    expect(element.querySelector('.alert')?.classList).toContain('alert-danger');
    expect(element.querySelector('.alert')?.getAttribute('role')).toBe('alert');
  });

  it('shows message when errors is empty', () => {
    const element = render({ status: 401, message: 'Credenciales inválidas', errors: [] });
    expect(element.querySelector('li')).toBeNull();
    expect(element.textContent).toContain('Credenciales inválidas');
  });

  it('is yellow for 409 and 429, red otherwise', () => {
    const warning = (status: number) =>
      render({ status, message: 'x', errors: [] })
        .querySelector('.alert')
        ?.classList.contains('alert-warning');
    expect(warning(409)).toBe(true);
    expect(warning(429)).toBe(true);
    expect(warning(401)).toBe(false);
    expect(warning(500)).toBe(false);
  });

  it('lets the parent force a variant', () => {
    const element = render({ status: 404, message: 'x', errors: [] }, 'warning');
    expect(element.querySelector('.alert')?.classList).toContain('alert-warning');
    expect(element.querySelector('.bi-exclamation-triangle')).not.toBeNull();
  });
});
