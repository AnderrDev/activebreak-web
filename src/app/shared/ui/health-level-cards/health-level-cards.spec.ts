import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, Validators } from '@angular/forms';
import { HealthLevel } from '../../models';
import { HealthLevelCards } from './health-level-cards';

@Component({
  imports: [HealthLevelCards],
  template: `<ab-health-level-cards label="Nivel de actividad" hint="Ayuda" [control]="control" />`,
})
class Host {
  readonly control = new FormControl<HealthLevel | ''>('', {
    nonNullable: true,
    validators: [Validators.required],
  });
}

describe('HealthLevelCards', () => {
  function setup() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    return {
      fixture,
      root: fixture.nativeElement as HTMLElement,
      control: fixture.componentInstance.control,
    };
  }

  it('renders a fieldset with legend and three real radios', () => {
    const { root } = setup();
    expect(root.querySelector('fieldset legend')?.textContent?.trim()).toBe('Nivel de actividad');
    const radios = root.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    expect(Array.from(radios).map((r) => r.value)).toEqual(['low', 'medium', 'high']);
    expect(root.textContent).toContain('Paso casi todo el día sentado.');
  });

  it('writes the chosen level to the control', () => {
    const { root, control } = setup();
    root.querySelector<HTMLInputElement>('input[value="medium"]')!.click();
    expect(control.value).toBe('medium');
  });

  it('shows the required error once touched', () => {
    const { fixture, root, control } = setup();
    expect(root.querySelector('.invalid-feedback')).toBeNull();
    control.markAsTouched();
    fixture.detectChanges();
    expect(root.querySelector('.invalid-feedback')?.textContent).toContain('obligatorio');
  });
});
