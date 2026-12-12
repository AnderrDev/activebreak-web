import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EmptyState } from './empty-state';

@Component({
  imports: [EmptyState],
  template: `
    <ab-empty-state icon="funnel" title="Sin resultados" message="Prueba otros filtros">
      <button type="button" class="btn btn-outline-primary">Quitar filtros</button>
    </ab-empty-state>
  `,
})
class Host {}

@Component({ imports: [EmptyState], template: '<ab-empty-state title="Nada por aquí" />' })
class MinimalHost {}

describe('EmptyState', () => {
  it('renders icon, title, message and the projected action', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('i')?.classList).toContain('bi-funnel');
    expect(element.querySelector('i')?.getAttribute('aria-hidden')).toBe('true');
    expect(element.querySelector('h2')?.textContent).toBe('Sin resultados');
    expect(element.textContent).toContain('Prueba otros filtros');
    expect(element.querySelector('button')?.textContent).toBe('Quitar filtros');
  });

  it('uses the search icon and no message by default', () => {
    const fixture = TestBed.createComponent(MinimalHost);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('i')?.classList).toContain('bi-search');
    expect(element.querySelector('p')).toBeNull();
  });
});
