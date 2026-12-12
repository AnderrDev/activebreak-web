import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Weekday } from '../../models';
import { DayPicker } from './day-picker';

@Component({
  imports: [DayPicker, ReactiveFormsModule],
  template: `<ab-day-picker [formControl]="control" />`,
})
class Host {
  readonly control = new FormControl<Weekday[]>(['monday', 'friday'], { nonNullable: true });
}

describe('DayPicker', () => {
  function setup() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const inputs = () => Array.from(element.querySelectorAll<HTMLInputElement>('input.btn-check'));
    return { fixture, element, inputs, control: fixture.componentInstance.control };
  }

  it('renders seven toggles labelled L M X J V S D with full day names for assistive tech', () => {
    const { element, inputs } = setup();
    const labels = Array.from(element.querySelectorAll('label.btn')).map((l) =>
      l.textContent?.trim(),
    );
    expect(labels).toEqual(['L', 'M', 'X', 'J', 'V', 'S', 'D']);
    expect(inputs().map((i) => i.getAttribute('aria-label'))).toEqual([
      'Lunes',
      'Martes',
      'Miércoles',
      'Jueves',
      'Viernes',
      'Sábado',
      'Domingo',
    ]);
    expect(element.querySelector('[role=group]')?.getAttribute('aria-label')).toBe(
      'Días de la semana',
    );
  });

  it('links every label with its checkbox', () => {
    const { element, inputs } = setup();
    const labels = Array.from(element.querySelectorAll('label.btn'));
    inputs().forEach((input, i) => expect(labels[i].getAttribute('for')).toBe(input.id));
  });

  it('reflects the control value (writeValue)', () => {
    const { fixture, inputs, control } = setup();
    expect(inputs().map((i) => i.checked)).toEqual([true, false, false, false, true, false, false]);
    control.setValue(['sunday']);
    fixture.detectChanges();
    expect(inputs().map((i) => i.checked)).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
      true,
    ]);
    control.setValue([]);
    fixture.detectChanges();
    expect(inputs().every((i) => !i.checked)).toBe(true);
  });

  it('writes the selection in week order, without repeats', () => {
    const { inputs, control } = setup();
    inputs()[2].click(); // wednesday
    expect(control.value).toEqual(['monday', 'wednesday', 'friday']);
    inputs()[0].click(); // unselect monday
    expect(control.value).toEqual(['wednesday', 'friday']);
    inputs()[6].click(); // sunday
    inputs()[1].click(); // tuesday after sunday
    expect(control.value).toEqual(['tuesday', 'wednesday', 'friday', 'sunday']);
  });

  it('marks the control as touched when focus leaves the group', () => {
    const { fixture, element, control } = setup();
    expect(control.touched).toBe(false);
    element.querySelector('[role=group]')?.dispatchEvent(new Event('focusout'));
    fixture.detectChanges();
    expect(control.touched).toBe(true);
  });

  it('disables the toggles with the control', () => {
    const { fixture, inputs, control } = setup();
    control.disable();
    fixture.detectChanges();
    expect(inputs().every((i) => i.disabled)).toBe(true);
    control.enable();
    fixture.detectChanges();
    expect(inputs().every((i) => !i.disabled)).toBe(true);
  });

  it('accepts null from the form', () => {
    const { fixture, inputs, control } = setup();
    control.setValue(null as unknown as Weekday[]);
    fixture.detectChanges();
    expect(inputs().every((i) => !i.checked)).toBe(true);
  });
});
