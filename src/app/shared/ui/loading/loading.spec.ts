import { TestBed } from '@angular/core/testing';
import { Loading, LoadingVariant } from './loading';

function render(variant: LoadingVariant, count?: number, label?: string): HTMLElement {
  const fixture = TestBed.createComponent(Loading);
  fixture.componentRef.setInput('variant', variant);
  if (count !== undefined) fixture.componentRef.setInput('count', count);
  if (label) fixture.componentRef.setInput('label', label);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('Loading', () => {
  it('announces itself as a polite status with a hidden Spanish label', () => {
    const element = render('spinner');
    expect(element.getAttribute('role')).toBe('status');
    expect(element.getAttribute('aria-live')).toBe('polite');
    expect(element.querySelector('.visually-hidden')?.textContent).toBe('Cargando…');
  });

  it('renders a spinner', () => {
    expect(render('spinner').querySelector('.spinner-border')).not.toBeNull();
  });

  it('renders `count` placeholder cards', () => {
    const element = render('cards', 6);
    expect(element.querySelectorAll('.card.placeholder-glow')).toHaveLength(6);
  });

  it('renders `count` placeholder rows', () => {
    const element = render('list', 4);
    expect(element.querySelectorAll('.list-group-item')).toHaveLength(4);
  });

  it('accepts a custom label', () => {
    expect(render('spinner', undefined, 'Subiendo video…').textContent).toContain(
      'Subiendo video…',
    );
  });
});
