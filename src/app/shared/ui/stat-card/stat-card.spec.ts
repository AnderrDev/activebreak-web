import { TestBed } from '@angular/core/testing';
import { StatCard } from './stat-card';

describe('StatCard', () => {
  function render(inputs: Record<string, unknown>): HTMLElement {
    const fixture = TestBed.createComponent(StatCard);
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows label, value and hint', () => {
    const element = render({ label: 'Pausas hoy', value: 4, hint: 'de 6 posibles' });
    expect(element.textContent).toContain('Pausas hoy');
    expect(element.textContent).toContain('4');
    expect(element.textContent).toContain('de 6 posibles');
    expect(element.querySelector('.card-icon')).toBeNull();
  });

  it('shows the icon tile when an icon is given and accepts text values', () => {
    const element = render({ label: 'Minutos', value: '25 min', icon: 'clock-history' });
    expect(element.querySelector('.card-icon i')?.classList).toContain('bi-clock-history');
    expect(element.textContent).toContain('25 min');
  });
});
