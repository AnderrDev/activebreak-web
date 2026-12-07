import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PageHeader } from './page-header';

@Component({
  imports: [PageHeader],
  template: `
    <ab-page-header title="Pausas activas" subtitle="Elige una pausa" eyebrow="Administración">
      <button type="button" class="btn btn-primary">Nueva pausa</button>
    </ab-page-header>
  `,
})
class Host {}

@Component({ imports: [PageHeader], template: '<ab-page-header title="Metas" />' })
class MinimalHost {}

describe('PageHeader', () => {
  it('renders eyebrow, title, subtitle and projected actions', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('h1')?.textContent).toBe('Pausas activas');
    expect(element.textContent).toContain('Elige una pausa');
    expect(element.textContent).toContain('Administración');
    expect(element.querySelector('button')?.textContent).toBe('Nueva pausa');
  });

  it('omits eyebrow and subtitle when not given', () => {
    const fixture = TestBed.createComponent(MinimalHost);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('h1')?.textContent).toBe('Metas');
    expect(element.querySelectorAll('p')).toHaveLength(0);
  });
});
