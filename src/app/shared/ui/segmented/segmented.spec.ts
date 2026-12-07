import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Segmented, SegmentedOption } from './segmented';

@Component({
  imports: [Segmented],
  template: `<ab-segmented [options]="options" [(value)]="selected" ariaLabel="Intensidad" />`,
})
class Host {
  readonly options: SegmentedOption<string>[] = [
    { value: '', label: 'Todas' },
    { value: 'low', label: 'Baja' },
    { value: 'high', label: 'Alta' },
  ];
  readonly selected = signal<string | undefined>('');
}

describe('Segmented', () => {
  function setup() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const buttons = () => Array.from(element.querySelectorAll<HTMLButtonElement>('button'));
    return { fixture, element, buttons };
  }

  it('renders one pill per option and marks the selected one', () => {
    const { buttons, element } = setup();
    expect(buttons().map((b) => b.textContent?.trim())).toEqual(['Todas', 'Baja', 'Alta']);
    expect(buttons()[0].classList).toContain('active');
    expect(buttons()[0].getAttribute('aria-pressed')).toBe('true');
    expect(buttons()[1].getAttribute('aria-pressed')).toBe('false');
    expect(element.querySelector('[role=group]')?.getAttribute('aria-label')).toBe('Intensidad');
  });

  it('updates the two-way value on click', () => {
    const { fixture, buttons } = setup();
    buttons()[2].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.selected()).toBe('high');
    expect(buttons()[2].classList).toContain('active');
    expect(buttons()[0].classList).not.toContain('active');
  });
});
