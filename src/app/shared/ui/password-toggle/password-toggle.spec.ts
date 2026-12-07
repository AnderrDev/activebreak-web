import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PasswordToggle } from './password-toggle';

@Component({
  imports: [PasswordToggle],
  template: `
    <div class="input-group">
      <input [type]="pw.visible() ? 'text' : 'password'" />
      <ab-password-toggle #pw />
    </div>
  `,
})
class Host {}

describe('PasswordToggle', () => {
  it('toggles the input type and its accessible name', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector('input') as HTMLInputElement;
    const button = root.querySelector('button') as HTMLButtonElement;
    expect(input.type).toBe('password');
    expect(button.getAttribute('aria-label')).toBe('Mostrar contraseña');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    button.click();
    fixture.detectChanges();
    expect(input.type).toBe('text');
    expect(button.getAttribute('aria-label')).toBe('Ocultar contraseña');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    button.click();
    fixture.detectChanges();
    expect(input.type).toBe('password');
  });
});
