import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SegmentedOption } from '../segmented/segmented';
import { FilterChips } from './filter-chips';

@Component({
  imports: [FilterChips],
  template: `<ab-filter-chips [options]="options" [(value)]="selected" ariaLabel="Estado" />`,
})
class Host {
  readonly options: SegmentedOption<string>[] = [
    { value: '', label: 'Todas' },
    { value: 'active', label: 'En curso' },
    { value: 'done', label: 'Cumplidas' },
    { value: 'expired', label: 'Vencidas' },
  ];
  readonly selected = signal<string | undefined>('');
}

describe('FilterChips', () => {
  function setup() {
    const fixture = TestBed.createComponent(Host);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const chips = () => Array.from(element.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
    const press = (index: number, key: string) => {
      chips()[index].dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      fixture.detectChanges();
    };
    return { fixture, element, chips, press };
  }

  it('is a labelled radio group with the selected chip checked', () => {
    const { element, chips } = setup();
    expect(element.querySelector('[role="radiogroup"]')?.getAttribute('aria-label')).toBe('Estado');
    expect(chips().map((c) => c.getAttribute('aria-checked'))).toEqual([
      'true',
      'false',
      'false',
      'false',
    ]);
    expect(chips()[0].classList).toContain('active');
  });

  it('uses a roving tabindex', () => {
    const { chips } = setup();
    expect(chips().map((c) => c.tabIndex)).toEqual([0, -1, -1, -1]);
  });

  it('selects on click', () => {
    const { fixture, chips } = setup();
    chips()[2].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.selected()).toBe('done');
    expect(chips()[2].getAttribute('aria-checked')).toBe('true');
    expect(chips().map((c) => c.tabIndex)).toEqual([-1, -1, 0, -1]);
  });

  it('moves and selects with the arrow keys, wrapping around, and Home/End', () => {
    const { fixture, chips, press } = setup();
    press(0, 'ArrowRight');
    expect(fixture.componentInstance.selected()).toBe('active');
    expect(document.activeElement).toBe(chips()[1]);
    press(1, 'ArrowLeft');
    press(0, 'ArrowLeft');
    expect(fixture.componentInstance.selected()).toBe('expired');
    press(3, 'ArrowRight');
    expect(fixture.componentInstance.selected()).toBe('');
    press(0, 'End');
    expect(fixture.componentInstance.selected()).toBe('expired');
    press(3, 'Home');
    expect(fixture.componentInstance.selected()).toBe('');
  });

  it('ignores other keys', () => {
    const { fixture, press } = setup();
    press(0, 'a');
    expect(fixture.componentInstance.selected()).toBe('');
  });
});
