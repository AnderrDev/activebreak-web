import { FormControl, FormGroup } from '@angular/forms';
import { applyServerErrors } from './apply-server-errors';

function build() {
  return new FormGroup({
    email: new FormControl('', { nonNullable: true }),
    password: new FormControl('', { nonNullable: true }),
    name: new FormControl('', { nonNullable: true }),
  });
}

const matchers = { email: /correo/i, password: /contraseña/i, name: /nombre/i };

describe('applyServerErrors', () => {
  it('places each message in its control and returns null when all were placed', () => {
    const form = build();
    const rest = applyServerErrors(
      form,
      {
        status: 400,
        message: 'Datos inválidos',
        errors: ['El correo electrónico no es válido', 'La contraseña es muy corta'],
      },
      matchers,
    );
    expect(rest).toBeNull();
    expect(form.controls.email.errors).toEqual({ server: 'El correo electrónico no es válido' });
    expect(form.controls.password.errors).toEqual({ server: 'La contraseña es muy corta' });
    expect(form.controls.name.errors).toBeNull();
    expect(form.controls.email.touched).toBe(true);
  });

  it('returns the messages that match no control for the alert', () => {
    const form = build();
    const rest = applyServerErrors(
      form,
      { status: 400, message: 'Datos inválidos', errors: ['El correo ya existe', 'Rol inactivo'] },
      matchers,
    );
    expect(rest).toEqual({ status: 400, message: 'Datos inválidos', errors: ['Rol inactivo'] });
    expect(form.controls.email.hasError('server')).toBe(true);
  });

  it('matches a business-rule message (409) that comes in `message` with empty errors', () => {
    const form = build();
    const rest = applyServerErrors(
      form,
      { status: 409, message: 'El correo electrónico ya está registrado', errors: [] },
      matchers,
    );
    expect(rest).toBeNull();
    expect(form.controls.email.errors).toEqual({
      server: 'El correo electrónico ya está registrado',
    });
  });

  it('keeps the original error when nothing matches', () => {
    const form = build();
    const error = { status: 409, message: 'Ya tienes una meta activa', errors: [] };
    expect(applyServerErrors(form, error, matchers)).toBe(error);
  });

  it('joins several messages of the same control and keeps existing errors', () => {
    const form = build();
    form.controls.password.setErrors({ required: true });
    applyServerErrors(
      form,
      {
        status: 400,
        message: 'Datos inválidos',
        errors: ['La contraseña es corta', 'La contraseña necesita un número'],
      },
      matchers,
    );
    expect(form.controls.password.errors).toEqual({
      required: true,
      server: 'La contraseña es corta La contraseña necesita un número',
    });
  });

  it('clears the server error when the user edits the control', () => {
    const form = new FormGroup({ email: new FormControl('') });
    applyServerErrors(
      form,
      { status: 409, message: 'Correo repetido', errors: [] },
      { email: /correo/i },
    );
    expect(form.controls.email.hasError('server')).toBe(true);
    form.controls.email.setValue('otro@example.com');
    expect(form.controls.email.hasError('server')).toBe(false);
  });

  it('supports nested control paths', () => {
    const form = new FormGroup({ account: new FormGroup({ email: new FormControl('') }) });
    applyServerErrors(
      form,
      { status: 409, message: 'Correo repetido', errors: [] },
      { 'account.email': /correo/i },
    );
    expect(form.get('account.email')?.hasError('server')).toBe(true);
  });
});
