import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { FieldControl } from './field-control';
import { errorMessage, FormField } from './form-field';

@Component({
  imports: [FormField, FieldControl, ReactiveFormsModule],
  template: `
    <form [formGroup]="form">
      <ab-form-field label="Correo electrónico" [hint]="hint" [control]="form.controls.email">
        <input abFieldControl class="form-control" formControlName="email" />
      </ab-form-field>
    </form>
  `,
})
class Host {
  hint: string | undefined = 'Usa tu correo del trabajo';
  readonly form = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
  });
}

describe('FormField', () => {
  function setup() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const input = element.querySelector('input') as HTMLInputElement;
    const control = fixture.componentInstance.form.controls.email;
    return { fixture, element, input, control };
  }

  it('links the label with the input and shows the hint', () => {
    const { element, input } = setup();
    expect(element.querySelector('label')?.getAttribute('for')).toBe(input.id);
    expect(input.id).toMatch(/^ab-field-\d+$/);
    expect(element.textContent).toContain('Correo electrónico');
    expect(element.querySelector('.form-text')?.textContent).toBe('Usa tu correo del trabajo');
    expect(input.getAttribute('aria-describedby')).toBe(element.querySelector('.form-text')?.id);
    expect(input.getAttribute('aria-invalid')).toBeNull();
    expect(input.classList).not.toContain('is-invalid');
  });

  it('does not show an error until the control is touched', () => {
    const { fixture, element, control } = setup();
    expect(control.invalid).toBe(true);
    fixture.detectChanges();
    expect(element.querySelector('.invalid-feedback')).toBeNull();
  });

  it('does not show an error on the blur of an untouched, empty field', () => {
    const { fixture, element, input } = setup();
    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(element.querySelector('.invalid-feedback')).toBeNull();
    expect(input.getAttribute('aria-invalid')).toBeNull();
  });

  it('shows the Spanish error after changing the value and leaving, linked with aria-describedby', () => {
    const { fixture, element, input } = setup();
    input.value = 'x';
    input.dispatchEvent(new Event('input'));
    input.value = '';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    const feedback = element.querySelector('.invalid-feedback') as HTMLElement;
    expect(feedback.textContent).toBe('Este campo es obligatorio.');
    expect(input.getAttribute('aria-describedby')).toBe(feedback.id);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.classList).toContain('is-invalid');
    expect(element.querySelector('.form-text')).toBeNull();
  });

  it('shows the errors after a submit attempt and clears them when fixed', () => {
    const { fixture, element, control } = setup();
    control.setValue('no-es-correo');
    fixture.componentInstance.form.markAllAsTouched();
    fixture.detectChanges();
    expect(element.querySelector('.invalid-feedback')).toBeNull();
    (element.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(element.querySelector('.invalid-feedback')?.textContent).toBe(
      'Escribe un correo electrónico válido.',
    );
    control.setValue('ana@example.com');
    fixture.detectChanges();
    expect(element.querySelector('.invalid-feedback')).toBeNull();
  });

  it('shows a server error set by applyServerErrors', () => {
    const { fixture, element, control } = setup();
    control.setValue('ana@example.com');
    control.setErrors({ server: 'El correo electrónico ya está registrado' });
    control.markAsTouched();
    fixture.detectChanges();
    expect(element.querySelector('.invalid-feedback')?.textContent).toBe(
      'El correo electrónico ya está registrado',
    );
    expect(element.querySelector('input')?.classList).toContain('is-invalid');
  });
});

describe('errorMessage', () => {
  it('prefers the custom message, then the server string, then Spanish defaults', () => {
    expect(errorMessage(null)).toBeNull();
    expect(errorMessage({ name: { message: 'Nombre inválido' } })).toBe('Nombre inválido');
    expect(errorMessage({ server: 'Ya existe' })).toBe('Ya existe');
    expect(errorMessage({ required: true })).toBe('Este campo es obligatorio.');
    expect(errorMessage({ minlength: { requiredLength: 5, actualLength: 2 } })).toBe(
      'Debe tener al menos 5 caracteres.',
    );
    expect(errorMessage({ maxlength: { requiredLength: 9, actualLength: 12 } })).toBe(
      'Debe tener como máximo 9 caracteres.',
    );
    expect(errorMessage({ min: { min: 1, actual: 0 } })).toBe('El valor mínimo es 1.');
    expect(errorMessage({ max: { max: 30, actual: 31 } })).toBe('El valor máximo es 30.');
    expect(errorMessage({ pattern: { requiredPattern: 'x', actualValue: 'y' } })).toBe(
      'El formato no es válido.',
    );
    expect(errorMessage({ weird: true })).toBe('El valor no es válido.');
  });
});

describe('FormField without hint', () => {
  it('has no aria-describedby while valid', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.hint = undefined;
    fixture.detectChanges();
    const input = (fixture.nativeElement as HTMLElement).querySelector('input') as HTMLInputElement;
    expect(input.getAttribute('aria-describedby')).toBeNull();
  });
});
